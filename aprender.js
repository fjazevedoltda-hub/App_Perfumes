// Aprende com os usos: em que clima, horário e ocasião cada perfume foi usado, e se combinou. Tudo no celular.
import * as Dados from './dados.js';
import { em, parte } from './clima.js';
import { daysBetween, stamp } from './util.js';

export const META = 20; // usos para o hábito ter o peso total
export const FORCA = { perfume: 3.9, familia: 1 }; // máximo de pontos do hábito. A soma fica abaixo de 5, que é o peso do que a pessoa marca
export const MEIA_VIDA = 180; // em dias: o peso de um uso cai pela metade a cada período
export let ligado = true;

// Lê se o aprendizado está ligado neste celular. Chamada uma vez, ao abrir o app.
export async function abrir() {
  ligado = (await Dados.getConf('aprender')) !== false;
}

// Liga ou desliga o aprendizado, só neste celular.
export async function liga(valor) {
  ligado = valor;
  await Dados.setConf('aprender', valor);
}

// O momento que é anotado junto com o uso. Desligado, nada é anotado.
export const contexto = (quando = Date.now(), saida = '') =>
  ligado ? { c: em(quando)?.faixa || '', n: parte(new Date(quando).getHours()), s: saida } : undefined;
const NOC = { Calor: 'no calor', Ameno: 'em clima ameno', Frio: 'no frio' },
  NON = { manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' },
  NOS = { Trabalho: 'para trabalhar', 'Dia a dia': 'no dia a dia', Especial: 'em ocasião especial' };

// Recebe um momento {c, n, s} e devolve em palavras: "de manhã, no calor, para trabalhar".
export const descreve = uso => [NON[uso.n], NOC[uso.c], NOS[uso.s]].filter(Boolean).join(', ');

// Usos com momento anotado e não esquecidos
export const entradas = () =>
  Dados.list('colecao').flatMap(perfume =>
    Dados.diasDeUso(perfume)
      .filter(d => perfume.diario[d] && !perfume.diario[d].x)
      .map(dia => ({ p: perfume, dia, fam: Dados.fam(perfume), ...perfume.diario[dia] })),
  );

// De 0 a 1: quanto o momento de um uso se parece com o de agora. O que falta em um dos lados não conta.
function parecido(uso, momento) {
  let pesoIgual = 0,
    pesoTotal = 0;
  // Soma o peso de um item (clima, período ou ocasião). "quase" é a fração que vale quando os dois são parecidos, como manhã e tarde.
  const compara = (a, b, peso, quase = 0) => {
    if (!a || !b) return;
    pesoTotal += peso;
    pesoIgual += a === b ? peso : quase * peso;
  };
  compara(uso.c, momento.c, 0.4);
  compara(uso.n, momento.n, 0.3, uso.n !== 'noite' && momento.n !== 'noite' ? 0.6 : 0);
  compara(uso.s, momento.s, 0.3);
  return pesoTotal ? (pesoIgual / pesoTotal) ** 2 * Math.min(1, pesoTotal / 0.6) : 0.2;
}

// Quantidade em palavras: "1 vez", "4 vezes".
const vezes = n => (n === 1 ? '1 vez' : n + ' vezes');
const VALOR = { 1: 1.5, 0: 0.6, '-1': -1.5 }; // usar sem responder vale menos que "Combinou"

// Peso pela idade do uso: 1 hoje, metade a cada 180 dias.
const recente = dia => 0.5 ** (Math.max(0, daysBetween(dia, stamp())) / MEIA_VIDA); // o peso cai pela metade a cada 180 dias

// Prepara o cálculo para o momento c={c,n,s}: devolve a função que dá os pontos do hábito de cada perfume.
export function habitos(momento) {
  if (!ligado) return () => null;
  const lista = entradas().map(e => ({ ...e, v: VALOR[e.r] * parecido(e, momento) * recente(e.dia) })),
    peso = Math.min(1, lista.length / META);
  return perfume => {
    let pontosPerfume = 0,
      pontosFamilia = 0;
    const familia = Dados.fam(perfume);
    for (const e of lista)
      if (e.p.id === perfume.id) pontosPerfume += e.v;
      else if (familia && e.fam === familia) pontosFamilia += e.v;
    pontosPerfume += Dados.diasDeUso(perfume).filter(d => !perfume.diario[d]).length * 0.05; // usos antigos, só com o dia
    const pontos =
      peso * (FORCA.perfume * Math.tanh(pontosPerfume / 3) + FORCA.familia * Math.tanh(pontosFamilia / 4));
    let linha = '',
      curto = '';
    const usosDoPerfume = lista.filter(e => e.p.id === perfume.id);
    for (const campos of [['s', 'n'], ['s'], ['n'], ['c']]) {
      if (campos.some(k => !momento[k])) continue;
      const iguais = usosDoPerfume.filter(e => campos.every(k => e[k] === momento[k]));
      if (iguais.length < 2) continue;
      const onde = campos.map(k => ({ s: NOS, n: NON, c: NOC })[k][momento[k]]).join(' '),
        combinou = iguais.filter(e => e.r === 1).length,
        nemTanto = iguais.filter(e => e.r === -1).length;
      linha =
        `Usado ${vezes(iguais.length)} ${onde}.` +
        (combinou ? ` Combinou em ${combinou}.` : '') +
        (nemTanto ? ` Nem tanto em ${nemTanto}.` : '');
      if (nemTanto <= combinou && pontos > 0.4) curto = `Você costuma usar ${onde}.`;
      break;
    }
    return { pts: pontos, linha, curto };
  };
}

// O que dá para dizer em frases. "base" são os usos por trás de cada uma: esquecer a frase é esquecer esses usos.
const PLURAL = { Âmbar: 'âmbar', Floral: 'florais', Couro: 'couro', Chipre: 'chipre' },
  // Nome da família no plural, para as frases: "Cítrico" vira "cítricos".
  plural = f => PLURAL[f] || f.toLowerCase() + 's';

// Agrupa a lista pela chave e devolve pares [chave, itens], do grupo maior para o menor.
const maior = (lista, chaveDe) => {
  const grupos = new Map();
  for (const e of lista) {
    const chave = chaveDe(e);
    if (chave) grupos.set(chave, [...(grupos.get(chave) || []), e]);
  }
  return [...grupos].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
};

// Primeira letra maiúscula.
const cap = s => s[0].toUpperCase() + s.slice(1),
  // Quantidade em palavras: "1 uso", "7 usos".
  usos = n => (n === 1 ? '1 uso' : n + ' usos');

// Monta as frases da tela "O que aprendi".
// Devolve uma lista de {icone, titulo, texto, base}.
export function aprendi() {
  const lista = entradas(),
    bons = lista.filter(e => e.r >= 0),
    frases = [];
  for (const clima of ['Calor', 'Ameno', 'Frio']) {
    const doClima = bons.filter(e => e.c === clima && e.fam);
    if (doClima.length < 3) continue;
    const grupos = maior(doClima, e => e.fam);
    let principais = grupos.slice(0, 1);
    if (principais[0][1].length / doClima.length < 0.5 && grupos[1]?.[1].length > 1)
      principais = grupos.slice(0, 2);
    const base = principais.flatMap(x => x[1]);
    if (base.length < 2 || base.length / doClima.length < 0.5) continue;
    frases.push({
      icone: 'clima',
      titulo: `${cap(NOC[clima])}, ${principais.map(x => plural(x[0])).join(' e ')}`,
      texto: `${base.length} de ${usos(doClima.length)}`,
      base,
    });
  }

  // Acrescenta a frase do perfume mais usado em uma situação. Exige 3 usos e que não haja empate.
  const campeao = (filtro, onde, icone) => {
    const grupos = maior(bons.filter(filtro), e => e.p.id);
    if (!grupos.length || grupos[0][1].length < 3 || grupos[1]?.[1].length === grupos[0][1].length) return;
    const base = grupos[0][1],
      sim = base.filter(e => e.r === 1).length;
    frases.push({
      icone,
      titulo: `${cap(onde)}, ${base[0].p.nome}`,
      texto: usos(base.length) + (sim ? `, combinou em ${sim}` : ''),
      base,
    });
  };
  campeao(e => e.n === 'noite', NON.noite, 'noite');
  for (const ocasiao of ['Trabalho', 'Especial']) campeao(e => e.s === ocasiao, NOS[ocasiao], 'saida');
  for (const clima of ['Calor', 'Ameno', 'Frio'])
    for (const [, usosDoPerfume] of maior(
      lista.filter(e => e.c === clima),
      e => e.p.id,
    )) {
      const base = usosDoPerfume.filter(e => e.r === -1);
      if (base.length > 1 && base.length * 2 >= usosDoPerfume.length)
        frases.push({
          icone: 'nao',
          titulo: `${cap(NOC[clima])}, ${base[0].p.nome} não combina`,
          texto: `Nem tanto em ${base.length} de ${usos(usosDoPerfume.length)}`,
          base,
        });
    }
  return frases;
}

// Tira do aprendizado os usos de uma frase. A semana não muda.
export const esquecer = base =>
  Dados.anotar(
    base.map(e => [e.p.id, e.dia]),
    { x: 1 },
  );

// Desfaz o "esquecer".
export const lembrar = base =>
  Dados.anotar(
    base.map(e => [e.p.id, e.dia]),
    { x: 0 },
  );
