// Dados no celular (IndexedDB): perfumes, fotos e configurações
import { uid, isJpeg, norm, stamp } from './util.js';
import { familiaDe } from './familia.js';

// Família para mostrar e sugerir: a escolhida ou, se estiver vazia, a calculada pelas notas (não é gravada)
const calculadas = new WeakMap();

// Família de um perfume. A calculada fica na memória, para não ser refeita a cada desenho.
export const fam = perfume => {
  if (perfume.familia || !perfume.notas) return perfume.familia || '';
  if (!calculadas.has(perfume.notas)) calculadas.set(perfume.notas, familiaDe(perfume.notas));
  return calculadas.get(perfume.notas);
};

export const SCHEMA = 5; // 5: recorte da foto e preços anteriores (V2.6). 4: diario (V1.5). 2: unidades e distintos (V1.1). 3: usos, fixação, projeção e ocasiões (V1.3)
export const FAMILIAS = {
  Aromático: ['#CFE3E6', '#3F8C99'],
  Amadeirado: ['#E6DCCB', '#A2662A'],
  Floral: ['#F3DADF', '#D27488'],
  Âmbar: ['#F6E2BC', '#D9932B'],
  Cítrico: ['#F1EFB9', '#B9A81F'],
  Aquático: ['#D2E0F3', '#4C7CBF'],
  Frutado: ['#F6D9CB', '#D2673F'],
  Gourmand: ['#EAD9D0', '#8A5140'],
  Chipre: ['#DAE5CC', '#6B8B43'],
  Couro: ['#DDD6D1', '#6A5347'],
};

export const OCASIOES = ['Trabalho', 'Dia a dia', 'Noite', 'Especial', 'Calor', 'Ameno', 'Frio'];
export const PRIORIDADES = ['alta', 'média', 'baixa'];
let db;
const items = new Map(); // todos os registros, inclusive os excluídos (marcados), para a sincronização
const listeners = [];

// Registra uma função para ser chamada quando os dados mudarem.
export const onChange = f => listeners.push(f);

// Avisa as telas e a sincronização. origin: 'local' (mudou aqui) ou 'sync' (veio do GitHub).
const notify = origin => listeners.forEach(f => f(origin));

// Transforma um pedido do IndexedDB em Promise.
const req = pedido =>
  new Promise((ok, no) => {
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => no(pedido.error);
  });

// Faz uma transação: ou tudo é gravado, ou nada. work recebe a transação.
function tx(stores, mode, work) {
  return new Promise((ok, no) => {
    const transacao = db.transaction(stores, mode);
    let saida;
    transacao.oncomplete = () => ok(saida);
    transacao.onabort = transacao.onerror = () => no(transacao.error || Error('Falha ao salvar'));
    saida = work(transacao);
  });
}

// Abre o banco e carrega todos os registros na memória.
export async function open() {
  const pedido = indexedDB.open('meus-perfumes', 1);
  pedido.onupgradeneeded = () => {
    const banco = pedido.result;
    banco.createObjectStore('perfumes', { keyPath: 'id' });
    banco.createObjectStore('fotos');
    banco.createObjectStore('config');
  };
  db = await req(pedido);
  db.onversionchange = () => db.close();
  for (const guardado of await req(db.transaction('perfumes').objectStore('perfumes').getAll())) {
    const registro = clean(guardado);
    if (registro) items.set(registro.id, registro);
  }
}

// Lê uma configuração deste celular (chaves, cidade...). Nada daqui vai para o backup.
export const getConf = k => req(db.transaction('config').objectStore('config').get(k));

// Grava uma configuração deste celular. Com undefined, apaga.
export const setConf = (k, v) =>
  tx(['config'], 'readwrite', t => {
    v === undefined ? t.objectStore('config').delete(k) : t.objectStore('config').put(v, k);
  });

// Perfume pelo id, ou null se não existe ou foi excluído.
export const get = id => {
  const p = items.get(id);
  return p && !p.excluido ? p : null;
};

// Registro pelo id, inclusive excluído.
export const raw = id => items.get(id);

// Todos os registros, inclusive os excluídos.
export const all = () => [...items.values()];

// Perfumes de uma lista: 'colecao' ou 'desejos'.
export const list = l => all().filter(p => !p.excluido && p.lista === l);

// ---------- Validação (arquivo e GitHub) ----------
// Texto limpo, com no máximo n letras.
const txt = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

// Número válido e não negativo, ou null.
const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

// Lista de notas: até 20, de até 60 letras.
const notas = v =>
  Array.isArray(v)
    ? v
        .filter(x => typeof x === 'string' && x.trim())
        .slice(0, 20)
        .map(x => x.trim().slice(0, 60))
    : [];

// Nível de 1 a 5, ou 0.
const nivel = v => ([1, 2, 3, 4, 5].includes(v) ? v : 0);

// Usos: {"AAAA-MM-DD": momento}. Positivo = usei; negativo = desmarquei. Assim os dois celulares se somam sem conflito.
// Confere se o texto é um dia que existe, no formato AAAA-MM-DD.
const diaOk = dia => {
  const data = /^\d{4}-\d\d-\d\d$/.test(dia) ? new Date(dia + 'T12:00Z') : NaN;
  return !isNaN(data) && data.toISOString().slice(0, 10) === dia;
}; // recusa 2026-99-99

// Valida os usos (formato explicado acima).
const usos = bruto => {
  const limpo = {};
  if (bruto && typeof bruto === 'object')
    for (const dia of Object.keys(bruto).sort())
      if (diaOk(dia) && Number.isFinite(bruto[dia]) && bruto[dia] !== 0) limpo[dia] = bruto[dia];
  return limpo;
};

// Diário: o momento de cada uso. {t: quando foi anotado, c: clima, n: período, s: ocasião, r: 1 combinou, -1 nem tanto, x: 1 esquecido}
// O valor, se estiver entre as opções; senão ''.
const um = (valor, opcoes) => (opcoes.includes(valor) ? valor : '');

// Valida o diário (formato explicado acima).
const diario = bruto => {
  const limpo = {};
  if (bruto && typeof bruto === 'object')
    for (const dia of Object.keys(bruto).sort()) {
      const anotacao = bruto[dia];
      if (diaOk(dia) && anotacao && Number.isFinite(anotacao.t) && anotacao.t > 0)
        limpo[dia] = {
          t: anotacao.t,
          c: um(anotacao.c, ['Calor', 'Ameno', 'Frio']),
          n: um(anotacao.n, ['manha', 'tarde', 'noite']),
          s: um(anotacao.s, ['Dia a dia', 'Trabalho', 'Especial']),
          r: anotacao.r === 1 || anotacao.r === -1 ? anotacao.r : 0,
          x: anotacao.x === 1 ? 1 : 0,
        };
    }
  return limpo;
};

const ID = /^[A-Za-z0-9-]{8,64}$/;

// Valida um registro que veio de fora ou vai ser gravado. É a lista oficial dos campos de um perfume.
// Devolve o registro limpo, ou null se não der para aproveitar.
// Enquadramento da foto: [x, y, largura, altura], de 0 a 1, ou null para a foto inteira.
const recorte = bruto =>
  Array.isArray(bruto) &&
  bruto.length === 4 &&
  bruto.every(n => Number.isFinite(n) && n >= 0 && n <= 1) &&
  bruto[2] > 0.02 &&
  bruto[3] > 0.02 &&
  bruto[0] + bruto[2] < 1.001 &&
  bruto[1] + bruto[3] < 1.001
    ? bruto.map(n => Math.round(n * 10000) / 10000)
    : null;

// Preços anteriores de um desejo: [dia, valor], do mais antigo para o mais novo. O dia pode ser ''.
const precos = bruto =>
  Array.isArray(bruto)
    ? bruto
        .filter(par => Array.isArray(par) && (par[0] === '' || diaOk(par[0])) && num(par[1]) !== null)
        .map(([dia, valor]) => [dia, num(valor)])
        .slice(-GUARDADOS)
    : [];
const GUARDADOS = 6;

// Dia e preço anterior, quando o preço de um desejo muda.
function comPreco(novo, antes) {
  if (novo.preco === (antes?.preco ?? null)) return {};
  return {
    precoEm: novo.preco === null ? '' : stamp(),
    precos:
      antes && antes.lista === 'desejos' && antes.preco !== null
        ? [...antes.precos, [antes.precoEm, antes.preco]]
        : antes?.precos || [],
  };
}

export function clean(bruto) {
  if (
    !bruto ||
    typeof bruto !== 'object' ||
    typeof bruto.id !== 'string' ||
    !ID.test(bruto.id) ||
    !Number.isFinite(bruto.alterado)
  )
    return null;
  if (bruto.excluido === true) return { id: bruto.id, excluido: true, alterado: bruto.alterado };
  if (!txt(bruto.nome, 120)) return null;
  const notasBrutas = bruto.notas && typeof bruto.notas === 'object' ? bruto.notas : {};
  return {
    id: bruto.id,
    lista: bruto.lista === 'desejos' ? 'desejos' : 'colecao',
    nome: txt(bruto.nome, 120),
    marca: txt(bruto.marca, 80),
    ml: num(bruto.ml),
    preco: num(bruto.preco),
    atual: num(bruto.atual),
    familia: FAMILIAS[bruto.familia] ? bruto.familia : '',
    nota: [1, 2, 3, 4, 5].includes(bruto.nota) ? bruto.nota : 0,
    prioridade: PRIORIDADES.includes(bruto.prioridade) ? bruto.prioridade : 'média',
    notas: {
      topo: notas(notasBrutas.topo),
      coracao: notas(notasBrutas.coracao),
      fundo: notas(notasBrutas.fundo),
    },
    obs: txt(bruto.obs, 1000),
    fixacao: nivel(bruto.fixacao),
    projecao: nivel(bruto.projecao),
    ocasioes: Array.isArray(bruto.ocasioes) ? OCASIOES.filter(x => bruto.ocasioes.includes(x)) : [],
    usos: usos(bruto.usos),
    diario: diario(bruto.diario),
    unidades:
      Number.isInteger(bruto.unidades) && bruto.unidades > 0 && bruto.unidades < 1000 ? bruto.unidades : 1,
    distintos: Array.isArray(bruto.distintos)
      ? [...new Set(bruto.distintos.filter(x => typeof x === 'string' && ID.test(x)))].sort().slice(0, 30)
      : [],
    foto: typeof bruto.foto === 'string' && ID.test(bruto.foto) ? bruto.foto : '',
    recorte: bruto.foto ? recorte(bruto.recorte) : null,
    precoEm: diaOk(bruto.precoEm) ? bruto.precoEm : '',
    precos: precos(bruto.precos),
    criado: Number.isFinite(bruto.criado) ? bruto.criado : bruto.alterado,
    alterado: bruto.alterado,
  };
}

// Tipos de erro: 'corrupt' (arquivo danificado, pode ser trocado por um restaurado) e 'schema' (feito por um app mais novo, nunca pode ser trocado).
const erro = (kind, msg) => Object.assign(Error(msg), { kind });

// Valida o conteúdo de um backup (arquivo ou GitHub).
// Devolve {perfumes, ignored}, em que ignored é o número de itens inválidos.
export function parseCollection(bruto) {
  if (!bruto || bruto.app !== 'meus-perfumes' || !Array.isArray(bruto.perfumes))
    throw erro('corrupt', 'Este arquivo não é um backup do Meus Perfumes.');
  if (bruto.schema > SCHEMA)
    throw erro('schema', 'Este backup é de uma versão mais nova do app. Atualize o app primeiro.');
  const validos = [];
  let ignorados = 0;
  const vistos = new Set();
  for (const item of bruto.perfumes) {
    const registro = clean(item);
    if (registro && !vistos.has(registro.id)) {
      vistos.add(registro.id);
      validos.push(registro);
    } else ignorados++;
  }
  if (bruto.perfumes.length && !validos.length)
    throw erro('corrupt', 'Nenhum perfume válido foi encontrado no backup.');
  return { perfumes: validos, ignored: ignorados };
}

// Texto do backup. A ordem é sempre a mesma, para dois celulares iguais gerarem textos iguais.
export const serialize = recs =>
  JSON.stringify(
    {
      app: 'meus-perfumes',
      schema: SCHEMA,
      perfumes: [...recs]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map(clean)
        .filter(Boolean),
    },
    null,
    1,
  );

// ---------- Usos ----------
// Junta os usos de dois celulares: em cada dia, vale a marcação mais recente.
const funde = (a = {}, b = {}) => {
  const junto = { ...a };
  for (const [dia, momento] of Object.entries(b))
    if (
      !(dia in junto) ||
      Math.abs(momento) > Math.abs(junto[dia]) ||
      (Math.abs(momento) === Math.abs(junto[dia]) && momento > junto[dia])
    )
      junto[dia] = momento;
  return usos(junto);
};

// No diário vale a anotação mais recente de cada dia.
const fundeD = (a = {}, b = {}) => {
  const junto = { ...a };
  for (const [dia, anotacao] of Object.entries(b))
    if (
      !junto[dia] ||
      anotacao.t > junto[dia].t ||
      (anotacao.t === junto[dia].t && JSON.stringify(anotacao) > JSON.stringify(junto[dia]))
    )
      junto[dia] = anotacao;
  return diario(junto);
};

// Deixa o diário como no backup restaurado. O que não estava nele fica esquecido (x: 1).
const ajustaD = (quer = {}, atual = {}) => {
  const resultado = { ...atual };
  for (const [dia, anotacao] of Object.entries(diario(quer)))
    if (!atual[dia] || JSON.stringify({ ...anotacao, t: 0 }) !== JSON.stringify({ ...atual[dia], t: 0 }))
      resultado[dia] = { ...anotacao, t: Math.max(Date.now(), (atual[dia]?.t || 0) + 1) };
  for (const dia in atual)
    if (!quer[dia] && !atual[dia].x)
      resultado[dia] = { ...atual[dia], x: 1, t: Math.max(Date.now(), atual[dia].t + 1) };
  return diario(resultado);
};

// Deixa os usos exatamente como o desejado, registrando o que foi tirado (para valer também no outro celular).
// Com "base", só tira os dias que estavam nela: o que chegou do outro celular depois fica.
const ajusta = (quer = {}, atual = {}, base) => {
  const resultado = { ...atual },
    // Momento de agora, mas sempre maior que o já gravado.
    agora = dia => Math.max(Date.now(), Math.abs(atual[dia] || 0) + 1);
  for (const [dia, momento] of Object.entries(quer))
    if (momento > 0 && !(atual[dia] > 0)) resultado[dia] = agora(dia);
  for (const dia in atual)
    if (atual[dia] > 0 && !(quer[dia] > 0) && (!base || base[dia] > 0)) resultado[dia] = -agora(dia);
  return usos(resultado);
};

// Dias em que o perfume foi usado, do mais antigo para o mais novo.
export const diasDeUso = p =>
  Object.keys(p.usos || {})
    .filter(k => p.usos[k] > 0)
    .sort();

// Perfumes usados em um dia, na ordem em que foram anotados.
export const usadosEm = dia =>
  all()
    .filter(p => !p.excluido && p.usos?.[dia] > 0)
    .sort((a, b) => a.usos[dia] - b.usos[dia]);

// Marca ou desmarca o uso de um dia. momento é a anotação do diário (veja contexto, em aprender.js).
export function usar(id, usado = true, dia = stamp(), momento) {
  const perfume = get(id);
  if (!perfume || perfume.usos[dia] > 0 === usado) return Promise.resolve();
  const agora = Math.max(Date.now(), Math.abs(perfume.usos[dia] || 0) + 1);
  return write(
    [
      {
        ...perfume,
        usos: usos({ ...perfume.usos, [dia]: usado ? agora : -agora }),
        ...(usado && momento
          ? {
              diario: diario({
                ...perfume.diario,
                [dia]: { ...momento, t: Math.max(agora, (perfume.diario[dia]?.t || 0) + 1), r: 0, x: 0 },
              }),
            }
          : {}),
      },
    ],
    'local',
  ); // não muda "alterado": não disputa com edições do outro celular
}

// Muda anotações do diário: lista de [perfume, dia] e o que muda (r: resposta, x: esquecido)
export function anotar(lista, muda) {
  const porId = new Map();
  for (const [id, dia] of lista) {
    const perfume = porId.get(id) || get(id);
    if (!perfume) continue;
    const anotacao = perfume.diario[dia] || { t: 0 };
    porId.set(id, {
      ...perfume,
      diario: diario({
        ...perfume.diario,
        [dia]: { ...anotacao, ...muda, t: Math.max(Date.now(), anotacao.t + 1) },
      }),
    });
  }
  return write([...porId.values()], 'local');
}

// Situação de um dia, e volta de várias de uma vez (uma só gravação: ou tudo, ou nada).
// Cada item: {id, dia, sim: usado ou não, momento: anotação do diário}
// Situação atual de um perfume em um dia, para o Desfazer.
export const estadoDia = (id, dia) => {
  const p = get(id);
  return { id, dia, sim: p?.usos[dia] > 0, momento: p?.diario[dia] || { x: 1 } };
};

// Aplica a lista de situações.
export function fixar(lista) {
  const porId = new Map();
  for (const { id, dia, sim, momento } of lista) {
    const perfume = porId.get(id) || get(id);
    if (!perfume) continue;
    const usoAtual = perfume.usos[dia] || 0,
      agora = Math.max(Date.now(), Math.abs(usoAtual) + 1);
    porId.set(id, {
      ...perfume,
      usos: usos({ ...perfume.usos, [dia]: sim === usoAtual > 0 ? usoAtual : sim ? agora : -agora }),
      diario: momento
        ? diario({
            ...perfume.diario,
            [dia]: { ...momento, t: Math.max(Date.now(), (perfume.diario[dia]?.t || 0) + 1) },
          })
        : perfume.diario,
    });
  }
  return write([...porId.values()], 'local');
}

// ---------- Gravação ----------
// Sempre maior que a data anterior, mesmo se o relógio do celular estiver atrasado.
const stampFor = id => Math.max(Date.now(), (items.get(id)?.alterado || 0) + 1);

// Toda mudança na coleção passa por aqui. origin: veja notify.
async function write(registros, origin) {
  registros = [...new Map(registros.map(registro => [registro.id, registro])).values()];
  if (!registros.length) return;
  // Atualiza a memória antes de gravar: toques seguidos partem sempre do valor mais novo. Se a gravação falhar, volta atrás.
  const antes = registros.map(registro => items.get(registro.id));
  registros.forEach(registro => items.set(registro.id, registro));
  try {
    await tx(['perfumes'], 'readwrite', t => {
      const s = t.objectStore('perfumes');
      registros.forEach(registro => s.put(registro));
    });
  } catch (erro) {
    registros.forEach((registro, i) => {
      if (items.get(registro.id) === registro)
        antes[i] ? items.set(registro.id, antes[i]) : items.delete(registro.id);
    });
    throw erro;
  }
  notify(origin);
}

// Salva os dados do perfume. Os usos só se somam: o que chegou do outro celular com a tela aberta não se perde. Para desmarcar, use usar().
export async function save(perfume) {
  const id = perfume.id || uid(),
    registro = clean({
      ...perfume,
      id,
      usos: funde(items.get(id)?.usos, perfume.usos),
      diario: fundeD(items.get(id)?.diario, perfume.diario),
      criado: items.get(id)?.criado || perfume.criado || Date.now(),
      ...comPreco({ ...perfume, preco: perfume.preco ?? null }, items.get(id)),
      alterado: stampFor(id),
    });
  if (!registro) throw Error('Informe o nome do perfume.');
  await write([registro], 'local');
  return registro;
}

// Exclui um perfume. Fica só a marca de excluído, para o outro celular também excluir.
export const remove = id => write([{ id, excluido: true, alterado: stampFor(id) }], 'local');

// Várias mudanças de uma vez (juntar repetidos, desfazer): ou tudo é salvo, ou nada.
// Em "Desfazer", "base" é o registro que a mudança tinha criado: só os usos que vieram dela saem.
export const mudar = (salvar, tirar = [], base) =>
  write(
    [
      ...salvar
        .map(registro =>
          clean({
            ...registro,
            excluido: false,
            usos: base
              ? ajusta(registro.usos, items.get(registro.id)?.usos, base.usos)
              : funde(items.get(registro.id)?.usos, registro.usos),
            diario: fundeD(items.get(registro.id)?.diario, registro.diario),
            alterado: stampFor(registro.id),
          }),
        )
        .filter(Boolean),
      ...tirar.map(id => ({ id, excluido: true, alterado: stampFor(id) })),
    ],
    'local',
  );

// ---------- Repetidos ----------
// Nome e marca simplificados, para comparar perfumes: ignora acentos, e "Eau de Parfum" é igual a "EDP".
export const chave = p => {
  // Tira acentos, pontuação e variações de escrita.
  const simplifica = texto =>
      norm(texto)
        .replace(/eau de toilette/g, 'edt')
        .replace(/eau de parfum/g, 'edp')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim(),
    marca = simplifica(p.marca);
  let nome = simplifica(p.nome);
  if (marca && nome.startsWith(marca + ' ')) nome = nome.slice(marca.length + 1);
  return nome + '|' + marca;
};

// Mesmo nome e marca, e mesmo volume (ou volume não informado em um deles).
const parecidos = (a, b) =>
  (a.ml === b.ml || a.ml === null || b.ml === null) &&
  !a.distintos?.includes(b.id) &&
  !b.distintos?.includes(a.id);

// Perfume igual a este em uma lista (menos o de id "menos"), ou null.
export const igual = (p, lista, menos) => {
  const chaveDoPerfume = chave(p);
  return (
    list(lista)
      .filter(outro => outro.id !== menos && chave(outro) === chaveDoPerfume && parecidos(outro, p))
      .sort((a, b) => a.criado - b.criado)[0] || null
  );
};

// Pares de cadastros que parecem o mesmo perfume.
export function repetidos(lista) {
  const grupos = new Map(),
    pares = [];
  for (const p of list(lista).sort(
    (igualAnterior, b) => igualAnterior.criado - b.criado || (igualAnterior.id < b.id ? -1 : 1),
  )) {
    const chaveDoPerfume = chave(p),
      grupo = grupos.get(chaveDoPerfume) || [],
      igualAnterior = grupo.find(x => parecidos(x, p));
    if (igualAnterior) pares.push([igualAnterior, p]);
    grupo.push(p);
    grupos.set(chaveDoPerfume, grupo);
  }
  return pares;
}

// Diz se todas as palavras (sem acento e em minúsculas) aparecem no nome, na marca, na família ou nas notas.
export const combina = (perfume, palavras) => {
  const { topo, coracao, fundo } = perfume.notas,
    texto = norm([perfume.nome, perfume.marca, fam(perfume), ...topo, ...coracao, ...fundo].join(' '));
  return palavras.every(palavra => texto.includes(palavra));
};

// Diz se o perfume tem alguma nota.
export const temNotas = p => ['topo', 'coracao', 'fundo'].some(k => p.notas?.[k]?.length);

// Une dois cadastros do mesmo perfume: soma unidades e valores e completa o que faltar no primeiro.
export const juntar = (principal, repetido) => ({
  ...principal,
  unidades: principal.unidades + (repetido.unidades || 1),
  preco:
    principal.preco === null && repetido.preco === null
      ? null
      : Math.round(((principal.preco || 0) + (repetido.preco || 0)) * 100) / 100,
  ml: principal.ml ?? repetido.ml,
  atual: principal.atual ?? repetido.atual,
  foto: principal.foto || repetido.foto,
  recorte: principal.foto ? principal.recorte : repetido.recorte,
  familia: principal.familia || repetido.familia,
  nota: principal.nota || repetido.nota,
  fixacao: principal.fixacao || repetido.fixacao || 0,
  projecao: principal.projecao || repetido.projecao || 0,
  ocasioes: [...new Set([...(principal.ocasioes || []), ...(repetido.ocasioes || [])])],
  usos: funde(principal.usos, repetido.usos),
  diario: fundeD(principal.diario, repetido.diario),
  notas: temNotas(principal) ? principal.notas : repetido.notas,
  obs:
    principal.obs && repetido.obs && principal.obs !== repetido.obs
      ? principal.obs + '\n' + repetido.obs
      : principal.obs || repetido.obs,
});

// Diz se o primeiro registro é mais novo. No empate, a comparação do texto dá a mesma resposta nos dois celulares.
export const newer = (este, outro) =>
  este.alterado !== outro.alterado
    ? este.alterado > outro.alterado
    : JSON.stringify(este) > JSON.stringify(outro);

// Junta o que veio do GitHub: em cada perfume, vale a alteração mais recente.
const junta = (atual, recebido) => {
  if (!atual) return recebido;
  const vencedor = newer(recebido, atual) ? recebido : atual;
  return atual.excluido || recebido.excluido
    ? vencedor
    : { ...vencedor, usos: funde(atual.usos, recebido.usos), diario: fundeD(atual.diario, recebido.diario) };
};

// Diz se há diferença real entre dois registros.
const mudou = (atual, recebido) => JSON.stringify(clean(atual)) !== JSON.stringify(clean(recebido));

// Junta à coleção o que veio do GitHub.
export const mergeIn = registros =>
  write(
    registros
      .map(registro => junta(items.get(registro.id), registro))
      .filter(registro => !items.get(registro.id) || mudou(items.get(registro.id), registro)),
    'sync',
  );

// Junta um arquivo: traz o que falta (mesmo o que foi excluído) e mantém a versão mais recente do que já existe.
export const joinFile = registros =>
  write(
    registros
      .filter(registro => !registro.excluido)
      .map(registro =>
        get(registro.id)
          ? junta(get(registro.id), registro)
          : { ...registro, alterado: stampFor(registro.id) },
      )
      .filter(registro => !get(registro.id) || mudou(get(registro.id), registro)),
    'local',
  );

// Volta a coleção exatamente para o estado do backup.
export function replaceAll(registros) {
  const ficam = new Set(registros.filter(registro => !registro.excluido).map(registro => registro.id));
  return write(
    [
      ...registros
        .filter(registro => !registro.excluido)
        .map(registro =>
          clean({
            ...registro,
            usos: ajusta(registro.usos, items.get(registro.id)?.usos),
            diario: ajustaD(registro.diario, items.get(registro.id)?.diario),
            alterado: stampFor(registro.id),
          }),
        ),
      ...all()
        .filter(perfume => !perfume.excluido && !ficam.has(perfume.id))
        .map(perfume => ({ id: perfume.id, excluido: true, alterado: stampFor(perfume.id) })),
    ],
    'local',
  );
}

// Cópia dos perfumes atuais, para o Desfazer da restauração.
export const liveCopy = () => structuredClone(all().filter(p => !p.excluido));

// ---------- Fotos ----------
const urls = new Map();

// Foto pelo id (ArrayBuffer JPEG).
export const getPhoto = id => req(db.transaction('fotos').objectStore('fotos').get(id));

// Ids das fotos guardadas neste celular.
export const photoIds = async () =>
  new Set(await req(db.transaction('fotos').objectStore('fotos').getAllKeys()));

// Grava uma foto e devolve o id dela.
export async function putPhoto(buf, id = uid()) {
  if (!isJpeg(buf)) throw Error('Foto inválida.');
  await tx(['fotos'], 'readwrite', transacao => {
    transacao.objectStore('fotos').put(buf, id);
  });
  return id;
}

// Endereço temporário para mostrar a foto na tela. Fica guardado para não ser criado de novo.
export async function photoUrl(id) {
  if (!id) return '';
  if (urls.has(id)) return urls.get(id);
  const foto = await getPhoto(id);
  if (!foto) return '';
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([foto], { type: 'image/jpeg' })));
  return urls.get(id);
}

// Ao abrir o app, apaga do celular as fotos que nenhum perfume usa mais.
export async function cleanPhotos() {
  const emUso = new Set(
      all()
        .map(perfume => perfume.foto)
        .filter(Boolean),
    ),
    sobrando = [...(await photoIds())].filter(k => !emUso.has(k));
  for (const k of [...urls.keys()])
    if (!emUso.has(k)) {
      URL.revokeObjectURL(urls.get(k));
      urls.delete(k);
    }
  if (sobrando.length)
    await tx(['fotos'], 'readwrite', transacao => {
      sobrando.forEach(k => transacao.objectStore('fotos').delete(k));
    });
}

// Pede ao navegador para não apagar os dados quando faltar espaço.
export async function protect() {
  try {
    return !!((await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()));
  } catch {
    return false;
  }
}
