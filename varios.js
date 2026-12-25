// Tela "Adicionar vários": escolher fotos, acompanhar a fila, conferir as dúvidas e salvar
import { el, plural, parseMoney, moneyInput } from './util.js';
import * as Dados from './dados.js';
import * as IA from './ia.js';
import * as Fila from './fila.js';
import { duvida } from './telaguia.js';
import { back, go, toast, ask, fail, frame, arrow } from './ui.js';
import { btn as botao, run as executar, field as campo } from './comum.js';
import { pergunta, jaTenho, completa } from './telas.js';

const FOTO = 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z';
const NOME = { colecao: 'na coleção', desejos: 'nos desejos' };
let lista = 'colecao'; // onde guardar as próximas fotos
const enderecos = new Map(); // id do item -> endereço temporário da foto

// Endereço da foto de um item, para mostrar na tela.
function fotoDe(item) {
  if (!enderecos.has(item.id))
    enderecos.set(item.id, URL.createObjectURL(new Blob([item.foto], { type: 'image/jpeg' })));
  return enderecos.get(item.id);
}

// Tira o item da fila e libera a foto da memória.
async function encerra(item) {
  await Fila.tira(item.id);
  URL.revokeObjectURL(enderecos.get(item.id));
  enderecos.delete(item.id);
}

// Botões "Já tenho" e "Quero comprar". muda recebe 'colecao' ou 'desejos'.
const dupla = (atual, muda) =>
  el(
    'div',
    { class: 'dupla', role: 'group', 'aria-label': 'Onde guardar' },
    ['colecao', 'desejos'].map(valor =>
      el('button', {
        type: 'button',
        'aria-pressed': String(valor === atual),
        text: valor === 'colecao' ? 'Já tenho' : 'Quero comprar',
        onclick: () => muda(valor),
      }),
    ),
  );

// Perfume novo com os dados do item.
const novoPerfume = (item, foto) => ({
  lista: Fila.listaDe(item),
  nome: item.dados.nome,
  marca: item.dados.marca || '',
  ml: item.dados.ml || null,
  preco: item.dados.preco ?? null,
  prioridade: item.dados.prioridade || 'média',
  familia: item.dados.familia || '',
  notas: {
    topo: item.dados.topo || [],
    coracao: item.dados.coracao || [],
    fundo: item.dados.fundo || [],
  },
  distintos: [],
  foto,
});

// Salva um item na lista dele. Se já houver um igual, pergunta o que fazer. Devolve true se salvou.
async function salva(item) {
  const { repetido: igual, tenho } = Fila.situacao(item);
  let escolha = '';
  if (tenho) {
    const resposta = await jaTenho(tenho);
    if (!resposta) return false;
    if (resposta === 'engano') {
      await encerra(item);
      return false;
    }
  }
  if (igual) {
    escolha = await pergunta({
      a: igual,
      b: { ...novoPerfume(item, ''), id: item.id, unidades: 1 },
      urlB: fotoDe(item),
      onde: Fila.listaDe(item),
    });
    if (!escolha) return false;
    if (escolha === 'engano') {
      await encerra(item);
      return false;
    }
  }
  const novo = novoPerfume(item, await Dados.putPhoto(item.foto)),
    alvo = igual && Dados.get(igual.id);
  if (escolha === 'juntar' && alvo) await Dados.mudar([Dados.juntar(alvo, { ...novo, unidades: 1 })]);
  else {
    if (escolha === 'separar') novo.distintos = [igual.id];
    const salvo = await Dados.save(novo);
    if (!Dados.temNotas(salvo)) completa(salvo.id, false);
  }
  await encerra(item);
  return true;
}

// Os outros itens com dúvida, na ordem da fila: primeiro os que vêm depois deste, depois os de antes.
function duvidas(item) {
  const i = Fila.itens.indexOf(item);
  return [...Fila.itens.slice(i + 1), ...Fila.itens.slice(0, Math.max(0, i))].filter(
    outro => Fila.situacao(outro).estado === 'conferir',
  );
}

// Janela para conferir um item.
async function confere(item) {
  const inicial = item.dados,
    dados = inicial || {},
    faltam = duvidas(item).length,
    nome = el('input', {
      value: dados.nome || '',
      maxlength: 120,
      autocomplete: 'off',
      autocapitalize: 'words',
    }),
    marca = el('input', {
      value: dados.marca || '',
      maxlength: 80,
      autocomplete: 'off',
      autocapitalize: 'words',
    }),
    ml = el('input', {
      value: dados.ml ? String(dados.ml).replace('.', ',') : '',
      inputmode: 'decimal',
      autocomplete: 'off',
    }),
    preco = el('input', {
      value: dados.preco ? moneyInput(dados.preco) : '',
      inputmode: 'decimal',
      autocomplete: 'off',
      placeholder: '0,00',
    }),
    prioridade = el(
      'select',
      {},
      Dados.PRIORIDADES.map(nivel =>
        el('option', { value: nivel, text: nivel[0].toUpperCase() + nivel.slice(1) }),
      ),
    ),
    campoPreco = campo('Valor (R$)', preco),
    campoPrioridade = campo('Prioridade', prioridade),
    onde = el('div', { style: 'display:contents' }),
    { texto } = Fila.situacao(item);
  const notas = [...(dados.topo || []), ...(dados.coracao || []), ...(dados.fundo || [])];
  prioridade.value = dados.prioridade || 'média';
  let destino = Fila.listaDe(item);
  const janela = ask({
    cls: 'folha duas',
    title: 'Conferir',
    body: [
      onde,
      el(
        'div',
        { class: 'conferir' },
        frame({ id: item.id, nome: dados.nome, familia: dados.familia }, 120, 'alto', fotoDe(item)),
        el(
          'div',
          {},
          texto && el('b', { class: 'falta', text: texto[0].toUpperCase() + texto.slice(1) + '.' }),
          faltam > 0 &&
            el('p', {
              class: 'suave pequeno',
              text: faltam === 1 ? 'Depois deste, falta 1.' : `Depois deste, faltam ${faltam}.`,
            }),
        ),
      ),
      el('div', { class: 'par nm' }, campo('Nome', nome), campo('Marca', marca)),
      el('div', { class: 'par' }, campo('Volume (ml)', ml), campoPreco),
      campoPrioridade,
      el('p', {
        class: 'suave pequeno',
        text: notas.length
          ? 'Notas: ' + notas.join(', ') + '.'
          : 'Ao salvar, a IA procura as notas pelo nome e pela marca.',
      }),
    ],
    buttons: [
      ...(faltam ? [{ label: 'Salvar e próximo', value: 'proximo' }] : []),
      { label: 'Salvar na coleção', value: 'ok', kind: faltam ? 'neutro' : '' },
      { label: 'Ler de novo com a IA', value: 'repete', kind: 'neutro' },
      { label: 'Tirar da fila', value: 'tira', kind: 'perigo' },
      { label: 'Fechar', value: '', kind: 'texto' },
    ],
  });
  const salvar = onde.closest('dialog').querySelector('[value=ok]');
  // Escolhe a lista só deste perfume e mostra os campos que servem para ela.
  const troca = valor => {
    destino = valor;
    onde.replaceChildren(dupla(valor, troca));
    campoPrioridade.hidden = valor !== 'desejos';
    campoPreco.firstChild.textContent = valor === 'desejos' ? 'Preço (R$)' : 'Valor (R$)';
    salvar.textContent = 'Salvar ' + NOME[valor];
  };
  troca(destino);
  const resposta = await janela;
  if (resposta === 'repete') return Fila.repete(item.id);
  if (resposta === 'tira') return encerra(item);
  if (resposta !== 'ok' && resposta !== 'proximo') return;
  const volume = parseMoney(ml.value),
    valor = parseMoney(preco.value),
    escrito = { nome: nome.value.trim(), marca: marca.value.trim() };
  // A IA leu a foto com a janela aberta e a pessoa não escreveu o nome: mostra o que foi lido antes de salvar.
  if (item.dados !== inicial && item.dados?.nome && !escrito.nome) {
    toast('A IA acabou de ler esta foto. Confira.');
    return confere(item);
  }
  const lido = item.dados || {},
    mudouNome = escrito.nome !== (lido.nome || '') || escrito.marca !== (lido.marca || '');
  // Guarda o que foi digitado, mesmo que falte algo para salvar.
  await Fila.corrige(item.id, {
    ...escrito,
    ml: Number.isNaN(volume) ? dados.ml || null : volume || null,
    preco: Number.isNaN(valor) ? null : valor,
    prioridade: prioridade.value,
    conferido: true,
    // Notas e família eram do nome antigo: serão procuradas de novo.
    ...(mudouNome && lido.nome ? { topo: [], coracao: [], fundo: [], familia: '', temNotas: false } : {}),
  });
  await Fila.destina([[item.id, destino]]);
  if (!escrito.nome) return toast('Escreva o nome para salvar.');
  if (Number.isNaN(volume) || Number.isNaN(valor)) return toast('Use só números no volume e no valor.');
  const seguintes = resposta === 'proximo' ? duvidas(item).map(outro => outro.id) : [];
  if (!(await salva(item))) return;
  toast(`Salvo ${NOME[destino]}.`);
  // Salvar um pode resolver ou criar dúvida em outro: escolhe o próximo com a situação de agora.
  const proximo = seguintes
    .map(id => Fila.itens.find(outro => outro.id === id))
    .find(outro => outro && Fila.situacao(outro).estado === 'conferir');
  if (proximo) return confere(proximo);
}

// Salva de uma vez os que não têm dúvida.
async function salvaProntos() {
  const prontos = Fila.itens.filter(item => Fila.situacao(item).estado === 'pronto');
  const salvos = { colecao: 0, desejos: 0 };
  for (const item of prontos) {
    // Confere de novo: dois iguais na fila, o segundo deixa de estar pronto quando o primeiro é salvo.
    if (Fila.situacao(item).estado !== 'pronto') continue;
    const destino = Fila.listaDe(item);
    if (await salva(item)) salvos[destino]++;
  }
  const partes = ['colecao', 'desejos'].filter(l => salvos[l]);
  toast(
    partes
      .map((l, i) => (i ? salvos[l] : plural(salvos[l], 'perfume salvo', 'perfumes salvos')) + ' ' + NOME[l])
      .join(' e ') + '.',
  );
  if (!Fila.itens.length) back(lista);
}

// Muda a lista das próximas fotos e das que já estão na fila.
async function mudaLista(valor) {
  lista = valor;
  const antes = Fila.itens.map(item => [item.id, Fila.listaDe(item)]).filter(([, era]) => era !== valor);
  await Fila.destina(antes.map(([id]) => [id, valor]));
  if (antes.length)
    toast(`${plural(antes.length, 'foto', 'fotos')} para salvar ${NOME[valor]}.`, 'Desfazer', () =>
      Fila.destina(antes),
    );
}

// Tela Adicionar vários. destino é 'desejos' quando foi aberta para a lista de desejos.
export function varios(destino) {
  // Sem destino, segue as fotos que já estão na fila.
  lista =
    destino === 'desejos' ||
    (Fila.itens.length > 0 && Fila.itens.every(item => Fila.listaDe(item) === 'desejos'))
      ? 'desejos'
      : 'colecao';
  const root = el('div', { style: 'display:contents' });
  let temChave = true,
    vivo = true,
    acordado = null, // trava que mantém a tela acesa
    pedindo = false;
  const galeria = el('input', {
    type: 'file',
    accept: 'image/*',
    multiple: true,
    class: 'arq',
    tabindex: -1,
    'aria-hidden': 'true',
    onchange: async evento => {
      const arquivos = [...evento.target.files];
      evento.target.value = '';
      if (!arquivos.length) return;
      const vagas = Fila.LIMITE - Fila.itens.length;
      if (arquivos.length > vagas)
        toast(`Cabem ${Fila.LIMITE} fotos por vez. Fiquei com as ${vagas} primeiras.`);
      try {
        const ruins = await Fila.adiciona(arquivos, lista);
        if (ruins) toast(plural(ruins, 'foto não pôde ser aberta.', 'fotos não puderam ser abertas.'));
      } catch (erro) {
        fail(erro);
      }
    },
  });

  // Mantém a tela acesa enquanto a fila roda, se o celular permitir.
  async function acende() {
    if (!navigator.wakeLock || pedindo) return;
    const precisa = () => vivo && Fila.rodando && document.visibilityState === 'visible';
    if (!precisa()) {
      const trava = acordado;
      acordado = null;
      return trava?.release().catch(() => {});
    }
    if (acordado) return;
    pedindo = true;
    const trava = await navigator.wakeLock.request('screen').catch(() => null);
    pedindo = false;
    if (!trava) return;
    acordado = trava;
    trava.addEventListener('release', () => {
      if (acordado === trava) acordado = null;
    });
    // A fila pode ter terminado enquanto o celular respondia.
    if (!precisa()) acende();
  }

  // Cartão com o andamento da fila.
  function andamento() {
    const total = Fila.itens.length,
      lidos = Fila.itens.filter(item => item.estado === 'lido').length,
      parada = Fila.pausa || (!temChave ? 'Falta ligar a IA.' : '');
    return el(
      'section',
      { class: 'andamento', role: 'status' },
      el('h2', {
        text:
          lidos === total
            ? plural(total, 'foto lida', 'fotos lidas')
            : parada
              ? `${lidos} de ${total} lidas`
              : `Identificando ${Math.min(lidos + 1, total)} de ${total}`,
      }),
      el(
        'span',
        { class: 'progresso', 'aria-hidden': 'true' },
        el('i', { style: `width:${(lidos / total) * 100}%` }),
      ),
      el('p', {
        text:
          lidos === total
            ? 'Confira os que têm dúvida e salve.'
            : parada || 'Pode usar o resto do app. O que já foi lido fica guardado neste celular.',
      }),
      lidos < total &&
        parada &&
        (temChave
          ? botao('ambar', '', 'Continuar', () => Fila.continua())
          : botao('ambar', '', 'Ligar a IA', () => go('conexoes'))),
    );
  }

  // Uma foto da fila. misto: há fotos para as duas listas, e a linha diz para qual vai.
  function linha(item, misto) {
    const { estado, texto } = Fila.situacao(item),
      dados = item.dados || {},
      rotulo = { pronto: 'Pronto', conferir: 'Conferir', lendo: 'Lendo', espera: 'Na fila' }[estado];
    return el(
      'button',
      { type: 'button', class: 'opcao', onclick: () => confere(item).catch(fail) },
      frame({ id: item.id, familia: dados.familia }, 44, '', fotoDe(item)),
      el(
        'span',
        {},
        el('b', { text: dados.nome || (item.estado === 'lido' ? 'Não reconhecido' : 'Nova foto') }),
        el('span', {
          class: 'suave',
          text: [
            dados.marca,
            dados.ml && String(dados.ml).replace('.', ',') + ' ml',
            misto && 'vai para ' + (Fila.listaDe(item) === 'desejos' ? 'desejos' : 'a coleção'),
            texto,
          ]
            .filter(Boolean)
            .join(', '),
        }),
      ),
      el('small', { class: estado, text: rotulo }),
    );
  }

  // Redesenha a tela.
  function refresh() {
    const { itens } = Fila,
      prontos = itens.filter(item => Fila.situacao(item).estado === 'pronto').length;
    const escolher = classe =>
      botao(classe, FOTO, itens.length ? 'Escolher mais fotos' : 'Escolher fotos', () => galeria.click(), {
        disabled: itens.length >= Fila.LIMITE,
      });
    const misto = itens.some(item => Fila.listaDe(item) !== lista);
    root.replaceChildren(
      dupla(lista, valor => mudaLista(valor).catch(fail)),
      ...(itens.length
        ? [
            andamento(),
            el(
              'div',
              { class: 'opcoes' },
              itens.map(item => linha(item, misto)),
            ),
            el(
              'div',
              { class: 'fixo bloco' },
              prontos > 0 &&
                botao(
                  '',
                  '',
                  prontos === 1 ? 'Salvar o que está pronto' : `Salvar os ${prontos} prontos`,
                  executar(salvaProntos),
                ),
              escolher(prontos ? 'neutro' : ''),
            ),
          ]
        : [
            el(
              'section',
              { class: 'caixa' },
              el('h2', { text: 'Um perfume por foto' }),
              el('p', {
                class: 'texto',
                text: `Escolha até ${Fila.LIMITE} fotos da galeria. A IA lê uma de cada vez, e você confere só as dúvidas.`,
              }),
              el('p', {
                class: 'suave pequeno',
                text: 'O plano gratuito do Gemini tem limite por minuto e por dia. Se acabar, a fila espera e continua depois.',
              }),
            ),
            escolher(''),
          ]),
    );
    acende();
  }
  // O celular solta a trava quando a pessoa sai do app: pede de novo na volta.
  document.addEventListener('visibilitychange', acende);
  IA.hasKey().then(tem => {
    temChave = tem;
    if (!vivo) return;
    if (tem && Fila.itens.some(item => item.estado === 'espera') && !Fila.rodando) Fila.continua();
    refresh();
  });
  refresh();
  return {
    node: [
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back(lista) },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'Adicionar vários' }),
        duvida('varios'),
      ),
      galeria,
      root,
    ],
    refresh,
    leave() {
      vivo = false;
      document.removeEventListener('visibilitychange', acende);
      acende();
    },
  };
}
