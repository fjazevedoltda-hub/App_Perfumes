// Janela para mudar só o valor de um perfume, sem abrir a edição. Nos desejos, compara com o preço anterior.
import { el, money, moneyInput, parseMoney, stamp } from './util.js';
import * as Dados from './dados.js';
import { ask, toast, frame, arrow } from './ui.js';
import { sub as resumo, field as campo, pref } from './comum.js';

// ---------- Esconder valores ----------
const OLHO = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';

// A pessoa escondeu os valores neste celular? Toda tela que mostra dinheiro pergunta aqui.
// Os valores continuam salvos e no backup. Não é uma proteção: o olho mostra tudo de novo.
export const semValores = () => pref('esconde-valores') === '1';

// Botão do olho, ao lado do total. aoMudar redesenha a tela.
export function olho(aoMudar) {
  const botao = el('button', {
      type: 'button',
      class: 'olho',
      onclick: () => {
        pref('esconde-valores', semValores() ? '' : '1');
        desenha();
        aoMudar();
        toast(semValores() ? 'Valores escondidos em todo o app.' : 'Valores à vista.');
      },
    }),
    desenha = () => {
      botao.setAttribute('aria-label', semValores() ? 'Mostrar valores' : 'Esconder valores');
      botao.replaceChildren(arrow(OLHO + (semValores() ? 'M4 20L20 4' : ''), 22));
    };
  desenha();
  return botao;
}

// Data curta de "2026-12-02": "02/12". De outro ano, com o ano.
const dataDe = dia => {
  const [ano, mes, d] = dia.split('-');
  return `${d}/${mes}` + (ano === stamp().slice(0, 4) ? '' : '/' + ano);
};

// Pede o valor e salva.
export async function mudaValor(id) {
  const perfume = Dados.get(id);
  if (!perfume) return;
  const desejo = perfume.lista === 'desejos',
    antes = perfume.preco !== null ? [perfume.precoEm, perfume.preco] : null,
    entrada = el('input', {
      class: 'valor-grande',
      value: antes ? moneyInput(perfume.preco) : '',
      inputmode: 'decimal',
      autocomplete: 'off',
      placeholder: '0,00',
      enterkeyhint: 'done',
      oninput: () => compara(),
    }),
    diferenca = el('b'),
    comparacao = el(
      'div',
      { class: 'caixa compara' },
      antes &&
        el(
          'div',
          {},
          el('span', { text: 'Antes' + (antes[0] ? ', em ' + dataDe(antes[0]) : '') }),
          el('b', { text: money(antes[1]) }),
        ),
      el('div', {}, el('span', { text: 'Diferença' }), diferenca),
    );

  // Mostra a diferença para o preço de antes, enquanto a pessoa digita.
  function compara() {
    const valor = parseMoney(entrada.value),
      muda = desejo && antes && valor !== null && !Number.isNaN(valor) ? valor - antes[1] : 0;
    comparacao.hidden = !muda;
    diferenca.textContent = money(Math.abs(muda)) + (muda < 0 ? ' a menos' : ' a mais');
    diferenca.className = muda < 0 ? 'baixou' : 'subiu';
  }
  compara();
  const janela = ask({
    cls: 'folha',
    title: desejo ? 'Mudar o preço' : 'Valor pago',
    body: [
      el(
        'div',
        { class: 'de-quem' },
        frame(perfume, 52),
        el(
          'span',
          {},
          el('b', { text: perfume.nome }),
          el('span', { class: 'suave', text: resumo(perfume) }),
        ),
      ),
      campo(
        desejo
          ? 'Preço agora (R$)'
          : perfume.unidades > 1
            ? `Total pago pelas ${perfume.unidades} unidades (R$)`
            : 'Quanto você pagou (R$)',
        entrada,
      ),
      comparacao,
    ],
    buttons: [
      { label: desejo ? 'Salvar preço' : 'Salvar valor', value: 'ok' },
      { label: 'Cancelar', value: '', kind: 'texto' },
    ],
  });
  entrada.focus();
  entrada.select();
  if ((await janela) !== 'ok') return;
  const valor = parseMoney(entrada.value),
    atual = Dados.get(id);
  if (Number.isNaN(valor)) return toast('Use só números no valor.');
  if (!atual || atual.preco === valor) return;
  await Dados.save({ ...atual, preco: valor });
  toast(valor === null ? 'Valor apagado.' : 'Valor salvo.', 'Desfazer', () => Dados.mudar([atual]));
}
