// Miniaturas das fotos, para as listas. Ficam em um banco à parte, só neste celular, e podem ser refeitas a qualquer momento.
import { shrinkPhoto, corta } from './util.js';
import { getPhoto } from './dados.js';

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

// Nome da imagem no banco: o id da foto e, se ela foi ajustada, o enquadramento.
export const chaveDaFoto = (id, recorte) => (recorte ? id + '@' + recorte.join() : id);

// Busca a miniatura guardada ou faz uma nova. Se não der, usa a foto inteira.
async function prepara(id, recorte) {
  const chave = chaveDaFoto(id, recorte);
  let mini = await noBanco('readonly', minis => minis.get(chave));
  if (!mini) {
    const foto = await getPhoto(id);
    if (!foto) return '';
    try {
      mini = await reduz(recorte ? (await corta(foto, recorte, LADO)).blob : foto);
      noBanco('readwrite', minis => minis.put(mini, chave));
    } catch {
      mini = foto;
    }
  }
  return URL.createObjectURL(new Blob([mini], { type: 'image/jpeg' }));
}

// Endereço da miniatura de uma foto, ou '' se a foto não está neste celular.
export function miniUrl(id, recorte) {
  const chave = chaveDaFoto(id, recorte);
  if (!prontas.has(chave))
    prontas.set(
      chave,
      prepara(id, recorte).then(endereco => {
        if (!endereco) prontas.delete(chave); // a foto ainda pode chegar do outro celular
        return endereco;
      }),
    );
  return prontas.get(chave);
}

const GRANDES = 12, // fotos grandes prontas ao mesmo tempo: a ficha aberta, as vizinhas e as últimas vistas
  grandes = new Map(); // fotos em tamanho grande, para a ficha: chave -> Promise de {url, cor}. A mais antiga vem primeiro.

// Prepara a foto grande: ajustada, se houver recorte, ou inteira.
async function preparaGrande(id, recorte) {
  const foto = await getPhoto(id),
    inteira = () => ({ url: URL.createObjectURL(new Blob([foto], { type: 'image/jpeg' })), cor: '' });
  if (!foto) return { url: '', cor: '' };
  if (!recorte) return inteira();
  try {
    const { blob, cor } = await corta(foto, recorte);
    return { url: URL.createObjectURL(blob), cor };
  } catch {
    return inteira();
  }
}

// Foto grande de um perfume: {url, cor}. cor é a da borda, só para foto ajustada.
// Só as últimas ficam na memória; as outras são refeitas quando precisar.
export async function fotoGrande(id, recorte) {
  const chave = chaveDaFoto(id, recorte),
    pedido = grandes.get(chave) || preparaGrande(id, recorte);
  grandes.delete(chave);
  grandes.set(chave, pedido); // volta para o fim da fila
  for (const [antiga, foto] of grandes) {
    if (grandes.size <= GRANDES) break;
    grandes.delete(antiga);
    foto.then(({ url }) => url && URL.revokeObjectURL(url)).catch(() => {});
  }
  try {
    const pronta = await pedido;
    if (!pronta.url && grandes.get(chave) === pedido) grandes.delete(chave); // a foto ainda pode chegar do outro celular
    return pronta;
  } catch (erro) {
    if (grandes.get(chave) === pedido) grandes.delete(chave);
    throw erro;
  }
}

// Apaga as miniaturas de fotos que não existem mais ou foram ajustadas de novo, do celular e da memória. fotos: conjunto das chaves em uso.
export async function limpa(fotos) {
  for (const [chave, endereco] of prontas)
    if (!fotos.has(chave)) {
      prontas.delete(chave);
      endereco.then(url => url && URL.revokeObjectURL(url)).catch(() => {});
    }
  for (const id of (await noBanco('readonly', minis => minis.getAllKeys())) || [])
    if (!fotos.has(id)) noBanco('readwrite', minis => minis.delete(id));
}
