// Janelas "Anotar uso" e "Corrigir uso", e o toque em um dia da semana
import { el, plural, stamp, daysAgo } from './util.js';
import * as Dados from './dados.js';
import * as Clima from './clima.js';
import * as Aprender from './aprender.js';
import { SAIDAS } from './regra.js';
import { pontua, HORA } from './sugestoes.js';
import { escolhePerfume } from './escolher.js';
import { toast, ask, frame, arrow, fail } from './ui.js';
import { dataCurta, pref } from './telas.js';

export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

// Dia "AAAA-MM-DD" como data, ao meio-dia (evita erro de fuso).
export const data = dia => new Date(dia + 'T12:00');

const PERIODOS = [
    ['manha', 'De manhã'],
    ['tarde', 'À tarde'],
    ['noite', 'À noite'],
  ],
  QUANTIDADES = [5, 10, 15, 20], // opções de quantas sugestões mostrar
  LUPA = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.500 16.500 21 21',
  SETA = 'M9 5l7 7-7 7';

// Quantas sugestões mostrar (10, se a pessoa não mudou). A escolha fica guardada neste celular.
const quantidade = () => (QUANTIDADES.includes(Number(pref('sugestoes'))) ? Number(pref('sugestoes')) : 10);

// Grupo de botões em que só um fica marcado. muda recebe o valor escolhido, ou '' se desmarcou.
// Com fixo, sempre há um marcado.
function escolhe(rotulo, opcoes, atual, muda, fixo = false) {
  const grupo = el(
    'div',
    { class: 'ocasioes', role: 'group', 'aria-label': rotulo },
    opcoes.map(([valor, texto]) =>
      el('button', {
        type: 'button',
        'aria-pressed': String(valor === atual),
        text: texto,
        onclick: evento => {
          atual = atual === valor && !fixo ? '' : valor;
          [...grupo.children].forEach(botao =>
            botao.setAttribute('aria-pressed', String(botao === evento.currentTarget && !!atual)),
          );
          muda(atual);
        },
      }),
    ),
  );
  return grupo;
}

// Pontua a coleção para um dia, período e ocasião. Devolve {lista, texto, momento, perfumes}:
// lista vai do que mais combina para o que menos combina, e texto é o momento em palavras.
function sugere(dia, periodo, ocasiao, menos) {
  const hoje = stamp(),
    quando = new Date(dia + 'T00:00');
  quando.setHours(HORA[periodo] || HORA.tarde);
  const momento = { dia, periodo, saida: ocasiao },
    perfumes = Dados.list('colecao').filter(perfume => !(perfume.usos[dia] > 0) || perfume.id === menos),
    faixa = Clima.em(quando.getTime())?.faixa || '',
    nomeDoDia = dia === hoje ? 'hoje' : dia === daysAgo(1) ? 'ontem' : dataCurta(dia);
  return {
    momento,
    perfumes,
    lista: pontua(perfumes, momento),
    texto: ['Para ' + nomeDoDia, Aprender.descreve({ c: faixa, n: periodo, s: ocasiao })]
      .filter(Boolean)
      .join(', '),
  };
}

// Janela "Anotar uso" ({dia, ocasiao}) ou "Corrigir uso" ({dia, p}).
export async function quando({ dia, p: perfume, ocasiao: ocasiaoInicial = '' }) {
  const anotacao = perfume?.diario[dia],
    hoje = stamp(),
    ontem = daysAgo(1);
  let novoDia = dia,
    periodo = anotacao?.n || (perfume || dia !== hoje ? '' : Clima.parte(new Date().getHours())),
    ocasiao = perfume ? anotacao?.s || '' : ocasiaoInicial,
    escolhido = perfume?.id || '',
    trazido = escolhido; // perfume que não veio das sugestões: aparece em primeiro
  const campoDia = el('input', {
    type: 'date',
    max: hoje,
    value: dia,
    'aria-label': 'Outro dia',
    onchange: () => {
      if (!campoDia.value || campoDia.value > hoje) campoDia.value = novoDia;
      novoDia = campoDia.value;
      desenha();
    },
  });
  campoDia.hidden = dia === hoje || dia === ontem;
  const texto = el('p', { class: 'suave pequeno' }),
    cartoes = el('div', { class: 'sugeridos', role: 'group', 'aria-label': 'Sugestões' }),
    procurar = el('button', {
      type: 'button',
      class: 'ir procurar',
      onclick: () => {
        const { momento, perfumes, texto } = sugere(novoDia, periodo, ocasiao, perfume?.id);
        escolhePerfume({ momento, perfumes, texto })
          .then(id => {
            if (!id) return;
            escolhido = trazido = id;
            desenha();
            cartoes.scrollLeft = 0;
          })
          .catch(fail);
      },
    }),
    quantas = el(
      'select',
      {
        'aria-label': 'Quantidade de sugestões',
        onchange: () => {
          pref('sugestoes', quantas.value);
          desenha();
        },
      },
      QUANTIDADES.map(n => el('option', { value: String(n), text: n + ' sugestões' })),
    );
  quantas.value = String(quantidade());
  const corpo = el(
    'div',
    { class: 'anotar' },
    el(
      'div',
      { class: 'campo' },
      'Quando?',
      escolhe(
        'Dia',
        [
          [hoje, 'Hoje'],
          [ontem, 'Ontem'],
          ['outro', 'Outro dia'],
        ],
        dia === hoje || dia === ontem ? dia : 'outro',
        valor => {
          campoDia.hidden = valor !== 'outro';
          novoDia = valor === 'outro' ? campoDia.value : valor;
          desenha();
        },
        true,
      ),
      campoDia,
      escolhe('Horário', PERIODOS, periodo, valor => {
        periodo = valor;
        desenha();
      }),
    ),
    el(
      'div',
      { class: 'campo' },
      'Para onde você foi?',
      escolhe(
        'Para onde você foi?',
        SAIDAS.map(opcao => [opcao, opcao]),
        ocasiao,
        valor => {
          ocasiao = valor;
          desenha();
        },
      ),
    ),
    el(
      'section',
      {},
      el('div', { class: 'linha' }, el('h2', { class: 'qual', text: 'Qual perfume?' }), quantas),
      texto,
      cartoes,
      procurar,
    ),
  );

  // Redesenha as sugestões para o momento escolhido e o texto do botão Salvar.
  function desenha() {
    const { lista, texto: momento } = sugere(novoDia, periodo, ocasiao, perfume?.id),
      primeiro = trazido && Dados.get(trazido),
      visiveis = lista.slice(0, quantidade());
    if (primeiro) visiveis.splice(0, visiveis.length, primeiro, ...visiveis.filter(p => p.id !== trazido));
    texto.textContent = momento + '. Deslize para ver mais.';
    const rolagem = cartoes.scrollLeft;
    cartoes.replaceChildren(
      ...visiveis.map(item =>
        el(
          'button',
          {
            type: 'button',
            'aria-pressed': String(item.id === escolhido),
            onclick: evento => {
              escolhido = escolhido === item.id ? '' : item.id;
              for (const cartao of cartoes.children)
                cartao.setAttribute('aria-pressed', String(cartao === evento.currentTarget && !!escolhido));
              mostraSalvar();
            },
          },
          frame(item, 78),
          el('b', { text: item.nome }),
          el('span', { class: 'suave', text: item.marca }),
        ),
      ),
    );
    cartoes.scrollLeft = rolagem;
    procurar.replaceChildren(
      arrow(LUPA, 20),
      el('span', { text: 'Procurar em ' + plural(Dados.list('colecao').length, 'perfume', 'perfumes') }),
      arrow(SETA, 20),
    );
    mostraSalvar();
  }

  // Texto do botão principal: o nome do perfume escolhido.
  const mostraSalvar = () => {
    const botao = corpo.closest('dialog')?.querySelector('.botoes .btn'),
      nome = Dados.get(escolhido)?.nome || '';
    if (!botao) return;
    botao.disabled = !nome;
    botao.textContent = nome
      ? 'Salvar ' + (nome.length > 24 ? nome.slice(0, 23).trim() + '…' : nome)
      : 'Escolha um perfume';
  };
  const janela = ask({
    cls: 'folha',
    title: perfume ? 'Corrigir uso' : 'Anotar uso',
    body: [corpo],
    buttons: [
      { label: 'Salvar', value: 'ok' },
      ...(perfume ? [{ label: 'Desmarcar', value: 'tirar', kind: 'perigo' }] : []),
      { label: 'Cancelar', value: '', kind: 'neutro' },
    ],
  });
  desenha();
  const resposta = await janela;
  if (resposta === 'tirar') {
    await Dados.usar(perfume.id, false, dia);
    return toast('Uso desmarcado.', 'Desfazer', () => Dados.usar(perfume.id, true, dia));
  }
  if (resposta !== 'ok') return;
  await grava({ perfume, dia, anotacao, id: escolhido, novoDia, periodo, ocasiao });
}

// Grava o que foi escolhido na janela. perfume, dia e anotacao são os do uso que está sendo corrigido, se houver.
async function grava({ perfume, dia, anotacao, id, novoDia, periodo, ocasiao }) {
  const mesmo = perfume && id === perfume.id,
    mesmoDia = mesmo && novoDia === dia,
    novo = Dados.get(id);
  if (!novo) return toast('Este perfume mudou no outro celular. Tente de novo.');
  // O clima é o daquele dia e período (a previsão guarda 7 dias para trás). Sem horário, fica sem clima.
  let momento;
  if (Aprender.ligado) {
    const inicio = new Date(novoDia + 'T00:00');
    inicio.setHours(HORA[periodo] || 0);
    momento = {
      c: periodo
        ? (mesmoDia && periodo === anotacao?.n && anotacao.c) || Aprender.contexto(inicio.getTime()).c
        : '',
      n: periodo,
      s: ocasiao,
      x: 0,
    };
  }
  // Tudo em uma gravação só: não há como ficar anotado em dois dias se o app fechar no meio.
  const jaTinha = novo.usos[novoDia] > 0,
    muda = [
      {
        id,
        dia: novoDia,
        sim: true,
        momento: momento && { ...momento, r: mesmo ? anotacao?.r || 0 : novo.diario[novoDia]?.r || 0 },
      },
    ];
  if (perfume && !mesmoDia) muda.push({ id: perfume.id, dia, sim: false });
  const antes = muda.map(item => Dados.estadoDia(item.id, item.dia));
  await Dados.fixar(muda);
  toast(
    perfume ? 'Uso corrigido.' : jaTinha ? 'Esse uso já existia. Atualizei os dados.' : 'Uso anotado.',
    'Desfazer',
    () => Dados.fixar(antes),
  );
}

// Toque em um dia da semana: mostra os usos e permite corrigir ou anotar outro.
// ocasiao já vem marcada em um uso novo ('' para nenhuma).
export async function noDia(dia, ocasiao = '') {
  const usados = Dados.usadosEm(dia);
  if (!usados.length) return quando({ dia, ocasiao });
  const resposta = await ask({
    cls: 'folha',
    title: dia === stamp() ? 'Hoje' : `${DIAS[data(dia).getDay()]}, ${dataCurta(dia)}`,
    body: [
      el(
        'div',
        { class: 'motivos usos' },
        usados.map(perfume =>
          el(
            'div',
            {},
            frame(perfume, 40),
            el(
              'span',
              {},
              el('b', { text: perfume.nome }),
              el('span', {
                class: 'suave',
                text:
                  (Aprender.ligado && perfume.diario[dia] && Aprender.descreve(perfume.diario[dia])) ||
                  'Sem horário anotado',
              }),
            ),
          ),
        ),
      ),
    ],
    buttons: [
      ...usados.map(perfume => ({
        label: usados.length > 1 ? 'Corrigir ' + perfume.nome : 'Corrigir',
        value: perfume.id,
      })),
      { label: 'Anotar outro perfume', value: 'novo', kind: 'neutro' },
      { label: 'Fechar', value: '', kind: 'texto' },
    ],
  });
  if (resposta === 'novo') return quando({ dia, ocasiao });
  if (resposta) return quando({ dia, p: Dados.get(resposta) });
}
