// Marcas da coleção e o filtro por marca da tela Qual perfume?
import { el, norm, plural } from './util.js';
import { ask, arrow, fail } from './ui.js';

// Marcas escolhidas em cada tela. 'anotar' é a tela Qual perfume?, que começa sem filtro a cada vez.
const escolhidas = { anotar: new Set() };
const CERTO = 'M5 12l5 5 9-10',
  ABRE = 'M6 9l6 6 6-6';

// "Dior", "dior" e "DIOR " são a mesma marca. Sem marca, a chave é ''.
export const chaveDaMarca = perfume => norm(perfume.marca).replace(/\s+/g, ' ');

// Recebe perfumes e devolve as marcas deles, em ordem alfabética, com "Sem marca" no fim.
// Cada item é {chave, nome, total}. O nome é a forma mais escrita pela pessoa.
export function marcasDe(perfumes) {
  const porChave = new Map();
  for (const perfume of perfumes) {
    const chave = chaveDaMarca(perfume),
      nomes = porChave.get(chave) || new Map();
    nomes.set(perfume.marca, (nomes.get(perfume.marca) || 0) + 1);
    porChave.set(chave, nomes);
  }
  return [...porChave]
    .map(([chave, nomes]) => ({
      chave,
      nome: chave ? [...nomes].sort((a, b) => b[1] - a[1])[0][0] : 'Sem marca',
      total: [...nomes.values()].reduce((soma, n) => soma + n, 0),
    }))
    .sort((a, b) => !a.chave - !b.chave || a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
}

// Só os perfumes das marcas escolhidas na tela; todos, se nenhuma foi escolhida.
export function filtraMarcas(perfumes, tela) {
  const marcadas = escolhidas[tela],
    existentes = new Set(perfumes.map(chaveDaMarca));
  // Marca que deixou de existir (perfume excluído ou renomeado) sai do filtro.
  for (const chave of marcadas) if (!existentes.has(chave)) marcadas.delete(chave);
  return marcadas.size ? perfumes.filter(perfume => marcadas.has(chaveDaMarca(perfume))) : perfumes;
}

// Tira o filtro da tela.
export const limpaMarcas = tela => escolhidas[tela].clear();

// Janela para escolher as marcas. Devolve true se o filtro mudou.
async function escolheMarcas(perfumes, tela) {
  const marcas = marcasDe(perfumes),
    marcadas = new Set(escolhidas[tela]);

  // Texto do botão principal, com a quantidade de perfumes que vai aparecer.
  const textoDoBotao = () => {
    const total = marcas.reduce((soma, marca) => soma + (marcadas.has(marca.chave) ? marca.total : 0), 0);
    return total ? 'Ver ' + plural(total, 'perfume', 'perfumes') : 'Ver todos';
  };
  const lista = el(
    'div',
    { class: 'marcas' },
    marcas.map(marca =>
      el(
        'button',
        {
          type: 'button',
          role: 'checkbox',
          'aria-checked': String(marcadas.has(marca.chave)),
          onclick: evento => {
            if (!marcadas.delete(marca.chave)) marcadas.add(marca.chave);
            evento.currentTarget.setAttribute('aria-checked', String(marcadas.has(marca.chave)));
            lista.closest('dialog').querySelector('.botoes .btn').textContent = textoDoBotao();
          },
        },
        el('i', {}, arrow(CERTO, 18)),
        el('b', { text: marca.nome }),
        el('span', { class: 'suave', text: String(marca.total) }),
      ),
    ),
  );
  const resposta = await ask({
    cls: 'folha',
    title: 'Marcas',
    body: [lista],
    buttons: [
      { label: textoDoBotao(), value: 'ok' },
      { label: 'Limpar', value: 'limpar', kind: 'texto' },
    ],
  });
  if (!resposta) return false;
  escolhidas[tela] = resposta === 'ok' ? marcadas : new Set();
  return true;
}

// Botões "Marca" e "Limpar", para a linha de filtros. Lista vazia se não há o que escolher.
// aoMudar é chamada quando o filtro muda.
export function botoesDeMarca(perfumes, tela, aoMudar) {
  const marcas = marcasDe(perfumes),
    nomes = marcas.filter(marca => escolhidas[tela].has(marca.chave)).map(marca => marca.nome),
    ligado = nomes.length > 0;
  if (marcas.length < 2 && !ligado) return [];
  const texto = !ligado ? 'Marca' : nomes.length > 2 ? nomes.length + ' marcas' : nomes.join(', ');
  return [
    el(
      'button',
      {
        type: 'button',
        class: 'marca' + (ligado ? ' ligada' : ''),
        'aria-label': ligado ? 'Marcas: ' + texto + '. Mudar' : 'Filtrar por marca',
        'aria-haspopup': 'dialog',
        onclick: () =>
          escolheMarcas(perfumes, tela)
            .then(mudou => mudou && aoMudar())
            .catch(fail),
      },
      el('span', { text: texto }),
      arrow(ABRE, 18),
    ),
    ligado &&
      el('button', {
        type: 'button',
        class: 'limpa',
        text: 'Limpar',
        'aria-label': 'Limpar marcas',
        onclick: () => {
          limpaMarcas(tela);
          aoMudar();
        },
      }),
  ].filter(Boolean);
}

// Diferença entre duas palavras: quantas letras mudam, entram ou saem.
function distancia(a, b) {
  let linha = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++)
      nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    linha = nova;
  }
  return linha[b.length];
}

// Diz se dois nomes podem ser a mesma marca: "YSL" e "Yves Saint Laurent", "Dior" e "Christian Dior", "Givenchy" e "Givenchi".
function mesmaMarca(a, b) {
  const palavras = nome =>
      norm(nome)
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .split(' '),
    [curta, longa] = [palavras(a), palavras(b)].sort((x, y) => x.join('').length - y.join('').length),
    [c, l] = [curta.join(''), longa.join('')],
    iniciais = longa
      .filter(palavra => !['e', 'de', 'and', 'by'].includes(palavra))
      .map(palavra => palavra[0]);
  if (!c || !l) return false;
  return (
    c === l ||
    (iniciais.length > 1 && c === iniciais.join('')) ||
    (c.length > 2 && curta.every(palavra => longa.includes(palavra))) ||
    (c.length > 5 && distancia(c, l) <= (c.length > 9 ? 2 : 1))
  );
}

// Pares de marcas que parecem a mesma, escritas de dois jeitos. diferentes: pares que a pessoa já disse que não são.
export function marcasParecidas(perfumes, diferentes = []) {
  const marcas = marcasDe(perfumes).filter(marca => marca.chave),
    pares = [];
  marcas.forEach((a, i) =>
    marcas.slice(i + 1).forEach(b => {
      if (mesmaMarca(a.nome, b.nome) && !diferentes.includes(a.chave + '|' + b.chave)) pares.push([a, b]);
    }),
  );
  return pares;
}
