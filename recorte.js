// Ajustar foto: a pessoa enquadra o frasco. A foto inteira continua guardada; só o enquadramento é salvo no perfume.
// Recorte: [x, y, largura, altura], cada um de 0 a 1 em relação à foto inteira. null mostra a foto inteira.
import { el } from './util.js';
import { arrow } from './ui.js';

const MAIOR = 6; // aproximação máxima
const limita = (n, min, max) => Math.min(max, Math.max(min, n));

// Abre uma imagem a partir dos bytes da foto.
async function abre(foto) {
  const url = URL.createObjectURL(new Blob([foto], { type: 'image/jpeg' })),
    imagem = new Image();
  imagem.src = url;
  try {
    await imagem.decode();
    return { imagem, url };
  } catch (erro) {
    URL.revokeObjectURL(url);
    throw erro;
  }
}

// Cor média da borda de um quadro, para o fundo da ficha continuar a foto.
function corDaBorda(pincel, largura, altura) {
  const soma = [0, 0, 0];
  let pontos = 0;
  for (const [x, y, l, a] of [
    [0, 0, 1, altura],
    [largura - 1, 0, 1, altura],
  ]) {
    const { data } = pincel.getImageData(x, y, l, a);
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) soma[c] += data[i + c];
      pontos++;
    }
  }
  return `rgb(${soma.map(n => Math.round(n / pontos)).join(',')})`;
}

// Corta a foto. Devolve {blob, cor}: a parte escolhida, em JPEG, e a cor da borda.
export async function corta(foto, [x, y, largura, altura], lado = 1000) {
  const { imagem, url } = await abre(foto);
  try {
    const l = imagem.naturalWidth * largura,
      a = imagem.naturalHeight * altura,
      escala = Math.min(1, lado / Math.max(l, a)),
      tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(l * escala));
    tela.height = Math.max(1, Math.round(a * escala));
    const pincel = tela.getContext('2d');
    pincel.drawImage(
      imagem,
      imagem.naturalWidth * x,
      imagem.naturalHeight * y,
      l,
      a,
      0,
      0,
      tela.width,
      tela.height,
    );
    const cor = corDaBorda(pincel, tela.width, tela.height),
      blob = await new Promise(pronto => tela.toBlob(pronto, 'image/jpeg', 0.88));
    if (!blob) throw Error('Não consegui preparar esta foto.');
    return { blob, cor };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Abre a tela Ajustar foto. Devolve o recorte, null para a foto inteira ou undefined se a pessoa cancelou.
export async function ajusta(foto, recorte) {
  const { imagem, url } = await abre(foto),
    L = imagem.naturalWidth,
    A = imagem.naturalHeight,
    menor = Math.min(L, A);
  let zoom = recorte ? limita(menor / (recorte[2] * L), 1, MAIOR) : 1,
    cx = recorte ? (recorte[0] + recorte[2] / 2) * L : L / 2, // centro do quadro, em pixels da foto
    cy = recorte ? (recorte[1] + recorte[3] / 2) * A : A / 2;
  const lado = () => menor / zoom; // lado do quadro, em pixels da foto

  return new Promise(pronto => {
    let resposta;
    const janela = el('dialog', { class: 'cheia ajusta', 'aria-label': 'Ajustar foto', tabindex: -1 }),
      moldura = el('div', { class: 'moldura', 'aria-hidden': 'true' }),
      palco = el('div', { class: 'palco' }, imagem, moldura),
      controle = el('input', {
        type: 'range',
        min: 1,
        max: MAIOR,
        step: 0.01,
        'aria-label': 'Aproximar',
        oninput: () => muda(Number(controle.value)),
      });
    imagem.alt = 'Foto inteira';
    imagem.draggable = false;

    // Põe a foto no lugar, sem deixar o quadro sair dela.
    function desenha() {
      const meio = lado() / 2;
      cx = limita(cx, meio, L - meio);
      cy = limita(cy, meio, A - meio);
      const escala = moldura.offsetWidth / lado();
      imagem.style.width = L * escala + 'px';
      imagem.style.height = A * escala + 'px';
      imagem.style.transform = `translate(${palco.clientWidth / 2 - cx * escala}px, ${palco.clientHeight / 2 - cy * escala}px)`;
      controle.value = zoom;
      controle.style.setProperty('--cheio', ((zoom - 1) / (MAIOR - 1)) * 100 + '%');
    }
    const muda = novo => {
      zoom = limita(novo, 1, MAIOR);
      desenha();
    };

    // Um dedo arrasta; dois dedos aproximam e arrastam.
    const dedos = new Map();
    const medida = () => {
      const [a, b] = [...dedos.values()];
      return b
        ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
        : { x: a.x, y: a.y, d: 0 };
    };
    palco.addEventListener('pointerdown', evento => {
      dedos.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
      palco.setPointerCapture?.(evento.pointerId);
    });
    palco.addEventListener('pointermove', evento => {
      if (!dedos.has(evento.pointerId)) return;
      const antes = medida();
      dedos.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
      const agora = medida(),
        escala = moldura.offsetWidth / lado();
      cx -= (agora.x - antes.x) / escala;
      cy -= (agora.y - antes.y) / escala;
      if (antes.d && agora.d) zoom = limita(zoom * (agora.d / antes.d), 1, MAIOR);
      desenha();
    });
    for (const fim of ['pointerup', 'pointercancel'])
      palco.addEventListener(fim, evento => dedos.delete(evento.pointerId));
    palco.addEventListener(
      'wheel',
      evento => {
        evento.preventDefault();
        muda(zoom * (evento.deltaY < 0 ? 1.1 : 0.9));
      },
      { passive: false },
    );

    // Fecha com uma resposta.
    const fecha = valor => () => {
      resposta = valor;
      janela.close();
    };
    const passo = (texto, nome, fator) =>
      el('button', { type: 'button', text: texto, 'aria-label': nome, onclick: () => muda(zoom * fator) });
    janela.append(
      el(
        'div',
        { class: 'linha' },
        el('h2', { text: 'Ajustar foto' }),
        el('button', { type: 'button', class: 'link', text: 'Cancelar', onclick: fecha(undefined) }),
      ),
      palco,
      el('p', {
        text: 'Arraste e use dois dedos para aproximar. Só o que está no quadro aparece no app.',
      }),
      el(
        'div',
        { class: 'aproxima' },
        passo('−', 'Afastar', 1 / 1.25),
        controle,
        passo('+', 'Aproximar mais', 1.25),
      ),
      el(
        'div',
        { class: 'botoes' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn ambar',
            onclick: () => {
              const l = lado(),
                arredonda = n => Math.round(n * 10000) / 10000;
              fecha([(cx - l / 2) / L, (cy - l / 2) / A, l / L, l / A].map(arredonda))();
            },
          },
          arrow('M5 12l5 5 9-10', 20),
          'Usar esta foto',
        ),
        el('button', {
          type: 'button',
          class: 'link',
          text: 'Voltar à foto inteira',
          onclick: fecha(null),
        }),
      ),
    );
    addEventListener('resize', desenha);
    janela.addEventListener('close', () => {
      removeEventListener('resize', desenha);
      janela.remove();
      URL.revokeObjectURL(url);
      pronto(resposta);
    });
    document.body.append(janela);
    janela.showModal();
    janela.focus();
    desenha();
  });
}
