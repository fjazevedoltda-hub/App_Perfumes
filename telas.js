// As telas do app. Cada função devolve {node, refresh}: refresh atualiza sem perder o que está sendo digitado.
import {
  el,
  norm,
  parseMoney,
  money,
  moneyInput,
  plural,
  splitNotes,
  when,
  shrinkPhoto,
  photoForAI,
  stamp,
} from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as IA from './ia.js';
import * as Arquivo from './arquivo.js';
import * as Atualiza from './atualiza.js';
import { filtraMarcas, limpaMarcas, nomeDoFiltro, botoesDeMarca } from './marcas.js';
import { AJUDA } from './ajuda.js';
import { contexto } from './aprender.js';
import { go, back, leaveTo, toast, fail, ask, confirmBox, frame, arrow, fechaFora } from './ui.js';

// Ordem alfabética pelo nome.
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });

// Marca, volume e unidades em uma linha.
const resumo = perfume =>
  [
    perfume.marca,
    perfume.ml ? perfume.ml.toLocaleString('pt-BR') + ' ml' : '',
    perfume.unidades > 1 ? perfume.unidades + ' unidades' : '',
  ]
    .filter(Boolean)
    .join(', ');

// Soma dos valores pagos, sem erro de centavos.
const somaPrecos = lista =>
  Math.round(lista.reduce((soma, perfume) => soma + (perfume.preco || 0), 0) * 100) / 100;

// Rótulo com o seu campo de formulário.
const campo = (label, input, extra) => el('label', { class: 'campo' }, label, input, extra);

// Prepara a ação de um botão: trava o botão enquanto roda e mostra o erro, se houver.
const executar = funcao => async evento => {
  const botao = evento?.currentTarget;
  if (botao?.disabled) return;
  if (botao) botao.disabled = true;
  try {
    await funcao(evento);
  } catch (erro) {
    fail(erro);
  } finally {
    if (botao) botao.disabled = false;
  }
};

const CAM = 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  GAL = 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
  PEN = 'M4 20l1-4L16 5l3 3L8 19z',
  CERTO = 'M5 12l5 5 9-10',
  GRADE = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  LISTA = 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01';

// Botão grande. icone é o desenho ('' para nenhum) e classe é a cor: ambar, branco, neutro, perigo, escuro ou texto.
const botao = (classe, icone, texto, onclick, props = {}) =>
  el(
    'button',
    { type: 'button', class: 'btn ' + classe, onclick, ...props },
    icone && arrow(icone, 20),
    el('span', { text: texto }),
  );

// Linha "Meus Perfumes revisão V..." no alto das telas.
const revisao = () =>
  el('p', { class: 'revisao' }, 'Meus Perfumes ', el('b', { text: 'revisão ' + self.APP_VERSION }));

// ---------- Fotos ou lista (o app lembra a escolha) ----------
// Lê ou guarda uma preferência de tela neste celular.
const pref = (chave, valor) => {
  try {
    if (valor === undefined) return localStorage.getItem('meus-perfumes-' + chave) || '';
    localStorage.setItem('meus-perfumes-' + chave, valor);
  } catch {
    return '';
  }
};

const ORDENS = {
  prioridade: [
    'Prioridade',
    (a, b) =>
      Dados.PRIORIDADES.indexOf(a.prioridade) - Dados.PRIORIDADES.indexOf(b.prioridade) || porNome(a, b),
  ],
  nome: ['Nome', porNome],
  marca: [
    'Marca',
    (a, b) => a.marca.localeCompare(b.marca, 'pt-BR', { sensitivity: 'base' }) || porNome(a, b),
  ],
  valor: ['Maior valor', (a, b) => (b.preco ?? -1) - (a.preco ?? -1) || porNome(a, b)],
  recentes: ['Mais recentes', (a, b) => b.criado - a.criado],
};

// Botões Fotos/Lista e a ordem escolhida. Devolve {lista, topo, ordem, ordena}.
function modos(qualLista, titulo, refresh) {
  const padrao = qualLista === 'desejos' ? 'prioridade' : 'nome',
    modo = { lista: pref('ver-' + qualLista) === 'lista' },
    opcoes = Object.keys(ORDENS).filter(opcao => qualLista === 'desejos' || opcao !== 'prioridade');
  let ordem = pref('ordem-' + qualLista);
  if (!opcoes.includes(ordem)) ordem = padrao;
  const botaoFotos = el(
      'button',
      { type: 'button', 'aria-label': 'Ver em fotos', onclick: () => troca(false) },
      arrow(GRADE),
    ),
    botaoLista = el(
      'button',
      { type: 'button', 'aria-label': 'Ver em lista', onclick: () => troca(true) },
      arrow(LISTA),
    );
  const seletorDeOrdem = el(
    'select',
    {
      onchange: () => {
        ordem = seletorDeOrdem.value;
        pref('ordem-' + qualLista, ordem);
        refresh();
      },
    },
    opcoes.map(opcao => el('option', { value: opcao, text: ORDENS[opcao][0] })),
  );
  seletorDeOrdem.value = ordem;
  modo.ordem = el('label', { class: 'ordem' }, 'Ordenar por', seletorDeOrdem);

  // Marca o botão do modo atual.
  const pinta = () => {
    botaoFotos.setAttribute('aria-pressed', String(!modo.lista));
    botaoLista.setAttribute('aria-pressed', String(modo.lista));
  };

  // Muda o modo e guarda a escolha.
  const troca = emLista => {
    modo.lista = emLista;
    pref('ver-' + qualLista, emLista ? 'lista' : 'fotos');
    pinta();
    refresh();
  };
  pinta();
  modo.topo = el(
    'div',
    { class: 'linha' },
    el('h1', { class: 'medio', text: titulo }),
    el('div', { class: 'modo', role: 'group', 'aria-label': 'Modo de ver' }, botaoFotos, botaoLista),
  );
  modo.ordena = lista => lista.sort(ORDENS[modo.lista ? ordem : padrao][1]);
  return modo;
}

// Um perfume no modo lista.
const linha = (perfume, extra, acao) =>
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
        el('span', { class: 'suave', text: [resumo(perfume), extra].filter(Boolean).join(', ') }),
      ),
      el('b', { text: perfume.preco === null ? '' : money(perfume.preco) }),
    ),
    acao,
  );

// ---------- Repetidos ----------
// Devolve 'juntar', 'separar', 'engano' ou '' (fechou sem escolher).
function pergunta({ a, b, urlB = '', onde, conferindo = false }) {
  const unidades = a.unidades + (b.unidades || 1),
    nosDesejos = onde === 'desejos',
    mesmo = a.ml !== null && a.ml === b.ml;

  // Um dos dois perfumes mostrados lado a lado.
  const lado = (titulo, perfume, endereco) =>
    el(
      'div',
      { class: 'lado' },
      el('small', { text: titulo }),
      frame(perfume, 92, '', endereco),
      el('strong', { text: perfume.nome }),
      el('span', { class: 'suave', text: resumo(perfume) }),
      el('b', { text: perfume.preco === null ? 'Sem valor' : money(perfume.preco) }),
    );

  // Texto "Cadastrado hoje".
  const dia = perfume => 'Cadastrado ' + when(perfume.criado).split(',')[0];
  return ask({
    cls: 'folha',
    title: nosDesejos ? 'Quer mais de um?' : 'Você tem mais de um?',
    body: [
      (conferindo
        ? 'Há dois cadastros deste perfume'
        : nosDesejos
          ? 'Este perfume já está nos seus desejos'
          : 'Este perfume já está na sua coleção') +
        (mesmo ? ', com o mesmo volume.' : '. Confira o volume.'),
      el(
        'div',
        { class: 'par' },
        lado(conferindo ? dia(a) : nosDesejos ? 'Já nos desejos' : 'Já na coleção', a),
        lado(conferindo ? dia(b) : 'Adicionando agora', b, urlB),
      ),
    ],
    buttons: [
      { label: `Sim, ${nosDesejos ? 'quero' : 'tenho'} ${unidades} unidades`, value: 'juntar' },
      { label: conferindo ? 'Não, manter só um' : 'Não, foi engano', value: 'engano', kind: 'neutro' },
      {
        label: 'São diferentes, ' + (conferindo ? 'manter os dois' : 'salvar separado'),
        value: 'separar',
        kind: 'texto',
      },
    ],
  });
}

// Mostra o primeiro par repetido e faz o que a pessoa escolher.
async function conferir(qualLista) {
  const par = Dados.repetidos(qualLista)[0];
  if (!par) return;
  const escolha = await pergunta({ a: par[0], b: par[1], onde: qualLista, conferindo: true });
  if (!escolha) return;
  // Relê os dois: podem ter mudado no outro celular enquanto a janela estava aberta.
  const [a, b] = par.map(perfume => structuredClone(Dados.get(perfume.id)));
  if (!a || !b) return toast('Este perfume mudou no outro celular. Confira de novo.');
  const unido = Dados.juntar(a, b);
  if (escolha === 'juntar') await Dados.mudar([unido], [b.id]);
  else if (escolha === 'engano')
    await Dados.mudar(
      [{ ...unido, unidades: a.unidades, preco: a.preco ?? b.preco, obs: a.obs || b.obs }],
      [b.id],
    );
  else
    await Dados.mudar([
      { ...a, distintos: [...a.distintos, b.id] },
      { ...b, distintos: [...b.distintos, a.id] },
    ]);
  toast(
    escolha === 'juntar'
      ? `${a.nome}: ${unido.unidades} unidades em um só cadastro.`
      : escolha === 'engano'
        ? 'Ficou só um cadastro.'
        : 'Os dois cadastros continuam separados.',
    'Desfazer',
    () => Dados.mudar([a, b], [], escolha === 'separar' ? undefined : unido),
  );
}

// Faixa "2 perfumes parecem repetidos", ou null.
const avisoRepetidos = qualLista => {
  const total = Dados.repetidos(qualLista).length;
  return total
    ? el(
        'button',
        { type: 'button', class: 'aviso', onclick: executar(() => conferir(qualLista)) },
        el('span', {
          text: total === 1 ? '1 perfume parece repetido' : total + ' perfumes parecem repetidos',
        }),
        el('u', { text: 'Conferir' }),
      )
    : null;
};

// ---------- 1. Coleção ----------
const filtro = { texto: '', familia: '' };

// Tela Coleção.
export function colecao() {
  const total = el('div', { class: 'total' }),
    chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filtros' }),
    aviso = el('div', { style: 'display:contents' }),
    corpo = el('div', { style: 'display:contents' });
  const modo = modos('colecao', 'Minha coleção', () => cards());
  const busca = el('input', {
    type: 'search',
    'aria-label': 'Buscar perfume',
    placeholder: 'Buscar por nome, marca ou nota',
    enterkeyhint: 'search',
    autocomplete: 'off',
    value: filtro.texto,
    oninput: () => {
      filtro.texto = busca.value;
      cards();
    },
  });
  const caixa = el(
    'label',
    { class: 'busca' },
    el(
      'svg',
      { class: 'traco', viewBox: '0 0 24 24', width: 20, height: 20, 'aria-hidden': 'true' },
      el('circle', { cx: 11, cy: 11, r: 7 }),
      el('path', { d: 'M16.5 16.5 21 21' }),
    ),
    busca,
  );

  // Redesenha só os perfumes, sem mexer na busca que está sendo digitada.
  function cards() {
    const todos = Dados.list('colecao'),
      palavras = norm(filtro.texto).split(/\s+/).filter(Boolean);
    const visiveis = modo.ordena(
      filtraMarcas(todos, 'colecao').filter(
        perfume =>
          (!filtro.familia || Dados.fam(perfume) === filtro.familia) &&
          palavras.every(palavra =>
            norm(
              [
                perfume.nome,
                perfume.marca,
                Dados.fam(perfume),
                ...perfume.notas.topo,
                ...perfume.notas.coracao,
                ...perfume.notas.fundo,
              ].join(' '),
            ).includes(palavra),
          ),
      ),
    );

    // Botão de editar em cima de um perfume.
    const lapis = (perfume, classe) =>
      el(
        'a',
        { class: classe, href: '#editar/' + perfume.id, 'aria-label': 'Editar ' + perfume.nome },
        arrow(PEN, 20),
      );
    if (!todos.length)
      corpo.replaceChildren(
        el(
          'div',
          { class: 'vazio' },
          frame({ familia: 'Âmbar', id: 'b' }, 96),
          el('h2', { text: 'Sua coleção começa aqui' }),
          el('p', { text: 'Tire a foto de um frasco e o app preenche os dados.' }),
          el('a', { class: 'btn', href: '#novo', text: 'Adicionar perfume' }),
          ...(Sync.state.conf
            ? []
            : [
                el('a', {
                  class: 'link',
                  href: '#guiado',
                  style: 'display:flex;align-items:center',
                  text: 'Já uso em outro celular',
                }),
              ]),
        ),
      );
    else if (!visiveis.length)
      corpo.replaceChildren(
        el(
          'div',
          { class: 'vazio' },
          el('p', { text: 'Nenhum perfume encontrado com esta busca e estes filtros.' }),
          el('button', {
            class: 'link',
            type: 'button',
            text: 'Limpar busca e filtros',
            onclick: () => {
              filtro.texto = filtro.familia = busca.value = '';
              limpaMarcas('colecao');
              refresh();
            },
          }),
        ),
      );
    else if (modo.lista)
      corpo.replaceChildren(
        modo.ordem,
        el(
          'div',
          { class: 'tabela' },
          visiveis.map(perfume => linha(perfume, '', lapis(perfume, 'lapis'))),
        ),
      );
    else
      corpo.replaceChildren(
        el(
          'div',
          { class: 'grade' },
          visiveis.map(perfume =>
            el(
              'div',
              { class: 'celula' },
              el(
                'a',
                { class: 'cartao', href: '#ficha/' + perfume.id },
                frame(perfume, 124),
                el(
                  'div',
                  {},
                  el('strong', { text: perfume.nome }),
                  el('span', { class: 'suave', text: resumo(perfume) }),
                  perfume.preco !== null && el('b', { text: money(perfume.preco) }),
                ),
              ),
              lapis(perfume, 'redondo'),
            ),
          ),
        ),
      );
  }

  // Redesenha totais, filtros, avisos e perfumes. O total é o das marcas escolhidas.
  function refresh() {
    const todos = Dados.list('colecao'),
      somados = filtraMarcas(todos, 'colecao'),
      marcas = nomeDoFiltro(todos, 'colecao'),
      rotulo = !marcas ? 'Total pago' : marcas === 'Sem marca' ? 'Total sem marca' : 'Total de ' + marcas,
      botoesMarca = botoesDeMarca(todos, 'colecao', refresh),
      familias = Object.keys(Dados.FAMILIAS).filter(familia =>
        todos.some(perfume => Dados.fam(perfume) === familia),
      ),
      semValor = somados.filter(perfume => perfume.preco === null).length,
      unidades = somados.reduce((s, perfume) => s + perfume.unidades, 0);
    if (!familias.includes(filtro.familia)) filtro.familia = '';
    total.hidden = caixa.hidden = modo.topo.lastChild.hidden = !todos.length;
    chips.hidden = !familias.length && !botoesMarca.length;
    total.replaceChildren(
      el(
        'div',
        {},
        el('small', { text: semValor ? `${rotulo} (${semValor} sem valor)` : rotulo }),
        el('span', { class: 'num', text: money(somaPrecos(somados)) }),
      ),
      el(
        'b',
        {},
        plural(somados.length, 'perfume', 'perfumes'),
        unidades > somados.length && el('br'),
        unidades > somados.length && unidades + ' unidades',
      ),
    );
    chips.replaceChildren(
      ...botoesMarca,
      ...(familias.length ? ['', ...familias] : []).map(familia =>
        el('button', {
          type: 'button',
          'aria-pressed': String(familia === filtro.familia),
          text: familia || 'Todos',
          onclick: () => {
            filtro.familia = familia;
            const rolagem = chips.scrollLeft;
            refresh();
            chips.scrollLeft = rolagem;
          },
        }),
      ),
    );
    aviso.replaceChildren(...[avisoRepetidos('colecao')].filter(Boolean));
    cards();
  }
  refresh();
  return { node: [revisao(), modo.topo, total, caixa, chips, aviso, corpo], refresh };
}

// ---------- 2. Ficha ----------
const NIVEIS = [
  ['topo', 'Topo', 'O primeiro cheiro, logo ao aplicar', '#F0C062', 'M63 0 84 84H42z'],
  ['coracao', 'Coração', 'Aparece quando o topo evapora', '#5FA3AE', 'M41 0h44l21 84H20z'],
  ['fundo', 'Fundo', 'O que fica na pele por mais tempo', '#7A4A1E', 'M19 0h88l19 84H0z'],
];

// "2026-12-23" vira "23/12" (com o ano, se não for o atual).
const dataCurta = dia =>
  dia.slice(8) +
  '/' +
  dia.slice(5, 7) +
  (dia.slice(0, 4) !== stamp().slice(0, 4) ? '/' + dia.slice(2, 4) : '');

// Tela com os dados de um perfume.
export function ficha(id) {
  if (!Dados.get(id)) return null;
  let aberto = '';
  const box = el('div', { style: 'display:contents' });

  // Redesenha a ficha com os dados atuais.
  function refresh() {
    const perfume = Dados.get(id);
    if (!perfume) {
      go('colecao', { replace: true });
      return;
    }

    // Abre a edição.
    const edit = () => go('editar/' + id),
      temPiramide = NIVEIS.some(n => perfume.notas[n[0]].length);

    // Caixa de valor. Sem valor, vira botão para informar.
    const valor = (titulo, valor, vago) =>
      valor !== null
        ? el(
            'div',
            { class: 'valor' },
            el('small', { text: titulo }),
            el('span', { class: 'num', text: valor }),
          )
        : el(
            'button',
            { type: 'button', class: 'valor', onclick: edit },
            el('small', { text: titulo }),
            el('span', { class: 'num vago', text: vago }),
          );
    const capa = frame(perfume, 172, 'capa'),
      col = perfume.lista === 'colecao',
      dias = Dados.diasDeUso(perfume),
      hoje = perfume.usos[stamp()] > 0;
    capa.append(
      el(
        'div',
        { class: 'barra' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back(perfume.lista) },
          arrow('M15 5l-7 7 7 7'),
        ),
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Editar', onclick: edit },
          arrow(PEN, 20),
        ),
      ),
    );

    // Ação que altera o perfume. mudanca recebe o perfume atual e devolve os campos novos.
    const muda = mudanca =>
      executar(async () => {
        const atual = Dados.get(id);
        if (atual) await Dados.save({ ...atual, ...mudanca(atual) });
      });

    // Número com legenda (usos, último uso, por uso).
    const dado = (valor, titulo) =>
      el('div', {}, el('span', { class: 'num', text: valor }), el('small', { text: titulo }));

    // Linha de 5 níveis (fixação, projeção).
    const medida = (k, titulo, nomes) =>
      el(
        'div',
        { class: 'medida' },
        el('b', { text: titulo }),
        el(
          'span',
          { class: 'niveis', role: 'group', 'aria-label': titulo },
          nomes.map((n, i) =>
            el(
              'button',
              {
                type: 'button',
                'aria-label': n,
                'aria-pressed': String(i < perfume[k]),
                onclick: muda(atual => ({ [k]: atual[k] === i + 1 ? 0 : i + 1 })),
              },
              el('i'),
            ),
          ),
        ),
        el('span', { class: 'suave', text: perfume[k] ? nomes[perfume[k] - 1] : 'Toque para avaliar' }),
      );
    const custo =
      perfume.preco !== null && dias.length
        ? money(Math.round((perfume.preco / dias.length) * 100) / 100)
        : 'Sem dado';
    box.replaceChildren(
      capa,
      el(
        'div',
        { class: 'corpof' },
        el(
          'div',
          {},
          el('h1', { style: 'font-size:28px;line-height:33px', text: perfume.nome }),
          el('span', {
            class: 'suave',
            text: [resumo(perfume), Dados.fam(perfume).toLowerCase()].filter(Boolean).join(', '),
          }),
        ),
        col &&
          el(
            'div',
            { class: 'estrelas', role: 'group', 'aria-label': 'Minha nota' },
            [1, 2, 3, 4, 5].map(i =>
              el(
                'button',
                {
                  type: 'button',
                  'aria-label': `Nota ${i} de 5`,
                  'aria-pressed': String(i <= perfume.nota),
                  onclick: muda(atual => ({ nota: atual.nota === i ? 0 : i })),
                },
                el(
                  'svg',
                  {
                    viewBox: '0 0 24 24',
                    width: 26,
                    height: 26,
                    'aria-hidden': 'true',
                    stroke: '#8A5410',
                    'stroke-width': 1.6,
                    'stroke-linejoin': 'round',
                    fill: i <= perfume.nota ? '#F0C062' : 'none',
                  },
                  el('path', {
                    d: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.100 6.300L12 17.400l-5.600 3 1.100-6.300L3 9.700l6.200-.9z',
                  }),
                ),
              ),
            ),
          ),
        col &&
          el(
            'div',
            { class: 'dados' },
            dado(dias.length, dias.length === 1 ? 'uso' : 'usos'),
            dado(dias.length ? dataCurta(dias.at(-1)) : 'Nunca', 'último uso'),
            dado(custo, 'por uso'),
          ),
        el(
          'section',
          { class: 'caixa junto' },
          el('h2', { text: 'Pirâmide olfativa' }),
          temPiramide
            ? el(
                'div',
                { class: 'piramide' },
                NIVEIS.map(([k, nome, expl, cor]) =>
                  el(
                    'button',
                    {
                      type: 'button',
                      'aria-pressed': String(aberto === k),
                      onclick: () => {
                        aberto = aberto === k ? '' : k;
                        refresh();
                      },
                    },
                    el('i', { style: 'background:' + cor }),
                    el('b', { text: nome }),
                    el('span', { text: aberto === k ? expl : perfume.notas[k].join(', ') || 'Sem notas' }),
                  ),
                ),
              )
            : el(
                'div',
                { style: 'display:grid;gap:12px;padding-top:8px' },
                el('p', { class: 'suave', text: 'As notas deste perfume ainda não foram preenchidas.' }),
                botao(
                  '',
                  '',
                  'Preencher com IA',
                  executar(() => completa(id)),
                ),
                botao('neutro', '', 'Digitar as notas', edit),
              ),
        ),
        col &&
          el(
            'section',
            { class: 'caixa junto' },
            el('h2', { text: 'Na sua pele' }),
            medida('fixacao', 'Fixação', [
              'Até 2 horas',
              '2 a 4 horas',
              '4 a 6 horas',
              '6 a 8 horas',
              'Mais de 8 horas',
            ]),
            medida('projecao', 'Projeção', ['Muito suave', 'Suave', 'Moderada', 'Forte', 'Muito forte']),
          ),
        col &&
          el(
            'section',
            {},
            el('h2', { text: 'Quando usar', style: 'margin-bottom:10px' }),
            el(
              'div',
              { class: 'ocasioes' },
              Dados.OCASIOES.map(ocasiao =>
                el('button', {
                  type: 'button',
                  'aria-pressed': String(perfume.ocasioes.includes(ocasiao)),
                  text: ocasiao,
                  onclick: muda(atual => ({
                    ocasioes: atual.ocasioes.includes(ocasiao)
                      ? atual.ocasioes.filter(x => x !== ocasiao)
                      : [...atual.ocasioes, ocasiao],
                  })),
                }),
              ),
            ),
          ),
        col
          ? el(
              'div',
              { class: 'par' },
              valor(
                perfume.unidades > 1 ? 'Valor pago (total)' : 'Valor pago',
                perfume.preco === null ? null : money(perfume.preco),
                'Informar',
              ),
              valor(
                perfume.unidades > 1 ? 'Valor atual (cada)' : 'Valor atual',
                perfume.atual === null ? null : money(perfume.atual),
                'Informar',
              ),
            )
          : el(
              'div',
              { class: 'par' },
              valor('Preço', perfume.preco === null ? null : money(perfume.preco), 'Informar'),
              valor('Prioridade', perfume.prioridade[0].toUpperCase() + perfume.prioridade.slice(1)),
            ),
        perfume.obs &&
          el(
            'section',
            {},
            el('h2', { text: 'Observações', style: 'margin-bottom:6px' }),
            el('p', { class: 'obs', text: perfume.obs }),
          ),
      ),
      el(
        'div',
        { class: 'fixo' },
        col
          ? botao(
              hoje ? 'neutro' : '',
              CERTO,
              hoje ? 'Usado hoje. Desmarcar' : 'Usei hoje',
              executar(() => Dados.usar(id, !hoje, stamp(), contexto())),
            )
          : botao(
              '',
              CERTO,
              'Comprei',
              executar(() => comprei(perfume)),
            ),
      ),
    );
    [...box.childNodes].forEach(n => {
      if (n.nodeType === 3) n.remove();
    });
  }
  refresh();
  return { node: [box], refresh };
}

// Procura as notas de um perfume já salvo. Nunca troca notas que já existem.
async function completa(id, avisa = true) {
  const perfume = Dados.get(id);
  if (!perfume || !(await IA.hasKey())) {
    if (avisa) go('conexoes');
    return;
  }
  if (avisa) toast('Buscando as notas…');
  try {
    const achado = await IA.identify({ nome: perfume.nome, marca: perfume.marca }),
      atual = Dados.get(id);
    if (!atual || Dados.temNotas(atual)) return;
    if (!achado.temNotas) {
      if (avisa) toast('A IA não encontrou as notas. Confira nome e marca ou digite.');
      return;
    }
    await Dados.save({
      ...atual,
      familia: atual.familia || achado.familia,
      notas: { topo: achado.topo, coracao: achado.coracao, fundo: achado.fundo },
    });
    toast(`Pirâmide de ${atual.nome} preenchida pela IA. Confira as notas.`);
  } catch (erro) {
    if (avisa) throw erro;
  }
}

// Preenche a família (e as notas que faltarem) dos perfumes da coleção, um de cada vez.
// Perfumes da coleção sem família escolhida nem calculada.
const semFamilia = () => Dados.list('colecao').filter(perfume => !Dados.fam(perfume));

// Vai até 10 por vez e para no primeiro erro, dizendo quantos preencheu.
async function preencheFamilias() {
  if (!(await IA.hasKey())) {
    go('conexoes');
    return toast('Cole a chave do Gemini para preencher com a IA.');
  }
  const todos = semFamilia(),
    lista = todos.slice(0, 10);
  let feitos = 0,
    falha = '';
  for (const [i, perfume] of lista.entries()) {
    toast(`Preenchendo ${i + 1} de ${lista.length}: ${perfume.nome}`);
    try {
      const achado = await IA.identify({ nome: perfume.nome, marca: perfume.marca }),
        atual = Dados.get(perfume.id);
      if (!atual || atual.familia || !achado.familia) continue;
      await Dados.save({
        ...atual,
        familia: achado.familia,
        notas: Dados.temNotas(atual)
          ? atual.notas
          : { topo: achado.topo, coracao: achado.coracao, fundo: achado.fundo },
      });
      feitos++;
    } catch (erro) {
      falha = erro.message;
      break;
    } // sem internet, sem cota ou chave inválida: os próximos falhariam também
  }
  const resto = semFamilia().length;
  toast(
    (feitos
      ? `Família preenchida em ${plural(feitos, 'perfume', 'perfumes')}.`
      : falha
        ? ''
        : 'A IA não encontrou a família. Preencha em Editar.') +
      (falha
        ? ' ' + falha
        : feitos && resto
          ? ` ${resto === 1 ? 'Falta 1' : 'Faltam ' + resto}. Toque de novo para continuar.`
          : ''),
  );
}

// ---------- 3. Adicionar e editar ----------
let draft = null; // rascunho em memória: o botão Voltar por engano não perde o que foi digitado
const VAZIO = {
  lista: 'colecao',
  nome: '',
  marca: '',
  ml: null,
  preco: null,
  atual: null,
  familia: '',
  nota: 0,
  prioridade: 'média',
  notas: { topo: [], coracao: [], fundo: [] },
  obs: '',
  foto: '',
  unidades: 1,
  distintos: [],
  fixacao: 0,
  projecao: 0,
  ocasioes: [],
  usos: {},
  diario: {},
};

const VOLUMES = ['30', '50', '75', '100'];

// Ao sair do formulário sem salvar, oferece continuar.
export const leavingForm = to => {
  const pendente = draft;
  if (!pendente || !pendente.sujo || pendente.volta || pendente.rota === to) return;
  toast('Perfume não salvo.', 'Continuar', () => {
    pendente.volta = true;
    draft = pendente;
    go(pendente.rota);
  });
};

// Diz se o formulário está esperando a pessoa ligar a IA em Conexões.
const esperaIA = () => !!draft?.volta && draft.etapa === 'semchave' && history.state?.from === draft.rota;

// Tela Adicionar e Editar. As etapas são: foto, lendo, semchave e dados.
// rota identifica o rascunho; id é o perfume em edição; lista é onde o novo será guardado.
export function form(rota, id, lista) {
  const perfume = id ? Dados.get(id) : { ...VAZIO, lista: lista || 'colecao' };
  if (!perfume) return null;
  if (!(draft && draft.rota === rota && draft.volta))
    draft = {
      rota,
      sujo: false,
      etapa: id ? 'dados' : 'foto',
      url: '',
      buf: undefined,
      dica: '',
      alerta: false,
      status: '',
      faltaMl: false,
      auto: {},
      v: {
        lista: perfume.lista,
        nome: perfume.nome,
        marca: perfume.marca,
        ml: perfume.ml ? String(perfume.ml).replace('.', ',') : '',
        preco: moneyInput(perfume.preco),
        atual: moneyInput(perfume.atual),
        familia: perfume.familia,
        prioridade: perfume.prioridade,
        obs: perfume.obs,
        unidades: String(perfume.unidades),
        topo: perfume.notas.topo.join(', '),
        coracao: perfume.notas.coracao.join(', '),
        fundo: perfume.notas.fundo.join(', '),
      },
    };
  const rascunho = draft,
    valores = rascunho.v;
  rascunho.volta = false;
  let vivo = true,
    pedido = 0,
    ocupado = false,
    outro = !!valores.ml && !VOLUMES.includes(valores.ml);
  const root = el('div', { style: 'display:contents' });

  // Liga um campo ao rascunho: o que é digitado não se perde ao trocar de tela.
  const bind = (k, n) => {
    n.value = valores[k];
    n.addEventListener('input', () => {
      valores[k] = n.value;
      rascunho.sujo = true;
      n.removeAttribute('aria-invalid');
      n.parentNode.querySelector('.erro')?.remove();
    });
    return n;
  };

  // Campo de texto ligado ao rascunho.
  const inp = (k, props = {}) => bind(k, el('input', { autocomplete: 'off', ...props }));

  // Lista de opções ligada ao rascunho.
  const sel = (k, opts) =>
    bind(
      k,
      el(
        'select',
        {},
        opts.map(([a, b]) => el('option', { value: a, text: b })),
      ),
    );
  const entradas = {
    nome: inp('nome', { maxlength: 120, autocapitalize: 'words' }),
    marca: inp('marca', { maxlength: 80, autocapitalize: 'words' }),
    ml: inp('ml', { inputmode: 'decimal', placeholder: 'Volume em ml', 'aria-label': 'Outro volume, em ml' }),
    preco: inp('preco', { inputmode: 'decimal', placeholder: '0,00' }),
    atual: inp('atual', { inputmode: 'decimal', placeholder: '0,00' }),
    unidades: inp('unidades', { inputmode: 'numeric' }),
    familia: sel('familia', [['', 'Escolher'], ...Object.keys(Dados.FAMILIAS).map(f => [f, f])]),
    prioridade: sel(
      'prioridade',
      Dados.PRIORIDADES.map(x => [x, x[0].toUpperCase() + x.slice(1)]),
    ),
    obs: bind('obs', el('textarea', { rows: 3, maxlength: 1000 })),
  };
  const entradasNotas = {};
  for (const [k] of NIVEIS)
    entradasNotas[k] = bind(
      k,
      el('textarea', {
        rows: 1,
        placeholder: 'Separe por vírgulas',
        maxlength: 600,
        autocapitalize: 'sentences',
      }),
    );
  // Família vazia: o app define pelas notas e mostra qual é
  // Notas digitadas até agora, em listas.
  const pelasNotas = () => ({
    topo: splitNotes(valores.topo),
    coracao: splitNotes(valores.coracao),
    fundo: splitNotes(valores.fundo),
  });

  // Mostra a família calculada na primeira opção da lista.
  const autoFam = () => {
    const f = Dados.fam({ notas: pelasNotas() });
    entradas.familia.options[0].textContent = f ? `Pelas notas: ${f}` : 'Escolher';
  };
  for (const n of Object.values(entradasNotas)) n.addEventListener('input', autoFam);
  autoFam();

  // Preenche um campo do rascunho e da tela.
  const set = (k, t) => {
    valores[k] = t;
    (entradas[k] || entradasNotas[k]).value = t;
    if (entradasNotas[k]) autoFam();
  };

  // Foto
  // Diz se há foto no formulário.
  const temFoto = () => !!rascunho.buf || (rascunho.buf === undefined && !!perfume.foto),
    // Foto ou desenho do frasco, com o que está no formulário.
    quadro = (h, classe = '') =>
      frame(
        {
          id: id || 'novo',
          nome: valores.nome,
          familia: valores.familia || Dados.fam({ notas: pelasNotas() }) || (id ? '' : 'Âmbar'),
          foto: rascunho.buf === undefined ? perfume.foto : '',
        },
        h,
        classe,
        rascunho.url,
      );

  // Recebe a foto da câmera ou da galeria e, em um perfume novo, já identifica.
  const pega = async evento => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!arquivo) return;
    try {
      const foto = await shrinkPhoto(arquivo),
        grande = await photoForAI(arquivo).catch(() => null);
      if (rascunho.url) URL.revokeObjectURL(rascunho.url);
      rascunho.buf = foto;
      rascunho.grande = grande;
      rascunho.url = URL.createObjectURL(new Blob([foto], { type: 'image/jpeg' }));
      rascunho.sujo = true;
      rascunho.status = '';
      // Foto de outro perfume: limpa o que a IA tinha preenchido e você não mudou.
      if (!id) {
        for (const [chave, texto] of Object.entries(rascunho.auto))
          if (valores[chave] === texto) set(chave, '');
        rascunho.auto = {};
        rascunho.dica = '';
        rascunho.alerta = rascunho.faltaMl = false;
        outro = !!valores.ml && !VOLUMES.includes(valores.ml);
      }
      if (!vivo) return;
      if (id || valores.nome.trim()) return desenha();
      if (navigator.onLine === false) {
        rascunho.etapa = 'dados';
        rascunho.dica =
          'Sem internet para identificar. Preencha os dados ou toque em Identificar com IA mais tarde.';
        rascunho.alerta = true;
        return desenha();
      }
      if (rascunho.etapa === 'dados' && !(await IA.hasKey())) return desenha();
      identifica(true);
    } catch (erro) {
      fail(erro);
    }
  };
  const camera = el('input', {
      type: 'file',
      accept: 'image/*',
      capture: 'environment',
      class: 'arq',
      tabindex: -1,
      'aria-hidden': 'true',
      onchange: pega,
    }),
    galeria = el('input', {
      type: 'file',
      accept: 'image/*',
      class: 'arq',
      tabindex: -1,
      'aria-hidden': 'true',
      onchange: pega,
    });

  // Janela para tirar, escolher ou remover a foto.
  const trocaFoto = () => {
    const janela = el('dialog', { class: 'folha', 'aria-label': 'Foto do perfume' }),
      // Faz a ação e fecha a janela.
      fechaE = funcao => () => {
        funcao();
        janela.close();
      };
    janela.append(
      el(
        'div',
        { class: 'corpo' },
        el('h2', { text: 'Foto do perfume' }),
        el(
          'div',
          { class: 'botoes' },
          botao(
            '',
            CAM,
            'Tirar foto',
            fechaE(() => camera.click()),
          ),
          botao(
            'branco',
            GAL,
            'Escolher da galeria',
            fechaE(() => galeria.click()),
          ),
          temFoto() &&
            botao(
              'perigo',
              '',
              'Remover foto',
              fechaE(() => {
                if (rascunho.url) URL.revokeObjectURL(rascunho.url);
                rascunho.buf = null;
                rascunho.grande = null;
                rascunho.url = '';
                rascunho.status = '';
                rascunho.sujo = true;
                desenha();
              }),
            ),
          botao('neutro', '', 'Cancelar', () => janela.close()),
        ),
      ),
    );
    janela.addEventListener('close', () => janela.remove());
    fechaFora(janela);
    document.body.append(janela);
    janela.showModal();
  };

  // Volume
  const volumes = el('div', { class: 'volumes', role: 'group', 'aria-label': 'Volume' }),
    faltaMl = el('span', { class: 'falta', text: 'Não aparece na foto. Escolha o volume.' });

  // Botões de volume.
  const vol = () => {
    volumes.replaceChildren(
      ...[...VOLUMES, 'Outro'].map(n =>
        el('button', {
          type: 'button',
          'aria-pressed': String(n === 'Outro' ? outro : !outro && valores.ml === n),
          text: n === 'Outro' ? n : n + ' ml',
          onclick: () => {
            rascunho.sujo = true;
            rascunho.faltaMl = false;
            if (n === 'Outro') {
              outro = !outro;
              set('ml', '');
            } else {
              const igual = !outro && valores.ml === n;
              outro = false;
              set('ml', igual ? '' : n);
            }
            vol();
            if (outro) entradas.ml.focus();
          },
        }),
      ),
    );
    entradas.ml.hidden = !outro;
    faltaMl.hidden = !rascunho.faltaMl || !!valores.ml;
  };

  // Pirâmide
  // Diz se há alguma nota digitada.
  const temNotas = () => NIVEIS.some(([k]) => valores[k].trim());
  // Altura da linha acompanha o texto (o iPhone não faz isso sozinho).
  const ajusta = () =>
    requestAnimationFrame(() =>
      Object.values(entradasNotas).forEach(n => {
        n.style.height = 'auto';
        n.style.height = Math.max(48, n.scrollHeight) + 'px';
      }),
    );
  const acao = el('button', {
      type: 'button',
      class: 'link',
      onclick: () => {
        if (temNotas()) {
          rascunho.limpou = true;
          NIVEIS.forEach(([k]) => set(k, ''));
          rascunho.dica = '';
          rascunho.alerta = false;
          rascunho.sujo = true;
          mostra();
        } else identifica(false);
      },
    }),
    dica = el('p', { class: 'dica', role: 'status' });

  // Atualiza o botão e a dica da pirâmide.
  const mostra = () => {
    ajusta();
    acao.disabled = ocupado;
    acao.textContent = ocupado ? 'Identificando…' : temNotas() ? 'Limpar' : 'Identificar com IA';
    acao.classList.toggle('girando', ocupado);
    dica.textContent = ocupado
      ? rascunho.passo || 'Procurando o perfume e as notas.'
      : rascunho.dica ||
        (temNotas()
          ? 'Toque em uma linha para corrigir.'
          : 'Escreva nome e marca: a IA preenche a pirâmide sozinha. Você também pode digitar.');
    dica.classList.toggle('alerta', !ocupado && rascunho.alerta);
  };
  Object.values(entradasNotas).forEach(n =>
    n.addEventListener('input', () => {
      rascunho.dica = '';
      rascunho.alerta = false;
      mostra();
    }),
  );

  // cheia: mostra a tela "Identificando…"; senão, só avisa na pirâmide
  async function identifica(cheia) {
    const foto =
      rascunho.buf === undefined ? (perfume.foto ? await Dados.getPhoto(perfume.foto) : null) : rascunho.buf;
    if (!valores.nome.trim() && !foto) {
      toast('Tire uma foto ou escreva o nome do perfume.');
      entradas.nome.focus();
      return;
    }
    if (!(await IA.hasKey())) {
      if (!vivo) return;
      rascunho.etapa = 'semchave';
      desenha();
      scrollTo(0, 0);
      return;
    }
    const numero = ++pedido;
    rascunho.busca = quem();
    rascunho.passo = '';
    ocupado = true;
    if (cheia) {
      rascunho.etapa = 'lendo';
      if (vivo) {
        desenha();
        scrollTo(0, 0);
      }
    } else mostra();
    try {
      const achado = await IA.identify({
        nome: valores.nome.trim(),
        marca: valores.marca.trim(),
        foto:
          valores.nome.trim() && valores.marca.trim() && valores.ml && !cheia
            ? null
            : foto && (rascunho.grande || foto),
        aoLer: erro => {
          if (numero !== pedido) return;
          rascunho.passo = `Achei ${valores.nome.trim() || erro.nome}. Buscando as notas.`;
          if (vivo) rascunho.etapa === 'lendo' ? desenha() : mostra();
        },
        aoEsperar: () => {
          if (numero !== pedido || rascunho.passo.startsWith('Achei')) return;
          rascunho.passo = 'O Gemini está lento agora. Tentando outro caminho.';
          if (vivo) rascunho.etapa === 'lendo' ? desenha() : mostra();
        },
      });
      if (numero !== pedido) return;
      if (!achado.achou) {
        rascunho.status = 'nao';
        rascunho.alerta = true;
        rascunho.dica = 'A IA não reconheceu este perfume. Confira nome e marca ou digite as notas.';
      } else {
        // Preenche um campo só se estiver vazio, e lembra que foi a IA.
        const poe = (chave, texto) => {
          if (!valores[chave].trim() && texto) {
            set(chave, texto);
            rascunho.auto[chave] = texto;
          }
        };
        poe('nome', achado.nome);
        poe('marca', achado.marca);
        poe('familia', achado.familia);
        if (!outro) poe('ml', achado.ml ? String(achado.ml).replace('.', ',') : '');
        outro = outro || (!!valores.ml && !VOLUMES.includes(valores.ml));
        rascunho.faltaMl = !!foto && !valores.ml;
        if (!temNotas()) NIVEIS.forEach(([k]) => poe(k, achado[k].join(', ')));
        rascunho.busca = quem();
        rascunho.sujo = true;
        rascunho.alerta = achado.certeza !== 'alta';
        rascunho.status = rascunho.alerta ? 'duvida' : 'ok';
        rascunho.dica = rascunho.alerta
          ? 'A IA não tem certeza. Confira o nome e as notas antes de salvar.'
          : 'Preenchida pela IA, que pode errar. Toque em uma linha para corrigir.';
        if (!achado.temNotas && !temNotas()) {
          rascunho.status = 'parcial';
          rascunho.alerta = true;
          rascunho.dica =
            'Não encontrei as notas deste perfume. Confira o nome e a marca ou digite as notas.';
        }
      }
    } catch (erro) {
      if (numero !== pedido) return;
      rascunho.status = 'erro';
      rascunho.dica = erro.message;
      rascunho.alerta = true;
    } finally {
      if (numero === pedido) {
        ocupado = false;
        if (rascunho.etapa === 'lendo') rascunho.etapa = 'dados';
        if (vivo) {
          desenha();
          if (cheia) scrollTo(0, 0);
        }
      }
    }
  }

  // Terminou de escrever nome e marca: preenche a pirâmide sozinho.
  // Nome e marca atuais, para saber se a IA já procurou por eles.
  const quem = () => norm(valores.nome) + '|' + norm(valores.marca);

  // Chamada ao sair dos campos Nome e Marca.
  async function sozinho() {
    if (
      !vivo ||
      ocupado ||
      rascunho.etapa !== 'dados' ||
      rascunho.limpou ||
      valores.nome.trim().length < 3 ||
      rascunho.busca === quem() ||
      [entradas.nome, entradas.marca].includes(document.activeElement) ||
      navigator.onLine === false
    )
      return;
    if (id && temNotas()) return;
    // Notas que vieram da IA para outro nome são trocadas; as que você digitou ficam.
    if (temNotas()) {
      if (!NIVEIS.every(([k]) => valores[k] === (rascunho.auto[k] || ''))) return;
      for (const k of ['topo', 'coracao', 'fundo', 'familia'])
        if (rascunho.auto[k] && valores[k] === rascunho.auto[k]) {
          set(k, '');
          delete rascunho.auto[k];
        }
    }
    if (await IA.hasKey()) {
      if (vivo && !ocupado) identifica(false);
    } else {
      rascunho.dica = 'Para a IA preencher a pirâmide, toque em Identificar com IA e cole a chave gratuita.';
      rascunho.alerta = false;
      mostra();
    }
  }
  for (const k of ['nome', 'marca']) entradas[k].addEventListener('blur', () => setTimeout(sozinho, 500));

  // Já tenho / Quero comprar
  const salvar = el('button', { type: 'button', class: 'btn' }),
    fAtual = campo('Valor atual (R$)', entradas.atual),
    fPrior = campo('Prioridade', entradas.prioridade),
    fUn = campo('Unidades', entradas.unidades),
    rotPreco = el('span', {});
  const lados = [];
  // Botões "Já tenho" e "Quero comprar".
  const dupla = () => {
    const b = ['colecao', 'desejos'].map(l =>
      el('button', {
        type: 'button',
        text: l === 'colecao' ? 'Já tenho' : 'Quero comprar',
        onclick: () => {
          rascunho.sujo = true;
          troca(l);
        },
      }),
    );
    lados.push(b);
    return el('div', { class: 'dupla', role: 'group', 'aria-label': 'Onde guardar' }, b);
  };

  // Escolhe a lista e mostra os campos que servem para ela.
  const troca = l => {
    valores.lista = l;
    lados.forEach(b =>
      b.forEach((x, i) => x.setAttribute('aria-pressed', String((i === 0) === (l === 'colecao')))),
    );
    fAtual.hidden = l !== 'colecao';
    fPrior.hidden = l !== 'desejos';
    rot();
    salvar.textContent = id
      ? 'Salvar alterações'
      : l === 'colecao'
        ? 'Salvar na coleção'
        : 'Salvar nos desejos';
  };

  // Rótulo do valor: total, quando há mais de uma unidade.
  const rot = () => {
    rotPreco.textContent = Number(valores.unidades) > 1 ? 'Valor total (R$)' : 'Valor (R$)';
  };
  entradas.unidades.addEventListener('input', rot);

  // Mostra o erro embaixo do campo e leva até ele.
  const erro = (k, msg) => {
    const n = entradas[k];
    n.setAttribute('aria-invalid', 'true');
    if (!n.parentNode.querySelector('.erro')) n.parentNode.append(el('span', { class: 'erro', text: msg }));
    if (n.closest('details')) n.closest('details').open = true;
    n.focus();
  };

  // Grava a foto nova. Devolve o id, '' se foi removida, ou undefined se não mudou.
  const guarda = async () =>
    rascunho.buf === null ? '' : rascunho.buf ? Dados.putPhoto(rascunho.buf) : undefined;

  // Fecha o formulário com uma mensagem.
  const fim = (msg, para) => {
    pedido++;
    draft = null;
    toast(msg);
    leaveTo(para);
    if (rascunho.url) URL.revokeObjectURL(rascunho.url);
  };
  salvar.addEventListener(
    'click',
    executar(async () => {
      if (!valores.nome.trim()) return erro('nome', 'Escreva o nome');
      const numeros = {};
      for (const k of ['atual', 'preco', 'ml']) {
        numeros[k] = parseMoney(valores[k]);
        if (Number.isNaN(numeros[k])) return erro(k, 'Use só números');
      }
      if (numeros.ml === 0) numeros.ml = null;
      const unidades = Number(valores.unidades.trim() || 1);
      if (!Number.isInteger(unidades) || unidades < 1 || unidades > 999)
        return erro('unidades', 'Use um número inteiro');
      const base = id ? Dados.get(id) || perfume : perfume,
        campos = {
          id,
          lista: valores.lista,
          nome: valores.nome.trim(),
          marca: valores.marca.trim(),
          ...numeros,
          unidades: unidades,
          familia: valores.familia,
          prioridade: valores.prioridade,
          obs: valores.obs,
          notas: {
            topo: splitNotes(valores.topo),
            coracao: splitNotes(valores.coracao),
            fundo: splitNotes(valores.fundo),
          },
        },
        novo = { ...base, ...campos };
      if (rascunho.buf !== undefined) novo.foto = '';
      const mudou =
          !id || Dados.chave(base) !== Dados.chave(novo) || base.lista !== novo.lista || base.ml !== novo.ml,
        repetido = mudou ? Dados.igual(novo, novo.lista, id) : null,
        tenho = mudou && !repetido && novo.lista === 'desejos' ? Dados.igual(novo, 'colecao', id) : null;
      if (tenho) {
        const escolha = await ask({
          cls: 'folha',
          title: 'Você já tem este perfume',
          body: [
            `${tenho.nome} está na sua coleção${tenho.unidades > 1 ? `, com ${tenho.unidades} unidades` : ''}. Quer comprar outro?`,
          ],
          buttons: [
            { label: 'Sim, quero mais um', value: 'ok' },
            { label: 'Não, foi engano', value: 'engano', kind: 'neutro' },
          ],
        });
        if (!escolha) return;
        if (escolha === 'engano') {
          if (!id) leaveTo('desejos');
          return;
        }
      }
      if (repetido) {
        const escolha = await pergunta({ a: repetido, b: novo, urlB: rascunho.url, onde: novo.lista });
        if (!escolha) return;
        if (escolha === 'engano') {
          if (!id) leaveTo(novo.lista);
          return;
        }
        if (escolha === 'juntar') {
          const alvo = Dados.get(repetido.id);
          if (!alvo) throw Error('Este perfume mudou no outro celular. Tente de novo.');
          const f = await guarda();
          if (f !== undefined) novo.foto = f;
          const unido = Dados.juntar(Dados.get(alvo.id) || alvo, {
            ...novo,
            usos: Dados.get(id)?.usos || novo.usos,
            diario: Dados.get(id)?.diario || novo.diario,
          });
          await Dados.mudar([unido], id ? [id] : []);
          return fim(`${unido.nome}: agora são ${unido.unidades} unidades.`, id ? unido.lista : novo.lista);
        }
        novo.distintos = [...(base.distintos || []), repetido.id];
      }
      const f = await guarda();
      // O que não está no formulário (nota, ocasiões, usos) vale como está agora, e não como estava ao abrir a janela.
      const final = {
        ...novo,
        ...(Dados.get(id) || {}),
        ...campos,
        foto: f !== undefined ? f : (Dados.get(id) || novo).foto,
        distintos: novo.distintos,
      };
      const salvo = await Dados.save(final);
      if (!Dados.temNotas(salvo) && !rascunho.limpou && (ocupado || rascunho.busca !== quem()))
        completa(salvo.id, false);
      fim(
        id
          ? 'Alterações salvas.'
          : valores.lista === 'colecao'
            ? 'Perfume salvo na coleção.'
            : 'Perfume salvo nos desejos.',
        id && history.state?.from === 'ficha/' + id ? 'ficha/' + id : valores.lista,
      );
    }),
  );
  const excluir = botao(
    'perigo',
    '',
    'Excluir',
    executar(async () => {
      const atual = Dados.get(id);
      if (
        !atual ||
        !(await confirmBox('Excluir perfume?', `${atual.nome} sai dos dois celulares.`, 'Excluir', 'perigo'))
      )
        return;
      await Dados.remove(id);
      draft = null;
      go(atual.lista, { replace: true });
      toast('Perfume excluído.', 'Desfazer', () => Dados.save(atual));
    }),
  );

  const SITUACAO = {
    ok: ['Identificado pela IA', 'Confira os dados antes de salvar.'],
    duvida: ['A IA não tem certeza', 'Confira nome, marca e notas.'],
    parcial: ['Li nome e marca', 'Faltam as notas.'],
    nao: ['Não reconhecido', 'Preencha os dados abaixo.'],
    erro: ['Não identificado', 'Preencha os dados ou tente de novo.'],
  };
  const topo = el(
    'div',
    { class: 'linha' },
    el('h1', { class: 'menor', text: id ? 'Editar perfume' : 'Novo perfume' }),
    el('button', {
      type: 'button',
      class: 'link',
      style: 'color:var(--suave);font-size:16px',
      text: 'Cancelar',
      onclick: () => back(perfume.lista),
    }),
  );
  const cartaoFoto = el('div', { class: 'fotoform' }),
    partes = el(
      'div',
      { style: 'display:contents' },
      cartaoFoto,
      dupla(),
      el('div', { class: 'par nm' }, campo('Nome', entradas.nome), campo('Marca', entradas.marca)),
      el('div', { class: 'campo' }, el('span', { text: 'Volume' }), volumes, entradas.ml, faltaMl),
      campo(rotPreco, entradas.preco),
      el(
        'section',
        { class: 'caixa notas' },
        el('div', { class: 'linha' }, el('h2', { style: 'font-size:19px', text: 'Pirâmide olfativa' }), acao),
        NIVEIS.map(([k, nome]) => el('label', { class: 'nota' }, nome, entradasNotas[k], arrow(PEN, 18))),
        dica,
      ),
      el(
        'details',
        { open: !!id },
        el('summary', { text: 'Mais detalhes' }),
        el(
          'div',
          {},
          el('div', { class: 'par' }, campo('Família', entradas.familia), fUn, fAtual, fPrior),
          campo('Observações', entradas.obs),
        ),
      ),
      el('div', { class: 'fixo' + (id ? ' dois' : '') }, id && excluir, salvar),
    );
  const duplaFoto = dupla(),
    cena = el('div', { style: 'display:contents' }),
    // Desiste da IA e vai para os campos.
    digitar = () => {
      pedido++;
      ocupado = false;
      rascunho.etapa = 'dados';
      desenha();
      scrollTo(0, 0);
    };

  // Desenha a etapa atual.
  function desenha() {
    const e = rascunho.etapa;
    if (e === 'dados') {
      const s = SITUACAO[rascunho.status];
      cartaoFoto.replaceChildren(
        quadro(74),
        el(
          'div',
          {},
          (s &&
            el(
              'b',
              { class: 'sit ' + (rascunho.status === 'ok' ? 'ok' : '') },
              rascunho.status === 'ok' && arrow(CERTO),
              s[0],
            )) ||
            '',
          s
            ? el('span', {
                class: 'suave pequeno',
                text: (rascunho.status === 'erro' && rascunho.dica) || s[1],
              })
            : '',
          (rascunho.status === 'erro' || rascunho.status === 'nao') && temFoto()
            ? el('button', {
                type: 'button',
                class: 'link',
                text: 'Tentar de novo',
                onclick: () => identifica(true),
              })
            : '',
          temFoto()
            ? el('button', { type: 'button', class: 'link', text: 'Trocar foto', onclick: trocaFoto })
            : botao('branco', CAM, 'Colocar foto', trocaFoto),
        ),
      );
      vol();
      mostra();
      if (root.lastChild !== partes) root.replaceChildren(topo, camera, galeria, partes);
    } else if (e === 'semchave') {
      cena.replaceChildren(
        quadro(170, 'alto'),
        el(
          'section',
          { class: 'caixa' },
          el('h2', { style: 'font-size:24px;line-height:28px', text: 'Falta ligar a IA' }),
          el('p', {
            class: 'texto',
            text: `Para o app reconhecer o perfume, cole uma vez a chave gratuita do Gemini neste celular. ${temFoto() ? 'Sua foto fica guardada enquanto isso.' : 'O que você digitou fica guardado enquanto isso.'}`,
          }),
          botao('', '', 'Ligar a IA agora', () => {
            rascunho.volta = true;
            go('conexoes');
          }),
          botao('neutro', '', 'Digitar eu mesmo', digitar),
        ),
      );
      root.replaceChildren(topo, camera, galeria, cena);
    } else {
      const lendo = e === 'lendo';
      cena.replaceChildren(
        duplaFoto,
        el(
          'div',
          { class: 'cena', role: 'status' },
          quadro(200, 'alto'),
          el('h2', { class: lendo ? 'girando' : '', text: lendo ? 'Identificando…' : 'Mostre o perfume' }),
          el('p', {
            class: 'texto',
            text: lendo
              ? rascunho.passo || 'Lendo nome, marca, volume e notas.'
              : 'Fotografe o frasco ou a caixa. O app preenche o resto.',
          }),
        ),
        ...(lendo
          ? []
          : [
              botao('', CAM, 'Tirar foto', () => camera.click()),
              botao('branco', GAL, 'Escolher da galeria', () => galeria.click()),
            ]),
        el('button', {
          type: 'button',
          class: 'link',
          text: lendo ? 'Digitar eu mesmo' : 'Digitar sem foto',
          onclick: digitar,
        }),
      );
      root.replaceChildren(topo, camera, galeria, cena);
    }
  }
  troca(valores.lista);
  desenha();
  // Voltou de Conexões com a IA ligada: continua de onde parou.
  if (rascunho.etapa === 'semchave')
    IA.hasKey().then(k => {
      if (k && vivo) identifica(true);
    });
  return {
    node: [root],
    refresh() {},
    leave() {
      vivo = false;
      if (rascunho.etapa === 'lendo') {
        pedido++;
        rascunho.etapa = 'dados';
      }
    },
  };
}

// ---------- 4. Desejos ----------
// Janela "Você comprou!": passa um desejo para a coleção.
async function comprei(perfume) {
  const pago = el('input', {
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: '0,00',
    value: moneyInput(perfume.preco),
  });
  const resposta = await ask({
    cls: 'folha',
    title: 'Você comprou!',
    body: [
      'Confira os dados para salvar na coleção.',
      el(
        'div',
        { class: 'item' },
        frame(perfume, 76),
        el(
          'div',
          { class: 'info', style: 'justify-content:center;gap:0' },
          el('strong', { text: perfume.nome }),
          el('span', { class: 'suave', text: resumo(perfume) }),
          perfume.preco !== null &&
            el('span', { class: 'suave', text: 'Preço nos desejos: ' + money(perfume.preco) }),
        ),
      ),
      campo('Quanto você pagou? (R$)', pago),
    ],
    buttons: [
      { label: 'Salvar na coleção', value: 'ok' },
      { label: 'Ainda não comprei', value: '', kind: 'neutro' },
    ],
  });
  if (resposta !== 'ok') return;
  const valorPago = parseMoney(pago.value);
  let atual = structuredClone(Dados.get(perfume.id));
  if (!atual) return;
  if (Number.isNaN(valorPago)) return toast('Use só números no valor.');
  let novo = { ...atual, lista: 'colecao', preco: valorPago };
  const repetido = Dados.igual(novo, 'colecao', perfume.id);
  try {
    if (repetido) {
      const existente = structuredClone(repetido),
        escolha = await pergunta({ a: existente, b: novo, onde: 'colecao' });
      if (!escolha || escolha === 'engano') return;
      // Relê: pode ter mudado no outro celular enquanto a janela estava aberta.
      atual = structuredClone(Dados.get(perfume.id));
      const alvo = structuredClone(Dados.get(existente.id));
      if (!atual || !alvo) return toast('Este perfume mudou no outro celular. Tente de novo.');
      novo = { ...atual, lista: 'colecao', preco: valorPago };
      if (escolha === 'juntar') {
        const unido = Dados.juntar(alvo, novo);
        await Dados.mudar([unido], [atual.id]);
        return toast(`${unido.nome}: agora são ${unido.unidades} unidades.`, 'Desfazer', () =>
          Dados.mudar([alvo, atual], [], unido),
        );
      }
      novo.distintos = [...atual.distintos, existente.id];
    }
    await Dados.save(novo);
    toast(perfume.nome + ' foi para a coleção.', 'Desfazer', () => Dados.save(atual));
  } catch (erro) {
    fail(erro);
  }
}

// Tela Desejos.
export function desejos() {
  const total = el('div', { class: 'total claro' }),
    chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filtros' }),
    aviso = el('div', { style: 'display:contents' }),
    corpo = el('div', { style: 'display:contents' }),
    modo = modos('desejos', 'Quero comprar', () => refresh());

  // Redesenha a tela.
  function refresh() {
    const lista = Dados.list('desejos'),
      todos = modo.ordena(filtraMarcas([...lista], 'desejos')), // só os das marcas escolhidas
      marcas = nomeDoFiltro(lista, 'desejos'),
      rotulo = marcas ? 'Para comprar: ' + marcas : 'Para comprar todos',
      botoesMarca = botoesDeMarca(lista, 'desejos', refresh),
      semPreco = todos.filter(perfume => perfume.preco === null).length;
    total.hidden = modo.topo.lastChild.hidden = !todos.length;
    total.replaceChildren(
      el(
        'div',
        {},
        el('small', { text: semPreco ? `${rotulo} (${semPreco} sem preço)` : rotulo }),
        el('span', { class: 'num', text: money(somaPrecos(todos)) }),
      ),
      el('b', { text: plural(todos.length, 'perfume', 'perfumes') }),
    );
    chips.hidden = !botoesMarca.length;
    chips.replaceChildren(...botoesMarca);
    aviso.replaceChildren(...[avisoRepetidos('desejos')].filter(Boolean));
    if (!todos.length)
      corpo.replaceChildren(
        el(
          'div',
          { class: 'vazio' },
          el('h2', { text: 'Nenhum desejo ainda' }),
          el('p', { text: 'Guarde aqui os perfumes que quer comprar, com preço e prioridade.' }),
          el('a', { class: 'btn', href: '#novo/desejos', text: 'Adicionar desejo' }),
        ),
      );
    else if (modo.lista)
      corpo.replaceChildren(
        modo.ordem,
        el(
          'div',
          { class: 'tabela' },
          todos.map(perfume =>
            linha(
              perfume,
              perfume.prioridade,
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
        ),
        el('p', { class: 'legenda' }, arrow(CERTO, 18), 'Comprei: passa para a coleção'),
      );
    else
      corpo.replaceChildren(
        ...todos.map(perfume =>
          el(
            'div',
            { class: 'desejo' },
            el(
              'a',
              { class: 'item', href: '#ficha/' + perfume.id },
              frame(perfume, 78),
              el(
                'div',
                { class: 'info', style: 'justify-content:center;gap:1px' },
                el('strong', { text: perfume.nome }),
                el('span', { class: 'suave', text: resumo(perfume) }),
                el('span', { class: 'suave', text: 'Prioridade ' + perfume.prioridade }),
                el('span', {
                  class: 'num',
                  text: perfume.preco === null ? 'Sem preço' : money(perfume.preco),
                }),
              ),
            ),
            el(
              'div',
              { class: 'par' },
              el('a', { class: 'btn neutro', href: '#editar/' + perfume.id }, arrow(PEN, 18), 'Editar'),
              botao(
                '',
                CERTO,
                'Comprei',
                executar(() => comprei(perfume)),
              ),
            ),
          ),
        ),
      );
  }
  refresh();
  return { node: [revisao(), modo.topo, total, chips, aviso, corpo], refresh };
}

// ---------- 5. Ajustes e backup ----------
// Botão "Procurar atualização".
async function procuraVersao() {
  toast('Procurando atualização…');
  const { texto, pronta } = await Atualiza.procuraAgora();
  toast(texto, pronta ? 'Atualizar' : '', Atualiza.instala);
}

// Pergunta como restaurar e aplica. src vem de read() ou de openVersion().
async function restaura(origemDosDados, origem) {
  const modo = await ask({
    title: 'Restaurar backup',
    body: [
      `${origem} tem ${plural(origemDosDados.perfumes.filter(perfume => !perfume.excluido).length, 'perfume', 'perfumes')}.` +
        (origemDosDados.ignored
          ? ` ${plural(origemDosDados.ignored, 'item inválido será ignorado', 'itens inválidos serão ignorados')}.`
          : ''),
      'Juntar traz o que falta e mantém o que você já tem. Substituir deixa a coleção exatamente como no backup, nos dois celulares.',
    ],
    buttons: [
      { label: 'Juntar', value: 'juntar' },
      { label: 'Substituir tudo', value: 'trocar', kind: 'branco' },
      { label: 'Cancelar', value: '', kind: 'neutro' },
    ],
  });
  if (!modo) return;
  toast('Restaurando…');
  const antes = Dados.liveCopy(),
    ruins = (await origemDosDados.photos()) || 0;
  Sync.allowOverwrite();
  await (modo === 'trocar'
    ? Dados.replaceAll(origemDosDados.perfumes)
    : Dados.joinFile(origemDosDados.perfumes));
  toast(
    'Backup restaurado.' +
      (ruins
        ? ` ${plural(ruins, 'foto estava danificada e ficou', 'fotos estavam danificadas e ficaram')} de fora.`
        : ''),
    'Desfazer',
    () => Dados.replaceAll(antes),
  );
}

// Tela Ajustes.
export function backup() {
  const estado = el('section', { class: 'estado', 'aria-live': 'polite' }),
    auto = el(
      'button',
      {
        type: 'button',
        class: 'chave',
        role: 'switch',
        'aria-label': 'Sincronização automática',
        onclick: () => Sync.setAuto(!Sync.state.auto),
      },
      el('i'),
    ),
    autoBox = el(
      'div',
      { class: 'caixa' },
      el(
        'div',
        { class: 'linha' },
        el(
          'div',
          {},
          el('b', { text: 'Sincronização automática' }),
          el('p', { class: 'suave pequeno', text: 'Pelo repositório particular, a cada alteração' }),
        ),
        auto,
      ),
    );
  const datas = el('div', { class: 'datas' }),
    hist = el('section', {}, el('h2', { text: 'Backups anteriores', style: 'margin-bottom:4px' }), datas);
  let carregou = '';
  const arq = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'arq',
    tabindex: -1,
    'aria-hidden': 'true',
    onchange: async erro => {
      const comFoto = erro.target.files[0];
      erro.target.value = '';
      if (comFoto)
        try {
          await restaura(await Arquivo.read(comFoto), 'O arquivo');
        } catch (texto) {
          fail(texto);
        }
    },
  });

  // Carrega a lista de backups anteriores, uma vez a cada sincronização.
  async function lista() {
    const key = Sync.state.conf ? Sync.state.conf.repo + Sync.state.last : '';
    if (!key || key === carregou || Sync.state.busy) return;
    carregou = key;
    try {
      const versoes = await Sync.history();
      datas.replaceChildren(
        ...(versoes.length
          ? versoes.map(versao =>
              el(
                'button',
                {
                  type: 'button',
                  onclick: executar(async () => {
                    const quando = when(versao.date);
                    toast('Abrindo o backup…');
                    const conteudo = await Sync.openVersion(versao.sha);
                    await restaura(conteudo, 'O backup de ' + quando);
                  }),
                },
                el('b', { text: when(versao.date).replace(/^./, c => c.toUpperCase()) }),
                el('span', { class: 'suave', text: versao.label }),
              ),
            )
          : [el('p', { class: 'suave', text: 'Ainda não há backups.' })]),
      );
    } catch (erro) {
      carregou = '';
      if (!datas.children.length) datas.replaceChildren(el('p', { class: 'suave', text: erro.message }));
    }
  }

  // Atualiza a situação do backup.
  async function refresh() {
    const estadoAtual = Sync.state,
      perfumes = Dados.all().filter(p => !p.excluido),
      comFoto = perfumes.filter(p => p.foto).length;
    let titulo,
      texto,
      textoDoBotao = 'Sincronizar agora',
      acao = executar(async () => {
        await Sync.sync();
        toast('Tudo sincronizado.');
      });
    if (!estadoAtual.conf) {
      titulo = 'Só neste celular';
      texto = 'Conecte ao GitHub para ter backup automático e usar a coleção nos dois celulares.';
      textoDoBotao = 'Ligar o backup';
      acao = () => go('guiado');
    } else if (estadoAtual.busy) {
      titulo = 'Sincronizando…';
      texto = 'Pode continuar usando o app.';
    } else if (estadoAtual.kind === 'key') {
      titulo = 'Precisa de atenção';
      texto = estadoAtual.error;
      textoDoBotao = 'Corrigir passo a passo';
      acao = () => go('guiado');
    } else if (estadoAtual.error) {
      titulo = estadoAtual.dirty ? 'Falta enviar' : 'Não sincronizado';
      texto = estadoAtual.error;
      textoDoBotao = 'Tentar de novo';
    } else if (estadoAtual.dirty) {
      titulo = 'Falta enviar';
      texto = 'Há alterações salvas só neste celular.';
    } else {
      titulo = 'Tudo salvo';
      texto =
        `Sincronizado ${when(estadoAtual.last)}. ${plural(perfumes.length, 'perfume', 'perfumes')} e ${plural(comFoto, 'foto', 'fotos')}.` +
        (estadoAtual.ruins
          ? ` ${plural(estadoAtual.ruins, 'foto está danificada', 'fotos estão danificadas')} no GitHub: coloque a foto de novo em Editar.`
          : '');
    }
    estado.replaceChildren(
      el('div', {}, el('h2', { text: titulo }), el('p', { text: texto })),
      el('button', {
        type: 'button',
        class: 'btn ambar',
        text: textoDoBotao,
        disabled: estadoAtual.busy,
        onclick: acao,
      }),
    );
    autoBox.hidden = hist.hidden = !estadoAtual.conf;
    auto.setAttribute('aria-checked', String(estadoAtual.auto));
    lista();
  }
  const salvar = executar(async () => {
    toast('Preparando o arquivo…');
    const textoDoBotao = await Arquivo.build();
    const mb = (textoDoBotao.file.size / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    const resultado = await new Promise(done => {
      const ok = el('button', { type: 'button', class: 'btn', text: 'Salvar arquivo' });
      let feito = '';
      ok.addEventListener('click', () => {
        Arquivo.deliver(textoDoBotao.file)
          .then(m => {
            feito = m;
            janela.close();
          })
          .catch(erro => {
            fail(erro);
            janela.close();
          });
      });
      const janela = el(
        'dialog',
        { 'aria-label': 'Arquivo pronto' },
        el(
          'div',
          { class: 'corpo' },
          el('h2', { text: 'Arquivo pronto' }),
          el('p', {
            text: `${plural(textoDoBotao.perfumes, 'perfume', 'perfumes')} e ${plural(textoDoBotao.fotos, 'foto', 'fotos')}, ${mb} MB. Guarde em Arquivos, no OneDrive ou onde preferir.`,
          }),
          el(
            'div',
            { class: 'botoes' },
            ok,
            el('button', {
              type: 'button',
              class: 'btn neutro',
              text: 'Cancelar',
              onclick: () => janela.close(),
            }),
          ),
        ),
      );
      janela.addEventListener('close', () => {
        janela.remove();
        done(feito);
      });
      fechaFora(janela);
      document.body.append(janela);
      janela.showModal();
    });
    if (resultado) toast(resultado);
  });
  refresh();
  return {
    node: [
      revisao(),
      el('h1', { text: 'Ajustes' }),
      el('h2', { text: 'Backup' }),
      estado,
      autoBox,
      el(
        'div',
        { class: 'par' },
        el(
          'button',
          { type: 'button', class: 'acao', onclick: salvar },
          el('b', { text: 'Salvar arquivo' }),
          el('span', { class: 'suave pequeno', text: 'Guarda dados e fotos no celular ou na nuvem' }),
        ),
        el(
          'button',
          { type: 'button', class: 'acao', onclick: () => arq.click() },
          el('b', { text: 'Restaurar' }),
          el('span', { class: 'suave pequeno', text: 'Recupera tudo de um arquivo salvo' }),
        ),
      ),
      arq,
      el(
        'a',
        { class: 'ir linha', href: '#conexoes' },
        'Conexões do GitHub e da IA',
        arrow('M9 5l7 7-7 7', 20),
      ),
      el('a', { class: 'ir linha', href: '#aprendi' }, 'O que aprendi', arrow('M9 5l7 7-7 7', 20)),
      el('a', { class: 'ir linha', href: '#clima' }, 'Clima e cidade', arrow('M9 5l7 7-7 7', 20)),
      el(
        'button',
        { type: 'button', class: 'ir linha', onclick: executar(procuraVersao) },
        'Procurar atualização',
        el('span', { class: 'suave', text: self.APP_VERSION }),
      ),
      hist,
      el('p', { class: 'versao', text: `Meus Perfumes, revisão ${self.APP_VERSION} de ${self.APP_DATE}` }),
    ],
    refresh,
  };
}

// ---------- 6. Conexões ----------
// Janela com o passo a passo de uma chave (textos em ajuda.js).
function ajuda(qual) {
  const texto = AJUDA[qual];
  return ask({
    title: texto.titulo,
    body: [
      el(
        'ol',
        {},
        texto.passos.map(passo => el('li', { text: passo })),
      ),
      texto.aviso && el('p', { text: texto.aviso }),
      el('a', {
        class: 'btn ambar',
        href: texto.link,
        target: '_blank',
        rel: 'noopener noreferrer',
        text: texto.botao,
      }),
    ].filter(Boolean),
    buttons: [{ label: 'Fechar', value: '', kind: 'neutro' }],
  });
}

// Tela Conexões: chaves do GitHub e do Gemini.
export function conexoes() {
  const user = location.hostname.endsWith('.github.io')
    ? location.hostname.split('.')[0]
    : 'fjazevedoltda-hub';

  // Campo que esconde o que é colado. Não usa type="password" para o celular não oferecer salvar a chave.
  const segredo = () =>
    el('input', {
      type: 'text',
      class: 'secreta',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      'data-1p-ignore': true,
    });
  const repo = el('input', {
      type: 'text',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      value: Sync.state.conf?.repo || user + '/perfumes-backup',
    }),
    token = segredo(),
    chave = segredo();
  const situacaoGitHub = el('span', { class: 'situacao', role: 'status' }),
    situacaoIA = el('span', { class: 'situacao', role: 'status' }),
    erroGitHub = el('p', { class: 'erro', role: 'alert', hidden: true }),
    erroIA = el('p', { class: 'erro', role: 'alert', hidden: true }),
    validade = el('p', { class: 'suave pequeno' });

  // Botão de remover uma chave.
  const tira = (f, t) =>
    el('button', {
      type: 'button',
      class: 'link',
      text: 'Remover',
      onclick: executar(async () => {
        if (await confirmBox('Remover a chave?', t, 'Remover', 'perigo')) {
          await f();
          refresh();
        }
      }),
    });
  const removerGitHub = tira(
      Sync.disconnect,
      'Este celular para de sincronizar. Os perfumes continuam nele e no GitHub.',
    ),
    removerIA = tira(IA.removeKey, 'A IA deixa de identificar perfumes neste celular.');

  // Faz um botão testar e salvar, mostrando o erro embaixo.
  const testa = (botao, err, f) =>
    botao.addEventListener('click', async () => {
      botao.disabled = true;
      botao.textContent = 'Testando…';
      err.hidden = true;
      try {
        await f();
      } catch (e) {
        err.textContent = e.message;
        err.hidden = false;
      } finally {
        botao.disabled = false;
        botao.textContent = 'Testar e salvar';
        refresh();
      }
    });
  const botaoGitHub = el('button', { type: 'button', class: 'btn', text: 'Testar e salvar' }),
    botaoIA = el('button', { type: 'button', class: 'btn', text: 'Testar e salvar' });
  testa(botaoGitHub, erroGitHub, async () => {
    await Sync.connect(repo.value, token.value || Sync.state.conf?.token || '');
    token.value = '';
    repo.value = Sync.state.conf.repo;
    toast('GitHub conectado. Sincronizando…');
    Sync.sync()
      .then(() => toast('Coleção sincronizada.'))
      .catch(fail);
  });
  testa(botaoIA, erroIA, async () => {
    await IA.connect(chave.value || (await Dados.getConf('gemini'))?.key || '');
    chave.value = '';
    if (esperaIA()) {
      toast('IA ligada.');
      back();
    } else toast('IA conectada.');
  });

  // Atualiza a situação das duas conexões.
  async function refresh() {
    const conf = Sync.state.conf,
      ruim = Sync.state.kind === 'key',
      temIA = await IA.hasKey();
    situacaoGitHub.textContent = conf ? (ruim ? 'Verifique a chave' : 'Conectado') : 'Não conectado';
    situacaoGitHub.classList.toggle('ok', !!conf && !ruim);
    token.placeholder = conf ? 'Chave salva' : 'Cole a chave aqui';
    removerGitHub.hidden = !conf;
    validade.hidden = !(conf && Sync.state.expires);
    validade.textContent = 'Chave válida até ' + Sync.state.expires.split('-').reverse().join('/');
    situacaoIA.textContent = temIA ? 'Conectada' : 'Não conectada';
    situacaoIA.classList.toggle('ok', temIA);
    chave.placeholder = temIA ? 'Chave salva' : 'Cole a chave aqui';
    removerIA.hidden = !temIA;
  }
  refresh();

  // Linha com "Como criar esta chave" e "Remover".
  const pe = (k, r) =>
    el(
      'div',
      { class: 'linha', style: 'margin:-6px 0 -8px' },
      el('button', {
        type: 'button',
        class: 'link',
        text: 'Como criar esta chave',
        onclick: () => (k === 'github' ? go('guiado') : ajuda(k)),
      }),
      r,
    );
  return {
    node: [
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('ajustes') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'Conexões' }),
      ),
      el('p', {
        style: 'color:var(--texto)',
        text: 'Cole cada chave uma vez. Elas ficam só neste celular e não entram no backup.',
      }),
      el(
        'section',
        { class: 'caixa' },
        el('div', { class: 'linha' }, el('h2', { text: 'Backup no GitHub' }), situacaoGitHub),
        campo('Repositório particular', repo),
        campo('Chave do GitHub', token),
        validade,
        erroGitHub,
        botaoGitHub,
        pe('github', removerGitHub),
      ),
      el(
        'section',
        { class: 'caixa' },
        el('div', { class: 'linha' }, el('h2', { text: 'IA da pirâmide' }), situacaoIA),
        campo('Chave do Gemini', chave),
        erroIA,
        botaoIA,
        pe('gemini', removerIA),
      ),
    ],
    refresh,
  };
}

export {
  semFamilia,
  preencheFamilias,
  resumo as sub,
  botao as btn,
  executar as run,
  campo as field,
  revisao,
  pref,
  dataCurta,
  CERTO,
};
