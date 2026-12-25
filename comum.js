// Peças pequenas usadas por várias telas. Não importa nenhuma tela: assim, nenhum arquivo depende de outro em círculo.
import { el, stamp } from './util.js';
import * as Dados from './dados.js';
import { arrow, fail } from './ui.js';

// Ordem alfabética pelo nome.
export const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });

// Marca, volume e unidades em uma linha.
export const sub = perfume =>
  [
    perfume.marca,
    perfume.ml ? perfume.ml.toLocaleString('pt-BR') + ' ml' : '',
    perfume.unidades > 1 ? perfume.unidades + ' unidades' : '',
  ]
    .filter(Boolean)
    .join(', ');

// Soma dos valores pagos, sem erro de centavos.
export const somaPrecos = lista =>
  Math.round(lista.reduce((soma, perfume) => soma + (perfume.preco || 0), 0) * 100) / 100;

// Rótulo com o seu campo de formulário.
export const field = (label, input, extra) => el('label', { class: 'campo' }, label, input, extra);

// Prepara a ação de um botão: trava o botão enquanto roda e mostra o erro, se houver.
export const run = funcao => async evento => {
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

export const CERTO = 'M5 12l5 5 9-10';

// Botão grande. icone é o desenho ('' para nenhum) e classe é a cor: ambar, branco, neutro, perigo, escuro ou texto.
export const btn = (classe, icone, texto, onclick, props = {}) =>
  el(
    'button',
    { type: 'button', class: 'btn ' + classe, onclick, ...props },
    icone && arrow(icone, 20),
    el('span', { text: texto }),
  );

// Linha "JG Perfumes revisão V..." no alto das telas.
export const revisao = () =>
  el('p', { class: 'revisao' }, 'JG Perfumes ', el('b', { text: 'revisão ' + self.APP_VERSION }));

// Lê ou guarda uma preferência de tela neste celular.
export const pref = (chave, valor) => {
  try {
    if (valor === undefined) return localStorage.getItem('meus-perfumes-' + chave) || '';
    localStorage.setItem('meus-perfumes-' + chave, valor);
  } catch {
    return '';
  }
};

// ---------- Pirâmide ----------
export const NIVEIS = [
  ['topo', 'Topo', 'O primeiro cheiro, logo ao aplicar', '#F0C062', 'M63 0 84 84H42z'],
  ['coracao', 'Coração', 'Aparece quando o topo evapora', '#5FA3AE', 'M41 0h44l21 84H20z'],
  ['fundo', 'Fundo', 'O que fica na pele por mais tempo', '#7A4A1E', 'M19 0h88l19 84H0z'],
];

// "2026-12-23" vira "23/12" (com o ano, se não for o atual).
export const dataCurta = dia =>
  dia.slice(8) +
  '/' +
  dia.slice(5, 7) +
  (dia.slice(0, 4) !== stamp().slice(0, 4) ? '/' + dia.slice(2, 4) : '');

// ---------- O que falta na coleção ----------
// Dados que podem faltar: [título, explicação, teste].
export const FALTAS = {
  foto: ['Sem foto', 'Tirar ou escolher', perfume => !perfume.foto],
  marca: ['Sem marca', 'Atrapalha o filtro', perfume => !perfume.marca],
  notas: ['Sem notas', 'A IA preenche em fila', perfume => !Dados.temNotas(perfume)],
  valor: ['Sem valor', 'Fora do total', perfume => perfume.preco === null],
};

// Perfumes da coleção em que falta um dado.
export const semDado = falta => Dados.list('colecao').filter(FALTAS[falta][2]).sort(porNome);

// ---------- Caminho das fichas ----------
let caminho = null; // caminho escolhido em uma lista, para a próxima ficha aberta

// Define por onde Anterior e Próximo passam na próxima ficha. rotulo é o nome da lista, como "Sugestões".
export function percorre(ids, rotulo) {
  caminho = { ids, rotulo, fixo: true };
}

// Entrega o caminho escolhido, uma vez só (ficha.js).
export function pegaCaminho() {
  const escolhido = caminho;
  caminho = null;
  return escolhido;
}
