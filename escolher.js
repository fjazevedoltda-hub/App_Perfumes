// Tela "Qual perfume?": acha um perfume em uma coleção grande, por busca, sugestão, uso recente, nota ou ordem alfabética
import { el, norm, stamp, daysBetween, quantoTempo, semPressa } from './util.js';
import * as Dados from './dados.js';
import { filtraMarcas, limpaMarcas, botoesDeMarca } from './marcas.js';
import { arrow, indice } from './ui.js';
import { letraDe } from './listas.js';
import { painel, opcaoDeLista } from './sugestoes.js';
import { porNome } from './telas.js';

const ABAS = [
    ['sugeridos', 'Sugeridos'],
    ['recentes', 'Recentes'],
    ['favoritos', 'Favoritos'],
    ['todos', 'Todos'],
  ],
  LUPA = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.500 16.500 21 21';

// Perfumes já usados, do uso mais recente para o mais antigo: pares [perfume, "há 3 dias"].
function recentes() {
  const hoje = stamp();
  return Dados.list('colecao')
    .map(perfume => [perfume, Dados.diasDeUso(perfume).at(-1)])
    .filter(par => par[1])
    .sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : porNome(a[0], b[0])))
    .slice(0, 30)
    .map(([perfume, dia]) => [perfume, quantoTempo(daysBetween(dia, hoje))]);
}

// Abre a tela e devolve o id do perfume tocado, ou '' se a pessoa voltou.
// momento e perfumes: veja pontua(), em sugestoes.js. texto: o momento em palavras, por exemplo "Para hoje, à tarde".
export function escolhePerfume({ momento, perfumes, texto }) {
  return new Promise(pronto => {
    let aba = 'sugeridos';
    limpaMarcas('anotar');
    const janela = el('dialog', { class: 'cheia', 'aria-label': 'Qual perfume?' }),
      busca = el('input', {
        type: 'search',
        'aria-label': 'Procurar perfume',
        placeholder: 'Nome, marca ou nota',
        enterkeyhint: 'search',
        autocomplete: 'off',
        oninput: semPressa(() => desenha()),
      }),
      abas = el(
        'div',
        { class: 'dupla abas', role: 'group', 'aria-label': 'Lista' },
        ABAS.map(([chave, nome]) =>
          el('button', {
            type: 'button',
            text: nome,
            onclick: () => {
              aba = chave;
              desenha();
            },
          }),
        ),
      ),
      marcas = el('div', { class: 'chips' }),
      lista = el('div', { class: 'lista' }),
      letras = el('div', { style: 'display:contents' });

    // Uma linha da lista. extra é o texto à direita.
    const opcao = (perfume, extra = '') => opcaoDeLista(perfume, extra, () => janela.close(perfume.id));
    const sugeridos = painel({
      momentoDe: () => momento,
      perfumesDe: () => perfumes,
      aoEscolher: perfume => janela.close(perfume.id),
    });
    // Caixa branca com várias linhas.
    const caixa = linhas => el('div', { class: 'opcoes' }, linhas);
    const vazio = frase => el('p', { class: 'suave vazia', text: frase });

    // Lista em ordem alfabética, com um título por letra.
    function alfabetica(perfumes) {
      const grupos = new Map();
      for (const perfume of [...perfumes].sort(porNome)) {
        const letra = letraDe(perfume.nome);
        grupos.set(letra, [...(grupos.get(letra) || []), perfume]);
      }
      if (grupos.size > 3) letras.replaceChildren(indice([...grupos.keys()], vaiParaLetra));
      return [...grupos].map(([letra, itens]) =>
        el(
          'section',
          { 'data-grupo': letra },
          el('h2', { text: letra }),
          caixa(itens.map(item => opcao(item))),
        ),
      );
    }

    // Redesenha a lista da aba. Com texto na busca, procura na coleção inteira, qualquer que seja a aba.
    function desenha() {
      const colecao = Dados.list('colecao'),
        palavras = norm(busca.value).split(/\s+/).filter(Boolean),
        buscando = palavras.length > 0,
        comMarca = buscando || aba === 'todos';
      abas.hidden = buscando;
      [...abas.children].forEach((botao, i) =>
        botao.setAttribute('aria-pressed', String(ABAS[i][0] === aba)),
      );
      const botoes = comMarca ? botoesDeMarca(colecao, 'anotar', desenha) : [];
      marcas.hidden = !botoes.length;
      marcas.replaceChildren(...botoes);
      letras.replaceChildren();
      let conteudo;
      if (buscando) {
        const achados = filtraMarcas(colecao, 'anotar')
          .filter(perfume => Dados.combina(perfume, palavras))
          .sort(porNome);
        conteudo = achados.length
          ? [caixa(achados.map(item => opcao(item)))]
          : [vazio('Nenhum perfume encontrado.')];
      } else if (aba === 'sugeridos')
        conteudo = [el('p', { class: 'suave pequeno', text: texto }), ...sugeridos.node];
      else if (aba === 'recentes') {
        const usados = recentes();
        conteudo = usados.length
          ? [caixa(usados.map(([item, quando]) => opcao(item, quando)))]
          : [vazio('Nenhum uso anotado ainda.')];
      } else if (aba === 'favoritos') {
        const favoritos = colecao
          .filter(perfume => perfume.nota >= 4)
          .sort((a, b) => b.nota - a.nota || porNome(a, b));
        conteudo = favoritos.length
          ? [caixa(favoritos.map(item => opcao(item, item.nota + ' estrelas')))]
          : [vazio('Dê 4 ou 5 estrelas na ficha dos seus preferidos para eles aparecerem aqui.')];
      } else conteudo = alfabetica(filtraMarcas(colecao, 'anotar'));
      lista.replaceChildren(...conteudo);
      lista.scrollTop = 0;
    }

    // Leva a lista até o grupo da letra.
    const vaiParaLetra = letra => {
      const grupo = lista.querySelector(`[data-grupo="${letra}"]`);
      if (grupo) lista.scrollTop += grupo.getBoundingClientRect().top - lista.getBoundingClientRect().top;
    };
    janela.append(
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => janela.close('') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'Qual perfume?' }),
      ),
      el('label', { class: 'busca' }, arrow(LUPA, 20), busca),
      abas,
      marcas,
      el('div', { class: 'comletras' }, lista, letras),
    );
    janela.addEventListener('close', () => {
      janela.remove();
      pronto(janela.returnValue);
    });
    desenha();
    document.body.append(janela);
    janela.showModal();
    document.activeElement?.blur(); // não abre o teclado antes da hora
  });
}
