// Telas da Ajuda: lista de assuntos com busca, um assunto, Primeiros passos e o botão "?" de cada tela.
// Os textos ficam em guia.js.
import { el, norm, plural } from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as Clima from './clima.js';
import * as Aprender from './aprender.js';
import * as IA from './ia.js';
import { temas, sinais, DICAS } from './guia.js';
import { go, goTab, back, ask, arrow, path } from './ui.js';
import { btn as botao, revisao, CERTO } from './telas.js';

const SETA = 'M9 5l7 7-7 7',
  LUPA = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.500 16.500 21 21',
  MARCADOS = 5; // perfumes com "Quando usar" para o passo ficar feito
let busca = '', // o que está escrito em Buscar na ajuda
  temIA = false, // este celular tem a chave do Gemini
  fechado = true; // a pessoa fechou o cartão Primeiros passos
const abertas = new Set(); // partes abertas, para continuarem abertas ao voltar

// ---------- Peças ----------
// Alto das telas, com o botão Voltar.
const topo = (titulo, para) =>
  el(
    'div',
    { class: 'linha', style: 'justify-content:flex-start' },
    el(
      'button',
      { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back(para) },
      arrow('M15 5l-7 7 7 7'),
    ),
    el('h1', { class: 'menor', text: titulo }),
  );

// Janela de ajuda rápida de uma tela.
async function dicas(tela) {
  const [titulo, passos] = DICAS()[tela],
    editando = tela === 'novo'; // no formulário, sair perderia o que foi digitado
  const escolha = await ask({
    cls: 'folha',
    title: titulo,
    body: [
      el(
        'ol',
        { class: 'dicas' },
        passos.map(([oque, como]) =>
          el('li', {}, el('span', {}, el('b', { text: oque }), el('span', { text: como }))),
        ),
      ),
    ],
    buttons: [
      { label: 'Entendi', value: '' },
      ...(editando ? [] : [{ label: 'Ver toda a ajuda', value: 'tudo', kind: 'texto' }]),
    ],
  });
  if (escolha === 'tudo') go('ajuda');
}

// Botão "?" de uma tela.
export const duvida = tela =>
  el(
    'button',
    { type: 'button', class: 'redondo duvida', 'aria-label': 'Ajuda desta tela', onclick: () => dicas(tela) },
    el('b', { text: '?' }),
  );

// Primeira linha das telas do menu: a revisão e o botão "?".
export const alto = tela => el('div', { class: 'linha alto-tela' }, revisao(), duvida(tela));

// ---------- Primeiros passos ----------
// Lê o que só existe na configuração deste celular. Chame antes de passos() e de cartaoPassos().
export async function prepara() {
  temIA = await IA.hasKey();
  fechado = !!(await Dados.getConf('passosFechado'));
}

// Abre a ficha do primeiro perfume sem "Quando usar", já nessa parte da tela.
function marca() {
  const falta = Dados.list('colecao').find(perfume => !perfume.ocasioes.length);
  if (!falta) return goTab('colecao');
  go('ficha/' + falta.id);
  document.querySelector('.corpof .ocasioes')?.scrollIntoView({ block: 'center' });
}

// Os seis passos: [feito, título, explicação, texto do botão, ação].
function passos() {
  const colecao = Dados.list('colecao'),
    marcados = colecao.filter(perfume => perfume.ocasioes.length).length,
    usos = Aprender.entradas().length,
    { conf } = Clima.estado,
    comClima = !!conf && !conf.off;
  return [
    [temIA, 'Ligar a IA', 'Preenche nome, marca e notas', 'Ligar', () => go('conexoes')],
    [
      colecao.length > 0,
      'Cadastrar os perfumes',
      colecao.length ? plural(colecao.length, 'perfume', 'perfumes') + ' na coleção' : 'Comece por uma foto',
      'Adicionar',
      () => go('novo'),
    ],
    [
      comClima,
      'Ligar o clima',
      comClima ? Clima.comEstado(conf) : 'Melhora a sugestão',
      'Ligar',
      () => go('clima'),
    ],
    [
      !!Sync.state.conf && Sync.state.kind !== 'key',
      'Ligar o backup',
      'Protege e junta os 2 celulares',
      Sync.state.kind === 'key' ? 'Corrigir' : 'Ligar',
      () => go('guiado'),
    ],
    [
      marcados >= MARCADOS || (colecao.length > 0 && marcados === colecao.length),
      'Marcar Quando usar',
      marcados >= MARCADOS
        ? plural(marcados, 'perfume marcado', 'perfumes marcados')
        : `${marcados} de ${Math.min(MARCADOS, colecao.length || MARCADOS)} perfumes, na ficha`,
      'Marcar',
      marca,
    ],
    [
      usos >= Aprender.META,
      `Anotar ${Aprender.META} usos`,
      usos >= Aprender.META ? plural(usos, 'uso', 'usos') : `${usos} de ${Aprender.META}, com Usei hoje`,
      'Anotar',
      () => go('inicio'),
    ],
  ];
}

// Cartão com o andamento. fecha, se informado, mostra o botão Agora não.
function cartao(fecha) {
  const lista = passos(),
    feitos = lista.filter(passo => passo[0]).length;
  return el(
    'section',
    { class: 'comece' },
    el(
      'a',
      { href: '#passos' },
      el(
        'span',
        {},
        el('b', { text: 'Primeiros passos' }),
        el(
          'span',
          { class: 'progresso', 'aria-hidden': 'true' },
          el('i', { style: `width:${(feitos / lista.length) * 100}%` }),
        ),
        el('small', {
          text: feitos === lista.length ? 'Tudo pronto' : `${feitos} de ${lista.length} feitos`,
        }),
      ),
      arrow(SETA, 20),
    ),
    fecha && el('button', { type: 'button', class: 'link claro', text: 'Agora não', onclick: fecha }),
  );
}

// Cartão do Início enquanto a coleção está vazia. Some quando a pessoa fecha ou quando tudo está feito.
export const cartaoPassos = redesenha =>
  fechado || passos().every(passo => passo[0])
    ? null
    : cartao(() => {
        fechado = true;
        Dados.setConf('passosFechado', true).catch(() => {});
        redesenha();
      });

// Linha no fim do Início, quando já há perfumes. Some nos mesmos casos do cartão.
export function linhaPassos() {
  const lista = passos(),
    feitos = lista.filter(passo => passo[0]).length;
  if (fechado || feitos === lista.length) return null;
  return el(
    'a',
    { class: 'caixa linha-passos', href: '#passos' },
    el('b', { text: 'Primeiros passos' }),
    el('span', { class: 'suave', text: `${feitos} de ${lista.length}` }),
    arrow(SETA, 20),
  );
}

// Tela Primeiros passos.
export function primeirosPassos() {
  const lista = el('section', { class: 'caixa passos-guia' });
  const refresh = () =>
    lista.replaceChildren(
      ...passos().map(([feito, titulo, texto, acao, abre]) =>
        el(
          'div',
          { class: feito ? 'pronto' : '' },
          el('i', { role: 'img', 'aria-label': feito ? 'Feito' : 'Falta fazer' }, feito && arrow(CERTO, 18)),
          el('span', {}, el('b', { text: titulo }), el('span', { class: 'suave', text: texto })),
          !feito && botao('', '', acao, abre),
        ),
      ),
    );
  refresh();
  prepara()
    .then(refresh)
    .catch(() => {});
  return {
    node: [
      topo('Primeiros passos', 'ajuda'),
      el('p', { text: 'O app marca sozinho o que já está pronto neste celular.' }),
      lista,
      !fechado &&
        !passos().every(passo => passo[0]) &&
        el('button', {
          type: 'button',
          class: 'link',
          text: 'Não mostrar no Início',
          onclick: () => {
            fechado = true;
            Dados.setConf('passosFechado', true).catch(() => {});
            go('inicio', { replace: true });
          },
        }),
    ],
    refresh,
  };
}

// ---------- Assuntos ----------
// Tabela de pontos da sugestão.
const tabelaDePontos = () =>
  el(
    'div',
    { class: 'tabela-pontos' },
    sinais().map(([nome, explica, mais, menos]) =>
      el(
        'div',
        {},
        el('span', {}, el('b', { text: nome }), el('span', { class: 'suave', text: explica })),
        el('strong', { text: mais, 'aria-label': 'até ' + mais }),
        el('strong', { class: 'tira', text: menos, 'aria-label': 'até ' + menos }),
      ),
    ),
  );

// Uma parte do assunto. Fica fechada até a pessoa tocar no título.
function parte(tema, indice, aberta) {
  const dados = tema.partes[indice],
    chave = tema.id + '/' + indice,
    caixa = el(
      'details',
      { class: 'parte-guia' },
      el('summary', {}, el('h2', { text: dados.t }), arrow('M5 9l7 7 7-7', 20)),
      el(
        'div',
        {},
        dados.x?.map(texto => el('p', { text: texto })),
        dados.tabela && tabelaDePontos(),
        dados.p &&
          el(
            'ol',
            {},
            dados.p.map(texto => el('li', { text: texto })),
          ),
        dados.l &&
          el(
            'ul',
            {},
            dados.l.map(texto => el('li', { text: texto })),
          ),
        dados.fim && el('p', { class: 'suave', text: dados.fim }),
        dados.v && botao('neutro', '', dados.v[0], () => go(dados.v[1])),
      ),
    );
  if (aberta) abertas.add(chave);
  caixa.open = abertas.has(chave);
  caixa.addEventListener('toggle', () => (caixa.open ? abertas.add(chave) : abertas.delete(chave)));
  return caixa;
}

// Tela de um assunto. qual, se informado, é a parte achada pela busca: abre e rola até ela.
function assunto(tema, qual) {
  const partes = tema.partes.map((_, i) => parte(tema, i, qual === undefined ? i === 0 : i === Number(qual)));
  if (qual !== undefined)
    requestAnimationFrame(() => partes[qual]?.isConnected && partes[qual].scrollIntoView({ block: 'start' }));
  return { node: [topo(tema.titulo, 'ajuda'), ...partes] };
}

// Tudo o que está escrito em uma parte, para a busca.
const textoDe = (tema, dados) =>
  norm(
    [
      tema.titulo,
      dados.t,
      ...(dados.x || []),
      ...(dados.p || []),
      ...(dados.l || []),
      dados.fim,
      ...(dados.tabela ? sinais().flat() : []),
    ].join(' '),
  );

// Tela Ajuda. Com id, abre o assunto; com qual, a parte dele.
export function ajuda(id, qual) {
  const todos = temas(),
    tema = todos.find(item => item.id === id);
  if (tema) return assunto(tema, qual);

  // Linha que abre um assunto ou uma parte.
  const linha = (item, titulo, texto, rota) =>
    el(
      'a',
      { href: '#' + rota },
      el('i', {}, arrow(item.icone)),
      el('span', {}, el('b', { text: titulo }), el('span', { class: 'suave', text: texto })),
      arrow(SETA, 20),
    );
  const corpo = el('div', { class: 'corpo-guia', 'aria-live': 'polite' });

  // Mostra os assuntos ou, com algo escrito, as partes que têm todas as palavras.
  function refresh() {
    const palavras = norm(busca).split(' ').filter(Boolean);
    if (!palavras.length) {
      corpo.replaceChildren(
        cartao(),
        el(
          'nav',
          { class: 'caixa temas', 'aria-label': 'Assuntos' },
          todos.map(item => linha(item, item.titulo, item.resumo, 'ajuda/' + item.id)),
        ),
      );
      return;
    }
    const achados = todos.flatMap(item =>
      item.partes
        .map((dados, i) => ({ item, dados, i, texto: textoDe(item, dados) }))
        .filter(({ texto }) => palavras.every(palavra => texto.includes(palavra))),
    );
    // Primeiro as partes que têm a palavra no título.
    const noTitulo = ({ dados }) => palavras.some(palavra => norm(dados.t).includes(palavra));
    achados.sort((a, b) => noTitulo(b) - noTitulo(a));
    corpo.replaceChildren(
      achados.length
        ? el(
            'nav',
            { class: 'caixa temas', 'aria-label': 'Resultados' },
            achados.map(({ item, dados, i }) => linha(item, dados.t, item.titulo, `ajuda/${item.id}/${i}`)),
          )
        : el('p', { class: 'suave', text: 'Nada encontrado. Tente outra palavra, como clima ou backup.' }),
    );
  }
  const campo = el('input', {
    type: 'search',
    placeholder: 'Buscar na ajuda',
    'aria-label': 'Buscar na ajuda',
    enterkeyhint: 'search',
    autocomplete: 'off',
    value: busca,
    oninput: () => {
      busca = campo.value;
      refresh();
    },
  });
  refresh();
  prepara()
    .then(refresh)
    .catch(() => {});
  return {
    node: [topo('Ajuda', 'ajustes'), el('label', { class: 'busca' }, arrow(LUPA, 20), campo), corpo],
    refresh,
    // Ao sair da Ajuda, esquece a busca e as partes abertas.
    leave() {
      if (path().startsWith('ajuda')) return;
      busca = '';
      abertas.clear();
    },
  };
}
