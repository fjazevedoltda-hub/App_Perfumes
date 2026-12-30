// Arrastar uma linha para os lados, em Desejos e na lista da Coleção.
// Arrasto curto: a linha para e mostra o botão. Até passar da metade: faz a ação ao soltar.
// É só um atalho: tudo o que ele faz também existe em botões visíveis.
// Depois, emFileira(): a linha de fotos de uma marca, na Coleção.
// No fim, folheia(): passar de um perfume para outro na ficha, arrastando a tela.
import { el } from './util.js';
import { arrow, fail } from './ui.js';

const ABERTA = 112, // quanto a linha anda para mostrar o botão, em px
  MINIMO = 44, // arrasto que já deixa o botão aberto
  COMECO = 10, // movimento que decide se é arrasto ou rolagem
  METADE = 0.5; // parte da largura que executa ao soltar

// Há uma linha, uma fileira de fotos ou uma ficha sendo arrastada agora?
export const arrastando = () =>
  !!document.querySelector('.gesto.com-dedo, .fileira.andando, .palco-ficha.folheando');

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

// ---------- Fotos de uma marca em uma linha só ----------
// Quem rola é o navegador. Aqui a fileira só guarda, em posicoes[chave], quanto andou, e volta para lá quando a tela
// é redesenhada (depois de uma sincronização ou ao voltar da ficha).
export function emFileira(fileira, chave, posicoes) {
  let parou = 0;
  // As fotos que estão fora da tela são carregadas quando o dedo encosta na fileira.
  const carrega = () => fileira.querySelectorAll('.quadro').forEach(quadro => quadro.load?.());
  fileira.addEventListener('pointerdown', carrega, { once: true, passive: true });
  fileira.addEventListener(
    'scroll',
    () => {
      posicoes.set(chave, fileira.scrollLeft);
      fileira.classList.add('andando');
      clearTimeout(parou);
      parou = setTimeout(() => fileira.classList.remove('andando'), 200);
    },
    { passive: true },
  );
  // Só dá para rolar depois que a fileira está na tela, logo após este desenho.
  if (posicoes.get(chave)) queueMicrotask(() => (fileira.scrollLeft = posicoes.get(chave) || 0));
  return fileira;
}

// ---------- Passar de um perfume para outro ----------
const BORDA = 24, // perto da borda, o gesto é do celular (voltar)
  PARTE = 0.25, // parte da largura que já troca ao soltar
  RAPIDO = 0.5, // ou um movimento curto e rápido, em px por milissegundo
  VAO = 20; // espaço entre os dois perfumes, em px

// Deixa a pessoa arrastar a folha para o lado: para a esquerda vem o próximo, para a direita o anterior.
// palco é a caixa que recorta o que sai da tela, e folha é o conteúdo dentro dela.
// vizinho(passo) devolve a folha do lado (-1 ou 1) ou nada se acabou. troca(passo, outra) abre o outro perfume,
// ou devolve false se ele não existe mais (excluído no outro celular durante o arrasto).
export function folheia(palco, folha, { vizinho, troca }) {
  let inicio = null, // {id, x, y, t}
    arrastando = false,
    soltouEm = 0,
    dx = 0;
  const lados = {}; // folhas vizinhas já desenhadas, por passo

  // Desenha o vizinho na primeira vez em que ele aparece. Começa no alto, como vai ficar depois da troca.
  function lado(passo) {
    if (!(passo in lados)) {
      const outra = vizinho(passo);
      lados[passo] = outra || null;
      if (outra) {
        const alto = scrollY; // o que a pessoa já rolou desta ficha
        outra.classList.add('ao-lado');
        outra.setAttribute('aria-hidden', 'true');
        outra.style.top = alto + 'px';
        palco.append(outra);
      }
    }
    return lados[passo];
  }
  function move(x) {
    dx = x;
    const largura = palco.offsetWidth + VAO;
    folha.style.transform = x ? `translateX(${x}px)` : '';
    for (const passo of [1, -1])
      if (lados[passo]) lados[passo].style.transform = `translateX(${x + passo * largura}px)`;
  }
  function limpa() {
    palco.classList.remove('folheando', 'solta');
    folha.style.transform = '';
    for (const passo of [1, -1]) {
      lados[passo]?.remove();
      delete lados[passo];
    }
  }
  // Leva até o fim com animação e então chama depois. Sem animação no celular, segue na hora.
  function desliza(x, depois) {
    palco.classList.add('solta');
    void folha.offsetWidth;
    move(x);
    setTimeout(depois, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
  }

  palco.addEventListener('pointerdown', evento => {
    if (!evento.isPrimary || evento.button || palco.classList.contains('solta')) return;
    // As linhas de fotos deslizam sozinhas.
    if (evento.target.closest('.sugeridos')) return;
    if (evento.clientX < BORDA || evento.clientX > innerWidth - BORDA) return;
    inicio = { id: evento.pointerId, x: evento.clientX, y: evento.clientY, t: evento.timeStamp };
    arrastando = false;
  });
  palco.addEventListener('pointermove', evento => {
    if (evento.pointerId !== inicio?.id) return;
    const andouX = evento.clientX - inicio.x,
      andouY = evento.clientY - inicio.y;
    if (!arrastando) {
      if (Math.abs(andouY) > COMECO && Math.abs(andouY) > Math.abs(andouX)) return (inicio = null);
      if (Math.abs(andouX) < COMECO || Math.abs(andouX) < Math.abs(andouY) * 1.3) return;
      arrastando = true;
      palco.classList.add('folheando');
      palco.setPointerCapture?.(evento.pointerId);
    }
    // No primeiro e no último, a folha resiste: mostra que acabou.
    move(lado(andouX < 0 ? 1 : -1) ? andouX : andouX / 5);
  });
  const solta = cancelou => evento => {
    if (evento.pointerId !== inicio?.id) return;
    const ritmo = Math.abs(evento.clientX - inicio.x) / Math.max(1, evento.timeStamp - inicio.t);
    inicio = null;
    if (!arrastando) return;
    arrastando = false;
    soltouEm = Date.now();
    const passo = dx < 0 ? 1 : -1,
      outra = lados[passo],
      basta = Math.abs(dx) > palco.offsetWidth * PARTE || (ritmo > RAPIDO && Math.abs(dx) > 40);
    if (cancelou || !outra || !basta) return desliza(0, limpa);
    desliza(-passo * (palco.offsetWidth + VAO), () => {
      if (palco.isConnected && troca(passo, outra) === false) desliza(0, limpa);
    });
  };
  palco.addEventListener('pointerup', solta(false));
  palco.addEventListener('pointercancel', solta(true));
  // Depois de arrastar, soltar em cima de um botão não o aciona.
  palco.addEventListener(
    'click',
    evento => {
      if (Date.now() - soltouEm > 350) return;
      evento.preventDefault();
      evento.stopPropagation();
    },
    true,
  );
  palco.addEventListener('dragstart', evento => evento.preventDefault());
}
