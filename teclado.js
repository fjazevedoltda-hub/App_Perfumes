// Teclado do iPhone: enquanto a pessoa digita em uma janela, o campo e os botões ficam acima do teclado.
// O Galaxy sobe a janela sozinho. O iPhone não encolhe a página quando o teclado abre: ele cobre a parte de baixo, onde as janelas ficam.
// Por isso, ao tocar em um campo, a janela sobe para o alto da tela e fica lá até fechar (se descesse ao tocar em
// Salvar, o dedo erraria o botão). A aparência está em styles.css, dialog.digitando.

const tela = window.visualViewport, // a parte da página que o teclado não cobre
  noIphone = /iPhone|iPad|iPod/.test(navigator.userAgent),
  ESCREVE = 'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="password"]';

// Guarda o tamanho e a posição da parte visível, para o styles.css usar.
function mede() {
  if (tela.scale > 1.05) return; // ampliou a tela com os dedos: não é o teclado
  const raiz = document.documentElement.style;
  raiz.setProperty('--visivel', Math.round(tela.height) + 'px');
  raiz.setProperty('--visivel-topo', Math.max(0, Math.round(tela.offsetTop)) + 'px');
  const campo = document.activeElement;
  if (campo?.matches?.(ESCREVE))
    campo.closest('dialog')?.contains(campo) && campo.scrollIntoView({ block: 'nearest' });
}

// Liga tudo. Chamada uma vez, por main.js.
export function cuidaDoTeclado() {
  if (!noIphone) return;
  if (tela) {
    mede();
    tela.addEventListener('resize', mede);
    tela.addEventListener('scroll', mede);
  }
  document.addEventListener('focusout', () => tela && setTimeout(mede, 350)); // o iPhone às vezes não avisa que fechou
  document.addEventListener('focusin', evento => {
    if (!evento.target.matches?.(ESCREVE)) return;
    evento.target.closest('dialog:not(.cheia, .ajusta)')?.classList.add('digitando');
  });
}
