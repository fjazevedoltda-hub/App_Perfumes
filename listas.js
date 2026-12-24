// Telas Coleção e Desejos, pensadas para listas grandes
import { el, norm, money, plural, semPressa } from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as Clima from './clima.js';
import {
  filtra,
  quantosFiltros,
  limpaFiltros,
  defineFiltros,
  saoFiltros,
  nomesDosFiltros,
  escolheFiltros,
} from './filtros.js';
import { alto } from './telaguia.js';
import { ask, frame, arrow, fail, indice } from './ui.js';
import {
  sub as resumo,
  run as executar,
  pref,
  porNome,
  somaPrecos,
  avisoRepetidos,
  comprei,
  CERTO,
} from './telas.js';

const LUPA = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.500 16.500 21 21',
  FUNIL = 'M4 6h16M7 12h10M10 18h4',
  ORDENAR = 'M8 5v14M5 16l3 3 3-3M16 19V5M13 8l3-3 3 3',
  PEN = 'M4 20l1-4L16 5l3 3L8 19z',
  DESCE = 'M6 9l6 6 6-6';

// Ordens possíveis: [nome, comparação].
const ORDENS = {
  prioridade: [
    'Prioridade',
    (a, b) =>
      Dados.PRIORIDADES.indexOf(a.prioridade) - Dados.PRIORIDADES.indexOf(b.prioridade) || porNome(a, b),
  ],
  nome: ['Nome', porNome],
  marca: [
    'Marca',
    (a, b) =>
      !a.marca - !b.marca ||
      a.marca.localeCompare(b.marca, 'pt-BR', { sensitivity: 'base' }) ||
      porNome(a, b),
  ],
  valor: ['Maior valor', (a, b) => (b.preco ?? -1) - (a.preco ?? -1) || porNome(a, b)],
  usados: ['Mais usados', (a, b) => Dados.diasDeUso(b).length - Dados.diasDeUso(a).length || porNome(a, b)],
  recentes: ['Mais recentes', (a, b) => b.criado - a.criado],
};
const DA_TELA = {
  colecao: ['nome', 'marca', 'valor', 'usados', 'recentes'],
  desejos: ['prioridade', 'nome', 'marca', 'valor', 'recentes'],
};
const buscas = { colecao: '', desejos: '' }; // texto da busca de cada tela, enquanto o app está aberto

// Ordem escolhida na tela. Fica guardada neste celular.
const ordemDa = tela => {
  const guardada = pref('ordem-' + tela);
  return DA_TELA[tela].includes(guardada) ? guardada : DA_TELA[tela][0];
};

// Primeira letra, para o alfabeto lateral. Números e símbolos ficam em "#".
export const letraDe = texto => (/^[a-z]/.test(norm(texto)) ? norm(texto)[0].toUpperCase() : '#');

// Janela "Ordenar por" (e, na Coleção, "Ver como"). Devolve true se algo mudou.
async function escolheOrdem(tela) {
  const atual = ordemDa(tela),
    emLista = pref('ver-' + tela) === 'lista';
  const linha = (valor, texto, marcado) =>
    el(
      'button',
      { type: 'submit', value: valor, role: 'radio', 'aria-checked': String(marcado) },
      el('b', { text: texto }),
      marcado && arrow(CERTO, 22),
    );
  const resposta = await ask({
    cls: 'folha',
    title: 'Ordenar por',
    body: [
      el(
        'div',
        { class: 'escolhas', role: 'radiogroup', 'aria-label': 'Ordenar por' },
        DA_TELA[tela].map(ordem => linha('ordem:' + ordem, ORDENS[ordem][0], ordem === atual)),
      ),
      ...(tela === 'colecao'
        ? [
            el('h3', { text: 'Ver como' }),
            el(
              'div',
              { class: 'escolhas', role: 'radiogroup', 'aria-label': 'Ver como' },
              linha('ver:fotos', 'Fotos', !emLista),
              linha('ver:lista', 'Lista, com valores', emLista),
            ),
          ]
        : []),
    ],
    buttons: [{ label: 'Fechar', value: '', kind: 'neutro' }],
  });
  if (!resposta) return false;
  const [tipo, valor] = resposta.split(':');
  pref(tipo + '-' + tela, valor);
  return true;
}

// Título, busca fixa no alto, filtros e ordem. aoMudar redesenha a tela; com true, só a busca mudou.
// Devolve {partes, atualiza}: atualiza recebe todos os perfumes da tela e os que estão visíveis.
function cabecalho(tela, titulo, aoMudar) {
  const quantidade = el('b'),
    valor = el('span', { class: 'suave' }),
    detalhe = el('p', { class: 'suave pequeno extra-lista' }),
    selo = el('i', { class: 'selo' }),
    ativos = el('div', { class: 'linha ativos' });
  const procura = semPressa(() => aoMudar(true));
  const busca = el('input', {
    type: 'search',
    'aria-label': 'Buscar perfume',
    placeholder: 'Nome, marca ou nota',
    enterkeyhint: 'search',
    autocomplete: 'off',
    value: buscas[tela],
    oninput: () => {
      buscas[tela] = busca.value;
      procura();
    },
  });

  // Abre uma janela e, se algo mudou, redesenha a partir do começo da lista.
  const abre = janela => () =>
    janela()
      .then(mudou => {
        if (!mudou) return;
        aoMudar();
        scrollTo(0, 0);
      })
      .catch(fail);
  const barra = el(
    'div',
    { class: 'barra-lista' },
    el('label', { class: 'busca' }, arrow(LUPA, 20), busca),
    el(
      'button',
      {
        type: 'button',
        'aria-label': 'Filtros',
        onclick: abre(() => escolheFiltros(Dados.list(tela), tela)),
      },
      arrow(FUNIL),
      selo,
    ),
    el(
      'button',
      { type: 'button', 'aria-label': 'Ordenar', onclick: abre(() => escolheOrdem(tela)) },
      arrow(ORDENAR),
    ),
  );
  const topo = el(
    'div',
    { class: 'linha topo-lista' },
    el('h1', { class: 'medio', text: titulo }),
    el('div', {}, quantidade, valor),
  );

  // Atualiza totais, detalhe e filtros ligados.
  function atualiza(todos, visiveis) {
    const semValor = visiveis.filter(perfume => perfume.preco === null).length,
      unidades = visiveis.reduce((soma, perfume) => soma + perfume.unidades, 0),
      filtros = quantosFiltros(tela);
    topo.lastChild.hidden = barra.hidden = !todos.length;
    quantidade.textContent =
      visiveis.length < todos.length
        ? `${visiveis.length} de ${todos.length}`
        : plural(todos.length, 'perfume', 'perfumes');
    valor.textContent = money(somaPrecos(visiveis));
    detalhe.textContent = [
      unidades > visiveis.length ? unidades + ' unidades' : '',
      semValor ? semValor + ' sem valor' : '',
    ]
      .filter(Boolean)
      .join(', ');
    detalhe.hidden = !detalhe.textContent;
    selo.hidden = !filtros;
    selo.textContent = filtros;
    ativos.hidden = !filtros;
    ativos.replaceChildren(
      el('span', { class: 'suave', text: nomesDosFiltros(todos, tela) }),
      el('button', {
        type: 'button',
        class: 'link',
        text: 'Limpar',
        'aria-label': 'Limpar filtros',
        onclick: () => {
          limpaFiltros(tela);
          aoMudar();
        },
      }),
    );
  }

  // Tira a busca e os filtros.
  const zera = () => {
    buscas[tela] = busca.value = '';
    limpaFiltros(tela);
    aoMudar();
  };
  return { partes: [topo, detalhe, barra, ativos], barra, atualiza, zera };
}

// Perfumes da tela que passam pela busca e pelos filtros, já na ordem escolhida.
function visiveisDa(tela) {
  const palavras = norm(buscas[tela]).split(/\s+/).filter(Boolean);
  return filtra(Dados.list(tela), tela)
    .filter(perfume => Dados.combina(perfume, palavras))
    .sort(ORDENS[ordemDa(tela)][1]);
}

// Caminho de Anterior e Próximo na ficha: os perfumes visíveis na lista ou, se este não estiver entre eles, a lista toda.
export function percursoDa(tela, id) {
  const visiveis = visiveisDa(tela).map(perfume => perfume.id);
  if (visiveis.includes(id)) {
    const rotulo = [
      nomesDosFiltros(Dados.list(tela), tela),
      buscas[tela].trim() && `"${buscas[tela].trim()}"`,
    ];
    return { ids: visiveis, rotulo: rotulo.filter(Boolean).join(', ') };
  }
  return {
    ids: Dados.list(tela)
      .sort(porNome)
      .map(perfume => perfume.id),
    rotulo: '',
  };
}

// Mensagem de lista vazia por causa da busca ou dos filtros.
const nadaAchado = zera =>
  el(
    'div',
    { class: 'vazio' },
    el('p', { text: 'Nenhum perfume encontrado com esta busca e estes filtros.' }),
    el('button', { class: 'link', type: 'button', text: 'Limpar busca e filtros', onclick: zera }),
  );

// Uma linha compacta: foto, nome, marca e valor. acao é o botão à direita.
const linhaDe = (perfume, acao) =>
  el(
    'div',
    { class: 'reg' },
    el(
      'a',
      { href: '#ficha/' + perfume.id },
      frame(perfume, 38),
      el(
        'span',
        { class: 'nome' },
        el('strong', { text: perfume.nome }),
        el('span', { class: 'suave', text: resumo(perfume) }),
      ),
      el('b', { text: perfume.preco === null ? '' : money(perfume.preco) }),
    ),
    acao,
  );

// ---------- Coleção ----------
export function colecao() {
  const atalhos = el('div', { class: 'chips', role: 'group', 'aria-label': 'Atalhos' }),
    aviso = el('div', { style: 'display:contents' }),
    corpo = el('div', { style: 'display:contents' }),
    topo = cabecalho('colecao', 'Minha coleção', soBusca => refresh(soBusca === true));

  // Atalhos: cada um liga um filtro só. Os que não têm perfume não aparecem.
  function desenhaAtalhos(todos) {
    const faixa = Clima.em(Date.now())?.faixa,
      opcoes = [
        ['Todos', {}],
        ['Favoritos', { nota: ['4'] }],
        ['Nunca usei', { uso: ['nunca'] }],
        ['Parados', { uso: ['parado'] }],
        ...(faixa ? [[faixa, { quando: [faixa] }]] : []),
      ];
    const nodes = opcoes.map(([texto, valores]) => {
      const total = texto === 'Todos' ? 0 : contagem(todos, valores),
        ligado = saoFiltros('colecao', valores);
      if (texto !== 'Todos' && !total && !ligado) return null;
      return el('button', {
        type: 'button',
        'aria-pressed': String(ligado),
        text: texto + (total ? ' ' + total : ''),
        onclick: () => {
          defineFiltros('colecao', valores);
          const rolagem = atalhos.scrollLeft;
          refresh();
          atalhos.scrollLeft = rolagem;
        },
      });
    });
    atalhos.replaceChildren(
      ...nodes.filter(Boolean),
      el('a', { class: 'atalho', href: '#organizar', text: 'Organizar' }),
    );
    atalhos.hidden = !todos.length;
  }

  // Quantos perfumes passam por estes filtros.
  const contagem = (todos, valores) =>
    filtra(todos, 'colecao', {
      marca: new Set(),
      familia: new Set(),
      quando: new Set(valores.quando),
      uso: new Set(valores.uso),
      nota: new Set(valores.nota),
    }).length;

  // Uma foto com nome e marca.
  const cartao = perfume =>
    el(
      'a',
      { class: 'cartao', href: '#ficha/' + perfume.id },
      frame(perfume, 82),
      el('strong', { text: perfume.nome }),
      el('span', { class: 'suave', text: perfume.marca }),
    );

  // Fotos em grade ou linhas com valor, conforme a escolha em Ordenar.
  const bloco = (perfumes, emLista) =>
    emLista
      ? el(
          'div',
          { class: 'tabela' },
          perfumes.map(perfume =>
            linhaDe(
              perfume,
              el(
                'a',
                { class: 'lapis', href: '#editar/' + perfume.id, 'aria-label': 'Editar ' + perfume.nome },
                arrow(PEN, 20),
              ),
            ),
          ),
        )
      : el('div', { class: 'grade' }, perfumes.map(cartao));

  // Separa em grupos por letra (ordem por nome) ou por marca. Nas outras ordens, um grupo só.
  function emGrupos(perfumes, ordem) {
    const chave = {
        nome: perfume => letraDe(perfume.nome),
        marca: perfume => perfume.marca || 'Sem marca',
      }[ordem],
      grupos = new Map();
    if (!chave || perfumes.length < 13) return [['', perfumes]];
    for (const perfume of perfumes) {
      // "Dior" e "DIOR" ficam no mesmo grupo.
      const nome = [...grupos.keys()].find(nome => norm(nome) === norm(chave(perfume))) ?? chave(perfume);
      grupos.set(nome, [...(grupos.get(nome) || []), perfume]);
    }
    return [...grupos];
  }

  // Redesenha tudo com os dados atuais.
  function refresh(soBusca = false) {
    const todos = Dados.list('colecao'),
      visiveis = visiveisDa('colecao'),
      emLista = pref('ver-colecao') === 'lista';
    topo.atualiza(todos, visiveis);
    // Os atalhos e o aviso de repetidos não dependem da busca.
    if (!soBusca) {
      desenhaAtalhos(todos);
      aviso.replaceChildren(...[avisoRepetidos('colecao')].filter(Boolean));
    }
    if (!todos.length) {
      corpo.replaceChildren(
        el(
          'div',
          { class: 'vazio' },
          frame({ familia: 'Âmbar', id: 'b' }, 96),
          el('h2', { text: 'Sua coleção começa aqui' }),
          el('p', { text: 'Tire a foto de um frasco e o app preenche os dados.' }),
          el('a', { class: 'btn', href: '#novo', text: 'Adicionar perfume' }),
          !Sync.state.conf &&
            el('a', {
              class: 'link',
              href: '#guiado',
              style: 'display:flex;align-items:center',
              text: 'Já uso em outro celular',
            }),
        ),
      );
      return;
    }
    if (!visiveis.length) {
      corpo.replaceChildren(nadaAchado(topo.zera));
      return;
    }
    const grupos = emGrupos(visiveis, ordemDa('colecao')),
      secoes = grupos.map(([nome, perfumes]) =>
        el(
          'section',
          { class: 'grupo' },
          nome && el('h2', {}, nome, el('span', { class: 'suave', text: String(perfumes.length) })),
          bloco(perfumes, emLista),
        ),
      ),
      letras = [...new Set(grupos.map(grupo => letraDe(grupo[0])))];
    // Tocar em uma letra leva ao primeiro grupo dela, logo abaixo da busca.
    const vai = letra => {
      const secao = secoes[grupos.findIndex(grupo => letraDe(grupo[0]) === letra)];
      // A barra de busca para no alto ou, com a faixa de versão nova, logo abaixo dela.
      const parada = parseFloat(getComputedStyle(topo.barra).top) || 0;
      scrollTo(0, secao.getBoundingClientRect().top + scrollY - parada - topo.barra.offsetHeight - 6);
    };
    corpo.replaceChildren(
      grupos.length > 4
        ? el(
            'div',
            { class: 'com-indice' },
            el('div', { class: 'grupos' }, secoes),
            el('div', {}, indice(letras, vai)),
          )
        : el('div', { class: 'grupos' }, secoes),
    );
  }
  refresh();
  return { node: [alto('colecao'), ...topo.partes, atalhos, aviso, corpo], refresh };
}

// ---------- Desejos ----------
const NOMES = { alta: 'Prioridade alta', média: 'Prioridade média', baixa: 'Prioridade baixa' };
const abertos = {}; // grupos que a pessoa abriu ou fechou, enquanto o app está aberto

export function desejos() {
  const aviso = el('div', { style: 'display:contents' }),
    corpo = el('div', { style: 'display:contents' }),
    topo = cabecalho('desejos', 'Quero comprar', soBusca => refresh(soBusca === true));

  // Linhas com o botão "Comprei".
  const tabela = perfumes =>
    el(
      'div',
      { class: 'tabela' },
      perfumes.map(perfume =>
        linhaDe(
          perfume,
          el(
            'button',
            {
              type: 'button',
              class: 'feito',
              'aria-label': 'Comprei ' + perfume.nome,
              onclick: executar(() => comprei(perfume)),
            },
            arrow(CERTO),
          ),
        ),
      ),
    );

  // Redesenha tudo com os dados atuais.
  function refresh(soBusca = false) {
    const todos = Dados.list('desejos'),
      visiveis = visiveisDa('desejos'),
      procurando = visiveis.length < todos.length;
    topo.atualiza(todos, visiveis);
    if (!soBusca) aviso.replaceChildren(...[avisoRepetidos('desejos')].filter(Boolean));
    if (!todos.length) {
      corpo.replaceChildren(
        el(
          'div',
          { class: 'vazio' },
          el('h2', { text: 'Nenhum desejo ainda' }),
          el('p', { text: 'Guarde aqui os perfumes que quer comprar, com preço e prioridade.' }),
          el('a', { class: 'btn', href: '#novo/desejos', text: 'Adicionar desejo' }),
        ),
      );
      return;
    }
    if (!visiveis.length) {
      corpo.replaceChildren(nadaAchado(topo.zera));
      return;
    }
    const legenda = el('p', { class: 'legenda' }, arrow(CERTO, 18), 'Comprei: passa para a coleção');
    if (ordemDa('desejos') !== 'prioridade') {
      corpo.replaceChildren(tabela(visiveis), legenda);
      return;
    }
    const existentes = Dados.PRIORIDADES.filter(prioridade =>
      visiveis.some(perfume => perfume.prioridade === prioridade),
    );
    corpo.replaceChildren(
      ...existentes.map((prioridade, i) => {
        const perfumes = visiveis.filter(perfume => perfume.prioridade === prioridade),
          // Lista curta ou busca: tudo aberto. Lista longa: só o primeiro grupo, até a pessoa mudar.
          aberto = procurando || (abertos[prioridade] ?? (todos.length <= 20 || i === 0));
        return el(
          'section',
          { class: 'grupo' },
          el(
            'button',
            {
              type: 'button',
              class: 'abre-grupo',
              'aria-expanded': String(aberto),
              onclick: () => {
                abertos[prioridade] = !aberto;
                refresh();
              },
            },
            el(
              'span',
              {},
              el('b', { text: NOMES[prioridade] }),
              el('span', { class: 'suave', text: plural(perfumes.length, 'perfume', 'perfumes') }),
            ),
            el('strong', { text: money(somaPrecos(perfumes)) }),
            arrow(DESCE, 20),
          ),
          aberto && tabela(perfumes),
        );
      }),
      legenda,
    );
  }
  refresh();
  return { node: [alto('desejos'), ...topo.partes, aviso, corpo], refresh };
}
