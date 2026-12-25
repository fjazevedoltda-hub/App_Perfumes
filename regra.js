// Regra da sugestão: soma pontos por clima, horário, ocasião, gosto e variedade. Tudo no celular.
import { diasDeUso, fam as familia } from './dados.js';
import { daysBetween } from './util.js';

// Quanto cada família combina com o clima e com o período (de -3 a 3)
export const CLIMA = {
  Calor: {
    Cítrico: 3,
    Aquático: 3,
    Aromático: 2,
    Frutado: 1,
    Floral: 1,
    Chipre: 0,
    Amadeirado: -1,
    Âmbar: -2,
    Gourmand: -3,
    Couro: -3,
  },
  Ameno: {
    Aromático: 2,
    Amadeirado: 2,
    Floral: 2,
    Chipre: 2,
    Cítrico: 1,
    Aquático: 1,
    Frutado: 1,
    Âmbar: 1,
    Gourmand: 0,
    Couro: 0,
  },
  Frio: {
    Âmbar: 3,
    Gourmand: 3,
    Couro: 3,
    Amadeirado: 2,
    Chipre: 1,
    Floral: 0,
    Aromático: 0,
    Frutado: -1,
    Cítrico: -2,
    Aquático: -3,
  },
};

export const HORA = {
  dia: { Cítrico: 1, Aquático: 1, Aromático: 1, Floral: 1, Frutado: 1, Couro: -1, Gourmand: -1 },
  noite: { Âmbar: 2, Gourmand: 2, Couro: 2, Amadeirado: 1, Chipre: 1, Floral: 1, Cítrico: -1, Aquático: -1 },
};

// Pontos do que a pessoa marcou e do tempo sem uso. A Ajuda mostra estes mesmos números.
export const PONTOS = {
  clima: 5, // marcou este clima (ou -5 se marcou só outros)
  noite: 4, // marcou "Noite" e é noite
  noiteDeDia: -3, // marcou "Noite" e é dia
  ocasiao: 4, // marcou a ocasião escolhida
  outraOcasiao: -3, // marcou só outras ocasiões
  ontem: -3, // usado hoje ou ontem
  anteontem: -1.5,
  parado: 3, // o máximo, com DIAS_PARADO ou mais
  nunca: 1, // ainda sem uso anotado
};
export const DIAS_PARADO = 30;

export const CLIMAS = ['Calor', 'Ameno', 'Frio'],
  SAIDAS = ['Dia a dia', 'Trabalho', 'Especial'],
  PARA_OCASIAO = { 'Dia a dia': 'o dia a dia', Trabalho: 'o trabalho', Especial: 'ocasião especial' };
const NO = { Calor: 'no calor', Ameno: 'em clima ameno', Frio: 'no frio' },
  PARA = { Calor: 'para calor', Ameno: 'para clima ameno', Frio: 'para frio' };

// Número que muda a cada dia e perfume, para desempatar sem favorecer sempre o mesmo.
const mistura = texto =>
  [...texto].reduce(
    (acumulado, letra) => Math.imul(acumulado ^ letra.charCodeAt(0), 16777619) >>> 0,
    2166136261,
  );

// Dá os pontos de um perfume. O que a pessoa marcou vale mais que a regra da família.
// Recebe o perfume e o momento: {clima, noite, periodo, saida, hoje, habito, passado}. habito é a função criada por habitos(), em aprender.js.
// Devolve {p, pts, curto, linhas, desempate}: curto é a frase do cartão, linhas são os motivos de "Por que este?".
// Clima em que a família costuma ir melhor.
const melhorClima = nome =>
  CLIMAS.reduce((melhor, faixa) => ((CLIMA[faixa][nome] ?? 0) > (CLIMA[melhor][nome] ?? 0) ? faixa : melhor));

export function avalia(perfume, { clima, noite, periodo, saida, hoje, habito, passado }) {
  let pontos = 0,
    curto = '';
  const linhas = [],
    contra = [], // o que tirou pontos: [quanto, motivo]
    familiaAtual = familia(perfume),
    marcados = perfume.ocasioes;
  if (clima) {
    const marcacoes = marcados.filter(t => CLIMAS.includes(t)),
      faixa = clima.faixa;
    let texto;
    if (marcacoes.length) {
      const combina = marcacoes.includes(faixa);
      pontos += combina ? PONTOS.clima : -PONTOS.clima;
      if (!combina) contra.push([-PONTOS.clima, `Você marcou ${marcacoes.map(t => PARA[t]).join(' e ')}`]);
      texto = combina
        ? `Você marcou ${PARA[faixa]}`
        : `Você marcou ${marcacoes.map(t => PARA[t]).join(' e ')}`;
      if (combina) curto = texto + '.';
    } else if (familiaAtual) {
      const valor = CLIMA[faixa][familiaAtual] ?? 0;
      pontos += valor;
      if (valor < 0) contra.push([valor, `${familiaAtual}, mais usado ${NO[melhorClima(familiaAtual)]}`]);
      texto =
        valor >= 2
          ? `${familiaAtual} costuma ir bem ${NO[faixa]}`
          : valor >= 0
            ? `${familiaAtual} funciona ${NO[faixa]}`
            : `${familiaAtual} é mais usado em outro clima`;
      if (valor >= 2) curto = `${familiaAtual}, vai bem ${NO[faixa]}.`;
    } else texto = 'Preencha a família para acertar mais';
    linhas.push(['clima', `${clima.temp}°, ${clima.texto}`, texto]);
  }
  {
    const marcouNoite = marcados.includes('Noite'),
      valor = (noite ? HORA.noite : HORA.dia)[familiaAtual] ?? 0;
    let texto;
    if (noite && marcouNoite) {
      pontos += PONTOS.noite;
      texto = 'Você marcou para a noite';
      curto ||= texto + '.';
    } else if (!noite && marcouNoite && !marcados.includes('Dia a dia') && !marcados.includes('Trabalho')) {
      pontos += PONTOS.noiteDeDia;
      contra.push([PONTOS.noiteDeDia, 'Você marcou para a noite']);
      texto = 'Você marcou para a noite';
    } else {
      pontos += valor;
      texto = !familiaAtual
        ? 'Sem família para comparar'
        : valor > 0
          ? `${familiaAtual} combina com este horário`
          : valor < 0
            ? `${familiaAtual} é mais usado ${noite ? 'de dia' : 'à noite'}`
            : `${familiaAtual} serve em qualquer horário`;
      if (valor >= 2) curto ||= `${familiaAtual}, bom para a noite.`;
    }
    linhas.push(['hora', periodo, texto]);
  }
  const resultado = habito?.(perfume);
  if (resultado) {
    // O hábito nunca vence o que a pessoa marcou para este clima ou para a noite
    const climaMarcado =
      clima && marcados.some(t => CLIMAS.includes(t))
        ? marcados.includes(clima.faixa)
          ? 1
          : -1
        : marcados.includes('Noite')
          ? noite
            ? 1
            : marcados.includes('Dia a dia') || marcados.includes('Trabalho')
              ? 0
              : -1
          : 0;
    pontos +=
      climaMarcado > 0
        ? Math.max(-1, resultado.pts)
        : climaMarcado < 0
          ? Math.min(1, resultado.pts)
          : resultado.pts;
    if (resultado.pts < 0) contra.push([resultado.pts, 'Não combinou em dias parecidos']);
    if (resultado.linha) linhas.unshift(['habito', 'Seu hábito', resultado.linha]);
    if (resultado.curto && !curto.startsWith('Você marcou')) curto = resultado.curto;
  }
  const ocasioesMarcadas = marcados.filter(t => SAIDAS.includes(t));
  if (saida && ocasioesMarcadas.length) {
    const combina = ocasioesMarcadas.includes(saida);
    pontos += combina ? PONTOS.ocasiao : PONTOS.outraOcasiao;
    if (!combina) {
      contra.push([PONTOS.outraOcasiao, 'Você marcou para outra ocasião']);
      linhas.push(['saida', saida, 'Você marcou para outra ocasião']);
    }
    if (combina) {
      curto = `Você marcou para ${PARA_OCASIAO[saida]}.`; // vence os outros motivos: mostra que a escolha funcionou
      linhas.push(['saida', saida, 'Você marcou para esta ocasião']);
    }
  }
  const ultimoUso = diasDeUso(perfume).at(-1),
    diasParado = ultimoUso ? Math.max(0, daysBetween(ultimoUso, hoje)) : null;
  // Variedade: não conta ao anotar um uso de outro dia (passado), porque a escolha já foi feita.
  if (!passado)
    pontos +=
      diasParado === null
        ? PONTOS.nunca
        : diasParado <= 1
          ? PONTOS.ontem
          : diasParado === 2
            ? PONTOS.anteontem
            : (Math.min(diasParado, DIAS_PARADO) / DIAS_PARADO) * PONTOS.parado;
  if (!passado && diasParado !== null && diasParado < 3)
    contra.push([
      diasParado === 2 ? PONTOS.anteontem : PONTOS.ontem,
      ['Usado hoje', 'Usado ontem', 'Usado anteontem'][diasParado],
    ]);
  linhas.push([
    'parado',
    diasParado === null
      ? 'Ainda sem uso anotado'
      : diasParado === 0
        ? 'Já usado hoje'
        : diasParado === 1
          ? 'Usado ontem'
          : `Parado há ${diasParado} dias`,
    diasParado === null || diasParado > 2 ? 'Ajuda a variar a coleção' : 'Usado há pouco tempo',
  ]);
  if (perfume.nota) {
    pontos += perfume.nota - 3;
    if (perfume.nota < 3) contra.push([perfume.nota - 3, 'Sua nota é baixa']);
    linhas.push([
      'nota',
      `Sua nota: ${perfume.nota} ${perfume.nota === 1 ? 'estrela' : 'estrelas'}`,
      perfume.nota >= 4 ? 'Os que você gosta mais têm preferência' : 'Sua nota também pesa na escolha',
    ]);
  }
  curto ||=
    perfume.nota >= 4
      ? 'Um dos seus favoritos.'
      : diasParado === null
        ? 'Você ainda não anotou nenhum uso.'
        : diasParado > 2
          ? `Você não usa há ${diasParado} dias.`
          : 'Para variar.';
  // Motivo que mais pesou contra, para quem combina menos.
  const menos = contra.sort((a, b) => a[0] - b[0])[0]?.[1] || 'Outros combinam mais';
  return { p: perfume, pts: pontos, curto, menos, linhas, desempate: mistura(hoje + perfume.id) };
}

// Avalia todos e devolve do melhor para o pior.
export const ordena = (perfumes, ctx) =>
  perfumes.map(perfume => avalia(perfume, ctx)).sort((a, b) => b.pts - a.pts || a.desempate - b.desempate);

// "Não combina com este clima": tira o clima atual do "Quando usar"
export function semClima(tags, faixa) {
  const atuais = tags.filter(t => CLIMAS.includes(t)),
    fica = (atuais.length ? atuais : CLIMAS).filter(t => t !== faixa);
  return [
    ...tags.filter(t => !CLIMAS.includes(t)),
    ...(fica.length ? fica : CLIMAS.filter(t => t !== faixa)),
  ];
}
