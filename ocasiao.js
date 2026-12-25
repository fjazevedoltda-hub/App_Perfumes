// Janela para marcar vários perfumes para uma ocasião (Dia a dia, Trabalho ou Especial) de uma vez.
import { el, norm, plural, semPressa } from './util.js';
import * as Dados from './dados.js';
import { PARA_OCASIAO } from './regra.js';
import { frame, arrow, fechaFora, toast, fail } from './ui.js';
import { sub as resumo, porNome, CERTO } from './comum.js';

const LUPA = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.500 16.500 21 21';

// Abre a janela, com quem já está na ocasião marcado. Salva só o que mudou.
export function marcaOcasiao(ocasiao) {
  const perfumes = Dados.list('colecao').sort(porNome),
    antes = new Set(perfumes.filter(p => p.ocasioes.includes(ocasiao)).map(p => p.id)),
    marcados = new Set(antes),
    lista = el('div', { class: 'lista' }),
    salvar = el('button', { type: 'button', class: 'btn', onclick: () => salva().catch(fail) }),
    busca = el('input', {
      type: 'search',
      placeholder: 'Buscar',
      'aria-label': 'Buscar perfume',
      oninput: semPressa(desenha),
    }),
    janela = el(
      'dialog',
      { class: 'cheia marca-ocasiao', 'aria-label': 'Perfumes para ' + PARA_OCASIAO[ocasiao] },
      el(
        'div',
        { class: 'linha' },
        el('h2', { text: 'Perfumes para ' + PARA_OCASIAO[ocasiao] }),
        el('button', { type: 'button', class: 'link', text: 'Cancelar', onclick: () => janela.close() }),
      ),
      el('label', { class: 'busca' }, arrow(LUPA, 20), busca),
      lista,
      el('div', { class: 'pe-ocasiao' }, salvar),
    );

  // O botão conta os marcados e só liga quando algo mudou.
  function botao() {
    const mudou = marcados.size !== antes.size || [...marcados].some(id => !antes.has(id));
    salvar.disabled = !mudou;
    salvar.textContent = marcados.size ? `Salvar ${plural(marcados.size, 'perfume', 'perfumes')}` : 'Salvar';
  }
  // Lista filtrada pela busca. As marcas ficam, mesmo de quem a busca esconde.
  function desenha() {
    const texto = norm(busca.value.trim());
    lista.replaceChildren(
      ...perfumes
        .filter(p => norm(p.nome + ' ' + p.marca).includes(texto))
        .map(p =>
          el(
            'button',
            {
              type: 'button',
              class: 'opcao marcavel',
              'aria-pressed': String(marcados.has(p.id)),
              onclick: evento => {
                if (!marcados.delete(p.id)) marcados.add(p.id);
                evento.currentTarget.setAttribute('aria-pressed', String(marcados.has(p.id)));
                botao();
              },
            },
            frame(p, 40),
            el('span', {}, el('b', { text: p.nome }), el('span', { class: 'suave', text: resumo(p) })),
            el('i', {}, arrow(CERTO, 18)),
          ),
        ),
    );
    if (!lista.children.length) lista.append(el('p', { class: 'suave', text: 'Nada encontrado.' }));
  }
  async function salva() {
    // Relê cada perfume: pode ter mudado no outro celular com a janela aberta.
    const mudam = perfumes.filter(p => antes.has(p.id) !== marcados.has(p.id)).map(p => Dados.get(p.id));
    janela.close();
    const originais = structuredClone(mudam.filter(Boolean));
    await Dados.mudar(
      mudam.filter(Boolean).map(p => ({
        ...p,
        ocasioes: marcados.has(p.id)
          ? [...p.ocasioes.filter(o => o !== ocasiao), ocasiao]
          : p.ocasioes.filter(o => o !== ocasiao),
      })),
    );
    toast(
      marcados.size
        ? `${plural(marcados.size, 'perfume', 'perfumes')} para ${PARA_OCASIAO[ocasiao]}.`
        : 'Marcas retiradas.',
      'Desfazer',
      () => Dados.mudar(originais),
    );
  }
  desenha();
  botao();
  janela.addEventListener('close', () => janela.remove());
  fechaFora(janela);
  document.body.append(janela);
  janela.showModal();
}
