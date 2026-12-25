// Backup e sincronização pelo repositório particular do GitHub
import { toB64, fromB64, plural, isJpeg } from './util.js';
import * as Dados from './dados.js';

const API = 'https://api.github.com',
  FILE = 'colecao.json',
  PHOTO = /^fotos\/([A-Za-z0-9-]{8,64})\.jpg$/,
  BATCH = 15, // fotos por envio
  PAUSA = 200; // entre uma foto e outra, em milissegundos: muitas seguidas fazem o GitHub pedir para esperar
export const state = {
  conf: null,
  auto: true,
  busy: false,
  dirty: false,
  last: 0,
  error: '',
  kind: '',
  status: 0,
  expires: '',
  ruins: 0, // fotos danificadas no GitHub
  esperar: 0, // o GitHub pediu para não enviar nada antes deste momento
};

const ruins = new Set(),
  procuradas = new Set(); // fotos danificadas (pelo sha) e fotos que faltam e já foram procuradas
let head = '',
  overwrite = false,
  seq = 0,
  timer = 0,
  running = null;
const listeners = [];

// Registra uma função para ser chamada quando a situação do backup mudar.
export const onState = ouvinte => listeners.push(ouvinte);

// Chama as funções registradas em onState.
const tell = () => listeners.forEach(ouvinte => ouvinte());

class ApiError extends Error {
  constructor(kind, msg, status) {
    super(msg);
    this.kind = kind;
    this.status = status;
  }
}

// Guarda até quando a chave vale, neste celular: AAAA-MM-DD, ou '' se não se sabe. O navegador quase nunca deixa ler
// essa data na resposta do GitHub, por isso a pessoa pode informar em Conexões.
export async function setExpires(dia) {
  state.expires = dia;
  await Dados.setConf('validade', dia || undefined);
  tell();
}

// Chama a API do GitHub no repositório de backup. Com ok404, "não encontrado" devolve null em vez de erro.
async function api(conf, path, { method = 'GET', body, ok404 = false } = {}) {
  let resposta;
  const controle = new AbortController(),
    limite = setTimeout(() => controle.abort(), 60000);
  try {
    resposta = await fetch(API + '/repos/' + conf.repo + path, {
      method,
      cache: 'no-store',
      signal: controle.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + conf.token,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const validade = resposta.headers.get('github-authentication-token-expiration');
    if (validade && validade.slice(0, 10) !== state.expires)
      setExpires(validade.slice(0, 10)).catch(() => {});
    if (resposta.ok) return resposta.status === 204 ? null : await resposta.json();
  } catch (erro) {
    throw new ApiError('offline', 'Sem internet agora. O envio será feito depois.', 0);
  } finally {
    clearTimeout(limite);
  }
  const corpo = await resposta.json().catch(() => ({})),
    mensagem = String(corpo.message || '');
  if (ok404 && (resposta.status === 404 || resposta.status === 409)) return null;
  if (resposta.status === 401)
    throw new ApiError(
      'key',
      'A chave do GitHub não é válida ou venceu. Crie outra e cole em Conexões.',
      401,
    );
  if (
    resposta.status === 429 ||
    (resposta.status === 403 && (/rate limit/i.test(mensagem) || resposta.headers.get('retry-after')))
  ) {
    // O GitHub diz quantos segundos esperar. Sem essa informação, 1 minuto.
    const segundos = Number(resposta.headers.get('retry-after')) || 60;
    state.esperar = Date.now() + Math.min(segundos, 3600) * 1000;
    throw new ApiError(
      'limit',
      'O GitHub pediu para esperar. O app tenta de novo em alguns minutos.',
      resposta.status,
    );
  }
  if (resposta.status === 403)
    throw new ApiError(
      'key',
      'A chave não tem permissão para gravar. Em Permissions, escolha Contents: Read and write.',
      403,
    );
  if (resposta.status === 404)
    throw new ApiError(
      'key',
      'Repositório não encontrado. Confira o nome e se a chave foi criada para ele.',
      404,
    );
  throw new ApiError(
    'other',
    'O GitHub respondeu com um erro (' + resposta.status + '). O app tenta de novo depois.',
    resposta.status,
  );
}

// Baixa um arquivo pelo sha.
// Lê uma foto do GitHub. Devolve null se ela está danificada. Falta de internet continua sendo erro.
async function leFoto(conf, sha) {
  const { content } = await api(conf, '/git/blobs/' + sha);
  try {
    const foto = fromB64(content);
    return isJpeg(foto) ? foto : null;
  } catch {
    return null;
  }
}
const readBlob = async (conf, sha) => fromB64((await api(conf, '/git/blobs/' + sha)).content);

// Lê a conexão guardada e passa a enviar a cada mudança (2 segundos depois).
export async function load() {
  state.conf = (await Dados.getConf('github')) || null;
  state.auto = (await Dados.getConf('auto')) !== false;
  state.dirty = !!(await Dados.getConf('pendente'));
  state.last = (await Dados.getConf('ultima')) || 0;
  state.expires = (await Dados.getConf('validade')) || '';
  head = (await Dados.getConf('head')) || '';
  Dados.onChange(origin => {
    if (origin !== 'local') return;
    seq++;
    state.dirty = true;
    Dados.setConf('pendente', true).catch(() => {});
    tell();
    if (state.conf && state.auto) {
      clearTimeout(timer);
      timer = setTimeout(() => sync().catch(() => {}), Math.max(2000, state.esperar - Date.now()));
    }
  });
}

// Testa a chave no repositório: leitura, se é particular e gravação. Completa conf com o ramo principal.
async function testa(conf) {
  const dados = await api(conf, '');
  if (!dados.private)
    throw Object.assign(
      Error('Este repositório é público. Use um repositório particular (Private) para guardar sua coleção.'),
      { kind: 'publico' },
    );
  conf.branch = dados.default_branch || 'main';
  if (!(await api(conf, '/git/ref/heads/' + conf.branch, { ok404: true }))) await create(conf);
  await api(conf, '/git/blobs', { method: 'POST', body: { content: 'teste', encoding: 'utf-8' } });
}

// Confere o repositório e a chave (leitura e gravação) antes de salvar.
export async function connect(repo, token) {
  repo = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/(\.git)?\/*$/, '');
  token = token.trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || repo.split('/').some(x => /^\.+$/.test(x)))
    throw Error('Escreva o repositório como conta/nome, por exemplo fjazevedoltda-hub/perfumes-backup.');
  if (!token) throw Error('Cole a chave do GitHub.');
  if (!/^[\x21-\x7e]+$/.test(token))
    throw Error('A chave tem espaços ou caracteres estranhos. Copie e cole de novo.');
  const conf = { repo, token },
    trocou = !!state.conf && state.conf.token !== token,
    antes = state.expires;
  // A data guardada era da chave antiga. Se o GitHub informar a da nova durante o teste, ela fica.
  if (trocou) state.expires = '';
  try {
    await testa(conf);
  } catch (erro) {
    if (trocou) await setExpires(antes); // continua com a chave antiga
    throw erro;
  }
  if (running) await running.catch(() => {});
  if (trocou && !state.expires) await setExpires('');
  head = '';
  await Dados.setConf('head', '');
  await Dados.setConf('github', conf);
  state.conf = conf;
  state.error = '';
  state.kind = '';
  state.status = 0;
  state.dirty = true;
  tell();
}

// Cria o primeiro arquivo de um repositório vazio.
const create = conf =>
  api(conf, '/contents/README.md', {
    method: 'PUT',
    body: {
      message: 'Início do backup',
      branch: conf.branch,
      content: toB64(
        new TextEncoder().encode(
          '# Backup do app JG Perfumes\n\nEste repositório é gravado pelo app. Não altere os arquivos à mão.\n',
        ),
      ),
    },
  });

// Desliga o backup neste celular. Os perfumes continuam nele e no GitHub.
export async function disconnect() {
  clearTimeout(timer);
  if (running) await running.catch(() => {});
  await Dados.setConf('github', undefined);
  await Dados.setConf('head', '');
  head = '';
  state.conf = null;
  state.error = '';
  state.kind = '';
  state.status = 0;
  await setExpires('');
  state.ruins = 0;
  overwrite = false;
  tell();
}

// Liga ou desliga a sincronização automática.
export async function setAuto(v) {
  state.auto = v;
  await Dados.setConf('auto', v);
  tell();
  if (v) sync().catch(() => {});
}

// Sincroniza. Se já houver uma em andamento, devolve a mesma.
// Conflito com o outro celular (409 ou 422) tenta de novo até 5 vezes.
export function sync() {
  if (!state.conf) return Promise.resolve();
  if (running) return running;
  clearTimeout(timer);
  state.busy = true;
  tell();
  running = (async () => {
    try {
      let falta = true,
        tentativas = 0;
      while (falta) {
        const antes = seq;
        try {
          falta = await round(state.conf);
        } catch (erro) {
          if ((erro.status === 422 || erro.status === 409) && ++tentativas < 5) {
            await new Promise(r => setTimeout(r, 300 * tentativas + Math.random() * 400));
            continue;
          }
          throw erro;
        }
        if (seq !== antes) falta = true;
      }
      state.dirty = false;
      state.error = '';
      state.kind = '';
      state.status = 0;
      state.last = Date.now();
      await Dados.setConf('pendente', false);
      await Dados.setConf('ultima', state.last);
    } catch (erro) {
      state.error = erro.message || 'Não foi possível sincronizar.';
      state.kind = erro.kind || 'other';
      state.status = erro.status || 0;
      throw erro;
    } finally {
      state.busy = false;
      running = null;
      tell();
    }
  })();
  return running;
}

// Depois de restaurar uma data, permite trocar um arquivo danificado no GitHub pelo restaurado.
// Só vale para erro 'corrupt'. Backup feito por um app mais novo ('schema') nunca é trocado.
export const allowOverwrite = () => {
  overwrite = true;
};

// Lista os arquivos de um commit: {tree, col: sha da coleção, fotos: id -> sha}.
async function readTree(conf, commit) {
  const commitAtual = await api(conf, '/git/commits/' + commit),
    arvore = await api(conf, '/git/trees/' + commitAtual.tree.sha + '?recursive=1');
  if (arvore.truncated) throw new ApiError('other', 'O repositório de backup tem arquivos demais.');
  const fotos = new Map();
  let colecao = '';
  for (const arquivo of arvore.tree) {
    if (arquivo.type !== 'blob') continue;
    if (arquivo.path === FILE) colecao = arquivo.sha;
    const ehFoto = arquivo.path.match(PHOTO);
    if (ehFoto) fotos.set(ehFoto[1], arquivo.sha);
  }
  return { tree: commitAtual.tree.sha, col: colecao, fotos };
}

// Baixa e valida a coleção.
async function readCollection(conf, sha) {
  const text = new TextDecoder().decode(await readBlob(conf, sha));
  let conteudo;
  try {
    conteudo = JSON.parse(text);
  } catch {
    throw new ApiError(
      'corrupt',
      'O arquivo de backup no GitHub está danificado. Restaure uma data anterior.',
    );
  }
  const lida = Dados.parseCollection(conteudo);
  // Se algo não foi entendido, não regrava por cima: evita perder dados.
  if (lida.ignored)
    throw new ApiError(
      'corrupt',
      'O backup no GitHub tem ' +
        plural(lida.ignored, 'item inválido', 'itens inválidos') +
        '. Restaure uma data anterior.',
    );
  return { text, perfumes: lida.perfumes };
}

// Uma rodada: lê, junta, envia. Devolve true se ainda faltar enviar fotos.
async function round(conf) {
  let referencia = await api(conf, '/git/ref/heads/' + conf.branch, { ok404: true });
  if (!referencia) {
    await create(conf);
    referencia = await api(conf, '/git/ref/heads/' + conf.branch);
  }
  const atual = referencia.object.sha;
  let faltavam = []; // fotos procuradas nesta rodada
  if (atual === head && !state.dirty) {
    // nada mudou: só continua se faltar neste celular uma foto ainda não procurada
    const tem = await Dados.photoIds(),
      faltam = Dados.all().filter(p => p.foto && !tem.has(p.foto) && !procuradas.has(p.foto));
    if (!faltam.length) return false;
    faltavam = faltam.map(p => p.foto);
  }
  const remoto = await readTree(conf, atual);
  let colecao = { text: '', perfumes: [] };
  if (remoto.col)
    try {
      colecao = await readCollection(conf, remoto.col);
    } catch (e) {
      if (!overwrite || e.kind !== 'corrupt') throw e;
    }
  await Dados.mergeIn(colecao.perfumes);
  const registros = Dados.all(),
    texto = Dados.serialize(registros),
    emUso = new Set(registros.filter(p => !p.excluido && p.foto).map(p => p.foto)),
    nesteCelular = await Dados.photoIds();
  const enviar = [...emUso].filter(id => !remoto.fotos.has(id) && nesteCelular.has(id)),
    remover = [...remoto.fotos.keys()].filter(id => !emUso.has(id));
  let novoHead = atual;
  if (texto !== colecao.text || enviar.length || remover.length) {
    const mudancas = [{ path: FILE, mode: '100644', type: 'blob', content: texto }];
    for (const id of enviar.slice(0, BATCH)) {
      const foto = await Dados.getPhoto(id);
      if (!foto) continue;
      if (enviar.length > 5) await new Promise(ok => setTimeout(ok, PAUSA));
      const blob = await api(conf, '/git/blobs', {
        method: 'POST',
        body: { content: toB64(foto), encoding: 'base64' },
      });
      mudancas.push({ path: `fotos/${id}.jpg`, mode: '100644', type: 'blob', sha: blob.sha });
    }
    // Fotos sem uso saem da versão atual, mas continuam no histórico do GitHub.
    remover.forEach(id =>
      mudancas.push({ path: `fotos/${id}.jpg`, mode: '100644', type: 'blob', sha: null }),
    );
    const novaArvore = await api(conf, '/git/trees', {
      method: 'POST',
      body: { base_tree: remoto.tree, tree: mudancas },
    });
    const total = registros.filter(p => !p.excluido).length;
    const novoCommit = await api(conf, '/git/commits', {
      method: 'POST',
      body: { message: plural(total, 'perfume', 'perfumes'), tree: novaArvore.sha, parents: [atual] },
    });
    await api(conf, '/git/refs/heads/' + conf.branch, {
      method: 'PATCH',
      body: { sha: novoCommit.sha, force: false },
    });
    novoHead = novoCommit.sha;
  }
  overwrite = false;
  let baixadas = 0;
  // Foto danificada no GitHub é pulada. Falta de internet interrompe, para tentar de novo depois.
  for (const id of emUso)
    if (!nesteCelular.has(id) && remoto.fotos.has(id) && !ruins.has(remoto.fotos.get(id))) {
      const foto = await leFoto(conf, remoto.fotos.get(id));
      if (!foto) {
        ruins.add(remoto.fotos.get(id));
        continue;
      }
      await Dados.putPhoto(foto, id);
      if (++baixadas % 4 === 0) tell();
    }
  faltavam.forEach(id => procuradas.add(id)); // só agora: se a internet caiu no meio, procura de novo
  state.ruins = [...emUso].filter(id => !nesteCelular.has(id) && ruins.has(remoto.fotos.get(id))).length;
  if (baixadas) tell();
  if (enviar.length > BATCH) return true;
  head = novoHead;
  await Dados.setConf('head', head);
  return false;
}

// ---------- Backups anteriores ----------
const POR_PAGINA = 100; // o máximo que o GitHub devolve por vez

// Uma página de backups, do mais novo para o mais antigo. total é null se o envio não diz quantos perfumes tinha.
export async function history(pagina = 1) {
  const lista = await api(state.conf, `/commits?path=${FILE}&per_page=${POR_PAGINA}&page=${pagina}`);
  return {
    itens: lista.map(commit => ({
      sha: commit.sha,
      date: commit.commit.committer.date,
      total: /^\d+ perfumes?$/.test(commit.commit.message) ? parseInt(commit.commit.message, 10) : null,
    })),
    fim: lista.length < POR_PAGINA,
  };
}

// Abre um backup antigo, no mesmo formato de read(), em arquivo.js.
export async function openVersion(sha) {
  const conf = state.conf,
    arvore = await readTree(conf, sha);
  if (!arvore.col) throw Error('Este backup está vazio.');
  const { perfumes } = await readCollection(conf, arvore.col);
  return {
    perfumes,
    photos: async () => {
      const nesteCelular = await Dados.photoIds();
      let danificadas = 0;
      for (const perfume of perfumes)
        if (perfume.foto && !nesteCelular.has(perfume.foto) && arvore.fotos.has(perfume.foto)) {
          const foto = await leFoto(conf, arvore.fotos.get(perfume.foto));
          if (foto) await Dados.putPhoto(foto, perfume.foto);
          else danificadas++;
        }
      return danificadas;
    },
  };
}
