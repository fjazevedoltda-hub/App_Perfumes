// Tela Início (sugestão por clima e horário, semana), cidade do clima e passo a passo do backup
import { el, plural, stamp, daysAgo, daysBetween } from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as Clima from './clima.js';
import * as Aprender from './aprender.js';
import { ordena, semClima, SAIDAS } from './regra.js';
import { go, back, toast, fail, ask, frame, arrow } from './ui.js';
import {
  semFamilia,
  preencheFamilias,
  btn as botao,
  run as executar,
  field as campo,
  revisao,
  pref,
  dataCurta,
  CERTO,
} from './telas.js';

// ---------- Início ----------
const parte = Clima.parte;
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
  DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

// Dia "AAAA-MM-DD" como data, ao meio-dia (evita erro de fuso).
const data = dia => new Date(dia + 'T12:00');

// Aviso no alto da tela: tudo salvo, falta enviar, chave vencendo.
function sinal() {
  const estado = Sync.state,
    dias = estado.expires ? daysBetween(stamp(), estado.expires) : 99;
  let texto = 'Tudo salvo',
    ok = true,
    destino = 'ajustes';
  if (!estado.conf) {
    texto = 'Ligar backup';
    ok = false;
    destino = 'guiado';
  } else if (estado.kind === 'key') {
    texto = 'Corrigir backup';
    ok = false;
    destino = 'guiado';
  } else if (estado.busy) texto = 'Sincronizando…';
  else if (estado.error || estado.dirty) {
    texto = 'Falta enviar';
    ok = false;
  } else if (dias <= 10) {
    texto = dias < 1 ? 'Chave vence hoje' : 'Chave vence em ' + plural(dias, 'dia', 'dias');
    ok = false;
    destino = 'guiado';
  }
  return el(
    'button',
    { type: 'button', class: 'sinal' + (ok ? ' ok' : ''), onclick: () => go(destino) },
    ok && !estado.busy && arrow(CERTO, 18),
    texto,
  );
}

// Anotar um uso esquecido ({dia}) ou corrigir um que já existe ({dia,p})
const HORA = { manha: 9, tarde: 15, noite: 20 },
  PERIODOS = [
    ['manha', 'De manhã'],
    ['tarde', 'À tarde'],
    ['noite', 'À noite'],
  ];

// Grupo de botões em que só um fica marcado. muda recebe o valor escolhido, ou '' se desmarcou.
function escolhe(rotulo, opcoes, atual, muda) {
  const grupo = el(
    'div',
    { class: 'ocasioes', role: 'group', 'aria-label': rotulo },
    opcoes.map(([valor, texto]) =>
      el('button', {
        type: 'button',
        'aria-pressed': String(valor === atual),
        text: texto,
        onclick: e => {
          atual = atual === valor ? '' : valor;
          muda(atual);
          [...grupo.children].forEach(botaoDoGrupo =>
            botaoDoGrupo.setAttribute('aria-pressed', String(botaoDoGrupo === e.currentTarget && !!atual)),
          );
        },
      }),
    ),
  );
  return el('div', { class: 'campo' }, rotulo, grupo);
}

// Janela "Anotar uso" ou "Corrigir uso".
async function quando({ dia, p: perfume }) {
  const anotacao = perfume?.diario[dia],
    hoje = stamp();
  let periodo = anotacao?.n || (perfume || dia !== hoje ? '' : parte(new Date().getHours())),
    ocasiao = anotacao?.s || '';
  const todos = Dados.list('colecao').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (perfume && !todos.includes(perfume)) todos.push(perfume);
  const seletor = el(
    'select',
    {},
    !perfume && el('option', { value: '', text: 'Escolher perfume' }),
    todos.map(item =>
      el('option', { value: item.id, text: [item.nome, item.marca].filter(Boolean).join(', ') }),
    ),
  );
  if (perfume) seletor.value = perfume.id;
  const campoDia = el('input', { type: 'date', max: hoje, value: dia });
  const resposta = await ask({
    cls: 'folha',
    title: perfume ? 'Corrigir uso' : 'Anotar uso',
    body: [
      campo('Perfume', seletor),
      campo('Dia', campoDia),
      ...(Aprender.ligado
        ? [
            escolhe('Horário', PERIODOS, periodo, valor => (periodo = valor)),
            escolhe(
              'Para onde você foi?',
              SAIDAS.map(opcao => [opcao, opcao]),
              ocasiao,
              valor => (ocasiao = valor),
            ),
          ]
        : []),
    ],
    buttons: [
      { label: 'Salvar', value: 'ok' },
      ...(perfume ? [{ label: 'Desmarcar', value: 'tirar', kind: 'perigo' }] : []),
      { label: 'Cancelar', value: '', kind: 'neutro' },
    ],
  });
  if (resposta === 'tirar') {
    await Dados.usar(perfume.id, false, dia);
    return toast('Uso desmarcado.', 'Desfazer', () => Dados.usar(perfume.id, true, dia));
  }
  if (resposta !== 'ok') return;
  const id = seletor.value,
    novoDia = campoDia.value;
  if (!id) return toast('Escolha um perfume para anotar.');
  if (!/^\d{4}-\d\d-\d\d$/.test(novoDia) || novoDia > hoje) return toast('Escolha um dia até hoje.');
  const mesmo = perfume && id === perfume.id,
    mesmoDia = mesmo && novoDia === dia,
    novo = Dados.get(id);
  if (!novo) return;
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
async function noDia(dia) {
  const usados = Dados.usadosEm(dia);
  if (!usados.length) return quando({ dia });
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
  if (resposta === 'novo') return quando({ dia });
  if (resposta) return quando({ dia, p: Dados.get(resposta) });
}

const SOL =
    'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5',
  LUA = 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
  CHUVA =
    'M7 14.500a4 4 0 0 1-.5-8A6 6 0 0 1 18 6a4.300 4.300 0 0 1 0 8.500zM8 18l-1 2.500M12.500 18l-1 2.500M17 18l-1 2.500';
const ICONE = {
  clima: SOL,
  hora: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2',
  saida: 'M4 8h16v11H4zM9 8V5h6v3',
  parado: 'M4 7a9 9 0 1 1-1 6M3 3v5h5',
  nota: 'M12 3l2.800 5.800 6.200.9-4.500 4.400 1.100 6.300L12 17.400l-5.600 3 1.100-6.300L3 9.700l6.200-.9z',
};

const HAB = 'M4 19V10M10 19V5M16 19v-7M2 19h20',
  XIS = 'M6 6l12 12M18 6L6 18',
  SETA = 'M9 5l7 7-7 7';
const PIN =
  'M12 21s-7-6.300-7-11.500a7 7 0 0 1 14 0C19 14.700 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z';
const NOMES = {
  manha: ['de manhã', 'É de manhã'],
  tarde: ['à tarde', 'É de tarde'],
  noite: ['à noite', 'É de noite'],
};

// Agora, e o próximo momento útil: hoje à noite ou amanhã de manhã
function momentos() {
  const agora = new Date(),
    periodo = parte(agora.getHours()),
    data = new Date(agora);
  data.setMinutes(0, 0, 0);
  let depois;
  if (periodo === 'noite') {
    if (agora.getHours() >= 5) data.setDate(data.getDate() + 1);
    data.setHours(9);
    depois = {
      rot: agora.getHours() < 5 ? 'Hoje de manhã' : 'Amanhã de manhã',
      titulo: agora.getHours() < 5 ? 'Para hoje de manhã' : 'Para amanhã de manhã',
      t: data.getTime(),
      noite: false,
      periodo: 'De manhã',
      amanha: true,
    };
  } else {
    data.setHours(20);
    depois = {
      rot: 'Hoje à noite',
      titulo: 'Para hoje à noite',
      t: data.getTime(),
      noite: true,
      periodo: 'À noite',
    };
  }
  return [
    {
      agora: true,
      rot: 'Agora, ' + NOMES[periodo][0],
      titulo: 'Para agora',
      t: agora.getTime(),
      noite: periodo === 'noite',
      periodo: NOMES[periodo][1],
    },
    depois,
  ];
}

let saida = 'Dia a dia';

// Tela Início.
export function inicio() {
  let vez = 0,
    fila = '',
    qual = 0;
  const root = el('div', { style: 'display:contents' });

  // Anota o uso com o momento.
  const usei = (id, instante) =>
    Dados.usar(id, true, stamp(), Aprender.contexto(instante.agora ? Date.now() : instante.t, saida)); // em "Agora" vale a hora do toque, mesmo com a tela aberta há horas

  // Cartão "Aprendendo seu gosto".
  const anda = () => {
    const total = Aprender.entradas().length;
    return el(
      'a',
      { class: 'caixa anda', href: '#aprendi' },
      el(
        'span',
        { class: 'linha' },
        el('b', { text: total < Aprender.META ? 'Aprendendo seu gosto' : 'Seu gosto' }),
        arrow(SETA, 20),
      ),
      barra(total),
      el('span', { class: 'suave', text: conta(total) }),
    );
  };

  // Janela "Por que este?".
  async function porque(sugestao, instante, clima) {
    const resposta = await ask({
      cls: 'folha',
      title: `Por que ${sugestao.p.nome}?`,
      body: [
        ...sugestao.linhas
          .filter(l => l[0] === 'habito')
          .map(([, titulo, texto]) =>
            el(
              'div',
              { class: 'motivos habito' },
              el(
                'div',
                {},
                el('i', {}, arrow(HAB)),
                el('span', {}, el('b', { text: titulo }), el('span', { class: 'suave', text: texto })),
              ),
            ),
          ),
        el(
          'div',
          { class: 'motivos' },
          sugestao.linhas
            .filter(l => l[0] !== 'habito')
            .map(([chave, titulo, texto]) =>
              el(
                'div',
                {},
                el('i', {}, arrow(chave === 'clima' && clima?.chuva ? CHUVA : ICONE[chave])),
                el('span', {}, el('b', { text: titulo }), el('span', { class: 'suave', text: texto })),
              ),
            ),
        ),
      ],
      buttons: [
        ...(instante.amanha ? [] : [{ label: 'Usei hoje', value: 'usei' }]),
        { label: 'Ver outro', value: 'outro', kind: instante.amanha ? '' : 'neutro' },
        ...(clima ? [{ label: 'Não combina com este clima', value: 'nao', kind: 'texto' }] : []),
        { label: 'Fechar', value: '', kind: 'texto' },
      ],
    });
    if (resposta === 'usei') await usei(sugestao.p.id, instante);
    if (resposta === 'outro') {
      vez++;
      refresh();
    }
    if (resposta === 'nao') {
      const copia = structuredClone(Dados.get(sugestao.p.id));
      if (!copia) return;
      await Dados.save({ ...copia, ocasioes: semClima(copia.ocasioes, clima.faixa) });
      toast(
        `${copia.nome} não será sugerido ${{ Calor: 'no calor', Ameno: 'em clima ameno', Frio: 'no frio' }[clima.faixa]}.`,
        'Desfazer',
        () => Dados.save(copia),
      );
    }
  }

  // Redesenha a tela com os dados atuais.
  function refresh() {
    const hoje = stamp(),
      hora = new Date().getHours(),
      todos = Dados.list('colecao'),
      instantes = momentos(),
      instante = instantes[qual],
      clima = Clima.em(instante.t),
      conf = Clima.estado.conf;
    const grau = el(
      'a',
      {
        class: 'grau',
        href: '#clima',
        'aria-label': clima ? `${clima.temp} graus. Mudar a cidade` : 'Ligar o clima',
      },
      clima ? arrow(clima.chuva ? CHUVA : instante.noite ? LUA : SOL, 26) : arrow(PIN, 20),
      el('span', {
        class: clima ? 'num' : '',
        text: clima
          ? clima.temp + '°'
          : conf && !conf.off
            ? Clima.estado.busy
              ? 'Buscando'
              : 'Sem clima'
            : conf?.off
              ? 'Clima'
              : 'Ligar clima',
      }),
    );
    const topo = [
      revisao(),
      el(
        'div',
        { class: 'linha' },
        el('h1', {
          class: 'medio',
          text: hora < 5 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite',
        }),
        grau,
      ),
      el(
        'div',
        { class: 'linha sub' },
        el('span', {
          class: 'suave',
          text: clima
            ? `${conf.nome}, ${clima.texto}`
            : conf && !conf.off
              ? conf.nome + (Clima.estado.erro ? ': sem previsão agora' : '')
              : 'Sugestão pelo horário',
        }),
        sinal(),
      ),
    ];
    if (!todos.length) {
      root.replaceChildren(
        ...topo,
        el(
          'div',
          { class: 'vazio' },
          frame({ familia: 'Âmbar', id: 'b' }, 96),
          el('h2', { text: 'Comece pela primeira foto' }),
          el('p', { text: 'Fotografe um frasco e o app preenche nome, marca, volume e notas.' }),
          el('a', { class: 'btn', href: '#novo', text: 'Adicionar perfume' }),
          !Sync.state.conf &&
            el('button', {
              type: 'button',
              class: 'link',
              text: 'Já uso em outro celular',
              onclick: () => go('guiado'),
            }),
        ),
      );
      return;
    }
    const usados = instante.amanha ? [] : Dados.usadosEm(hoje).filter(perfume => perfume.lista === 'colecao'),
      chave = usados.map(perfume => perfume.id).join() + qual + saida;
    if (chave !== fila) {
      fila = chave;
      vez = 0;
    }

    // Pontua os perfumes para um instante e devolve do melhor para o pior.
    const pontua = (perfumes, instante) => {
        const clima = Clima.em(instante.t);
        return ordena(perfumes, {
          clima,
          noite: instante.noite,
          periodo: instante.periodo,
          saida,
          hoje,
          habito: Aprender.habitos({
            c: clima?.faixa || '',
            n: parte(new Date(instante.t).getHours()),
            s: saida,
          }),
        });
      },
      lista = pontua(
        todos.filter(perfume => !usados.includes(perfume)),
        instante,
      ),
      total = (qual === 0 ? usados.length : 0) + lista.length;
    if (!total) {
      qual = 0;
      return refresh();
    }
    const posicao = vez % total,
      jaUsado = qual === 0 && posicao < usados.length,
      sugestao = jaUsado ? null : lista[posicao - (qual === 0 ? usados.length : 0)],
      perfume = jaUsado ? usados[posicao] : sugestao.p;
    const nota = jaUsado && Aprender.ligado ? perfume.diario[hoje] || { r: 0 } : null,
      momento = nota && !nota.x ? Aprender.descreve(nota) : '',
      // Ação dos botões Combinou (1), Nem tanto (-1) e Mudar resposta (0).
      responde = valor => executar(() => Dados.anotar([[perfume.id, hoje]], { r: valor, x: 0 }));
    const cartao = el(
      'section',
      { class: 'hoje' },
      el(
        'a',
        { href: '#ficha/' + perfume.id },
        frame(perfume, 112),
        el(
          'div',
          {},
          el('small', { text: jaUsado ? 'Perfume de hoje' : instante.titulo }),
          el('h2', { text: perfume.nome }),
          el('p', {
            text: !jaUsado
              ? sugestao.curto
              : !nota
                ? 'Anotado na sua semana.'
                : nota.r === 1
                  ? 'Anotado. Ele sobe em dias assim.'
                  : nota.r === -1
                    ? 'Anotado. Ele desce em dias assim.'
                    : 'Combinou com o dia?',
          }),
        ),
      ),
      nota &&
        el(
          'div',
          { class: 'linha momento' },
          el('p', { text: momento ? 'Anotado: ' + momento : 'Sem horário anotado' }),
          el('button', {
            type: 'button',
            class: 'link claro',
            text: 'Corrigir',
            onclick: () => quando({ dia: hoje, p: perfume }).catch(fail),
          }),
        ),
      nota &&
        (nota.r
          ? botao('escuro', '', 'Mudar resposta', responde(0))
          : el(
              'div',
              { class: 'par' },
              botao('ambar', '', 'Combinou', responde(1)),
              botao('escuro', '', 'Nem tanto', responde(-1)),
            )),
      nota
        ? el(
            'div',
            { class: 'par' },
            el('button', {
              type: 'button',
              class: 'link claro',
              text: 'Desmarcar',
              onclick: executar(() => Dados.usar(perfume.id, false)),
            }),
            el('button', {
              type: 'button',
              class: 'link claro',
              text: 'Ver outro',
              disabled: total < 2,
              onclick: () => {
                vez++;
                refresh();
              },
            }),
          )
        : el(
            'div',
            { class: 'par' },
            jaUsado
              ? botao(
                  'ambar',
                  '',
                  'Desmarcar',
                  executar(() => Dados.usar(perfume.id, false)),
                )
              : instante.amanha
                ? botao(
                    'ambar',
                    '',
                    'Ver outro',
                    () => {
                      vez++;
                      refresh();
                    },
                    { disabled: total < 2 },
                  )
                : botao(
                    'ambar',
                    '',
                    'Usei hoje',
                    executar(() => usei(perfume.id, instante)),
                  ),
            jaUsado
              ? botao(
                  'escuro',
                  '',
                  'Ver outro',
                  () => {
                    vez++;
                    refresh();
                  },
                  { disabled: total < 2 },
                )
              : botao('escuro', '', 'Por que este?', () => porque(sugestao, instante, clima).catch(fail)),
          ),
    );
    const modo = el(
      'div',
      { class: 'dupla', role: 'group', 'aria-label': 'Horário' },
      instantes.map((item, indice) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(indice === qual),
          text: item.rot,
          onclick: () => {
            qual = indice;
            refresh();
          },
        }),
      ),
    );
    const onde = el(
      'section',
      { class: 'bloco' },
      el('h2', { text: 'Para onde você vai?' }),
      el(
        'div',
        { class: 'ocasioes' },
        SAIDAS.map(ocasiao =>
          el('button', {
            type: 'button',
            'aria-pressed': String(saida === ocasiao),
            text: ocasiao,
            onclick: () => {
              saida = saida === ocasiao ? '' : ocasiao;
              refresh();
            },
          }),
        ),
      ),
    );
    const outros = lista.filter(item => item !== sugestao).slice(0, 2),
      faltam = semFamilia().length;
    // Depois do "Usei hoje", mostra a sugestão do próximo momento
    const proxima = jaUsado
      ? pontua(
          todos.filter(perfume => !usados.includes(perfume)),
          instantes[1],
        )[0]
      : null;
    const semana = el(
      'div',
      { class: 'semana' },
      [6, 5, 4, 3, 2, 1, 0].map(indice => {
        const dia = daysAgo(indice),
          usadosNesseDia = Dados.usadosEm(dia);
        return el(
          'button',
          {
            type: 'button',
            class: indice ? '' : 'atual',
            'aria-label': `${indice ? DIAS[data(dia).getDay()] + ', ' + dataCurta(dia) : 'Hoje'}: ${usadosNesseDia.map(item => item.nome).join(' e ') || 'nada anotado'}`,
            onclick: () => noDia(dia).catch(fail),
          },
          usadosNesseDia.length ? frame(usadosNesseDia[0], 36) : el('span', { class: 'nada' }),
          indice ? SEMANA[data(dia).getDay()] : 'Hoje',
        );
      }),
    );
    const aprende = (Aprender.ligado && [anda()]) || [];
    root.replaceChildren(
      ...topo,
      modo,
      cartao,
      ...(jaUsado ? aprende : [onde]),
      ...(proxima
        ? [
            el(
              'section',
              { class: 'bloco' },
              el('h2', { text: instantes[1].titulo }),
              el(
                'button',
                {
                  type: 'button',
                  class: 'prox',
                  onclick: () => {
                    qual = 1;
                    refresh();
                    scrollTo(0, 0);
                  },
                },
                frame(proxima.p, 52),
                el(
                  'span',
                  {},
                  el('strong', { text: proxima.p.nome }),
                  el('span', { class: 'suave', text: proxima.curto }),
                ),
              ),
            ),
          ]
        : []),
      ...(!jaUsado && outros.length
        ? [
            el(
              'section',
              { class: 'bloco' },
              el('h2', { text: 'Também combinam' }),
              el(
                'div',
                { class: 'par poucos' },
                outros.map(item =>
                  el(
                    'a',
                    { href: '#ficha/' + item.p.id },
                    frame(item.p, 52),
                    el(
                      'span',
                      {},
                      el('strong', { text: item.p.nome }),
                      el('span', { class: 'suave', text: Dados.fam(item.p) || 'Sem família' }),
                    ),
                  ),
                ),
              ),
            ),
          ]
        : []),
      el('section', { class: 'bloco' }, el('h2', { text: 'Sua semana' }), semana),
      ...(jaUsado ? [] : aprende),
      ...(faltam
        ? [
            el(
              'button',
              { type: 'button', class: 'aviso', onclick: executar(preencheFamilias) },
              el('span', { text: faltam === 1 ? '1 perfume sem família' : faltam + ' perfumes sem família' }),
              el('u', { text: 'Preencher com IA' }),
            ),
          ]
        : []),
    );
  }
  refresh();
  return { node: [root], refresh };
}

// ---------- O que aprendi ----------
// Barra de progresso do aprendizado.
const barra = total =>
    el(
      'span',
      { class: 'progresso', 'aria-hidden': 'true' },
      el('i', { style: `width:${Math.min(100, (total / Aprender.META) * 100)}%` }),
    ),
  // Texto do progresso: "12 de 20 usos anotados".
  conta = total =>
    total < Aprender.META ? `${total} de ${Aprender.META} usos anotados` : total + ' usos anotados';

// Tela "O que aprendi".
export function aprendi() {
  const root = el('div', { style: 'display:contents' });

  // Redesenha a tela.
  function refresh() {
    const frases = Aprender.aprendi(),
      todas = Aprender.entradas(),
      icones = { clima: SOL, noite: LUA, saida: ICONE.saida, nao: XIS };

    // Ação de esquecer uma frase, com Desfazer.
    const apaga = (base, msg) =>
      executar(async () => {
        await Aprender.esquecer(base);
        toast(msg, 'Desfazer', () => Aprender.lembrar(base));
      });
    root.replaceChildren(
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('inicio') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'O que aprendi' }),
      ),
      el(
        'section',
        { class: 'caixa' },
        el(
          'div',
          { class: 'linha' },
          el(
            'div',
            {},
            el('b', { text: 'Aprender com meu uso' }),
            el('p', { class: 'suave pequeno', text: 'Esta chave vale só neste celular.' }),
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'chave',
              role: 'switch',
              'aria-label': 'Aprender com meu uso',
              'aria-checked': String(Aprender.ligado),
              onclick: executar(async () => {
                await Aprender.liga(!Aprender.ligado);
                refresh();
              }),
            },
            el('i'),
          ),
        ),
      ),
      el(
        'section',
        { class: 'caixa' },
        el('b', { text: conta(todas.length) }),
        barra(todas.length),
        el('p', {
          class: 'suave pequeno',
          text:
            todas.length < Aprender.META
              ? 'Quanto mais usos, mais o seu hábito pesa na sugestão.'
              : 'Seu hábito já tem o peso total na sugestão.',
        }),
      ),
      frases.length
        ? el(
            'section',
            { class: 'motivos aprendi' },
            frases.map(frase =>
              el(
                'div',
                {},
                el('i', {}, arrow(icones[frase.icone])),
                el(
                  'span',
                  {},
                  el('b', { text: frase.titulo }),
                  el('span', { class: 'suave', text: frase.texto }),
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    'aria-label': 'Esquecer: ' + frase.titulo,
                    onclick: apaga(frase.base, 'Esquecido.'),
                  },
                  arrow(XIS, 20),
                ),
              ),
            ),
            el('p', {
              class: 'suave pequeno',
              text: 'Toque no X para o app esquecer os usos por trás da frase. Sua semana não muda.',
            }),
          )
        : el(
            'section',
            { class: 'caixa' },
            el('p', {
              class: 'suave',
              text: 'Ainda não há um padrão claro. Toque em "Usei hoje" na hora de passar o perfume e diga se combinou.',
            }),
          ),
      el(
        'div',
        { class: 'bloco', style: 'margin-top:auto;text-align:center' },
        el('p', {
          class: 'suave pequeno',
          text: 'O aprendizado vai no seu backup e vale nos dois celulares.',
        }),
        todas.length &&
          el('button', {
            type: 'button',
            class: 'link',
            text: 'Esquecer tudo e recomeçar',
            onclick: executar(async () => {
              if (
                (await ask({
                  title: 'Esquecer tudo?',
                  body: 'O app volta à regra inicial. Seus perfumes e a sua semana continuam iguais.',
                  buttons: [
                    { label: 'Esquecer tudo', value: 'ok', kind: 'perigo' },
                    { label: 'Cancelar', value: '', kind: 'neutro' },
                  ],
                })) === 'ok'
              ) {
                await Aprender.esquecer(todas);
                toast('Aprendizado apagado.', 'Desfazer', () => Aprender.lembrar(todas));
              }
            }),
          }),
      ),
    );
  }
  refresh();
  return { node: [root], refresh };
}

// ---------- Clima e cidade ----------
// Tela Clima: escolher a cidade.
export function clima() {
  const conf = Clima.estado.conf;
  let escolha = conf && !conf.off ? conf : null,
    achados = escolha ? [escolha] : [],
    vez = 0,
    relogio;
  const busca = el('input', {
      type: 'search',
      autocomplete: 'off',
      autocapitalize: 'words',
      enterkeyhint: 'search',
      placeholder: 'Por exemplo, São Paulo',
    }),
    lista = el('div', { class: 'bloco', role: 'status' });

  // Mostra uma mensagem ou as cidades encontradas.
  const mostra = msg =>
    lista.replaceChildren(
      ...(msg
        ? [el('p', { class: 'suave', text: msg })]
        : achados.map(cidade =>
            el(
              'button',
              {
                type: 'button',
                class: 'cidade',
                'aria-pressed': String(cidade === escolha),
                onclick: () => {
                  escolha = cidade;
                  mostra();
                },
              },
              arrow(PIN, 24),
              el('span', {}, cidade.nome, cidade.local && el('small', { text: cidade.local })),
              cidade === escolha ? arrow(CERTO) : el('span'),
            ),
          )),
    );

  // Busca a cidade digitada. Respostas de buscas antigas são ignoradas.
  async function procura() {
    const texto = busca.value.trim(),
      pedido = ++vez;
    if (texto.length < 3) return;
    mostra('Buscando…');
    try {
      const cidades = await Clima.buscarCidade(texto);
      if (pedido !== vez) return;
      achados = cidades;
      escolha = cidades[0] || null;
      mostra(cidades.length ? '' : 'Nenhuma cidade com esse nome.');
    } catch (erro) {
      if (pedido === vez) mostra(erro.message);
    }
  }
  busca.addEventListener('input', () => {
    clearTimeout(relogio);
    relogio = setTimeout(procura, 600);
  });
  busca.addEventListener('keydown', erro => {
    if (erro.key === 'Enter') {
      clearTimeout(relogio);
      procura();
      busca.blur();
    }
  });
  mostra();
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
        el('h1', { class: 'menor', text: 'Clima' }),
      ),
      el(
        'section',
        { class: 'caixa' },
        el('h2', { text: 'Sua cidade' }),
        campo('Buscar cidade', busca),
        lista,
        botao(
          'neutro',
          PIN,
          'Usar minha localização',
          executar(async () => {
            vez++;
            mostra('Procurando sua posição…');
            try {
              const cidade = await Clima.localizar();
              achados = [cidade];
              escolha = cidade;
              mostra();
            } catch (erro) {
              mostra(erro.message);
            }
          }),
        ),
      ),
      el(
        'section',
        { class: 'problema' },
        el('h2', { text: 'O que sai do celular' }),
        el('p', {
          text: 'Só a posição aproximada da cidade, para consultar o tempo no Open-Meteo. Seus perfumes não são enviados. A localização exata não é guardada.',
        }),
      ),
      el(
        'div',
        { class: 'bloco', style: 'margin-top:auto' },
        botao(
          '',
          '',
          'Salvar',
          executar(async () => {
            if (!escolha) return toast('Escolha uma cidade.');
            await Clima.salvar(escolha);
            toast(Clima.estado.erro || 'Clima ligado.');
            back('inicio');
          }),
        ),
        el('button', {
          type: 'button',
          class: 'link',
          text: 'Sugerir sem usar o clima',
          onclick: executar(async () => {
            await Clima.salvar({ off: true });
            toast('Sugestões só pelo horário.');
            back('inicio');
          }),
        }),
        el('a', {
          class: 'versao',
          href: 'https://open-meteo.com/',
          target: '_blank',
          rel: 'noopener noreferrer',
          text: 'Dados de clima: Open-Meteo.com, CC BY 4.0',
        }),
      ),
    ],
    refresh() {},
    leave() {
      vez++;
      clearTimeout(relogio);
    },
  };
}

// ---------- Backup passo a passo ----------
const NOME = 'perfumes-backup',
  // Conta do GitHub, tirada do endereço do app.
  dono = () =>
    location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'fjazevedoltda-hub';
const LISTA = 'https://github.com/settings/personal-access-tokens';
const LINK = {
  repo: () => `https://github.com/new?name=${NOME}&owner=${dono()}&visibility=private`,
  chave: () => `${LISTA}/new?name=Perfumes&target_name=${dono()}&expires_in=366&contents=write`,
};

// Traduz o erro de conexão em [título, explicação, link para corrigir].
function problema(erro) {
  if (erro.kind === 'publico')
    return [
      'O repositório está público',
      'Sua coleção ficaria visível para qualquer pessoa. No GitHub, abra Settings do perfumes-backup e, no fim da página, use Change visibility para mudar para Private.',
      `https://github.com/${dono()}/${NOME}/settings`,
    ];
  if (erro.status === 404)
    return [
      'A chave não abre o ' + NOME,
      `No GitHub, toque na chave, em Edit, e em Repository access escolha ${NOME}. A chave continua a mesma. Se o repositório ainda não existe, volte ao passo 1.`,
      LISTA,
    ];
  if (erro.status === 403)
    return [
      'A chave não pode gravar',
      'No GitHub, toque na chave, em Edit, e em Permissions mude Contents para Read and write. A chave continua a mesma.',
      LISTA,
    ];
  if (erro.status === 401)
    return [
      'Esta chave não vale mais',
      'Ela venceu, foi apagada ou não foi copiada inteira. Crie outra e cole abaixo.',
      LINK.chave(),
    ];
  return ['Ainda não conectou', erro.message, ''];
}

const guia = { erro: null, token: '' }; // a chave fica só na memória até a conexão dar certo

// Tela do backup passo a passo: criar o repositório, dar acesso à chave e conectar.
export function guiado() {
  const root = el('div', { style: 'display:contents' }),
    // Repositório de backup: conta/nome.
    repo = () => Sync.state.conf?.repo || dono() + '/' + NOME;
  let passo = Sync.state.conf && Sync.state.kind !== 'key' ? 4 : Math.min(2, Number(pref('guia')) || 1);
  if (passo < 4 && Sync.state.conf && !guia.erro) {
    passo = 2;
    guia.erro = { status: Sync.state.status || 404, message: Sync.state.error };
    guia.token = Sync.state.conf.token;
  }

  // Muda de passo.
  const vai = numero => {
    passo = numero;
    if (numero < 3) pref('guia', String(numero));
    desenha();
    scrollTo(0, 0);
  };

  // Botão que abre uma página do GitHub.
  const abre = (href, texto, cls = '') =>
    el('a', { class: 'btn ' + cls, href, target: '_blank', rel: 'noopener noreferrer', text: texto });

  // Testa a chave e faz o primeiro backup.
  async function conecta() {
    if (!guia.token.trim()) return toast('Cole a chave do GitHub.');
    passo = 3;
    desenha();
    try {
      await Sync.connect(repo(), guia.token);
      guia.erro = null;
      guia.token = '';
      passo = 4;
      desenha();
      Sync.sync().catch(() => {});
    } catch (erro) {
      guia.erro = erro;
      passo = 2;
      desenha();
      scrollTo(0, 0);
    }
  }

  // Desenha o passo atual.
  function desenha() {
    // Aparência de um passo: feito, atual ou por fazer.
    const estado = numero =>
      passo > numero ? { class: 'feito1' } : passo === numero ? { 'aria-current': 'step' } : {};

    // Uma linha da lista de passos.
    const li = (numero, titulo, texto) =>
      el(
        'li',
        estado(numero),
        el('i', {}, passo > numero ? arrow(CERTO, 20) : String(numero)),
        el('div', {}, el('b', { text: titulo }), el('span', { class: 'suave', text: texto })),
      );
    const passos = el(
      'ol',
      { class: 'passos' },
      li(1, 'Criar o repositório', `Particular, com o nome ${NOME}`),
      li(
        2,
        'Dar acesso à chave',
        guia.erro && passo === 2 ? 'Falta corrigir um ponto' : 'Só para esse repositório',
      ),
      li(
        3,
        'Conectar e enviar',
        passo === 3 ? 'Conferindo com o GitHub…' : 'O app confere e faz o primeiro backup',
      ),
    );
    const token = el('input', {
      type: 'text',
      class: 'secreta',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      'data-1p-ignore': true,
      placeholder: 'Cole a chave aqui',
      value: guia.token,
      oninput: () => {
        guia.token = token.value;
      },
    });
    let corpo = [];
    if (passo === 1)
      corpo = [
        el(
          'section',
          { class: 'caixa' },
          el('p', {
            class: 'texto',
            text: `O GitHub abre com o nome e a opção Private já preenchidos. Entre na conta ${dono()} e toque em Create repository.`,
          }),
        ),
        el(
          'div',
          { class: 'bloco', style: 'margin-top:auto' },
          abre(LINK.repo(), 'Abrir no GitHub'),
          botao('neutro', '', 'Já criei o repositório', () => vai(2)),
        ),
      ];
    if (passo === 2 && guia.erro) {
      const [titulo, texto, href] = problema(guia.erro);
      corpo = [
        el(
          'section',
          { class: 'problema', role: 'alert' },
          el('h2', { text: titulo }),
          el('p', { text: texto }),
        ),
        campo('Chave do GitHub', token),
        el(
          'div',
          { class: 'bloco', style: 'margin-top:auto' },
          href && abre(href, 'Abrir no GitHub'),
          botao('neutro', '', 'Já corrigi, testar de novo', conecta),
          el('button', {
            type: 'button',
            class: 'link',
            text: 'Voltar ao passo 1',
            onclick: () => {
              guia.erro = null;
              vai(1);
            },
          }),
        ),
      ];
    } else if (passo === 2)
      corpo = [
        el(
          'section',
          { class: 'caixa' },
          el('p', {
            class: 'texto',
            text: 'A página abre com nome, validade e permissão preenchidos. Falta só isto:',
          }),
          el(
            'ol',
            { class: 'instrucoes' },
            el('li', {}, 'Em Repository access, marque ', el('b', { text: 'Only select repositories' }), '.'),
            el('li', {}, 'Escolha ', el('b', { text: NOME }), ', e não o repositório do app.'),
            el('li', {}, 'Toque em ', el('b', { text: 'Generate token' }), ' e copie a chave.'),
          ),
          abre(LINK.chave(), 'Abrir no GitHub'),
          campo('Chave do GitHub', token),
        ),
        el(
          'div',
          { class: 'bloco', style: 'margin-top:auto' },
          botao('', '', 'Conectar', conecta),
          el('button', { type: 'button', class: 'link', text: 'Voltar ao passo 1', onclick: () => vai(1) }),
        ),
      ];
    if (passo === 3)
      corpo = [
        el(
          'section',
          { class: 'caixa' },
          el('p', { class: 'texto girando', role: 'status', text: 'Conectando…' }),
        ),
      ];
    if (passo === 4)
      corpo = [
        el(
          'section',
          { class: 'caixa', role: 'status' },
          el('h2', {
            text: Sync.state.busy
              ? 'Enviando a coleção…'
              : Sync.state.error
                ? 'Conectado, mas falta enviar'
                : 'Backup ligado',
          }),
          el('p', {
            class: 'texto',
            text:
              Sync.state.error ||
              'Daqui em diante, cada alteração vai sozinha para o seu repositório particular. No outro celular, repita este passo a passo com o mesmo repositório.',
          }),
          Sync.state.expires &&
            el('p', {
              class: 'suave',
              text: 'A chave vale até ' + Sync.state.expires.split('-').reverse().join('/') + '.',
            }),
        ),
        el(
          'div',
          { class: 'bloco', style: 'margin-top:auto' },
          botao('', '', 'Ir para o Início', () => go('inicio', { replace: true })),
        ),
      ];
    root.replaceChildren(
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('ajustes') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'Ligar o backup' }),
      ),
      passos,
      ...corpo,
    );
  }
  desenha();
  return {
    node: [root],
    refresh() {
      if (passo === 4) desenha();
    },
  };
}
