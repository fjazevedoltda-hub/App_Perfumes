// Arrastar uma linha para os lados, em Desejos e na lista da Coleção.
// Arrasto curto: a linha para e mostra o botão. Até passar da metade: faz a ação ao soltar.
// É só um atalho: tudo o que ele faz também existe em botões visíveis.
import { el } from './util.js';
import { arrow, fail } from './ui.js';

const ABERTA = 112, // quanto a linha anda para mostrar o botão, em px
  MINIMO = 44, // arrasto que já deixa o botão aberto
  COMECO = 10, // movimento que decide se é arrasto ou rolagem
  METADE = 0.5; // parte da largura que executa ao soltar

let fechaAberta = null; // fecha a linha que está com o botão à mostra (só uma por vez)

// Tocar em outro lugar fecha a linha aberta.
document.addEventListener(
  'pointerdown',
  evento => {
    if (fechaAberta && !evento.target.closest?.('.gesto.aberta')) fechaAberta();
  },
  true,
);

// Devolve a linha pronta para arrastar. Cada lado, direita e esquerda, é {texto, desenho, classe, some, faz} ou nada.
// some: a linha sai da tela ao executar (a lista é redesenhada depois).
export function arrasta(linha, { direita, esquerda }) {
  const caixa = el('div', { class: 'gesto' }),
    fundo = (lado, sentido) =>
      lado &&
      el(
        'button',
        {
          type: 'button',
          class: `fundo-gesto ${sentido} ${lado.classe}`,
          onclick: () => executa(lado),
        },
        arrow(lado.desenho, 24),
        el('span', { text: lado.texto }),
      ),
    botoes = { 1: fundo(direita, 'direita'), '-1': fundo(esquerda, 'esquerda') },
    lados = { 1: direita, '-1': esquerda };
  let inicio = null, // {id, x, y, de}: onde o dedo começou e onde a linha estava
    andou = 0,
    arrastando = false,
    soltouEm = 0;

  // Põe a linha em uma posição e mostra só o botão daquele lado.
  function move(x) {
    andou = x;
    linha.style.transform = x ? `translateX(${x}px)` : '';
    const sentido = Math.sign(x);
    for (const s of [1, -1]) if (botoes[s]) botoes[s].hidden = s !== sentido;
    caixa.classList.toggle('movida', x !== 0);
    caixa.classList.toggle('passou', Math.abs(x) > caixa.offsetWidth * METADE);
  }
  function fecha() {
    if (fechaAberta === fecha) fechaAberta = null;
    caixa.classList.remove('aberta');
    move(0);
  }
  function abre(sentido) {
    fechaAberta?.();
    fechaAberta = fecha;
    caixa.classList.add('aberta');
    move(sentido * ABERTA);
  }
  function executa(lado) {
    if (lado.some) {
      if (fechaAberta === fecha) fechaAberta = null;
      move(Math.sign(andou) * caixa.offsetWidth);
    } else fecha();
    Promise.resolve(lado.faz())
      .catch(fail)
      .finally(() => caixa.isConnected && fecha());
  }

  caixa.addEventListener('pointerdown', evento => {
    if (!evento.isPrimary || evento.button || evento.target.closest('.fundo-gesto')) return;
    inicio = { id: evento.pointerId, x: evento.clientX, y: evento.clientY, de: andou };
    arrastando = false;
  });
  caixa.addEventListener('pointermove', evento => {
    if (evento.pointerId !== inicio?.id) return;
    const dx = evento.clientX - inicio.x,
      dy = evento.clientY - inicio.y;
    if (!arrastando) {
      if (Math.abs(dy) > COMECO && Math.abs(dy) > Math.abs(dx)) return (inicio = null);
      if (Math.abs(dx) < COMECO || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      arrastando = true;
      caixa.classList.add('com-dedo');
      caixa.setPointerCapture?.(evento.pointerId);
    }
    const x = inicio.de + dx,
      passava = caixa.classList.contains('passou');
    move(lados[Math.sign(x)] ? x : 0);
    // No Galaxy, uma vibração curta avisa que soltar ali executa. O iPhone não tem esse recurso para apps da web.
    if (!passava && caixa.classList.contains('passou')) navigator.vibrate?.(12);
  });
  const solta = cancelou => evento => {
    if (evento.pointerId !== inicio?.id) return;
    const de = inicio.de;
    inicio = null;
    if (!arrastando) return;
    arrastando = false;
    soltouEm = Date.now();
    caixa.classList.remove('com-dedo');
    const sentido = Math.sign(andou);
    if (!sentido) return fecha();
    if (!cancelou && caixa.classList.contains('passou')) return executa(lados[sentido]);
    // Puxar de volta uma linha aberta fecha; empurrar o bastante deixa aberta.
    const voltando = de && Math.abs(andou) < Math.abs(de) - 12;
    if (cancelou || voltando || Math.abs(andou) < MINIMO) fecha();
    else abre(sentido);
  };
  caixa.addEventListener('pointerup', solta(false));
  caixa.addEventListener('pointercancel', solta(true));
  // Depois de arrastar, o toque não abre a ficha. Com a linha aberta, tocar nela só fecha.
  caixa.addEventListener(
    'click',
    evento => {
      if (evento.target.closest('.fundo-gesto')) return;
      const aberta = caixa.classList.contains('aberta');
      if (!aberta && Date.now() - soltouEm > 350) return;
      evento.preventDefault();
      evento.stopPropagation();
      if (aberta && Date.now() - soltouEm > 350) fecha();
    },
    true,
  );
  caixa.addEventListener('dragstart', evento => evento.preventDefault());

  caixa.append(...Object.values(botoes).filter(Boolean), linha);
  move(0);
  return caixa;
}
