// Tela Início (sugestão por clima e horário, semana), cidade do clima e passo a passo do backup
import { el, plural, stamp, daysAgo, daysBetween, quantoTempo } from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as Clima from './clima.js';
import { marcaOcasiao } from './ocasiao.js';
import * as Aprender from './aprender.js';
import { ordena, semClima, SAIDAS, PARA_OCASIAO } from './regra.js';
import { quando, noDia, data, DIAS } from './anotar.js';
import { abreSugestoes, cartaoDeFoto } from './sugestoes.js';
import { parado, diasSemUso, defineFiltros } from './filtros.js';
import { itens as naFila } from './fila.js';
import { alto, duvida, prepara, cartaoPassos, linhaPassos } from './telaguia.js';
import { go, back, toast, fail, ask, frame, arrow } from './ui.js';
import { btn as botao, run as executar, field as campo, pref, dataCurta, CERTO, percorre } from './comum.js';
import { mostraChave, dataInteira, informaValidade } from './telas.js';

// ---------- Início ----------
const parte = Clima.parte;
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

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
    texto =
      dias < 0
        ? 'Conferir a chave'
        : dias < 1
          ? 'Chave vence hoje'
          : 'Chave vence em ' + plural(dias, 'dia', 'dias');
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
      aba: agora.getHours() < 5 ? 'De manhã' : 'Amanhã',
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
      aba: 'À noite',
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
      aba: 'Agora',
      rot: 'Agora, ' + NOMES[periodo][0],
      titulo: 'Para agora',
      t: agora.getTime(),
      noite: periodo === 'noite',
      periodo: NOMES[periodo][1],
    },
    depois,
  ];
}

let saida = 'Dia a dia',
  escolheuSaida = false; // a pessoa já trocou a ocasião desde que abriu o app

// Primeira linha com o clima ligado: a cidade, que abre a troca, e a revisão.
const altoComCidade = cidade => {
  const virgula = cidade.includes(', ') ? cidade.lastIndexOf(', ') : cidade.length;
  return el(
    'div',
    { class: 'linha alto-tela' },
    el(
      'p',
      { class: 'revisao com-cidade' },
      el(
        'a',
        { class: 'cidade-atual', href: '#clima', 'aria-label': cidade + '. Mudar a cidade' },
        arrow(PIN, 16),
        // O nome pode ser cortado com reticências; o estado aparece sempre.
        el('span', { text: cidade.slice(0, virgula) }),
        el('b', { text: cidade.slice(virgula) }),
      ),
      el('span', { text: self.APP_VERSION, 'aria-label': 'revisão ' + self.APP_VERSION }),
    ),
    duvida('inicio'),
  );
};

// Tela Início.
export function inicio() {
  let vez = 0,
    fila = '',
    qual = null; // 0: Agora, 1: próximo momento. null: a pessoa não escolheu, o app decide
  const root = el('div', { style: 'display:contents' });

  // Anota o uso com o momento.
  const usei = async (id, instante) => {
    qual = null;
    await Dados.usar(id, true, stamp(), Aprender.contexto(instante.agora ? Date.now() : instante.t, saida)); // em "Agora" vale a hora do toque, mesmo com a tela aberta há horas
    scrollTo(0, 0); // a pergunta "Combinou com o dia?" aparece no alto
  };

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

  // Guarda a resposta de um uso de hoje: 1 combinou, -1 nem tanto.
  async function responde(id, valor) {
    await Dados.anotar([[id, stamp()]], { r: valor, x: 0 });
    toast(`Anotado. Ele ${valor === 1 ? 'sobe' : 'desce'} em dias assim.`);
  }

  // Janela de um uso de hoje: resposta, momento, ficha e Desmarcar.
  async function usoDeHoje(id) {
    const dia = stamp(),
      perfume = Dados.get(id);
    if (!perfume) return;
    const nota = perfume.diario[dia] || { r: 0 },
      momento = nota.x ? '' : Aprender.descreve(nota),
      linha = (texto, acao, valor) =>
        el(
          'button',
          { type: 'button', onclick: evento => evento.target.closest('dialog').close(valor) },
          el('span', { text: texto }),
          el('b', { text: acao }),
        ),
      resposta = (texto, valor) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(nota.r === valor),
          text: texto,
          onclick: evento => evento.target.closest('dialog').close(valor === 1 ? 'sim' : 'nao'),
        });
    const escolha = await ask({
      cls: 'folha uso-hoje',
      title: perfume.nome + ' hoje',
      body: [
        Aprender.ligado &&
          el(
            'div',
            { class: 'dupla', role: 'group', 'aria-label': 'Combinou com o dia?' },
            resposta('Combinou', 1),
            resposta('Nem tanto', -1),
          ),
        el(
          'div',
          { class: 'caixa linhas-uso' },
          linha(
            momento ? momento[0].toUpperCase() + momento.slice(1) : 'Sem horário anotado',
            'Corrigir',
            'corrigir',
          ),
          linha('Ficha do perfume', 'Abrir', 'ficha'),
        ),
      ].filter(Boolean),
      buttons: [
        { label: 'Fechar', value: '' },
        { label: 'Desmarcar o uso', value: 'tirar', kind: 'texto' },
      ],
    });
    if (escolha === 'sim' && nota.r !== 1) await responde(id, 1);
    if (escolha === 'nao' && nota.r !== -1) await responde(id, -1);
    if (escolha === 'corrigir') await quando({ dia, p: Dados.get(id) });
    if (escolha === 'ficha') go('ficha/' + id);
    if (escolha === 'tirar') {
      const antes = [Dados.estadoDia(id, dia)];
      await Dados.usar(id, false, dia);
      toast('Uso desmarcado.', 'Desfazer', () => Dados.fixar(antes));
    }
  }

  // Linha "Usado hoje". Enquanto a pessoa não responde, pergunta se o perfume combinou com o dia.
  const linhaUsado = (perfume, hoje) => {
    const nota = Aprender.ligado ? perfume.diario[hoje] || { r: 0 } : null,
      texto = !nota
        ? 'Usado hoje'
        : nota.r === 1
          ? 'Usado hoje, combinou'
          : nota.r === -1
            ? 'Usado hoje, nem tanto'
            : 'Usado hoje. Combinou com o dia?';
    return el(
      'section',
      { class: 'usado' },
      el(
        'button',
        { type: 'button', class: 'quem', onclick: () => usoDeHoje(perfume.id).catch(fail) },
        frame(perfume, 40),
        el('span', {}, el('span', { class: 'suave', text: texto }), el('b', { text: perfume.nome })),
        arrow(SETA, 20),
      ),
      nota &&
        !nota.r &&
        el(
          'div',
          { class: 'par' },
          botao(
            'ambar',
            '',
            'Combinou',
            executar(() => responde(perfume.id, 1)),
          ),
          botao(
            'neutro',
            '',
            'Nem tanto',
            executar(() => responde(perfume.id, -1)),
          ),
        ),
    );
  };

  // Janela "Por que este?".
  async function porque(sugestao, instante, clima) {
    const resposta = await ask({
      cls: 'folha' + (instante.amanha ? '' : ' par-no-alto'),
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
      usados = Dados.usadosEm(hoje).filter(perfume => perfume.lista === 'colecao'),
      // Já usou um perfume hoje: a sugestão útil é a do próximo momento.
      ver = qual ?? (usados.length ? 1 : 0),
      instante = instantes[ver],
      clima = Clima.em(instante.t), // do momento da sugestão
      climaAgora = Clima.em(instantes[0].t), // o do alto da tela
      conf = Clima.estado.conf;
    const comClima = conf && !conf.off,
      // Toque na temperatura: busca o clima de novo.
      atualizaClima = executar(async () => {
        toast('Atualizando o clima…');
        await Clima.atualizarAgora();
        const novo = Clima.em(Date.now());
        toast(
          novo ? `Clima atualizado: ${novo.temp}°, ${novo.texto}.` : 'O serviço não tem o clima desta hora.',
        );
      });
    const grau = el(
      'button',
      {
        type: 'button',
        class: 'grau',
        'aria-label': climaAgora
          ? `${climaAgora.temp} graus. Atualizar o clima`
          : comClima
            ? 'Atualizar o clima'
            : 'Ligar o clima',
        onclick: comClima ? atualizaClima : () => go('clima'),
      },
      climaAgora ? arrow(climaAgora.chuva ? CHUVA : instantes[0].noite ? LUA : SOL, 26) : arrow(PIN, 20),
      el('span', {
        class: climaAgora ? 'num' : '',
        text: climaAgora
          ? climaAgora.temp + '°'
          : comClima
            ? Clima.estado.busy
              ? 'Buscando'
              : 'Sem clima'
            : conf?.off
              ? 'Clima'
              : 'Ligar clima',
      }),
    );
    const topo = [
      comClima ? altoComCidade(Clima.comEstado(conf)) : alto('inicio'),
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
          text: !comClima
            ? 'Sugestão pelo horário'
            : climaAgora
              ? climaAgora.texto[0].toUpperCase() + climaAgora.texto.slice(1)
              : Clima.estado.busy
                ? 'Buscando o clima'
                : 'Sem previsão agora',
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
        cartaoPassos(refresh) || '',
      );
      return;
    }
    const chave = usados.map(perfume => perfume.id).join() + ver + saida;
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
      livres = todos.filter(perfume => !usados.includes(perfume)),
      // Todos já usados hoje: sugere entre todos em vez de ficar sem opção.
      lista = pontua(livres.length ? livres : todos, instante),
      total = lista.length,
      sugestao = lista[vez % total],
      perfume = sugestao.p;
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
          el('small', { text: instante.titulo + (ver && clima ? `, ${clima.temp}°` : '') }),
          el('h2', { text: perfume.nome }),
          el('p', { text: sugestao.curto }),
        ),
      ),
      el(
        'div',
        { class: 'par' },
        instante.amanha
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
        botao('escuro', '', 'Por que este?', () => porque(sugestao, instante, clima).catch(fail)),
      ),
    );
    const modo = el(
      'div',
      { class: 'dupla horario', role: 'group', 'aria-label': 'Horário' },
      instantes.map((item, indice) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(indice === ver),
          text: item.aba,
          'aria-label': item.rot, // a leitura de tela diz o momento inteiro
          onclick: () => {
            qual = indice;
            refresh();
          },
        }),
      ),
    );
    // Ocasião, ao lado do horário. Vale até fechar o app.
    const onde = el(
      'select',
      {
        class: 'onde',
        'aria-label': 'Para onde você vai',
        onchange: () => {
          saida = onde.value;
          escolheuSaida = true;
          refresh();
        },
      },
      SAIDAS.map(ocasiao => el('option', { value: ocasiao, text: ocasiao })),
      el('option', { value: '', text: 'Tanto faz' }),
    );
    onde.value = saida;
    // Só depois de a pessoa trocar a ocasião, e só se nenhum perfume está marcado para ela:
    // sem marca, a escolha quase não muda a sugestão.
    const semMarca =
      escolheuSaida &&
      saida &&
      !todos.some(perfume => perfume.ocasioes.includes(saida)) &&
      el(
        'button',
        { type: 'button', class: 'sem-ocasiao', onclick: () => marcaOcasiao(saida) },
        el('span', { text: `Nenhum perfume para ${PARA_OCASIAO[saida]}` }),
        el('b', { text: 'Marcar' }),
      );
    // Parados há 3 meses ou mais, do mais antigo para o mais novo.
    const esquecidos = todos.filter(parado).sort((a, b) => diasSemUso(b) - diasSemUso(a));
    const outros = lista.filter(item => item !== sugestao).slice(0, 10),
      semNotas = todos.filter(perfume => !Dados.fam(perfume)).length;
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
            onclick: () => noDia(dia, indice ? '' : saida).catch(fail),
          },
          usadosNesseDia.length ? frame(usadosNesseDia[0], 36) : el('span', { class: 'nada' }),
          indice ? SEMANA[data(dia).getDay()] : 'Hoje',
        );
      }),
    );
    const aprende = (Aprender.ligado && [anda()]) || [];
    root.replaceChildren(
      ...topo,
      ...(naFila.length
        ? [
            el(
              'button',
              { type: 'button', class: 'aviso', onclick: () => go('varios') },
              el('span', { text: plural(naFila.length, 'foto na fila', 'fotos na fila') }),
              el('u', { text: 'Conferir' }),
            ),
          ]
        : []),
      ...usados.map(item => linhaUsado(item, hoje)),
      el('div', { class: 'momento-linha' }, modo, onde),
      cartao,
      semMarca || '',
      ...(outros.length
        ? [
            el(
              'section',
              { class: 'bloco' },
              el(
                'div',
                { class: 'linha' },
                el('h2', { text: 'Também combinam' }),
                el('button', {
                  type: 'button',
                  class: 'link',
                  text: 'Ver todos',
                  'aria-label': 'Ver todas as sugestões',
                  onclick: () =>
                    abreSugestoes({
                      t: instante.agora ? 0 : instante.t,
                      periodo: instante.agora ? '' : parte(new Date(instante.t).getHours()),
                      saida,
                      texto: instante.titulo,
                    }),
                }),
              ),
              el(
                'div',
                { class: 'sugeridos' },
                outros.map(item =>
                  cartaoDeFoto(item.p, item.p.marca, () => {
                    percorre(
                      outros.map(outro => outro.p.id),
                      'Também combinam',
                    );
                    go('ficha/' + item.p.id);
                  }),
                ),
              ),
            ),
          ]
        : []),
      el('section', { class: 'bloco' }, el('h2', { text: 'Sua semana' }), semana),
      ...(esquecidos.length
        ? [
            el(
              'section',
              { class: 'bloco' },
              el(
                'div',
                { class: 'linha' },
                el('h2', { text: 'Esquecidos' }),
                el('button', {
                  type: 'button',
                  class: 'link',
                  text: 'Ver ' + esquecidos.length,
                  'aria-label': 'Ver os esquecidos na coleção',
                  onclick: () => {
                    defineFiltros('colecao', { uso: ['parado'] });
                    go('colecao');
                  },
                }),
              ),
              el(
                'div',
                { class: 'sugeridos' },
                esquecidos.slice(0, 10).map(item =>
                  cartaoDeFoto(
                    item,
                    Dados.diasDeUso(item).length ? quantoTempo(diasSemUso(item)) : 'nunca usado',
                    () => {
                      percorre(
                        esquecidos.map(perfume => perfume.id),
                        'Esquecidos',
                      );
                      go('ficha/' + item.id);
                    },
                  ),
                ),
              ),
            ),
          ]
        : []),
      ...(semNotas
        ? [
            el(
              'button',
              { type: 'button', class: 'aviso', onclick: () => go('organizar/notas') },
              el('span', {
                text: semNotas === 1 ? '1 perfume sem fragrância' : semNotas + ' perfumes sem fragrância',
              }),
              el('u', { text: 'Preencher' }),
            ),
          ]
        : []),
      // No fim, o que é só acompanhamento.
      ...aprende,
      linhaPassos() || '',
    );
  }
  refresh();
  prepara()
    .then(refresh)
    .catch(() => {});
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
        duvida('aprendi'),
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
        todas.length > 0 &&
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
  const conf = Clima.estado.conf,
    ehAtual = cidade => !!conf && !conf.off && cidade.nome === conf.nome && cidade.local === conf.local;
  let achados = Clima.recentes,
    vez = 0,
    relogio;
  const titulo = el('h3', { text: 'Últimas cidades' }),
    busca = el('input', {
      type: 'search',
      autocomplete: 'off',
      autocapitalize: 'words',
      enterkeyhint: 'search',
      placeholder: 'Por exemplo, São Paulo',
    }),
    lista = el('div', { class: 'bloco', role: 'status' });

  // Salva a cidade tocada e volta. A previsão chega em seguida, sem prender a tela.
  const escolhe = cidade =>
    executar(async () => {
      vez++;
      clearTimeout(relogio);
      await Clima.salvar(cidade, false);
      toast(`Cidade escolhida: ${Clima.comEstado(cidade)}.`);
      back('inicio');
    });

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
                'aria-pressed': String(ehAtual(cidade)),
                onclick: escolhe(cidade),
              },
              arrow(PIN, 24),
              el('span', {}, cidade.nome, cidade.local && el('small', { text: cidade.local })),
              ehAtual(cidade) ? arrow(CERTO) : el('span'),
            ),
          )),
    );

  // Com a busca vazia, mostra as últimas cidades usadas.
  function mostraRecentes() {
    achados = Clima.recentes;
    titulo.hidden = !achados.length;
    mostra(achados.length ? '' : 'Escreva o nome e toque na sua cidade.');
  }

  // Busca a cidade digitada. Respostas de buscas antigas são ignoradas.
  async function procura() {
    const texto = busca.value.trim(),
      pedido = ++vez;
    if (texto.length < 3) return mostraRecentes();
    titulo.hidden = true;
    mostra('Buscando…');
    try {
      const cidades = await Clima.buscarCidade(texto);
      if (pedido !== vez) return;
      achados = cidades;
      mostra(cidades.length ? '' : 'Nenhuma cidade com esse nome. Escreva o nome completo.');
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
  mostraRecentes();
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
        duvida('clima'),
      ),
      el(
        'section',
        { class: 'caixa' },
        el('h2', { text: 'Sua cidade' }),
        campo('Buscar cidade', busca),
        titulo,
        lista,
      ),
      el(
        'section',
        { class: 'problema' },
        el('h2', { text: 'O que sai do celular' }),
        el('p', {
          text: 'Só o nome que você busca e a posição aproximada da cidade, para o Open-Meteo informar o tempo. A localização do celular não é usada, e seus perfumes não são enviados.',
        }),
      ),
      el(
        'div',
        { class: 'bloco', style: 'margin-top:auto' },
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
        mostraChave(token),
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
          mostraChave(token),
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
          el('p', {
            class: 'suave',
            text: Sync.state.expires
              ? 'A chave vale até ' + dataInteira(Sync.state.expires) + '.'
              : 'Informe até quando a chave vale, para o app avisar antes.',
          }),
          el('button', {
            type: 'button',
            class: 'link',
            text: Sync.state.expires ? 'Mudar a data' : 'Informar a validade',
            onclick: executar(async () => {
              await informaValidade();
              if (passo === 4) desenha();
            }),
          }),
        ),
        el(
          'div',
          { class: 'bloco', style: 'margin-top:auto' },
          botao('', '', 'Ir para o Início', () => go('inicio', { replace: true })),
          el('button', {
            type: 'button',
            class: 'link',
            text: 'Trocar a chave',
            onclick: () => {
              guia.erro = null;
              guia.token = '';
              vai(2);
            },
          }),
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
