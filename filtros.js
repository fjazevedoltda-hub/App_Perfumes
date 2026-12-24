// Tela Filtros, usada em Coleção e Desejos
import { el, plural, stamp, daysBetween } from './util.js';
import * as Dados from './dados.js';
import { marcasDe, chaveDaMarca } from './marcas.js';
import { ask, arrow } from './ui.js';

export const PARADO = 90; // dias sem uso para um perfume ser considerado parado
const VISIVEIS = 11; // opções mostradas antes de "Mais"

// Dias desde o último uso, ou desde o cadastro se nunca foi usado.
export function diasSemUso(perfume, hoje = stamp()) {
  const ultimo = Dados.diasDeUso(perfume).at(-1) || stamp(new Date(perfume.criado));
  return Math.max(0, daysBetween(ultimo, hoje));
}

// Diz se o perfume está parado há 3 meses ou mais.
export const parado = perfume => diasSemUso(perfume) >= PARADO;

// Um grupo por tipo de filtro. opcoes recebe os perfumes da tela e devolve pares [valor, texto];
// testa diz se um perfume serve para um valor.
const GRUPOS = {
  marca: {
    titulo: 'Marca',
    opcoes: perfumes =>
      marcasDe(perfumes)
        .sort((a, b) => b.total - a.total)
        .map(marca => [marca.chave, marca.nome]),
    testa: (perfume, valor) => chaveDaMarca(perfume) === valor,
  },
  familia: {
    titulo: 'Fragrância',
    opcoes: perfumes => {
      const total = {};
      for (const perfume of perfumes) {
        const familia = Dados.fam(perfume);
        total[familia] = (total[familia] || 0) + 1;
      }
      return Object.keys(total)
        .sort((a, b) => !a - !b || total[b] - total[a])
        .map(familia => [familia, familia || 'Sem família']);
    },
    testa: (perfume, valor) => Dados.fam(perfume) === valor,
  },
  quando: {
    titulo: 'Quando usar',
    opcoes: () => Dados.OCASIOES.map(ocasiao => [ocasiao, ocasiao]),
    testa: (perfume, valor) => perfume.ocasioes.includes(valor),
  },
  uso: {
    titulo: 'Uso',
    opcoes: () => [
      ['nunca', 'Nunca usei'],
      ['parado', 'Parado há 3 meses'],
      ['mes', 'Usado em 30 dias'],
    ],
    testa: (perfume, valor) => {
      const dias = Dados.diasDeUso(perfume);
      if (valor === 'nunca') return !dias.length;
      if (valor === 'parado') return parado(perfume);
      return dias.length > 0 && daysBetween(dias.at(-1), stamp()) <= 30;
    },
  },
  nota: {
    titulo: 'Suas estrelas',
    opcoes: () => [
      ['5', '5 estrelas'],
      ['4', '4 ou mais'],
      ['0', 'Sem nota'],
    ],
    testa: (perfume, valor) =>
      valor === '5' ? perfume.nota === 5 : valor === '4' ? perfume.nota >= 4 : !perfume.nota,
  },
};
const DA_TELA = {
  colecao: ['marca', 'familia', 'quando', 'uso', 'nota'],
  desejos: ['marca', 'familia'],
};

// Filtros ligados em cada tela: {grupo: conjunto de valores}. Valem enquanto o app está aberto.
const vazio = () => Object.fromEntries(Object.keys(GRUPOS).map(grupo => [grupo, new Set()]));
const ligados = { colecao: vazio(), desejos: vazio() };

// Aplica os filtros. Entre grupos diferentes, o perfume precisa servir para todos; dentro de um grupo, para qualquer valor.
export function filtra(perfumes, tela, escolhidos = ligados[tela]) {
  // Marca ou família que deixou de existir sai do filtro.
  if (escolhidos === ligados[tela])
    for (const grupo of ['marca', 'familia'])
      for (const valor of escolhidos[grupo])
        if (!perfumes.some(perfume => GRUPOS[grupo].testa(perfume, valor))) escolhidos[grupo].delete(valor);
  const ativos = DA_TELA[tela].filter(grupo => escolhidos[grupo].size);
  return perfumes.filter(perfume =>
    ativos.every(grupo => [...escolhidos[grupo]].some(valor => GRUPOS[grupo].testa(perfume, valor))),
  );
}

// Quantos valores estão ligados na tela.
export const quantosFiltros = tela =>
  DA_TELA[tela].reduce((soma, grupo) => soma + ligados[tela][grupo].size, 0);

// Desliga todos os filtros da tela.
export const limpaFiltros = tela => {
  ligados[tela] = vazio();
};

// Liga só estes filtros, por exemplo defineFiltros('colecao', {uso: ['nunca']}).
export function defineFiltros(tela, valores) {
  limpaFiltros(tela);
  for (const [grupo, lista] of Object.entries(valores)) ligados[tela][grupo] = new Set(lista);
}

// Diz se os filtros ligados são exatamente estes.
export const saoFiltros = (tela, valores) =>
  DA_TELA[tela].every(grupo => {
    const pedidos = valores[grupo] || [];
    return (
      ligados[tela][grupo].size === pedidos.length && pedidos.every(valor => ligados[tela][grupo].has(valor))
    );
  });

// Nomes dos filtros ligados: "Dior, Calor".
export const nomesDosFiltros = (perfumes, tela) =>
  DA_TELA[tela]
    .flatMap(grupo =>
      ligados[tela][grupo].size
        ? GRUPOS[grupo]
            .opcoes(perfumes)
            .filter(([valor]) => ligados[tela][grupo].has(valor))
            .map(par => par[1])
        : [],
    )
    .join(', ');

// Abre a janela Filtrar e ordenar. Devolve true se algo foi aplicado.
// escolhas: grupos de uma opção só, mostrados antes dos filtros: {titulo, opcoes: [[valor, texto]], valor, guarda}.
export async function escolheFiltros(perfumes, tela, escolhas = []) {
  const unicas = escolhas.map(escolha => escolha.valor); // o que está marcado em cada escolha
  const escolhidos = Object.fromEntries(
      Object.entries(ligados[tela]).map(([grupo, valores]) => [grupo, new Set(valores)]),
    ),
    abertos = new Set(), // grupos em que a pessoa tocou em "Mais"
    estendidos = new Set(); // grupos abertos: fechados, mostram só o que está marcado
  const corpo = el('div', { class: 'filtros' });

  // Redesenha os botões e a quantidade no botão principal.
  function desenha() {
    corpo.replaceChildren(
      ...escolhas.map(({ titulo, opcoes }, i) =>
        el(
          'section',
          {},
          el('h3', { text: titulo }),
          el(
            'div',
            { class: 'ocasioes', role: 'group', 'aria-label': titulo },
            opcoes.map(([valor, texto]) =>
              el('button', {
                type: 'button',
                'aria-pressed': String(unicas[i] === valor),
                text: texto,
                onclick: () => {
                  unicas[i] = valor;
                  desenha();
                },
              }),
            ),
          ),
        ),
      ),
      ...DA_TELA[tela].map(grupo => {
        const opcoes = GRUPOS[grupo].opcoes(perfumes),
          inteiro = abertos.has(grupo) || opcoes.length <= VISIVEIS + 1,
          mostradas = inteiro
            ? opcoes
            : opcoes.filter(([valor], i) => i < VISIVEIS || escolhidos[grupo].has(valor)),
          faltam = opcoes.length - mostradas.length;
        const aberto = estendidos.has(grupo),
          marcados = opcoes.filter(([valor]) => escolhidos[grupo].has(valor)).map(([, texto]) => texto);
        return el(
          'section',
          { class: 'grupo-filtro' },
          el(
            'button',
            {
              type: 'button',
              'aria-expanded': String(aberto),
              onclick: () => {
                if (!estendidos.delete(grupo)) estendidos.add(grupo);
                desenha();
              },
            },
            el('b', { text: GRUPOS[grupo].titulo }),
            el('span', {
              class: marcados.length ? 'marcados' : 'suave',
              text: marcados.join(', ') || 'Todos',
            }),
            arrow('M6 9l6 6 6-6', 20),
          ),
          aberto &&
            el(
              'div',
              { class: 'ocasioes', role: 'group', 'aria-label': GRUPOS[grupo].titulo },
              mostradas.map(([valor, texto]) =>
                el('button', {
                  type: 'button',
                  'aria-pressed': String(escolhidos[grupo].has(valor)),
                  text: texto,
                  onclick: () => {
                    if (!escolhidos[grupo].delete(valor)) escolhidos[grupo].add(valor);
                    desenha();
                  },
                }),
              ),
              faltam > 0 &&
                el('button', {
                  type: 'button',
                  class: 'mais',
                  'aria-label': `Mais ${faltam} em ${GRUPOS[grupo].titulo}`,
                  text: 'Mais ' + faltam,
                  onclick: () => {
                    abertos.add(grupo);
                    desenha();
                  },
                }),
            ),
        );
      }),
    );
    const botao = corpo.closest('dialog')?.querySelector('.botoes .btn'),
      total = filtra(perfumes, tela, escolhidos).length;
    if (botao) {
      botao.textContent = total ? 'Ver ' + plural(total, 'perfume', 'perfumes') : 'Nenhum perfume';
      botao.disabled = !total;
    }
  }
  const janela = ask({
    cls: 'folha',
    title: 'Filtrar e ordenar',
    body: [corpo],
    buttons: [
      { label: 'Ver', value: 'ok' },
      { label: 'Limpar filtros', value: 'limpar', kind: 'texto' },
    ],
  });
  desenha();
  const resposta = await janela;
  if (!resposta) return false;
  escolhas.forEach((escolha, i) => escolha.guarda(unicas[i]));
  ligados[tela] = resposta === 'ok' ? escolhidos : vazio();
  return true;
}
