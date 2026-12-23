// Clima da cidade pelo Open-Meteo (gratuito, sem chave). Só a posição aproximada da cidade é enviada.
// O nome da cidade, em "Usar minha localização", vem do BigDataCloud.
import { norm } from './util.js';
import { getConf, setConf } from './dados.js';

const HORA = 36e5;
export const estado = { conf: null, dados: null, busy: false, erro: '' }; // conf: null = nunca configurado; {off:true} = sem clima
const listeners = [];

// Registra uma função para ser chamada quando o clima mudar.
export const onClima = ouvinte => listeners.push(ouvinte);

// Chama as funções registradas em onClima.
const avisa = () => listeners.forEach(ouvinte => ouvinte());

// Busca um endereço do Open-Meteo, com limite de 15 segundos. Erros viram mensagens em português.
async function pega(url, espera = 15000) {
  const controle = new AbortController(),
    limite = setTimeout(() => controle.abort(), espera);
  try {
    const resposta = await fetch(url, { signal: controle.signal, cache: 'no-store', credentials: 'omit' });
    if (!resposta.ok) throw resposta.status;
    return await resposta.json();
  } catch (status) {
    throw Error(
      status === 429
        ? 'O serviço de clima pediu para esperar um pouco.'
        : navigator.onLine === false
          ? 'Sem internet agora.'
          : 'O serviço de clima não respondeu. Tente de novo.',
    );
  } finally {
    clearTimeout(limite);
  }
}

// Procura cidades pelo nome. Devolve até 6 opções {nome, local, lat, lon}.
export async function buscarCidade(nome) {
  const resposta = await pega(
    'https://geocoding-api.open-meteo.com/v1/search?count=6&language=pt&format=json&name=' +
      encodeURIComponent(nome.trim()),
  );
  return (Array.isArray(resposta.results) ? resposta.results : [])
    .filter(cidade => Number.isFinite(cidade.latitude) && Number.isFinite(cidade.longitude) && cidade.name)
    .map(cidade => ({
      nome: String(cidade.name),
      local: [cidade.admin1, cidade.country_code === 'BR' ? '' : cidade.country].filter(Boolean).join(', '),
      lat: arred(cidade.latitude),
      lon: arred(cidade.longitude),
    }));
}

// Arredonda a posição, para não guardar nem enviar o lugar exato.
const arred = n => Math.round(n * 10) / 10; // uma casa: precisão de cerca de 10 km, suficiente para o clima

const PERTO = { nome: 'Perto de você', local: 'Posição aproximada' }; // quando não dá para saber a cidade

// Sigla de cada estado, pelo nome sem acento.
const UFS = {
  acre: 'AC',
  alagoas: 'AL',
  amapa: 'AP',
  amazonas: 'AM',
  bahia: 'BA',
  ceara: 'CE',
  'distrito federal': 'DF',
  'federal district': 'DF',
  'espirito santo': 'ES',
  goias: 'GO',
  maranhao: 'MA',
  'mato grosso': 'MT',
  'mato grosso do sul': 'MS',
  'minas gerais': 'MG',
  para: 'PA',
  paraiba: 'PB',
  parana: 'PR',
  pernambuco: 'PE',
  piaui: 'PI',
  'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN',
  'rio grande do sul': 'RS',
  rondonia: 'RO',
  roraima: 'RR',
  'santa catarina': 'SC',
  'sao paulo': 'SP',
  sergipe: 'SE',
  tocantins: 'TO',
};

// Cidade com o estado, para o alto do Início: "Osasco, SP". Fora do Brasil, com o país: "Lisboa, Portugal".
export function comEstado({ nome, local }) {
  if (!local || local === PERTO.local) return nome;
  const fim = local.split(', ').at(-1);
  return UFS[norm(local)] ? `${nome}, ${UFS[norm(local)]}` : fim === nome ? nome : `${nome}, ${fim}`;
}

// Nome da cidade de uma posição, pelo BigDataCloud. Só é chamada quando a pessoa toca em "Usar minha localização":
// as regras do serviço exigem a posição atual do celular. Devolve PERTO se não conseguir.
async function nomeDoLugar(latitude, longitude) {
  try {
    // Duas casas: cerca de 1 km. Com uma só, o nome poderia ser o da cidade vizinha.
    const lugar = await pega(
      'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=pt' +
        `&latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}`,
      8000,
    );
    const brasil = lugar.countryCode === 'BR',
      // No Brasil, o nível 8 é o município. city pode vir vazia ou com o nome da região.
      municipio = brasil && lugar.localityInfo?.administrative?.find(area => area.adminLevel === 8)?.name,
      nome = municipio || lugar.city || lugar.locality;
    if (!nome || typeof nome !== 'string') return PERTO;
    return {
      nome: nome.slice(0, 80),
      local: [lugar.principalSubdivision, brasil ? '' : lugar.countryName].filter(Boolean).join(', '),
    };
  } catch {
    return PERTO;
  }
}

// Posição aproximada do celular, no mesmo formato de uma cidade.
export const localizar = () =>
  new Promise((ok, no) => {
    if (!navigator.geolocation)
      return no(Error('Este celular não informou a localização. Busque a cidade pelo nome.'));
    navigator.geolocation.getCurrentPosition(
      async posicao =>
        ok({
          ...(await nomeDoLugar(posicao.coords.latitude, posicao.coords.longitude)),
          lat: arred(posicao.coords.latitude),
          lon: arred(posicao.coords.longitude),
        }),
      erro =>
        no(
          Error(
            erro.code === 1
              ? 'A localização não foi permitida. Busque a cidade pelo nome.'
              : 'Não consegui a localização. Busque a cidade pelo nome.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 6e5 },
    );
  });

// Lê a cidade e a última previsão guardadas. Chamada uma vez, ao abrir o app.
export async function abrir() {
  estado.conf = (await getConf('clima')) || null;
  estado.dados = (await getConf('climaDados')) || null;
}

// Troca a cidade ({off: true} desliga o clima) e já busca a previsão.
export async function salvar(novaConf) {
  await setConf('clima', novaConf);
  await setConf('climaDados', undefined);
  estado.conf = novaConf;
  estado.dados = null;
  estado.erro = '';
  falhas = 0;
  espera = 0;
  avisa();
  if (!novaConf.off) await atualizar().catch(() => {});
}

// Busca no máximo uma vez por hora. Sem internet, vale a última previsão baixada (cobre até 2 dias).
// Depois de uma falha, espera 1, 2, 4... até 30 minutos (forca: tenta já, por exemplo quando a internet volta).
let correndo = null,
  falhas = 0,
  espera = 0;

// Busca a previsão, no máximo uma vez por hora.
export function atualizar(forca = false, mesmoRecente = false) {
  const conf = estado.conf;
  if (!conf || conf.off) return Promise.resolve();
  if (!mesmoRecente && estado.dados && Math.abs(Date.now() - estado.dados.t) < HORA) return Promise.resolve();
  if (correndo?.conf === conf) return correndo.busca;
  if (!forca && Date.now() < espera) return Promise.resolve();
  const esta = { conf: conf };
  correndo = esta;
  estado.busy = true; // cada cidade tem a sua busca: a resposta da anterior é ignorada
  return (esta.busca = (async () => {
    avisa();
    try {
      const resposta = await pega(
          `https://api.open-meteo.com/v1/forecast?latitude=${conf.lat}&longitude=${conf.lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability&timeformat=unixtime&forecast_days=3&past_days=7`,
        ),
        porHora = resposta.hourly || {};
      const horas = (porHora.time || [])
        .map((t, i) => ({
          t: t * 1000,
          temp: porHora.temperature_2m?.[i],
          sens: porHora.apparent_temperature?.[i] ?? porHora.temperature_2m?.[i],
          umid: porHora.relative_humidity_2m?.[i] ?? 0,
          chuva: porHora.precipitation_probability?.[i] ?? 0,
        }))
        .filter(hora => Number.isFinite(hora.t) && Number.isFinite(hora.temp));
      if (!horas.length) throw Error('O serviço de clima respondeu sem dados.');
      if (estado.conf !== conf) return;
      estado.dados = { t: Date.now(), horas };
      estado.erro = '';
      falhas = 0;
      espera = 0;
      await setConf('climaDados', estado.dados);
    } catch (erro) {
      if (estado.conf === conf) {
        estado.erro = erro.message;
        espera = Date.now() + Math.min(30, 2 ** falhas++) * 6e4;
      }
      throw erro;
    } finally {
      if (correndo === esta) {
        correndo = null;
        estado.busy = false;
      }
      avisa();
    }
  })());
}

// Período do dia a partir da hora (0 a 23).
export const HORARIOS = { manha: 5, tarde: 12, noite: 18 }; // hora em que cada período começa
export const parte = h =>
  h < HORARIOS.manha || h >= HORARIOS.noite ? 'noite' : h < HORARIOS.tarde ? 'manha' : 'tarde';
export const LIMITES = { calor: 26, ameno: 18 }; // sensação térmica, em graus, a partir da qual é quente ou ameno

// Atualização pedida pela pessoa, sem esperar completar uma hora. Toques seguidos em 10 segundos usam a mesma busca.
export const atualizarAgora = () =>
  estado.dados && Date.now() - estado.dados.t < 10000 ? Promise.resolve() : atualizar(true, true);

// Clima na hora pedida, ou null se não houver previsão para ela
export function em(quando) {
  if (!estado.conf || estado.conf.off || !estado.dados) return null;
  const hora = estado.dados.horas.reduce(
    (a, b) => (!a || Math.abs(b.t - quando) < Math.abs(a.t - quando) ? b : a),
    null,
  );
  if (!hora || Math.abs(hora.t - quando) > 1.5 * HORA) return null;
  const faixa = hora.sens >= LIMITES.calor ? 'Calor' : hora.sens >= LIMITES.ameno ? 'Ameno' : 'Frio',
    umido = hora.umid >= 70;
  return {
    temp: Math.round(hora.temp),
    faixa,
    umido,
    chuva: hora.chuva >= 50,
    texto:
      { Calor: 'quente', Ameno: 'ameno', Frio: 'frio' }[faixa] +
      (hora.chuva >= 50 ? ', pode chover' : umido ? ' e úmido' : hora.umid < 35 ? ' e seco' : ''),
  };
}
