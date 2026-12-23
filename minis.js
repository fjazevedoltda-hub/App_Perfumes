// Miniaturas das fotos, para as listas. Ficam em um banco à parte, só neste celular, e podem ser refeitas a qualquer momento.
import { shrinkPhoto } from './util.js';
import { getPhoto, photoUrl } from './dados.js';

const LADO = 400, // lado maior, em pixels
  MAXIMO = 40000, // tamanho aproximado, em bytes
  JUNTAS = 2; // quantas são feitas ao mesmo tempo, para não travar a rolagem
const prontas = new Map(), // id da foto -> Promise do endereço temporário
  fila = [];
let fazendo = 0,
  banco = null;

// Abre o banco das miniaturas. Se o celular não permitir, elas ficam só na memória.
function abre() {
  return (banco ||= new Promise(pronto => {
    const pedido = indexedDB.open('meus-perfumes-minis', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('minis');
    pedido.onsuccess = () => pronto(pedido.result);
    pedido.onerror = () => pronto(null);
  }));
}

// Faz uma operação simples no banco. Devolve o resultado, ou null se falhar.
async function noBanco(modo, operacao) {
  const db = await abre();
  if (!db) return null;
  return new Promise(pronto => {
    try {
      const pedido = operacao(db.transaction('minis', modo).objectStore('minis'));
      pedido.onsuccess = () => pronto(pedido.result ?? null);
      pedido.onerror = () => pronto(null);
    } catch {
      pronto(null);
    }
  });
}

// Espera a vez e reduz a foto.
function reduz(foto) {
  return new Promise((ok, no) => {
    fila.push(() =>
      shrinkPhoto(new Blob([foto], { type: 'image/jpeg' }), LADO, 0.8, MAXIMO)
        .then(ok, no)
        .finally(() => {
          fazendo--;
          anda();
        }),
    );
    anda();
  });
}

// Começa as próximas da fila, até o limite.
function anda() {
  while (fazendo < JUNTAS && fila.length) {
    fazendo++;
    fila.shift()();
  }
}

// Busca a miniatura guardada ou faz uma nova. Se não der, usa a foto inteira.
async function prepara(id) {
  let mini = await noBanco('readonly', minis => minis.get(id));
  if (!mini) {
    const foto = await getPhoto(id);
    if (!foto) return '';
    try {
      mini = await reduz(foto);
      noBanco('readwrite', minis => minis.put(mini, id));
    } catch {
      return photoUrl(id);
    }
  }
  return URL.createObjectURL(new Blob([mini], { type: 'image/jpeg' }));
}

// Endereço da miniatura de uma foto, ou '' se a foto não está neste celular.
export function miniUrl(id) {
  if (!prontas.has(id))
    prontas.set(
      id,
      prepara(id).then(endereco => {
        if (!endereco) prontas.delete(id); // a foto ainda pode chegar do outro celular
        return endereco;
      }),
    );
  return prontas.get(id);
}

// Apaga as miniaturas de fotos que não existem mais. fotos: conjunto dos ids em uso.
export async function limpa(fotos) {
  for (const id of (await noBanco('readonly', minis => minis.getAllKeys())) || [])
    if (!fotos.has(id)) noBanco('readwrite', minis => minis.delete(id));
}
