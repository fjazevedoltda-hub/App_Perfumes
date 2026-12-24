// Telas Adicionar/Editar, Ajustes e Conexões, e peças comuns das telas. Cada função devolve {node, refresh}: refresh atualiza sem perder o que está sendo digitado.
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
import { semValores } from './valor.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as Clima from './clima.js';
import * as Aprender from './aprender.js';
import { semDado } from './organizar.js';
import * as IA from './ia.js';
import * as Arquivo from './arquivo.js';
import { ajusta as ajustaFoto, corta } from './recorte.js';
import * as Backups from './backups.js';
import * as Atualiza from './atualiza.js';
import { AJUDA } from './ajuda.js';
import { alto, duvida } from './telaguia.js';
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
  CERTO = 'M5 12l5 5 9-10';

// Botão grande. icone é o desenho ('' para nenhum) e classe é a cor: ambar, branco, neutro, perigo, escuro ou texto.
const botao = (classe, icone, texto, onclick, props = {}) =>
  el(
    'button',
    { type: 'button', class: 'btn ' + classe, onclick, ...props },
    icone && arrow(icone, 20),
    el('span', { text: texto }),
  );

// Linha "JG Perfumes revisão V..." no alto das telas.
const revisao = () =>
  el('p', { class: 'revisao' }, 'JG Perfumes ', el('b', { text: 'revisão ' + self.APP_VERSION }));

// Lê ou guarda uma preferência de tela neste celular.
const pref = (chave, valor) => {
  try {
    if (valor === undefined) return localStorage.getItem('meus-perfumes-' + chave) || '';
    localStorage.setItem('meus-perfumes-' + chave, valor);
  } catch {
    return '';
  }
};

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
      !semValores() && el('b', { text: perfume.preco === null ? 'Sem valor' : money(perfume.preco) }),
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

// Aviso ao guardar nos desejos um perfume que já está na coleção. Devolve 'ok', 'engano' ou '' (fechou sem escolher).
const jaTenho = tenho =>
  ask({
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

// Mostra o primeiro par repetido e faz o que a pessoa escolher. Devolve true se resolveu.
async function conferir(qualLista) {
  const par = Dados.repetidos(qualLista)[0];
  if (!par) return;
  const escolha = await pergunta({ a: par[0], b: par[1], onde: qualLista, conferindo: true });
  if (!escolha) return;
  // Relê os dois: podem ter mudado no outro celular enquanto a janela estava aberta.
  const [a, b] = par.map(perfume => structuredClone(Dados.get(perfume.id)));
  if (!a || !b) {
    toast('Este perfume mudou no outro celular. Confira de novo.');
    return false;
  }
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
  return true;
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

// ---------- Pirâmide ----------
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
    // Enquadramento da foto do formulário.
    recorteAtual = () =>
      rascunho.recorte !== undefined ? rascunho.recorte : rascunho.buf === undefined ? perfume.recorte : null,
    // Foto ou desenho do frasco, com o que está no formulário.
    quadro = (h, classe = '') =>
      frame(
        {
          id: id || 'novo',
          nome: valores.nome,
          familia: valores.familia || Dados.fam({ notas: pelasNotas() }) || (id ? '' : 'Âmbar'),
          foto: rascunho.buf === undefined ? perfume.foto : '',
          recorte: recorteAtual(),
        },
        h,
        classe,
        rascunho.urlCorte || rascunho.url,
      );

  // Foto nova ou removida: o ajuste da anterior não serve mais.
  function esqueceCorte() {
    if (rascunho.urlCorte) URL.revokeObjectURL(rascunho.urlCorte);
    rascunho.urlCorte = '';
    rascunho.recorte = undefined;
  }

  // Abre Ajustar foto e guarda o enquadramento no rascunho.
  const enquadra = async () => {
    const foto = rascunho.buf || (perfume.foto && (await Dados.getPhoto(perfume.foto)));
    if (!foto) return toast('A foto ainda não chegou neste celular.');
    const novo = await ajustaFoto(foto, recorteAtual());
    if (novo === undefined) return;
    esqueceCorte();
    rascunho.recorte = novo;
    if (novo && rascunho.buf) rascunho.urlCorte = URL.createObjectURL((await corta(foto, novo)).blob);
    rascunho.sujo = true;
    if (vivo) desenha();
  };

  // Recebe a foto da câmera ou da galeria e, em um perfume novo, já identifica.
  const pega = async evento => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!arquivo) return;
    try {
      const foto = await shrinkPhoto(arquivo),
        grande = await photoForAI(arquivo).catch(() => null);
      if (rascunho.url) URL.revokeObjectURL(rascunho.url);
      esqueceCorte();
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
                esqueceCorte();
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
    rotPreco = el('span', {}),
    fPreco = campo(rotPreco, entradas.preco),
    // Com os valores escondidos, os campos só aparecem se a pessoa pedir.
    fechado =
      semValores() &&
      el(
        'div',
        { class: 'caixa linha valor-fechado' },
        el('span', { text: 'Valor escondido' }),
        el('button', {
          type: 'button',
          class: 'link',
          text: 'Mostrar',
          onclick: () => {
            fechado.hidden = true;
            fPreco.hidden = false;
            fAtual.hidden = valores.lista !== 'colecao';
          },
        }),
      );
  fPreco.hidden = !!fechado;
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
    fAtual.hidden = l !== 'colecao' || !!(fechado && !fechado.hidden);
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
    if (rascunho.urlCorte) URL.revokeObjectURL(rascunho.urlCorte);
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
        const escolha = await jaTenho(tenho);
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
          novo.recorte = recorteAtual();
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
        recorte: recorteAtual(),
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
        // Volta para a ficha ou para a lista de Organizar de onde a edição foi aberta.
        id && (history.state?.from === 'ficha/' + id || /^organizar/.test(history.state?.from))
          ? history.state.from
          : valores.lista,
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
    duvida('novo'),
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
      fechado,
      fPreco,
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

  const LUPA = 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20.500 20.500';
  // Abre a busca de imagens do Google com o nome e a marca. A pessoa salva a imagem e usa Colocar foto.
  function procuraFoto(evento) {
    const nome = valores.nome.trim();
    if (!nome) {
      evento.preventDefault();
      toast('Escreva o nome do perfume antes de procurar a foto.');
      entradas.nome.focus();
      return;
    }
    const busca = [valores.marca.trim(), nome, 'perfume'].filter(Boolean).join(' ');
    evento.currentTarget.href = 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(busca);
    toast('Salve a imagem, volte ao app e toque em Colocar foto.');
  }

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
            ? el(
                'div',
                { class: 'acoes-foto' },
                el('button', {
                  type: 'button',
                  class: 'link',
                  text: 'Ajustar foto',
                  onclick: () => enquadra().catch(fail),
                }),
                el('button', { type: 'button', class: 'link', text: 'Trocar foto', onclick: trocaFoto }),
              )
            : el(
                'div',
                { class: 'sem-foto' },
                botao('branco', CAM, 'Colocar foto', trocaFoto),
                el(
                  'a',
                  {
                    class: 'btn branco',
                    href: 'https://www.google.com/search',
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    onclick: procuraFoto,
                  },
                  arrow(LUPA, 20),
                  el('span', { text: 'Procurar foto' }),
                ),
              ),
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
        el(
          'div',
          { class: 'linha', style: 'justify-content:space-evenly' },
          el('button', {
            type: 'button',
            class: 'link',
            text: lendo ? 'Digitar eu mesmo' : 'Digitar sem foto',
            onclick: digitar,
          }),
          !lendo &&
            !id &&
            el('button', {
              type: 'button',
              class: 'link',
              text: 'Adicionar vários',
              // Troca de tela no lugar desta: o Voltar leva para a lista, e não para o cadastro de um perfume.
              onclick: () => {
                if (!entradas.nome.value.trim()) rascunho.sujo = false;
                go(valores.lista === 'desejos' ? 'varios/desejos' : 'varios', { replace: true });
              },
            }),
        ),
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

// ---------- 4. Comprei ----------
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
            !semValores() &&
            el('span', { class: 'suave', text: 'Preço nos desejos: ' + money(perfume.preco) }),
        ),
      ),
      !semValores() && campo('Quanto você pagou? (R$)', pago), // escondido: fica o preço que já estava
    ].filter(Boolean),
    buttons: [
      { label: 'Salvar na coleção', value: 'ok' },
      { label: 'Ainda não comprei', value: '', kind: 'neutro' },
    ],
  });
  if (resposta === 'ok') await passa(perfume, parseMoney(pago.value));
}

// Atalho de arrastar um desejo para a direita. Com preço, passa direto, e o preço vira o valor pago.
// Sem preço, pergunta quanto a pessoa pagou; ela pode deixar para depois.
async function guarda(perfume) {
  if (perfume.preco !== null || semValores()) return passa(perfume, perfume.preco);
  const pago = el('input', {
      class: 'valor-grande',
      inputmode: 'decimal',
      autocomplete: 'off',
      placeholder: '0,00',
      enterkeyhint: 'done',
    }),
    janela = ask({
      cls: 'folha',
      title: 'Pôr na coleção',
      body: [
        el(
          'div',
          { class: 'de-quem' },
          frame(perfume, 52),
          el(
            'span',
            {},
            el('b', { text: perfume.nome }),
            el('span', { class: 'suave', text: resumo(perfume) }),
          ),
        ),
        campo('Quanto você pagou? (R$)', pago),
      ],
      buttons: [
        { label: 'Salvar na coleção', value: 'ok' },
        { label: 'Pôr o valor depois', value: 'depois', kind: 'neutro' },
        { label: 'Cancelar', value: '', kind: 'texto' },
      ],
    });
  pago.focus();
  const resposta = await janela;
  if (resposta) await passa(perfume, resposta === 'ok' ? parseMoney(pago.value) : null);
}

// Passa o desejo para a coleção com o valor pago (null: sem valor), cuidando dos repetidos.
async function passa(perfume, valorPago) {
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

// ---------- 5. Ajustes e backup ----------
// Escolha do tema: Automático, Claro ou Escuro. Vale só para este celular (tema.js).
function aparencia() {
  const botoes = [
      ['', 'Automático'],
      ['claro', 'Claro'],
      ['escuro', 'Escuro'],
    ].map(([valor, texto]) =>
      el('button', {
        type: 'button',
        text: texto,
        onclick: () => {
          self.TEMA.muda(valor);
          marca();
        },
        value: valor,
      }),
    ),
    marca = () =>
      botoes.forEach(botao =>
        botao.setAttribute('aria-pressed', String(botao.value === self.TEMA.escolha())),
      );
  marca();
  return el('div', { class: 'dupla tema', role: 'group', 'aria-label': 'Aparência' }, botoes);
}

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

// Situação do backup, no alto de Ajustes. Com tudo certo, cabe em uma linha; com problema, explica e mostra o que fazer.
function situacao() {
  const { conf, busy, kind, error, dirty, last, ruins } = Sync.state,
    sincroniza = executar(async () => {
      await Sync.sync();
      toast('Tudo sincronizado.');
    }),
    guiado = () => go('guiado');
  if (!conf)
    return [
      'Só neste celular',
      'Conecte ao GitHub para ter backup automático e usar a coleção nos dois celulares.',
      'Ligar o backup',
      guiado,
    ];
  if (busy) return ['Sincronizando…', 'Pode continuar usando.', 'Sincronizar', sincroniza, true];
  if (kind === 'key') return ['Precisa de atenção', error, 'Corrigir passo a passo', guiado];
  if (error) return [dirty ? 'Falta enviar' : 'Não sincronizado', error, 'Tentar de novo', sincroniza];
  if (dirty) return ['Falta enviar', 'Alterações só neste celular', 'Sincronizar', sincroniza, true];
  if (ruins)
    return [
      'Tudo salvo',
      `${plural(ruins, 'foto está danificada', 'fotos estão danificadas')} no GitHub: coloque a foto de novo em Editar.`,
      'Sincronizar agora',
      sincroniza,
    ];
  const quando = when(last);
  return ['Tudo salvo', quando[0].toUpperCase() + quando.slice(1), 'Sincronizar', sincroniza, true];
}

const DIREITA = 'M9 5l7 7-7 7';

// Tela Ajustes.
export function backup() {
  const estado = el('section', { class: 'estado', 'aria-live': 'polite' }),
    valores = {}; // texto à direita de cada linha

  // Uma linha: ícone, nome, situação e seta. destino é um endereço ou uma ação.
  const item = (chave, desenho, nome, destino) => {
    valores[chave] = el('span', { class: 'suave' });
    const partes = [arrow(desenho), el('b', { text: nome }), valores[chave], arrow(DIREITA, 16)];
    return typeof destino === 'string'
      ? el('a', { href: '#' + destino }, partes)
      : el('button', { type: 'button', onclick: destino }, partes);
  };

  // Atualiza a situação do backup e o texto de cada linha.
  async function refresh() {
    const [titulo, texto, rotulo, acao, curto] = situacao(),
      { conf, busy, auto, kind } = Sync.state,
      todos = Dados.list('colecao'),
      falta = new Set(['foto', 'marca', 'notas', 'valor'].flatMap(chave => semDado(chave).map(p => p.id)))
        .size,
      usos = Aprender.entradas().length,
      clima = Clima.estado.conf;
    estado.classList.toggle('curto', !!curto);
    estado.replaceChildren(
      el('div', {}, el('h2', { text: titulo }), el('p', { text: texto })),
      el('button', { type: 'button', class: 'btn ambar', text: rotulo, disabled: busy, onclick: acao }),
    );
    valores.copias.textContent = !conf ? 'Desligado' : auto ? 'Automático' : 'Manual';
    valores.organizar.textContent = !todos.length ? '' : falta ? `${falta} a completar` : 'Tudo certo';
    valores.aprendi.textContent = Aprender.ligado ? plural(usos, 'uso', 'usos') : 'Desligado';
    valores.clima.textContent = clima && !clima.off ? clima.nome : 'Desligado';
    valores.versao.textContent = self.APP_VERSION;
    const ligadas = (conf && kind !== 'key' ? 1 : 0) + ((await IA.hasKey()) ? 1 : 0);
    valores.conexoes.textContent = ['Nenhuma ligada', '1 de 2 ligadas', '2 ligadas'][ligadas];
  }
  const node = [
    alto('ajustes'),
    el('h1', { text: 'Ajustes' }),
    estado,
    el(
      'nav',
      { class: 'itens', 'aria-label': 'Backup' },
      item(
        'copias',
        'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.500 4.300 4.300 0 0 0 7 18z',
        'Backup e arquivos',
        'copias',
      ),
      item('conexoes', 'M8 11a4 4 0 1 1 3 3l-6 6H3v-3z', 'Conexões', 'conexoes'),
    ),
    el(
      'nav',
      { class: 'itens', 'aria-label': 'Coleção e sugestões' },
      item('organizar', 'M4 6h16M4 12h10M4 18h6', 'Organizar', 'organizar'),
      item('aprendi', 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', 'O que aprendi', 'aprendi'),
      item(
        'clima',
        'M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
        'Clima e cidade',
        'clima',
      ),
    ),
    el('h2', { text: 'Aparência' }),
    aparencia(),
    el(
      'nav',
      { class: 'itens', 'aria-label': 'Ajuda e versão' },
      item(
        'ajuda',
        'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 16.500v.01',
        'Ajuda',
        'ajuda',
      ),
      item(
        'versao',
        'M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4',
        'Procurar atualização',
        executar(procuraVersao),
      ),
    ),
  ];
  refresh();
  return { node, refresh };
}

// Tela Backup e arquivos: sincronização automática, arquivo no celular e backups anteriores.
export function copias() {
  const resumoDados = el('p', { class: 'suave' }),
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
  const hist = Backups.resumo();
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

  // Atualiza a chave automática, a contagem e os backups anteriores.
  function refresh() {
    const { conf, auto: ligada, last } = Sync.state,
      perfumes = Dados.all().filter(p => !p.excluido),
      fotos = perfumes.filter(p => p.foto).length;
    resumoDados.textContent =
      `${plural(perfumes.length, 'perfume', 'perfumes')} e ${plural(fotos, 'foto', 'fotos')}` +
      (conf && last ? `. Sincronizado ${when(last)}.` : ' neste celular.');
    autoBox.hidden = !conf;
    auto.setAttribute('aria-checked', String(ligada));
    hist.refresh();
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
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('ajustes') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'Backup e arquivos' }),
        duvida('copias'),
      ),
      resumoDados,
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
      hist.node,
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
// Botão que mostra ou esconde a chave colada em um campo.
export const mostraChave = entrada =>
  el('button', {
    type: 'button',
    class: 'link mostra-chave',
    text: 'Mostrar a chave',
    'aria-pressed': 'false',
    onclick: evento => {
      const escondida = entrada.classList.toggle('secreta');
      evento.currentTarget.textContent = escondida ? 'Mostrar a chave' : 'Esconder a chave';
      evento.currentTarget.setAttribute('aria-pressed', String(!escondida));
    },
  });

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
  // Conexão que já funciona fica em uma linha. "Mudar" abre os campos.
  const abertas = { github: false, ia: false },
    recolhe = (qual, campos) => {
      const texto = el('span', { class: 'suave' }),
        linha = el(
          'div',
          { class: 'linha' },
          texto,
          el('button', {
            type: 'button',
            class: 'link',
            text: 'Mudar',
            'aria-label': qual === 'github' ? 'Mudar o backup no GitHub' : 'Mudar a IA da pirâmide',
            onclick: () => {
              abertas[qual] = true;
              refresh();
            },
          }),
        ),
        caixa = el('div', { class: 'campos-conexao' }, campos);
      // pronta: a conexão funciona. frase: o que mostrar na linha recolhida.
      return {
        partes: [linha, caixa],
        mostra: (pronta, frase) => {
          linha.hidden = !pronta || abertas[qual];
          caixa.hidden = !linha.hidden;
          texto.textContent = frase;
        },
      };
    };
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
          abertas.github = abertas.ia = false;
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
    abertas.github = false;
    toast('GitHub conectado. Sincronizando…');
    Sync.sync()
      .then(() => toast('Coleção sincronizada.'))
      .catch(fail);
  });
  testa(botaoIA, erroIA, async () => {
    await IA.connect(chave.value || (await Dados.getConf('gemini'))?.key || '');
    chave.value = '';
    abertas.ia = false;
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
    dobraGitHub.mostra(conf && !ruim, conf?.repo || '');
    dobraIA.mostra(temIA, 'Chave salva neste celular');
  }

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
  const dobraGitHub = recolhe('github', [
      campo('Repositório particular', repo),
      campo('Chave do GitHub', token),
      mostraChave(token),
      erroGitHub,
      botaoGitHub,
      pe('github', removerGitHub),
    ]),
    dobraIA = recolhe('ia', [
      campo('Chave do Gemini', chave),
      mostraChave(chave),
      erroIA,
      botaoIA,
      pe('gemini', removerIA),
    ]);
  refresh();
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
        duvida('conexoes'),
      ),
      el('p', {
        style: 'color:var(--texto)',
        text: 'Cole cada chave uma vez. Elas ficam só neste celular e não entram no backup.',
      }),
      el(
        'section',
        { class: 'caixa' },
        el('div', { class: 'linha' }, el('h2', { text: 'Backup no GitHub' }), situacaoGitHub),
        dobraGitHub.partes,
        validade,
      ),
      el(
        'section',
        { class: 'caixa' },
        el('div', { class: 'linha' }, el('h2', { text: 'IA da pirâmide' }), situacaoIA),
        dobraIA.partes,
      ),
    ],
    refresh,
  };
}

export {
  porNome,
  somaPrecos,
  avisoRepetidos,
  comprei,
  guarda,
  pergunta,
  completa,
  conferir,
  NIVEIS,
  resumo as sub,
  botao as btn,
  executar as run,
  campo as field,
  revisao,
  jaTenho,
  restaura,
  pref,
  dataCurta,
  CERTO,
};
