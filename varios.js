// Tela "Adicionar vários": escolher fotos, acompanhar a fila, conferir as dúvidas e salvar
import { el, plural, parseMoney } from './util.js';
import * as Dados from './dados.js';
import * as IA from './ia.js';
import * as Fila from './fila.js';
import { duvida } from './telaguia.js';
import { back, go, toast, ask, fail, frame, arrow } from './ui.js';
import { btn as botao, run as executar, field as campo, pergunta, completa } from './telas.js';

const FOTO = 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z';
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

// Perfume novo com os dados do item. preco é opcional.
const novoPerfume = (item, foto, preco = null) => ({
  lista: 'colecao',
  nome: item.dados.nome,
  marca: item.dados.marca || '',
  ml: item.dados.ml || null,
  preco,
  familia: item.dados.familia || '',
  notas: {
    topo: item.dados.topo || [],
    coracao: item.dados.coracao || [],
    fundo: item.dados.fundo || [],
  },
  distintos: [],
  foto,
});

// Salva um item na coleção. Se já houver um igual, pergunta o que fazer. Devolve false se a pessoa desistiu.
async function salva(item, preco) {
  const igual = Fila.situacao(item).repetido;
  let escolha = '';
  if (igual) {
    escolha = await pergunta({
      a: igual,
      b: { ...novoPerfume(item, '', preco), id: item.id, unidades: 1 },
      urlB: fotoDe(item),
      onde: 'colecao',
    });
    if (!escolha) return false;
    if (escolha === 'engano') {
      await encerra(item);
      return true;
    }
  }
  const novo = novoPerfume(item, await Dados.putPhoto(item.foto), preco),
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

// Janela para conferir um item.
async function confere(item) {
  const dados = item.dados || {},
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
    preco = el('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' }),
    { texto } = Fila.situacao(item);
  const notas = [...(dados.topo || []), ...(dados.coracao || []), ...(dados.fundo || [])];
  const resposta = await ask({
    cls: 'folha',
    title: 'Conferir',
    body: [
      el(
        'div',
        { class: 'conferir' },
        frame({ id: item.id, nome: dados.nome, familia: dados.familia }, 120, 'alto', fotoDe(item)),
        texto && el('b', { class: 'falta', text: texto[0].toUpperCase() + texto.slice(1) + '.' }),
      ),
      el('div', { class: 'par nm' }, campo('Nome', nome), campo('Marca', marca)),
      el('div', { class: 'par' }, campo('Volume (ml)', ml), campo('Valor (R$)', preco)),
      el('p', {
        class: 'suave pequeno',
        text: notas.length
          ? 'Notas: ' + notas.join(', ') + '.'
          : 'Ao salvar, a IA procura as notas pelo nome e pela marca.',
      }),
    ],
    buttons: [
      { label: 'Salvar na coleção', value: 'ok' },
      { label: 'Ler de novo com a IA', value: 'repete', kind: 'neutro' },
      { label: 'Tirar da fila', value: 'tira', kind: 'perigo' },
      { label: 'Fechar', value: '', kind: 'texto' },
    ],
  });
  if (resposta === 'repete') return Fila.repete(item.id);
  if (resposta === 'tira') return encerra(item);
  if (resposta !== 'ok') return;
  const volume = parseMoney(ml.value),
    valor = parseMoney(preco.value),
    mudouNome = nome.value.trim() !== (dados.nome || '') || marca.value.trim() !== (dados.marca || '');
  // Guarda o que foi digitado, mesmo que falte algo para salvar.
  await Fila.corrige(item.id, {
    nome: nome.value.trim(),
    marca: marca.value.trim(),
    ml: Number.isNaN(volume) ? dados.ml || null : volume || null,
    conferido: true,
    // Notas e família eram do nome antigo: serão procuradas de novo.
    ...(mudouNome && dados.nome ? { topo: [], coracao: [], fundo: [], familia: '', temNotas: false } : {}),
  });
  if (!nome.value.trim()) return toast('Escreva o nome para salvar.');
  if (Number.isNaN(volume) || Number.isNaN(valor)) return toast('Use só números no volume e no valor.');
  if (await salva(item, valor)) toast('Salvo na coleção.');
}

// Salva de uma vez os que não têm dúvida.
async function salvaProntos() {
  const prontos = Fila.itens.filter(item => Fila.situacao(item).estado === 'pronto');
  let salvos = 0;
  for (const item of prontos) {
    // Confere de novo: dois iguais na fila, o segundo deixa de estar pronto quando o primeiro é salvo.
    if (Fila.situacao(item).estado !== 'pronto') continue;
    await salva(item);
    salvos++;
  }
  toast(plural(salvos, 'perfume salvo', 'perfumes salvos') + ' na coleção.');
  if (!Fila.itens.length) back('colecao');
}

// Tela Adicionar vários.
export function varios() {
  const root = el('div', { style: 'display:contents' });
  let temChave = true,
    vivo = true,
    acordado = null;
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
        const ruins = await Fila.adiciona(arquivos);
        if (ruins) toast(plural(ruins, 'foto não pôde ser aberta.', 'fotos não puderam ser abertas.'));
      } catch (erro) {
        fail(erro);
      }
    },
  });

  // Mantém a tela acesa enquanto a fila roda, se o celular permitir.
  async function acende() {
    if (Fila.rodando && vivo && !acordado) {
      acordado = 'pedindo';
      acordado = (await navigator.wakeLock?.request('screen').catch(() => null)) || null;
      if (!vivo) acordado?.release?.();
    } else if (!Fila.rodando && acordado?.release) {
      acordado.release();
      acordado = null;
    }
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

  // Uma foto da fila.
  function linha(item) {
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
          text: [dados.marca, dados.ml && String(dados.ml).replace('.', ',') + ' ml', texto]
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
    root.replaceChildren(
      ...(itens.length
        ? [
            andamento(),
            el('div', { class: 'opcoes' }, itens.map(linha)),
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
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('colecao') },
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
      acordado?.release?.();
    },
  };
}
