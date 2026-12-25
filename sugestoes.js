// Sugestões organizadas de várias formas: tela Sugestões e aba Sugeridos de "Qual perfume?"
import { el, norm, stamp, quantoTempo, ordem, agrega } from './util.js';
import * as Dados from './dados.js';
import * as Clima from './clima.js';
import * as Aprender from './aprender.js';
import { ordena, SAIDAS, CLIMAS } from './regra.js';
import { diasSemUso } from './filtros.js';
import { marcasDe, chaveDaMarca } from './marcas.js';
import { duvida } from './telaguia.js';
import { ask, back, go, frame, arrow, fail } from './ui.js';
import { sub as resumo, pref, CERTO, percorre } from './comum.js';

// Hora que representa cada período, para buscar o clima.
export const HORA = { manha: 9, tarde: 15, noite: 20 };
const PERIODOS = [
    ['manha', 'De manhã'],
    ['tarde', 'À tarde'],
    ['noite', 'À noite'],
  ],
  ORDENAR = 'M8 5v14M5 16l3 3 3-3M16 19V5M13 8l3-3 3 3',
  POR_LINHA = 12, // perfumes em cada linha que desliza
  POUCOS = 3, // perfumes de "Combinam menos agora" antes de "Ver"
  NA_LISTA = 40, // perfumes mostrados de início em "Os que mais combinam"
  NOTAS = 40; // grupos de notas mostrados

// Formas de organizar: [nome curto, nome completo, explicação].
const MODOS = {
  combinam: ['Combinam', 'Os que mais combinam', 'Do primeiro ao último, sem grupos'],
  horario: ['Horário', 'Horário', 'Manhã, tarde e noite'],
  fragrancia: ['Fragrância', 'Fragrância', 'Cítrico, floral, âmbar...'],
  notas: ['Notas', 'Notas', 'Bergamota, baunilha, jasmim...'],
  ocasiao: ['Ocasião', 'Ocasião', 'Trabalho, dia a dia e especial'],
  clima: ['Clima', 'Clima', 'Calor, ameno e frio'],
  marca: ['Marca', 'Marca', 'Um grupo por marca'],
  parado: ['Tempo parado', 'Tempo parado', 'Há mais tempo sem usar primeiro'],
  estrelas: ['Estrelas', 'Suas estrelas', 'Os favoritos primeiro'],
};
const modoAtual = () => (MODOS[pref('organizar')] ? pref('organizar') : 'combinam');

// Pontua perfumes para um momento e devolve do que mais combina para o que menos combina.
// momento: {dia, periodo, saida, t, faixa}. t é a hora exata (sem ela, vale a hora do período);
// faixa força um clima (Calor, Ameno ou Frio), para montar os grupos por clima.
export const pontua = (perfumes, momento) => comPontos(perfumes, momento).map(item => item.p);

// O mesmo, com os pontos e os motivos de cada um: {p, pts, curto, menos}.
function comPontos(perfumes, { dia, periodo, saida, t, faixa }) {
  const hora = new Date(dia + 'T00:00');
  hora.setHours(HORA[periodo] || HORA.tarde);
  const clima = faixa ? { faixa, temp: 0, texto: '' } : Clima.em(t || hora.getTime());
  return ordena(perfumes, {
    clima,
    noite: periodo === 'noite',
    periodo: '',
    saida,
    hoje: dia,
    passado: dia < stamp(),
    habito: Aprender.habitos({ c: clima?.faixa || '', n: periodo, s: saida }),
  });
}

// Agrupa pela chave, mantendo a ordem. chavesDe devolve uma lista: o perfume pode entrar em vários grupos.
function agrupa(perfumes, chavesDe) {
  const grupos = new Map();
  for (const perfume of perfumes)
    for (const chave of new Set(chavesDe(perfume))) agrega(grupos, chave, perfume);
  return grupos;
}

// Notas da coleção que aparecem em 2 perfumes ou mais, das mais comuns para as mais raras.
function porNota(perfumes) {
  const nomes = new Map(),
    todas = perfume => [...perfume.notas.topo, ...perfume.notas.coracao, ...perfume.notas.fundo],
    grupos = agrupa(perfumes, perfume =>
      todas(perfume).map(nota => {
        const chave = norm(nota).replace(/s$/, ''); // "Rosas" e "Rosa" são a mesma nota
        if (!nomes.has(chave)) nomes.set(chave, nota);
        return chave;
      }),
    );
  return [...grupos]
    .filter(grupo => grupo[1].length > 1)
    .sort((a, b) => b[1].length - a[1].length || ordem(a[0], b[0]))
    .slice(0, NOTAS)
    .map(([chave, itens]) => ({ titulo: nomes.get(chave), itens }));
}

// Põe na frente os que a pessoa marcou em "Quando usar" para este grupo e, no fim, os que ela marcou só para outros.
// opcoes são as marcas do mesmo tipo. A ordem entre os iguais não muda.
function marcadosPrimeiro(perfumes, marca, opcoes) {
  const peso = perfume => {
    const marcadas = perfume.ocasioes.filter(ocasiao => opcoes.includes(ocasiao));
    return marcadas.includes(marca) ? 0 : marcadas.length ? 2 : 1;
  };
  return [...perfumes].sort((a, b) => peso(a) - peso(b));
}

// O mesmo para os períodos. "Noite" só passa na frente se o perfume também servir para o clima da hora.
function doPeriodo(perfumes, periodo, faixa) {
  const peso = perfume => {
    const marcas = perfume.ocasioes,
      climas = marcas.filter(marca => CLIMAS.includes(marca)),
      serve = !faixa || !climas.length || climas.includes(faixa);
    if (periodo === 'noite') return marcas.includes('Noite') && serve ? 0 : 1;
    return marcas.includes('Noite') && !marcas.includes('Dia a dia') && !marcas.includes('Trabalho') ? 1 : 0;
  };
  return [...perfumes].sort((a, b) => peso(a) - peso(b));
}

// Monta os grupos de um modo. Cada grupo é {titulo, itens, extra, agora}:
// extra devolve o texto embaixo do nome (sem ele, vale a marca) e agora marca o grupo do momento.
function grupos(modo, perfumes, momento) {
  const combinam = pontua(perfumes, momento);
  // Horário, ocasião e clima pontuam a coleção de novo, uma vez para cada opção.
  if (modo === 'horario')
    return PERIODOS.map(([periodo, titulo]) => {
      const agora = periodo === momento.periodo,
        hora = new Date(momento.dia + 'T00:00');
      hora.setHours(HORA[periodo]);
      const t = (agora && momento.t) || hora.getTime();
      return {
        titulo,
        agora,
        itens: doPeriodo(pontua(perfumes, { ...momento, periodo, t }), periodo, Clima.em(t)?.faixa),
      };
    });
  if (modo === 'ocasiao')
    return SAIDAS.map(saida => ({
      titulo: saida,
      agora: saida === momento.saida,
      itens: marcadosPrimeiro(pontua(perfumes, { ...momento, saida }), saida, SAIDAS),
    }));
  if (modo === 'clima') {
    const atual = Clima.em(momento.t || Date.now())?.faixa;
    return CLIMAS.map(faixa => ({
      titulo: faixa,
      agora: faixa === atual,
      itens: marcadosPrimeiro(pontua(perfumes, { ...momento, faixa }), faixa, CLIMAS),
    }));
  }
  if (modo === 'fragrancia')
    return [...agrupa(combinam, perfume => [Dados.fam(perfume)])]
      .sort((a, b) => !a[0] - !b[0])
      .map(([familia, itens]) => ({ titulo: familia || 'Sem família', itens }));
  if (modo === 'notas') return porNota(combinam);
  if (modo === 'marca') {
    const porMarca = agrupa(combinam, perfume => [chaveDaMarca(perfume)]);
    return marcasDe(combinam).map(marca => ({
      titulo: marca.nome,
      itens: porMarca.get(marca.chave),
      extra: perfume => Dados.fam(perfume),
    }));
  }
  if (modo === 'parado') {
    const extra = perfume =>
        Dados.diasDeUso(perfume).length ? quantoTempo(diasSemUso(perfume)) : 'nunca usado',
      faixaDe = perfume => {
        if (!Dados.diasDeUso(perfume).length) return 'Nunca usados';
        const dias = diasSemUso(perfume);
        return dias >= 90 ? 'Mais de 3 meses' : dias > 30 ? 'De 1 a 3 meses' : 'Nos últimos 30 dias';
      },
      porFaixa = agrupa(
        [...combinam].sort((a, b) => diasSemUso(b) - diasSemUso(a)),
        perfume => [faixaDe(perfume)],
      );
    return ['Mais de 3 meses', 'De 1 a 3 meses', 'Nunca usados', 'Nos últimos 30 dias']
      .filter(titulo => porFaixa.has(titulo))
      .map(titulo => ({ titulo, itens: porFaixa.get(titulo), extra }));
  }
  if (modo === 'estrelas') {
    const porEstrelas = agrupa(combinam, perfume => [perfume.nota]);
    return [5, 4, 3, 2, 1, 0]
      .filter(nota => porEstrelas.has(nota))
      .map(nota => ({
        titulo: nota ? nota + (nota > 1 ? ' estrelas' : ' estrela') : 'Sem nota',
        itens: porEstrelas.get(nota),
      }));
  }
  return [];
}

// Janela "Organizar por", com todas as formas. Devolve o modo escolhido, ou ''.
const escolheModo = () =>
  ask({
    cls: 'folha',
    title: 'Organizar por',
    body: [
      el(
        'div',
        { class: 'escolhas', role: 'radiogroup', 'aria-label': 'Organizar por' },
        Object.entries(MODOS).map(([modo, [, nome, explica]]) =>
          el(
            'button',
            {
              type: 'submit',
              value: modo,
              role: 'radio',
              'aria-checked': String(modo === modoAtual()),
            },
            el('span', {}, el('b', { text: nome }), el('span', { class: 'suave', text: explica })),
            modo === modoAtual() && arrow(CERTO, 22),
          ),
        ),
      ),
    ],
    buttons: [{ label: 'Fechar', value: '', kind: 'neutro' }],
  });

// Cartão com foto, nome e um texto curto, para as linhas que deslizam.
export const cartaoDeFoto = (perfume, texto, onclick) =>
  el(
    'button',
    { type: 'button', onclick },
    frame(perfume, 78),
    el('b', { text: perfume.nome }),
    el('span', { class: 'suave', text: texto }),
  );

// Linha de perfume em lista: foto, nome, dados e um texto à direita.
export const opcaoDeLista = (perfume, extra, onclick) =>
  el(
    'button',
    { type: 'button', class: 'opcao', onclick },
    frame(perfume, 44),
    el('span', {}, el('b', { text: perfume.nome }), el('span', { class: 'suave', text: resumo(perfume) })),
    el('small', { text: extra }),
  );

// Linha com o motivo embaixo do nome. posicao pode ser ''.
const linhaComMotivo = (perfume, posicao, motivo, onclick) =>
  el(
    'button',
    { type: 'button', class: 'opcao com-motivo', onclick },
    posicao && el('small', { text: posicao }),
    frame(perfume, 44),
    el(
      'span',
      {},
      el('b', { text: perfume.nome }),
      el('span', {
        class: 'suave',
        text: motivo.replace('Você ainda não anotou nenhum uso', 'Ainda sem uso').replace(/\.$/, ''),
      }),
    ),
  );

// Sugestões com a linha de opções e os grupos. momentoDe devolve o momento atual, perfumesDe os perfumes
// que entram, e aoEscolher recebe o perfume tocado e a lista em que ele estava. Devolve {node, refresh}.
export function painel({ momentoDe, perfumesDe, aoEscolher }) {
  const opcoes = el('div', { class: 'chips', role: 'group', 'aria-label': 'Organizar por' }),
    corpo = el('div', { class: 'grupos' }),
    inteiros = new Set(); // grupos em que a pessoa tocou em "Ver todos"

  // Muda a forma de organizar e guarda a escolha neste celular.
  const muda = modo => {
    pref('organizar', modo);
    inteiros.clear();
    refresh();
    opcoes.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  };

  // "Os que mais combinam": quem soma pontos vem numerado; quem perde fica separado, com o motivo.
  function combinam(perfumes) {
    const todos = comPontos(perfumes, momentoDe()),
      positivos = todos.filter(item => item.pts >= 0),
      bons = positivos.length ? positivos : todos,
      fracos = positivos.length ? todos.filter(item => item.pts < 0) : [],
      ordem = [...bons, ...fracos].map(item => item.p),
      linhas = (itens, chave, limite, posicao, motivo) =>
        itens
          .slice(0, inteiros.has(chave) ? undefined : limite)
          .map((item, i) =>
            linhaComMotivo(item.p, posicao ? i + 1 + 'º' : '', item[motivo], () => aoEscolher(item.p, ordem)),
          ),
      abre = (chave, texto, nome) =>
        el('button', {
          type: 'button',
          class: 'link',
          text: texto,
          'aria-label': nome,
          onclick: () => {
            if (!inteiros.delete(chave)) inteiros.add(chave);
            refresh();
          },
        });
    return [
      bons.length > 0 && el('div', { class: 'opcoes' }, linhas(bons, '', NA_LISTA, true, 'curto')),
      bons.length > NA_LISTA && !inteiros.has('') && abre('', 'Ver todos os ' + bons.length),
      fracos.length > 0 &&
        el(
          'section',
          { class: 'menos-agora' },
          el(
            'div',
            { class: 'linha' },
            el('h2', { text: 'Combinam menos agora' }),
            fracos.length > POUCOS &&
              abre(
                'menos',
                inteiros.has('menos') ? 'Ver menos' : 'Ver ' + fracos.length,
                'Combinam menos agora: ' + (inteiros.has('menos') ? 'ver menos' : 'ver todos'),
              ),
          ),
          linhas(fracos, 'menos', POUCOS, false, 'menos'),
        ),
      !todos.length && el('p', { class: 'suave vazia', text: 'Nenhum perfume para mostrar aqui.' }),
    ].filter(Boolean);
  }

  // Lista vertical de um grupo.
  const emLista = grupo =>
    el(
      'div',
      { class: 'opcoes' },
      grupo.itens.map(perfume =>
        opcaoDeLista(perfume, grupo.extra?.(perfume) || '', () => aoEscolher(perfume, grupo.itens)),
      ),
    );

  // Um grupo: linha que desliza ou, depois de "Ver todos", a lista inteira.
  function desenhaGrupo(grupo) {
    const inteiro = inteiros.has(grupo.titulo),
      cabe = grupo.itens.length <= POR_LINHA;
    return el(
      'section',
      { class: 'grupo' },
      el(
        'div',
        { class: 'linha' },
        el(
          'h2',
          {},
          grupo.titulo,
          grupo.agora
            ? el('span', { class: 'suave', text: 'agora' })
            : cabe && el('span', { class: 'suave', text: String(grupo.itens.length) }),
        ),
        !cabe &&
          el('button', {
            type: 'button',
            class: 'link',
            text: inteiro ? 'Ver menos' : 'Ver ' + grupo.itens.length,
            'aria-label': (inteiro ? 'Ver menos de ' : 'Ver todos de ') + grupo.titulo,
            onclick: () => {
              if (!inteiros.delete(grupo.titulo)) inteiros.add(grupo.titulo);
              refresh();
            },
          }),
      ),
      inteiro
        ? emLista(grupo)
        : el(
            'div',
            { class: 'sugeridos' },
            grupo.itens
              .slice(0, POR_LINHA)
              .map(perfume =>
                cartaoDeFoto(perfume, grupo.extra?.(perfume) || perfume.marca, () =>
                  aoEscolher(perfume, grupo.itens),
                ),
              ),
          ),
    );
  }

  // Redesenha as opções e os grupos.
  function refresh() {
    const modo = modoAtual(),
      perfumes = perfumesDe(),
      rolagem = opcoes.scrollLeft;
    opcoes.replaceChildren(
      el(
        'button',
        {
          type: 'button',
          class: 'icone',
          'aria-label': 'Ver todas as formas de organizar',
          onclick: () =>
            escolheModo()
              .then(escolhido => escolhido && muda(escolhido))
              .catch(fail),
        },
        arrow(ORDENAR, 20),
      ),
      ...Object.entries(MODOS).map(([chave, [curto]]) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(chave === modo),
          text: curto,
          onclick: () => muda(chave),
        }),
      ),
    );
    opcoes.scrollLeft = rolagem;
    if (modo === 'combinam') {
      corpo.replaceChildren(...combinam(perfumes));
      return;
    }
    const lista = grupos(modo, perfumes, momentoDe());
    corpo.replaceChildren(
      ...(lista.length
        ? lista.map(desenhaGrupo)
        : [
            el('p', {
              class: 'suave vazia',
              text:
                modo === 'notas'
                  ? 'Ainda não há perfumes com notas em comum.'
                  : 'Nenhum perfume para mostrar aqui.',
            }),
          ]),
      modo === 'notas' && lista.length
        ? el('p', { class: 'suave pequeno', text: 'Aqui aparecem as notas de 2 perfumes ou mais.' })
        : '',
    );
  }
  refresh();
  return { node: [opcoes, corpo], refresh };
}

// ---------- Tela Sugestões ----------
let escolhido = null; // momento escolhido no Início, a caminho da tela: {t, periodo, saida, texto}

// Abre a tela para um momento do Início.
export function abreSugestoes(momento) {
  escolhido = { ...momento, em: stamp() };
  go('sugestoes');
}

export function sugestoes() {
  // O momento fica guardado neste passo do Voltar: continua ao voltar de uma ficha, e não aparece em outra visita.
  if (escolhido) history.replaceState({ ...history.state, momento: escolhido }, '');
  escolhido = null;
  // Sem momento escolhido, ou se ele foi escolhido em outro dia, vale agora.
  const guardado = history.state?.momento,
    pedidoDeHoje = () => (guardado?.em === stamp() ? guardado : null);
  const momento = () => {
    const pedido = pedidoDeHoje();
    const t = pedido?.t || Date.now(),
      quando = new Date(t);
    return {
      dia: stamp(quando),
      periodo: pedido?.periodo || Clima.parte(quando.getHours()),
      saida: pedido?.saida || '',
      t,
    };
  };
  // Para hoje, saem os que já foram usados. Se todos foram, ou se for para outro dia, entram todos.
  const paraHoje = () => momento().dia === stamp(),
    livres = () => Dados.list('colecao').filter(perfume => !(perfume.usos[stamp()] > 0));
  const texto = el('p', { class: 'suave' });
  const lista = painel({
    momentoDe: momento,
    perfumesDe: () => (paraHoje() && livres().length ? livres() : Dados.list('colecao')),
    aoEscolher: (perfume, lista) => {
      percorre(
        lista.map(item => item.id),
        'Sugestões',
      );
      go('ficha/' + perfume.id);
    },
  });

  // Atualiza o texto do momento e os grupos.
  function refresh() {
    const { periodo, saida, t } = momento();
    texto.textContent = [
      pedidoDeHoje()?.texto || 'Para agora',
      Aprender.descreve({ c: Clima.em(t)?.faixa || '', n: periodo, s: saida }),
    ]
      .filter(Boolean)
      .join(', ');
    if (paraHoje() && !livres().length && Dados.list('colecao').length)
      texto.textContent += '. Todos já foram usados hoje';
    lista.refresh();
  }
  refresh();
  return {
    node: [
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('inicio') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('div', {}, el('h1', { class: 'menor', text: 'Sugestões' }), texto),
        duvida('sugestoes'),
      ),
      ...lista.node,
    ],
    refresh,
  };
}
