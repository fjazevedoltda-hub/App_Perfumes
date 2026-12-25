// Fila de "Adicionar vários": guarda as fotos neste celular e identifica uma de cada vez com a IA
import { shrinkPhoto, photoForAI, uid, norm } from './util.js';
import * as Dados from './dados.js';
import * as IA from './ia.js';

export const TEMPO = { entre: 4000, cota: 60000, cotas: 3 }; // espera entre fotos, espera quando a cota acaba, e quantas vezes esperar
const FECHADO = 'Parou porque o app ficou fechado.';
export const LIMITE = 60; // fotos na fila ao mesmo tempo

// Cada item: {id, ordem, lista, foto, grande, estado, tentativas, dados, aviso}
// lista: onde será salvo, 'colecao' ou 'desejos' (itens de antes da V2.1 não têm: valem 'colecao').
// foto: a que será salva. grande: a que vai para a IA, apagada depois de lida.
// digitado: o que a pessoa escreveu antes de a IA ler. Vale mais do que a leitura.
// estado: 'espera', 'lendo' ou 'lido'. dados: o que a IA leu (null se não reconheceu). aviso: por que falhou.
export const itens = [];
export let rodando = false;
export let pausa = ''; // motivo de estar parada, ou ''
let banco = null,
  cotas = 0,
  relogio = 0;
const ouvintes = [];

// Registra uma função para ser chamada quando a fila mudar.
export const onFila = ouvinte => ouvintes.push(ouvinte);

// Chama as funções registradas em onFila.
const avisa = () => ouvintes.forEach(ouvinte => ouvinte());

// Faz uma operação no banco da fila, separado do banco dos perfumes. Nada daqui vai para o backup.
async function noBanco(modo, operacao) {
  banco ||= await new Promise((ok, no) => {
    const pedido = indexedDB.open('meus-perfumes-fila', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('itens', { keyPath: 'id' });
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => no(pedido.error);
  });
  return new Promise((ok, no) => {
    const transacao = banco.transaction('itens', modo),
      pedido = operacao(transacao.objectStore('itens'));
    transacao.oncomplete = () => ok(pedido.result);
    transacao.onerror = transacao.onabort = () => no(transacao.error || Error('Falha ao guardar a fila.'));
  });
}
const guarda = item => noBanco('readwrite', loja => loja.put(item));

// Lê a fila guardada. Chamada uma vez, ao abrir o app.
export async function abrir() {
  const guardados = await noBanco('readonly', loja => loja.getAll());
  for (const item of guardados.sort((a, b) => a.ordem - b.ordem))
    itens.push(item.estado === 'lendo' ? { ...item, estado: 'espera' } : item);
  if (itens.length) avisa();
}

// Lista em que o item será salvo.
export const listaDe = item => (item.lista === 'desejos' ? 'desejos' : 'colecao');

// Coloca fotos na fila, para a lista escolhida, e começa a identificar. Devolve quantas não puderam ser abertas.
export async function adiciona(arquivos, lista = 'colecao') {
  let ruins = 0;
  for (const arquivo of [...arquivos].slice(0, Math.max(0, LIMITE - itens.length))) {
    try {
      const item = {
        id: uid(),
        ordem: Date.now() + Math.random(),
        lista,
        foto: await shrinkPhoto(arquivo),
        grande: await photoForAI(arquivo).catch(() => null),
        estado: 'espera',
        tentativas: 0,
        dados: null,
        aviso: '',
      };
      await guarda(item);
      itens.push(item);
      avisa();
      roda();
    } catch (erro) {
      if (erro?.name === 'QuotaExceededError') throw erro;
      ruins++;
    }
  }
  return ruins;
}

// Tira um item da fila.
export async function tira(id) {
  const i = itens.findIndex(item => item.id === id);
  if (i >= 0) itens.splice(i, 1);
  await noBanco('readwrite', loja => loja.delete(id));
  avisa();
}

// Corrige os dados de um item, digitados pela pessoa.
export async function corrige(id, dados) {
  const item = itens.find(item => item.id === id);
  if (!item) return;
  item.dados = { ...item.dados, ...dados };
  if (item.estado !== 'lido') item.digitado = { ...item.digitado, ...dados };
  await guarda(item);
  avisa();
}

// Muda a lista de alguns itens. trocas: pares [id, lista].
export async function destina(trocas) {
  for (const [id, lista] of trocas) {
    const item = itens.find(item => item.id === id);
    if (!item) continue;
    item.lista = lista;
    await guarda(item);
  }
  avisa();
}

// Pede para a IA ler de novo.
export async function repete(id) {
  const item = itens.find(item => item.id === id);
  if (!item) return;
  // O preço e a prioridade não vêm da foto: continuam como estavam.
  const { preco, prioridade } = item.dados || {},
    digitado = preco || prioridade ? { preco: preco ?? null, prioridade } : null;
  Object.assign(item, { estado: 'espera', tentativas: 0, dados: digitado, digitado, aviso: '' });
  await guarda(item);
  continua();
}

// Retoma a fila depois de uma pausa.
export function continua() {
  cotas = 0;
  pausa = '';
  roda();
}

// Para a fila com um motivo. Com espera, tenta de novo sozinha depois desse tempo.
function para(motivo, espera = 0) {
  pausa = motivo;
  clearTimeout(relogio);
  if (espera)
    relogio = setTimeout(() => {
      pausa = '';
      roda();
    }, espera);
}

// Junta a leitura da IA com o que a pessoa já tinha digitado. Devolve null se não há nada.
function junta(lido, digitado) {
  if (!digitado) return lido;
  if (!lido) return digitado;
  const escritos = Object.fromEntries(
      Object.entries(digitado).filter(([, valor]) => valor !== '' && valor !== null && valor !== undefined),
    ),
    dados = { ...lido, ...escritos, conferido: !!escritos.nome },
    outro = ['nome', 'marca'].some(k => escritos[k] && norm(escritos[k]) !== norm(lido[k]));
  // A pessoa escreveu outro perfume: as notas lidas não servem e serão procuradas pelo nome.
  return outro ? { ...dados, topo: [], coracao: [], fundo: [], familia: '', temNotas: false } : dados;
}

// Lê um item com a IA. Devolve false se a fila precisa parar.
async function le(item) {
  item.estado = 'lendo';
  avisa();
  try {
    const lido = await IA.identify({ foto: item.grande || item.foto });
    cotas = 0;
    item.estado = 'lido';
    item.dados = junta(lido.achou ? lido : null, item.digitado);
    item.digitado = null;
    item.aviso = '';
    item.grande = null; // já foi lida: libera espaço
  } catch (erro) {
    item.estado = 'espera';
    if (erro.noKey || erro.bad || erro.chave) {
      para(erro.noKey ? 'Falta ligar a IA.' : 'A chave do Gemini não é válida. Confira em Conexões.');
      return false;
    }
    if (navigator.onLine === false) {
      para('Sem internet. Continua quando ela voltar.');
      return false;
    }
    if (erro.cota) {
      if (++cotas > TEMPO.cotas)
        para('A cota gratuita do Gemini acabou por agora. Toque em Continuar mais tarde.');
      else para('O Gemini pediu para esperar. Continua sozinho em 1 minuto.', TEMPO.cota);
      return false;
    }
    if (document.visibilityState === 'hidden') {
      para(FECHADO);
      return false;
    }
    if (++item.tentativas >= 2) {
      item.estado = 'lido';
      item.aviso = erro.message || 'A IA não respondeu.';
    }
  } finally {
    if (itens.includes(item)) await guarda(item).catch(() => {});
    avisa();
  }
  return true;
}

// Identifica o que está esperando, uma foto de cada vez. Continua mesmo com a pessoa em outra tela do app.
export async function roda() {
  if (rodando || pausa) return;
  rodando = true;
  try {
    for (let item; (item = itens.find(item => item.estado === 'espera'));) {
      if (!(await le(item))) break;
      if (itens.some(item => item.estado === 'espera'))
        await new Promise(pronto => setTimeout(pronto, TEMPO.entre));
    }
  } finally {
    rodando = false;
    avisa();
  }
}
// Voltou para o app: retoma o que parou por estar fechado.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && pausa === FECHADO) continua();
});
addEventListener('online', () => itens.length && continua());

// Situação de um item: {estado: 'pronto' | 'conferir' | 'lendo' | 'espera', texto, repetido, tenho}.
// Pronto é o que pode ser salvo sem conferir. repetido é o perfume igual que já está na mesma lista, se houver.
// tenho, só para desejos, é o perfume igual que já está na coleção.
export function situacao(item) {
  if (item.estado !== 'lido')
    return { estado: item.estado, texto: item.estado === 'lendo' ? 'Lendo a foto' : 'Esperando a vez' };
  const dados = item.dados;
  if (!dados?.nome)
    return { estado: 'conferir', texto: item.aviso ? 'A IA não respondeu' : 'Escreva o nome' };
  const lista = listaDe(item),
    igual = Dados.igual({ distintos: [], ...dados }, lista),
    tenho = lista === 'desejos' && !igual ? Dados.igual({ distintos: [], ...dados }, 'colecao') : null,
    chave = Dados.chave(dados),
    antes = itens.slice(0, itens.indexOf(item)).some(
      outro =>
        listaDe(outro) === lista &&
        outro.dados?.nome &&
        (outro.dados.ml === dados.ml || !outro.dados.ml || !dados.ml) && // como em Dados.igual
        Dados.chave(outro.dados) === chave,
    );
  const texto = igual
    ? lista === 'desejos'
      ? 'já está nos desejos'
      : 'já está na coleção'
    : tenho
      ? 'você já tem na coleção'
      : antes
        ? 'repetido nesta fila'
        : !dados.marca
          ? 'falta a marca'
          : !dados.ml
            ? 'falta o volume'
            : !dados.temNotas
              ? 'faltam as notas'
              : dados.certeza !== 'alta' && !dados.conferido
                ? 'a IA não tem certeza'
                : '';
  return { estado: texto ? 'conferir' : 'pronto', texto, repetido: igual, tenho };
}
