// Filtro por marca, usado nas telas Coleção e Desejos
import { el, norm, plural } from './util.js';
import { ask, arrow, fail } from './ui.js';

// Marcas escolhidas em cada tela. Valem enquanto o app está aberto.
const escolhidas = { colecao: new Set(), desejos: new Set() };
const CERTO = 'M5 12l5 5 9-10',
  ABRE = 'M6 9l6 6 6-6';

// "Dior", "dior" e "DIOR " são a mesma marca. Sem marca, a chave é ''.
const chaveDaMarca = perfume => norm(perfume.marca).replace(/\s+/g, ' ');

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

// Só os perfumes das marcas escolhidas na tela ('colecao' ou 'desejos'); todos, se nenhuma foi escolhida.
export function filtraMarcas(perfumes, tela) {
  const marcadas = escolhidas[tela],
    existentes = new Set(perfumes.map(chaveDaMarca));
  // Marca que deixou de existir (perfume excluído ou renomeado) sai do filtro.
  for (const chave of marcadas) if (!existentes.has(chave)) marcadas.delete(chave);
  return marcadas.size ? perfumes.filter(perfume => marcadas.has(chaveDaMarca(perfume))) : perfumes;
}

// Tira o filtro da tela.
export const limpaMarcas = tela => escolhidas[tela].clear();

// Nome do filtro ligado: "Dior", "2 marcas", ou '' se não há filtro.
export function nomeDoFiltro(perfumes, tela) {
  const nomes = marcasDe(perfumes).filter(marca => escolhidas[tela].has(marca.chave));
  return nomes.length > 1 ? plural(nomes.length, 'marca', 'marcas') : nomes[0]?.nome || '';
}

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
