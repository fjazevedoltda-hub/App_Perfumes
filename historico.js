// Partes da ficha: quando o perfume foi usado e quem mais tem uma nota
import { el, norm, stamp, daysAgo, plural } from './util.js';
import * as Dados from './dados.js';
import * as Aprender from './aprender.js';
import { quando } from './anotar.js';
import { ask, go, fail } from './ui.js';
import { buscaPor } from './listas.js';
import { opcaoDeLista } from './sugestoes.js';
import { dataCurta, NIVEIS, percorre } from './comum.js';

const POUCOS = 4, // usos mostrados na ficha
  MINIMO = 5, // usos que combinaram, para arriscar uma conclusão
  PERIODO = { manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' };

// ---------- Quando você usou ----------
const diaCurto = dia => (dia === stamp() ? 'Hoje' : dia === daysAgo(1) ? 'Ontem' : dataCurta(dia));

// Uma linha por uso. Tocar abre a correção.
function linhaDeUso(perfume, dia, aoTocar) {
  const anotacao = perfume.diario[dia] || {},
    texto = Aprender.descreve(anotacao);
  return el(
    'button',
    { type: 'button', 'aria-label': `Corrigir o uso de ${diaCurto(dia)}`, onclick: () => aoTocar(dia) },
    el('b', { text: diaCurto(dia) }),
    el('span', {
      class: 'suave',
      text: texto ? texto[0].toUpperCase() + texto.slice(1) : 'Sem horário anotado',
    }),
    el('small', {
      class: anotacao.r === 1 ? 'bom' : anotacao.r === -1 ? 'ruim' : '',
      text: anotacao.r === 1 ? 'Combinou' : anotacao.r === -1 ? 'Nem tanto' : '',
    }),
  );
}

// Período em que o perfume mais combinou, em uma frase, ou ''.
function conclusao(perfume) {
  // Só usos que continuam marcados e que a pessoa não mandou esquecer.
  const bons = Dados.diasDeUso(perfume)
    .map(dia => perfume.diario[dia])
    .filter(anotacao => anotacao && !anotacao.x && anotacao.r === 1 && anotacao.n);
  if (bons.length < MINIMO) return null;
  const [periodo, total] = Object.keys(PERIODO)
    .map(n => [n, bons.filter(anotacao => anotacao.n === n).length])
    .sort((a, b) => b[1] - a[1])[0];
  return total / bons.length >= 0.6
    ? [
        `Combina mais ${PERIODO[periodo]}.`,
        ` ${total} dos ${bons.length} usos que combinaram foram nesse horário.`,
      ]
    : null;
}

// Seção da ficha com os últimos usos, ou null se nunca foi usado.
export function quandoUsou(perfume) {
  const dias = Dados.diasDeUso(perfume).reverse();
  if (!dias.length) return null;
  const corrige = dia => quando({ dia, p: Dados.get(perfume.id) }).catch(fail);

  // Janela com todos os usos.
  const todos = async () => {
    let escolhido = '';
    await ask({
      cls: 'folha',
      title: 'Quando você usou',
      body: [
        el(
          'div',
          { class: 'caixa usos-dele rola' },
          dias.map(dia =>
            linhaDeUso(perfume, dia, tocado => {
              escolhido = tocado;
              document.querySelector('dialog[open]').close('');
            }),
          ),
        ),
      ],
      buttons: [{ label: 'Fechar', value: '', kind: 'neutro' }],
    });
    if (escolhido) corrige(escolhido);
  };
  const frase = conclusao(perfume);
  return el(
    'section',
    { class: 'caixa junto usos-dele' },
    el('h2', { text: 'Quando você usou' }),
    dias.slice(0, POUCOS).map(dia => linhaDeUso(perfume, dia, corrige)),
    dias.length > POUCOS &&
      el('button', {
        type: 'button',
        class: 'link',
        text: `Ver todos os ${dias.length}`,
        onclick: () => todos().catch(fail),
      }),
    frase && el('p', { class: 'conclusao' }, el('b', { text: frase[0] }), frase[1]),
  );
}

// ---------- Quem mais tem esta nota ----------
const chaveDe = nota => norm(nota).replace(/s$/, ''); // "Rosas" e "Rosa" são a mesma nota

// Janela com os perfumes que têm a nota, separados por nível da pirâmide.
export async function verNota(nota) {
  const chave = chaveDe(nota),
    niveisDe = perfume =>
      NIVEIS.filter(([k]) => perfume.notas[k].some(item => chaveDe(item) === chave)).map(([k]) => k),
    comNota = lista =>
      Dados.list(lista)
        .map(perfume => ({ perfume, niveis: niveisDe(perfume) }))
        .filter(item => item.niveis.length)
        .sort((a, b) => a.perfume.nome.localeCompare(b.perfume.nome, 'pt-BR')),
    colecao = comNota('colecao'),
    desejos = comNota('desejos'),
    nomeDo = Object.fromEntries(NIVEIS.map(([k, nome]) => [k, nome]));
  let nivel = '',
    escolhido = '',
    caminho = [];
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Parte da pirâmide' }),
    corpo = el('div', { class: 'opcoes rola' });

  function desenha() {
    const servem = lista => lista.filter(item => !nivel || item.niveis.includes(nivel)),
      linha = grupo => item =>
        opcaoDeLista(item.perfume, item.niveis.map(k => nomeDo[k]).join(', '), () => {
          escolhido = item.perfume.id;
          caminho = grupo.map(({ perfume }) => perfume.id);
          corpo.closest('dialog').close('');
        });
    chips.replaceChildren(
      ...[['', 'Todos'], ...NIVEIS].map(([k, nome]) => {
        const total = [...colecao, ...desejos].filter(item => !k || item.niveis.includes(k)).length;
        return total
          ? el('button', {
              type: 'button',
              'aria-pressed': String(k === nivel),
              text: `${nome} ${total}`,
              onclick: () => {
                nivel = k;
                desenha();
              },
            })
          : '';
      }),
    );
    const daColecao = servem(colecao),
      dosDesejos = servem(desejos);
    corpo.replaceChildren(
      ...daColecao.map(linha(daColecao)),
      dosDesejos.length ? el('h3', { text: 'Nos desejos' }) : '',
      ...dosDesejos.map(linha(dosDesejos)),
    );
  }
  desenha();
  const resposta = await ask({
    cls: 'folha',
    title: nota,
    body: [
      el('p', {
        class: 'suave',
        text: [
          plural(colecao.length, 'perfume', 'perfumes') + ' na coleção',
          desejos.length ? plural(desejos.length, 'desejo', 'desejos') : '',
        ]
          .filter(Boolean)
          .join(' e '),
      }),
      chips,
      corpo,
    ],
    buttons: [
      ...(colecao.length > 1 ? [{ label: 'Ver na coleção', value: 'colecao' }] : []),
      { label: 'Fechar', value: '', kind: colecao.length > 1 ? 'texto' : 'neutro' },
    ],
  });
  if (escolhido) {
    percorre(caminho, nota);
    go('ficha/' + escolhido);
  } else if (resposta === 'colecao') {
    buscaPor('colecao', nota);
    go('colecao');
  }
}
