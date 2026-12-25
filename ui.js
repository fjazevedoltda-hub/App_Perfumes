// Peças comuns: navegação, aviso com Desfazer, janelas e desenho do frasco
import { $, el } from './util.js';
import { FAMILIAS, fam } from './dados.js';
import { miniUrl, fotoGrande } from './minis.js';

// ---------- Navegação (o botão Voltar do Android funciona) ----------
export const TABS = ['inicio', 'colecao', 'desejos', 'ajustes'];

// Endereço da tela atual, por exemplo "ficha/ID".
export const path = () => location.hash.slice(1) || 'inicio';

// Desenha a tela; definida por setDraw.
let draw = () => {};

// Registra a função que desenha a tela (vem de main.js).
export const setDraw = f => {
  draw = f;
};

// Posição no histórico: {d: quantas telas dá para voltar, from: de onde veio}.
const st = () => history.state || { d: 0, from: '' };

// Abre uma tela. Com replace, não cria um passo novo no Voltar.
export function go(rota, { replace = false } = {}) {
  const estado = st();
  if (rota === path() && !replace) return;
  if (replace) history.replaceState(estado, '', '#' + rota);
  else history.pushState({ d: estado.d + 1, from: path() }, '', '#' + rota);
  draw();
}

// Abre uma seção do menu.
export function goTab(to) {
  const cur = path();
  if (cur === to) return scrollTo({ top: 0, behavior: 'smooth' });
  if (st().from === to && st().d > 0) return history.back();
  go(to, { replace: TABS.includes(cur) && cur !== 'inicio' });
}

// Volta uma tela, ou abre "to" se não houver para onde voltar.
export const back = (fallback = 'inicio') => (st().d > 0 ? history.back() : go(fallback, { replace: true }));

// Sai de um formulário sem deixar que o Voltar retorne a ele.
export const leaveTo = to => (st().d > 0 && st().from === to ? history.back() : go(to, { replace: true }));
addEventListener('popstate', () => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close(''));
  draw();
});

// ---------- Aviso ----------
let tt;

// Aviso no pé da tela, com um botão opcional (por exemplo, Desfazer).
export function toast(msg, label, run) {
  const caixa = $('toast'),
    botao = caixa.querySelector('button');
  clearTimeout(tt);
  caixa.querySelector('span').textContent = msg;
  botao.hidden = !label;
  botao.textContent = label || '';
  botao.onclick = () => {
    caixa.hidden = true;
    Promise.resolve(run?.()).catch(fail);
  };
  caixa.hidden = false;
  tt = setTimeout(
    () => {
      caixa.hidden = true;
    },
    label ? 8000 : 4500,
  );
}

// Mostra um erro para a pessoa.
export const fail = e =>
  toast(
    e?.name === 'QuotaExceededError'
      ? 'O celular está sem espaço. Libere espaço e tente de novo.'
      : e?.message || 'Algo deu errado. Tente de novo.',
  );

// ---------- Janelas ----------
// Fecha ao tocar fora da janela. Tocar na borda interna não fecha.
export const fechaFora = janela =>
  janela.addEventListener('click', evento => {
    const borda = janela.getBoundingClientRect();
    if (
      evento.target === janela &&
      (evento.clientX < borda.left ||
        evento.clientX > borda.right ||
        evento.clientY < borda.top ||
        evento.clientY > borda.bottom)
    )
      janela.close('');
  });

// Abre uma janela e espera a resposta.
// buttons: lista de {label, value, kind}. Devolve o value do botão tocado, ou '' se fechou.
export function ask({ title, body = [], buttons, cls = '' }) {
  return new Promise(done => {
    const janela = el('dialog', { 'aria-label': title, class: cls }),
      partes = [].concat(body).map(botao => (typeof botao === 'string' ? el('p', { text: botao }) : botao));
    const formulario = el(
      'form',
      { method: 'dialog' },
      el('h2', { text: title }),
      ...partes,
      el(
        'div',
        { class: 'botoes' },
        buttons.map(botao =>
          el('button', {
            class: 'btn ' + (botao.kind || ''),
            value: botao.value,
            text: botao.label,
            type: botao.value === '' ? 'button' : 'submit',
            onclick: botao.value === '' ? () => janela.close('') : undefined,
          }),
        ),
      ),
    );
    janela.append(formulario);
    janela.addEventListener('close', () => {
      done(janela.returnValue);
      janela.remove();
    });
    fechaFora(janela);
    document.body.append(janela);
    janela.showModal();
  });
}

// Janela de confirmação. Devolve true ou false.
export const confirmBox = (title, text, label, kind = '') =>
  ask({
    title,
    body: text,
    buttons: [
      { label, value: 'ok', kind },
      { label: 'Cancelar', value: '', kind: 'neutro' },
    ],
  }).then(v => v === 'ok');

// ---------- Frasco e foto ----------
const FORMAS = [
  [
    'M36 36h28c14 6 20 16 20 30v49a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5V66c0-14 6-24 20-30z',
    'M22 68h56v43a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z',
  ],
  [
    'M22 36h56a5 5 0 0 1 5 5v74a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5V41a5 5 0 0 1 5-5z',
    'M23 58h54v53a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z',
  ],
  ['M50 36c26 0 42 18 42 42s-16 42-42 42S8 102 8 78s16-42 42-42z', 'M16 70h68c3 26-12 44-34 44S13 96 16 70z'],
];

// Desenho do frasco, na cor da família.
function bottle(perfume, altura) {
  const forma = FORMAS[[...(perfume.id || perfume.nome || 'a')].reduce((s, c) => s + c.charCodeAt(0), 0) % 3];
  return el(
    'svg',
    {
      class: 'frasco',
      viewBox: '0 0 100 124',
      width: (altura * 100) / 124,
      height: altura,
      'aria-hidden': 'true',
    },
    el('rect', { x: 38, y: 4, width: 24, height: 24, rx: 3, fill: '#10312F' }),
    el('rect', { x: 43, y: 28, width: 14, height: 8, fill: '#9DB3AF' }),
    el('path', { d: forma[0], fill: '#fff' }),
    el('path', { d: forma[1], fill: FAMILIAS[fam(perfume)]?.[1] || '#7F9793' }),
  );
}

const seen =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        es =>
          es.forEach(e => {
            if (e.isIntersecting) {
              seen.unobserve(e.target);
              e.target.load?.();
            }
          }),
        { rootMargin: '400px' },
      )
    : null;

// Quadro com a foto do perfume, ou o desenho do frasco enquanto não há foto. A foto só é carregada ao chegar perto da tela.
export function frame(perfume, altura, cls = '', imagem = '') {
  const quadro = el(
    'div',
    { class: 'quadro ' + cls, style: '--q:' + (FAMILIAS[fam(perfume)]?.[0] || '#D9E3E0') },
    bottle(perfume, altura),
  );

  // Coloca a foto por cima do desenho.
  const mostra = endereco => {
    // Ao trocar de ficha com o dedo, a foto já veio junto.
    if (endereco && !quadro.querySelector('img'))
      quadro.append(el('img', { src: endereco, alt: 'Foto de ' + (perfume.nome || 'perfume') }));
  };
  if (imagem) mostra(imagem);
  else if (perfume.foto) {
    // Nas listas vai a miniatura; na ficha e no formulário, a foto inteira.
    const grande = /capa|alto/.test(cls);
    if (grande && perfume.recorte) quadro.classList.add('ajustada');
    quadro.load = () =>
      (grande
        ? fotoGrande(perfume.foto, perfume.recorte).then(({ url, cor }) => {
            if (cor) quadro.style.setProperty('--q', cor);
            return url;
          })
        : miniUrl(perfume.foto, perfume.recorte)
      )
        .then(mostra)
        .catch(() => {});
    seen ? seen.observe(quadro) : quadro.load();
  }
  return quadro;
}

// Ícone de traço. O desenho é um caminho SVG de 24 x 24.
export const arrow = (desenho, tamanho = 22) =>
  el(
    'svg',
    { class: 'traco', viewBox: '0 0 24 24', width: tamanho, height: tamanho, 'aria-hidden': 'true' },
    el('path', { d: desenho }),
  );

// Alfabeto lateral. vai recebe a letra tocada; também dá para arrastar o dedo.
export function indice(letras, vai) {
  const balao = el('b', { class: 'balao', hidden: true }), // letra grande, ao lado do dedo
    marcas = letras.map(letra => el('span', { text: letra })),
    node = el('div', { class: 'letras', 'aria-hidden': 'true' }, marcas, balao);
  let ultima = '',
    arrastando = false,
    alto = 0, // onde a faixa estava quando o dedo tocou: ao rolar a página, ela muda de lugar
    baixo = 0;

  // Letra na altura do dedo. Não importa se ele escorregou para o lado.
  const segue = evento => {
    const parte = baixo > alto ? Math.floor(((evento.clientY - alto) / (baixo - alto)) * letras.length) : 0,
      i = Math.min(letras.length - 1, Math.max(0, parte)),
      letra = letras[i];
    if (letra === ultima) return;
    ultima = letra;
    balao.textContent = letra;
    balao.style.top = Math.min(baixo, Math.max(alto, evento.clientY)) + 'px';
    balao.hidden = false;
    vai(letra);
  };
  const solta = () => {
    arrastando = false;
    balao.hidden = true;
  };
  node.addEventListener('pointerdown', evento => {
    ultima = '';
    arrastando = true;
    alto = marcas[0].getBoundingClientRect().top;
    baixo = marcas.at(-1).getBoundingClientRect().bottom;
    node.setPointerCapture?.(evento.pointerId); // com mouse, o arrasto também continua fora da faixa
    segue(evento);
  });
  node.addEventListener('pointermove', evento => arrastando && segue(evento));
  node.addEventListener('pointerup', solta);
  node.addEventListener('pointercancel', solta);
  return node;
}
