// Funções de apoio: textos, valores, datas, criação de elementos e redução de fotos
// Elemento da página pelo id.
export const $ = id => document.getElementById(id);

// Id novo, que não se repete.
export const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

// Texto sem acentos e em minúsculas, para comparar.
// Devolve uma função que só chama a original quando param de chamá-la por um instante (enquanto a pessoa digita).
export function semPressa(funcao, tempo = 120) {
  let relogio;
  return () => {
    clearTimeout(relogio);
    relogio = setTimeout(funcao, tempo);
  };
}

export const norm = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
export const IS_IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Cria elementos sem usar HTML em texto (nomes digitados nunca viram código).
// Cria um elemento. É assim que todas as telas são montadas, sem HTML em texto (o que evita código malicioso em nomes).
// props: text, style, value, eventos (onclick...) e atributos. kids: textos ou elementos; vazios são ignorados.
export function el(tag, props = {}, ...kids) {
  const svg = ['svg', 'path', 'rect', 'circle'].includes(tag);
  const no = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [chave, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (chave.startsWith('on')) no.addEventListener(chave.slice(2), valor);
    else if (chave === 'text') no.textContent = valor;
    else if (chave === 'value') no.value = valor;
    else if (chave === 'style') no.style.cssText = valor;
    else no.setAttribute(chave, valor === true ? '' : valor);
  }
  no.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return no;
}

// "1.090,50", "1090.5", "1.090" e "1,090.50" viram número; vazio vira null; texto inválido vira NaN.
export function parseMoney(texto) {
  let limpo = String(texto ?? '').replace(/[R$\s\u00a0]/g, '');
  if (!limpo) return null;
  if (!/^[\d.,]+$/.test(limpo)) return NaN;
  if (/^\d{1,3}(,\d{3})+\.\d+$/.test(limpo))
    limpo = limpo.replace(/,/g, ''); // formato dos Estados Unidos
  else if (limpo.includes(',')) limpo = limpo.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) limpo = limpo.replace(/\./g, '');
  const numero = Number(limpo);
  return Number.isFinite(numero) ? Math.round(numero * 100) / 100 : NaN;
}

// Valor em reais: 1090.5 vira "R$ 1.090,50".
export const money = n =>
  n === null || n === undefined
    ? ''
    : 'R$ ' +
      n.toLocaleString('pt-BR', {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
      });

// Valor para um campo de texto, sem "R$".
export const moneyInput = n =>
  n === null || n === undefined
    ? ''
    : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Quantidade com a palavra certa: plural(2, 'perfume', 'perfumes').
export const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

// "Rosa, Jasmim" vira ['Rosa', 'Jasmim'].
export const splitNotes = t =>
  String(t || '')
    .split(/[,;\n]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map(s => s.slice(0, 60));

// Número com dois dígitos.
const pad = n => String(n).padStart(2, '0');

// Data como "AAAA-MM-DD", no horário do celular.
export const stamp = (data = new Date()) =>
  `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;

// Dias entre duas datas AAAA-MM-DD, e data de N dias atrás
export const daysBetween = (a, b) =>
  Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);

// Dias em palavras: "hoje", "ontem", "há 12 dias", "há 4 meses".
export const quantoTempo = dias =>
  dias < 1
    ? 'hoje'
    : dias === 1
      ? 'ontem'
      : dias < 60
        ? `há ${dias} dias`
        : `há ${Math.floor(dias / 30)} meses`;

// Dia de N dias atrás, como "AAAA-MM-DD".
export const daysAgo = dias => {
  const data = new Date();
  data.setDate(data.getDate() - dias);
  return stamp(data);
};

// Data e hora em palavras: "hoje, às 14:05".
export function when(momento) {
  const data = new Date(momento),
    hora = pad(data.getHours()) + ':' + pad(data.getMinutes()),
    ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  if (stamp(data) === stamp()) return 'hoje, às ' + hora;
  if (stamp(data) === stamp(ontem)) return 'ontem, às ' + hora;
  return `${pad(data.getDate())}/${pad(data.getMonth() + 1)}${data.getFullYear() !== new Date().getFullYear() ? '/' + data.getFullYear() : ''}, às ${hora}`;
}

// Bytes para base64.
export function toB64(buf) {
  const bytes = new Uint8Array(buf);
  let texto = '';
  for (let i = 0; i < bytes.length; i += 32768) texto += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(texto);
}

// Base64 para bytes.
export function fromB64(base64) {
  const texto = atob(String(base64).replace(/\s/g, '')),
    bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
  return bytes.buffer;
}

// Confere se os bytes são de uma imagem JPEG.
export const isJpeg = buf => {
  const bytes = new Uint8Array(buf);
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
};

// Reduz a foto (lado maior 1200 px, até cerca de 200 KB). Também remove localização e outros dados da foto.
// Para a IA vai uma cópia maior (lado maior 1600 px), só durante a identificação: letras pequenas ficam legíveis.
export const photoForAI = file => shrinkPhoto(file, 1600, 0.88, 900000);

// side: lado maior, em pixels; q: qualidade; max: tamanho em bytes. Devolve o JPEG (ArrayBuffer).
export async function shrinkPhoto(file, lado = 1200, qualidade = 0.82, tamanhoMaximo = 210000) {
  const url = URL.createObjectURL(file);
  try {
    const imagem = new Image();
    imagem.src = url;
    try {
      await imagem.decode();
    } catch {
      throw Error('Não consegui abrir esta foto. Tente outra ou tire uma nova.');
    }
    let blob = null;
    for (let i = 0; i < 7; i++) {
      const escala = Math.min(1, lado / Math.max(imagem.naturalWidth, imagem.naturalHeight)),
        tela = document.createElement('canvas');
      tela.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
      tela.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
      const pincel = tela.getContext('2d');
      pincel.fillStyle = '#fff';
      pincel.fillRect(0, 0, tela.width, tela.height);
      pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
      blob = await new Promise(r => tela.toBlob(r, 'image/jpeg', qualidade));
      tela.width = tela.height = 0;
      if (!blob) throw Error('Não consegui preparar esta foto. Tente de novo.');
      if (blob.size <= tamanhoMaximo) break;
      if (qualidade > 0.6) qualidade -= 0.1;
      else lado = Math.round(lado * 0.8);
    }
    return await blob.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- Corte da foto ----------
// Abre uma imagem a partir dos bytes da foto.
export async function abreFoto(foto) {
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
  const { imagem, url } = await abreFoto(foto),
    tela = document.createElement('canvas');
  try {
    const l = imagem.naturalWidth * largura,
      a = imagem.naturalHeight * altura,
      escala = Math.min(1, lado / Math.max(l, a));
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
    tela.width = tela.height = 0; // devolve a memória: o iPhone tem um limite para todas as telas de desenho
    URL.revokeObjectURL(url);
  }
}

// Ordem entre dois textos ou números, para usar em sort: -1, 0 ou 1.
export const ordem = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Põe um item no grupo da chave, em um Map de listas.
export function agrega(grupos, chave, item) {
  const grupo = grupos.get(chave);
  if (grupo) grupo.push(item);
  else grupos.set(chave, [item]);
}
