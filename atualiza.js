// Versão nova do app: procura, baixa em segundo plano e mostra a faixa "Nova versão disponível"
import { $ } from './util.js';

const temSuporte = 'serviceWorker' in navigator;
let registro = null, // instalação do app neste celular (service worker)
  pedindo = false, // a pessoa tocou em Atualizar
  ultimaBusca = 0,
  faltam = []; // arquivos da versão nova que não estão certos no GitHub (avisado por sw.js)

// Versão publicada no GitHub, lida sem usar nenhuma cópia guardada.
async function versaoPublicada() {
  const resposta = await fetch('version.js?check=' + Date.now(), { cache: 'no-store' });
  if (!resposta.ok) throw Error('Não consegui ver a versão publicada. Tente de novo em alguns minutos.');
  return (await resposta.text()).match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1] || '';
}

// Mostra a faixa "Nova versão disponível".
function oferece(trabalhador) {
  if (!trabalhador) return;
  $('update').hidden = false;
  $('updateBtn').onclick = () => {
    pedindo = true;
    trabalhador.postMessage('skipWaiting');
    setTimeout(() => location.reload(), 4000); // se o celular não avisar que trocou, abre de novo assim mesmo
  };
}

// Espera a versão nova terminar de baixar. Devolve true se ficou pronta, false se falhou ou passou de 1 minuto.
function terminaDeBaixar(trabalhador) {
  return new Promise(pronto => {
    const confere = () => {
      if (['installed', 'activating', 'activated'].includes(trabalhador.state)) pronto(true);
      if (trabalhador.state === 'redundant') pronto(false);
    };
    trabalhador.addEventListener('statechange', confere);
    setTimeout(() => pronto(false), 60000);
    confere();
  });
}

// Baixa a versão indicada. Devolve true quando ela está pronta para ser instalada.
async function baixa(versao) {
  faltam = [];
  registro = await navigator.serviceWorker.register('sw.js?v=' + encodeURIComponent(versao), {
    updateViaCache: 'none',
  });
  const trabalhador = registro.installing || registro.waiting;
  if (!trabalhador || !(await terminaDeBaixar(trabalhador))) return false;
  oferece(registro.waiting || trabalhador);
  return true;
}

// Busca automática e silenciosa: ao abrir, ao voltar para o app e de tempos em tempos.
// intervalo é o mínimo, em milissegundos, desde a última busca.
export async function procura(intervalo = 30000) {
  if (!registro || Date.now() - ultimaBusca < intervalo) return;
  ultimaBusca = Date.now();
  try {
    const versao = await versaoPublicada();
    if (versao && versao !== self.APP_VERSION) await baixa(versao);
  } catch {
    /* sem internet: tenta de novo depois */
  }
}

// Busca pedida no botão de Ajustes. Devolve {texto, pronta}: a mensagem e se já dá para atualizar.
export async function procuraAgora() {
  if (navigator.onLine === false)
    return { texto: 'Sem internet agora. Tente de novo depois.', pronta: false };
  let versao;
  try {
    versao = await versaoPublicada();
  } catch {
    return { texto: 'Não consegui ver a versão publicada. Tente de novo em alguns minutos.', pronta: false };
  }
  ultimaBusca = Date.now();
  if (!versao || versao === self.APP_VERSION)
    return {
      texto: `Você está na versão publicada, ${self.APP_VERSION}. Se acabou de enviar outra, espere uns 2 minutos.`,
      pronta: false,
    };
  if (!temSuporte) return { texto: `A ${versao} está publicada. Feche e abra o app.`, pronta: false };
  const pronta = await baixa(versao).catch(() => false);
  // Os nomes dos arquivos que faltam podem chegar logo depois da recusa.
  for (let i = 0; !pronta && !faltam.length && i < 10; i++) await new Promise(ok => setTimeout(ok, 100));
  return {
    texto: pronta
      ? `A ${versao} está pronta.`
      : faltam.length
        ? `A ${versao} está incompleta no GitHub. Espere 2 minutos. Se continuar, envie de novo: ${faltam.slice(0, 4).join(', ')}${faltam.length > 4 ? ` e mais ${faltam.length - 4}` : ''}.`
        : `A ${versao} ainda está sendo publicada. Tente de novo em alguns minutos.`,
    pronta,
  };
}

// Instala a versão já baixada (o mesmo que tocar em Atualizar na faixa).
export const instala = () => $('updateBtn').click();

// Prepara o funcionamento sem internet e faz a primeira busca. Chamada uma vez, por main.js.
export function inicia() {
  if (!temSuporte) return;
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data?.faltam) faltam = data.faltam;
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (pedindo) location.reload();
  });
  navigator.serviceWorker
    .register('sw.js?v=' + encodeURIComponent(self.APP_VERSION), { updateViaCache: 'none' })
    .then(async r => {
      registro = r;
      oferece(r.waiting);
      await navigator.serviceWorker.ready;
      r.active?.postMessage('repair');
      procura();
    })
    .catch(() => {});
}
