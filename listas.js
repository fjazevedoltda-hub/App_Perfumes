// Telas Coleção e Desejos, pensadas para listas grandes
import { el, norm, money, plural, semPressa, agrega } from './util.js';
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
import { duvida } from './telaguia.js';
import { mudaValor, semValores, olho } from './valor.js';
import { arrasta, emFileira } from './gesto.js';
import { frame, arrow, fail, indice, toast, confirmBox, go } from './ui.js';
import { sub as resumo, run as executar, pref, porNome, somaPrecos, CERTO, semDado } from './comum.js';
import { avisoRepetidos, comprei, guarda } from './telas.js';

const LUPA = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.500 16.500 21 21',
  FUNIL = 'M4 6h16M7 12h10M10 18h4',
  GRADE = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  LINHAS = 'M4 6h16M4 12h16M4 18h16',
  DESCE = 'M6 9l6 6 6-6',
  FRASCO = 'M10 3h4v4h-4zM8 8h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
  LAPIS = 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  LIXO = 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5';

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
const posicoes = new Map(); // quanto cada linha de marca da Coleção já andou para o lado, enquanto o app está aberto
const abertas = new Set(); // marcas da Coleção com todas as fotos à vista, enquanto o app está aberto
const buscas = { colecao: '', desejos: '' }; // texto da busca de cada tela, enquanto o app está aberto

// Ordem escolhida na tela. Fica guardada neste celular.
const ordemDa = tela => {
  const guardada = pref('ordem-' + tela);
  return DA_TELA[tela].includes(guardada) ? guardada : DA_TELA[tela][0];
};

// Primeira letra, para o alfabeto lateral. Números e símbolos ficam em "#".
const COM_LETRAS = 60; // a partir de quantos perfumes a ordem por nome separa por letra
export const letraDe = texto => (/^[a-z]/.test(norm(texto)) ? norm(texto)[0].toUpperCase() : '#');

// Formas de mostrar a Coleção: 3 ou 2 fotos por linha, ou lista. Ficam guardadas neste celular.
const vista = () => (pref('ver-colecao') === 'lista' ? 'lista' : pref('por-linha') === '2' ? 'duas' : 'tres');
function mudaVista(nova) {
  pref('ver-colecao', nova === 'lista' ? 'lista' : 'fotos');
  if (nova !== 'lista') pref('por-linha', nova === 'duas' ? '2' : '3');
}

// Abre Filtrar e ordenar. Devolve true se algo mudou.
const abreFiltros = tela =>
  escolheFiltros(Dados.list(tela), tela, [
    ...(tela === 'colecao'
      ? [
          {
            titulo: 'Mostrar',
            opcoes: [
              ['tres', '3 por linha'],
              ['duas', '2 por linha'],
              ['lista', semValores() ? 'Lista' : 'Lista com valor'],
            ],
            valor: vista(),
            guarda: mudaVista,
          },
        ]
      : []),
    {
      titulo: 'Ordem',
      // Com os valores escondidos, a ordem por valor sai, a menos que já seja a escolhida.
      opcoes: DA_TELA[tela]
        .filter(ordem => ordem !== 'valor' || !semValores() || ordemDa(tela) === 'valor')
        .map(ordem => [ordem, ORDENS[ordem][0]]),
      valor: ordemDa(tela),
      guarda: ordem => pref('ordem-' + tela, ordem),
    },
  ]);

// Escreve na busca de uma tela, antes de abri-la.
export function buscaPor(tela, texto) {
  limpaFiltros(tela);
  buscas[tela] = texto;
}

// Título, busca fixa no alto, filtros e ordem. aoMudar redesenha a tela; com true, só a busca mudou.
// Devolve {partes, atualiza}: atualiza recebe todos os perfumes da tela e os que estão visíveis.
function cabecalho(tela, titulo, aoMudar) {
  const total = el('p', { class: 'suave', role: 'status' }),
    selo = el('i', { class: 'selo' }),
    ativos = el('div', { class: 'linha ativos' });
  const procura = semPressa(() => aoMudar(true));
  const busca = el('input', {
    type: 'search',
    'aria-label': 'Buscar perfume',
    placeholder: 'Buscar',
    enterkeyhint: 'search',
    autocomplete: 'off',
    value: buscas[tela],
    oninput: () => {
      buscas[tela] = busca.value;
      procura();
    },
  });

  const barra = el(
    'div',
    { class: 'barra-lista' },
    el('label', { class: 'busca' }, arrow(LUPA, 20), busca),
    el(
      'button',
      {
        type: 'button',
        'aria-label': 'Filtrar e ordenar',
        onclick: () =>
          abreFiltros(tela)
            .then(mudou => {
              if (!mudou) return;
              aoMudar();
              scrollTo(0, 0);
            })
            .catch(fail),
      },
      arrow(FUNIL),
      selo,
    ),
  );

  // Fotos ou lista, na Coleção.
  const botoes = [
      ['fotos', 'Ver em fotos', GRADE],
      ['lista', 'Ver em lista', LINHAS],
    ].map(([modo, nome, desenho]) =>
      el(
        'button',
        {
          type: 'button',
          'aria-label': nome,
          onclick: () => {
            if ((vista() === 'lista') === (modo === 'lista')) return;
            pref('ver-colecao', modo);
            aoMudar();
            scrollTo(0, 0);
          },
        },
        arrow(desenho, 20),
      ),
    ),
    troca = el('div', { class: 'troca-vista', role: 'group', 'aria-label': 'Mostrar' }, botoes);
  const topo = el(
    'div',
    { class: 'cabeca' },
    el('div', { class: 'linha' }, el('h1', { class: 'medio', text: titulo }), duvida(tela)),
    el(
      'div',
      { class: 'linha' },
      el('div', { class: 'total' }, total, olho(aoMudar)),
      tela === 'colecao' && troca,
    ),
  );

  // Atualiza o total e os filtros ligados. atalho: um botão da tela já mostra o filtro ligado.
  function atualiza(todos, visiveis, atalho = false) {
    const unidades = visiveis.reduce((soma, perfume) => soma + perfume.unidades, 0),
      filtros = quantosFiltros(tela);
    topo.lastChild.hidden = barra.hidden = !todos.length;
    total.textContent = [
      visiveis.length < todos.length
        ? `${visiveis.length} de ${todos.length} perfumes`
        : plural(todos.length, 'perfume', 'perfumes'),
      unidades > visiveis.length ? unidades + ' unidades' : '',
      !semValores() && money(somaPrecos(visiveis)),
    ]
      .filter(Boolean)
      .join(', ');
    botoes.forEach((botao, i) =>
      botao.setAttribute('aria-pressed', String((vista() === 'lista') === (i === 1))),
    );
    selo.hidden = !filtros;
    selo.textContent = filtros;
    ativos.hidden = !filtros || atalho;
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
  return { partes: [topo, barra, ativos], barra, atualiza, zera };
}

// Perfumes da tela que passam pela busca e pelos filtros, já na ordem escolhida.
function visiveisDa(tela) {
  const palavras = norm(buscas[tela]).split(/\s+/).filter(Boolean);
  return filtra(Dados.list(tela), tela)
    .filter(perfume => Dados.combina(perfume, palavras))
    .sort(ORDENS[ordemDa(tela)][1]);
}

// Caminho de Anterior e Próximo na ficha: os perfumes visíveis na lista ou, se este não estiver entre eles, a lista toda.
// comFiltro: a pessoa veio da lista, então valem a busca e os filtros dela.
export function percursoDa(tela, id, comFiltro = true) {
  const visiveis = comFiltro ? visiveisDa(tela).map(perfume => perfume.id) : [];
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
      frame(perfume, 42),
      el(
        'span',
        { class: 'nome' },
        el('strong', { text: perfume.nome }),
        el('span', { class: 'suave', text: resumo(perfume) }),
      ),
    ),
    // Tocar no valor muda só ele, sem abrir a edição.
    !semValores() &&
      el('button', {
        type: 'button',
        class: 'valor-linha' + (perfume.preco === null ? ' falta-valor' : ''),
        'aria-label': `Mudar o valor de ${perfume.nome}`,
        text: perfume.preco === null ? 'Pôr valor' : money(perfume.preco),
        onclick: () => mudaValor(perfume.id).catch(fail),
      }),
    acao,
  );

// Exclui direto da lista, com Desfazer. pergunta: confirma antes, porque o perfume leva junto os usos anotados.
async function exclui(id, pergunta) {
  const perfume = Dados.get(id);
  if (!perfume) return;
  if (pergunta) {
    const usos = Dados.diasDeUso(perfume).length,
      texto = usos
        ? `${perfume.nome} e ${usos === 1 ? 'o uso anotado' : `os ${usos} usos anotados`} saem dos dois celulares.`
        : `${perfume.nome} sai dos dois celulares.`;
    if (!(await confirmBox('Excluir perfume?', texto, 'Excluir', 'perigo'))) return;
  }
  const antes = structuredClone(Dados.get(id)); // relê: pode ter mudado enquanto a janela estava aberta
  if (!antes) return;
  await Dados.remove(id);
  toast(antes.nome + ' foi excluído.', 'Desfazer', () => Dados.mudar([antes]));
}

// ---------- Coleção ----------
export function colecao() {
  const atalhos = el('div', { class: 'chips', role: 'group', 'aria-label': 'Atalhos' }),
    faltas = el('a', { class: 'linha faltas' }),
    aviso = el('div', { style: 'display:contents' }),
    // Fica no alto, porque o fim de uma coleção grande está longe. Some depois do primeiro arrasto.
    dica = el('p', { class: 'legenda', text: 'Arraste à direita: editar. À esquerda: excluir.' }),
    corpo = el('div', { style: 'display:contents' }),
    topo = cabecalho('colecao', 'Minha coleção', soBusca => recomeca(soBusca === true));

  // Mudou a busca, um filtro ou a vista: as linhas de marca voltam ao começo.
  function recomeca(soBusca) {
    posicoes.clear();
    refresh(soBusca);
  }

  // Atalhos: cada um liga um filtro só, e tocar de novo desliga. Só aparecem os que separam a coleção:
  // com nenhum ou com todos os perfumes, não mudariam nada. Devolve true se um deles está ligado.
  function desenhaAtalhos(todos) {
    const faixa = Clima.em(Date.now())?.faixa,
      opcoes = [
        ['Favoritos', { nota: ['4'] }],
        ['Parados', { uso: ['parado'] }],
        ...(faixa ? [[faixa, { quando: [faixa] }]] : []),
        ['Nunca usei', { uso: ['nunca'] }],
      ].map(([texto, valores]) => ({
        texto,
        valores,
        total: contagem(todos, valores),
        ligado: saoFiltros('colecao', valores),
      })),
      mostrados = opcoes.filter(({ total, ligado }) => ligado || (total > 0 && total < todos.length)),
      rolagem = atalhos.scrollLeft;
    atalhos.replaceChildren(
      ...mostrados.map(({ texto, valores, total, ligado }) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(ligado),
          text: `${texto} ${total}`,
          onclick: () => {
            if (ligado) limpaFiltros('colecao');
            else defineFiltros('colecao', valores);
            recomeca();
          },
        }),
      ),
    );
    atalhos.scrollLeft = rolagem;
    atalhos.hidden = !mostrados.length;
    return mostrados.some(({ ligado }) => ligado);
  }

  // Linha com o que falta preencher. Some quando não falta nada ou durante uma busca ou filtro.
  function desenhaFaltas(inteira) {
    faltas.hidden = !inteira || semValores(); // escondido: a coleção está sendo mostrada a alguém
    if (faltas.hidden) return;
    const nomes = { valor: 'sem valor', notas: 'sem notas', foto: 'sem foto', marca: 'sem marca' },
      faltam = Object.keys(nomes)
        .map(chave => [chave, semDado(chave).length])
        .filter(par => par[1]);
    faltas.hidden = !faltam.length;
    faltas.href = '#organizar' + (faltam.length === 1 ? '/' + faltam[0][0] : '');
    faltas.replaceChildren(
      el('span', {
        text: faltam
          .slice(0, 2)
          .map(([chave, total]) => `${total} ${nomes[chave]}`)
          .join(', '),
      }),
      el('span', { text: 'Completar' }),
    );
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

  let atalhoLigado = false;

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
  // marca: na ordem por marca, as fotos dela ficam em uma linha só, que anda para o lado, até a pessoa tocar em Ver todos.
  const bloco = (perfumes, emLista, marca) =>
    emLista
      ? el(
          'div',
          { class: 'tabela' },
          perfumes.map(perfume =>
            arrasta(linhaDe(perfume), {
              direita: {
                texto: 'Editar',
                desenho: LAPIS,
                classe: 'edita',
                faz: () => {
                  pref('sabe-arrastar', '1');
                  go('editar/' + perfume.id);
                },
              },
              esquerda: {
                texto: 'Excluir',
                desenho: LIXO,
                classe: 'exclui',
                faz: () => {
                  pref('sabe-arrastar', '1');
                  return exclui(perfume.id, true);
                },
              },
            }),
          ),
        )
      : marca && !abertas.has(norm(marca))
        ? emFileira(
            el('div', { class: 'fileira' + (vista() === 'duas' ? ' duas-fotos' : '') }, perfumes.map(cartao)),
            norm(marca),
            posicoes,
          )
        : el('div', { class: 'grade' + (vista() === 'duas' ? ' duas-fotos' : '') }, perfumes.map(cartao));

  // Separa em grupos por letra (ordem por nome) ou por marca. Nas outras ordens, um grupo só.
  function emGrupos(perfumes, ordem) {
    const chave = {
        nome: perfume => letraDe(perfume.nome),
        marca: perfume => perfume.marca || 'Sem marca',
      }[ordem],
      nomes = new Map(), // nome simplificado -> primeiro jeito em que apareceu
      grupos = new Map();
    // Com poucos perfumes, quase toda letra teria um só, e sobraria espaço vazio.
    if (!chave || perfumes.length < (ordem === 'marca' ? 13 : COM_LETRAS)) return [['', perfumes]];
    for (const perfume of perfumes) {
      // "Dior" e "DIOR" ficam no mesmo grupo.
      const nome = chave(perfume),
        simples = norm(nome);
      if (!nomes.has(simples)) nomes.set(simples, nome);
      agrega(grupos, nomes.get(simples), perfume);
    }
    return [...grupos];
  }

  // Uma marca na ordem por marca. Com mais fotos do que cabem na linha, Ver todos abre a grade e Ver menos volta à linha.
  // Só ela é redesenhada: o título fica parado sob o dedo.
  function secaoDaMarca(marca, perfumes) {
    const simples = norm(marca),
      secao = el('section', { class: 'grupo' }),
      botao = el('button', {
        type: 'button',
        class: 'link',
        onclick: () => {
          if (!abertas.delete(simples)) abertas.add(simples);
          posicoes.delete(simples);
          mostra();
        },
      });
    function mostra() {
      const aberta = abertas.has(simples);
      botao.textContent = aberta ? 'Ver menos' : 'Ver todos';
      botao.setAttribute('aria-label', `${botao.textContent} de ${marca}`);
      if (secao.children.length > 1) secao.lastChild.remove();
      secao.append(bloco(perfumes, false, marca));
    }
    secao.append(
      el('div', { class: 'linha' }, tituloDe(marca, perfumes), perfumes.length > (vista() === 'duas' ? 2 : 3) && botao),
    );
    mostra();
    return secao;
  }

  // Nome do grupo e quantos perfumes ele tem.
  const tituloDe = (nome, perfumes) =>
    el('h2', {}, nome, el('span', { class: 'suave', text: String(perfumes.length) }));

  // Redesenha tudo com os dados atuais.
  function refresh(soBusca = false) {
    const todos = Dados.list('colecao'),
      visiveis = visiveisDa('colecao'),
      emLista = vista() === 'lista';
    dica.hidden = semValores() || !emLista || !visiveis.length || pref('sabe-arrastar') === '1';
    if (!soBusca) atalhoLigado = desenhaAtalhos(todos);
    topo.atualiza(todos, visiveis, atalhoLigado);
    desenhaFaltas(visiveis.length === todos.length);
    // O aviso de repetidos, como os atalhos, não depende da busca.
    if (!soBusca) aviso.replaceChildren(...[avisoRepetidos('colecao')].filter(Boolean));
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
    const ordem = ordemDa('colecao'),
      grupos = emGrupos(visiveis, ordem),
      // Com uma marca só na tela, a grade mostra tudo de uma vez.
      emLinha = !emLista && ordem === 'marca' && grupos.length > 1,
      secoes = grupos.map(([nome, perfumes]) =>
        emLinha
          ? secaoDaMarca(nome, perfumes)
          : el('section', { class: 'grupo' }, nome && tituloDe(nome, perfumes), bloco(perfumes, emLista)),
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
  return { node: [...topo.partes, atalhos, faltas, aviso, dica, corpo], refresh };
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
        arrasta(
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
          {
            direita: {
              texto: 'Pôr na coleção',
              desenho: FRASCO,
              classe: 'guarda',
              faz: () => guarda(perfume),
            },
            esquerda: {
              texto: 'Excluir',
              desenho: LIXO,
              classe: 'exclui',
              some: true,
              faz: () => exclui(perfume.id),
            },
          },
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
    const legenda = el(
      'p',
      { class: 'legenda' },
      arrow(CERTO, 18),
      'ou arraste à direita: coleção. À esquerda: excluir.',
    );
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
            el('strong', { text: semValores() ? '' : money(somaPrecos(perfumes)) }),
            arrow(DESCE, 20),
          ),
          aberto && tabela(perfumes),
        );
      }),
      legenda,
    );
  }
  refresh();
  return { node: [...topo.partes, aviso, corpo], refresh };
}
