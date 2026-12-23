// Clima da cidade pelo Open-Meteo (gratuito, sem chave). Só a posição aproximada da cidade é enviada.
import {getConf,setConf} from './dados.js';

const HORA=36e5;
export const estado={conf:null,dados:null,busy:false,erro:''}; // conf: null = nunca configurado; {off:true} = sem clima
const listeners=[];export const onClima=f=>listeners.push(f);
const avisa=()=>listeners.forEach(f=>f());

async function pega(url){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
  try{const r=await fetch(url,{signal:c.signal,cache:'no-store',credentials:'omit'});if(!r.ok)throw r.status;return await r.json()}
  catch(e){throw Error(e===429?'O serviço de clima pediu para esperar um pouco.':navigator.onLine===false?'Sem internet agora.':'O serviço de clima não respondeu. Tente de novo.')}finally{clearTimeout(t)}
}
export async function buscarCidade(nome){
  const j=await pega('https://geocoding-api.open-meteo.com/v1/search?count=6&language=pt&format=json&name='+encodeURIComponent(nome.trim()));
  return (Array.isArray(j.results)?j.results:[]).filter(r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)&&r.name)
    .map(r=>({nome:String(r.name),local:[r.admin1,r.country_code==='BR'?'':r.country].filter(Boolean).join(', '),lat:arred(r.latitude),lon:arred(r.longitude)}));
}
const arred=n=>Math.round(n*10)/10; // uma casa: precisão de cerca de 10 km, suficiente para o clima
export const localizar=()=>new Promise((ok,no)=>{
  if(!navigator.geolocation)return no(Error('Este celular não informou a localização. Busque a cidade pelo nome.'));
  navigator.geolocation.getCurrentPosition(p=>ok({nome:'Perto de você',local:'Posição aproximada',lat:arred(p.coords.latitude),lon:arred(p.coords.longitude)}),
    e=>no(Error(e.code===1?'A localização não foi permitida. Busque a cidade pelo nome.':'Não consegui a localização. Busque a cidade pelo nome.')),{enableHighAccuracy:false,timeout:15000,maximumAge:6e5});
});

export async function abrir(){estado.conf=await getConf('clima')||null;estado.dados=await getConf('climaDados')||null}
export async function salvar(conf){
  await setConf('clima',conf);await setConf('climaDados',undefined);estado.conf=conf;estado.dados=null;estado.erro='';falhas=0;espera=0;avisa();if(!conf.off)await atualizar().catch(()=>{});
}
// Busca no máximo uma vez por hora. Sem internet, vale a última previsão baixada (cobre até 2 dias).
// Depois de uma falha, espera 1, 2, 4... até 30 minutos (forca: tenta já, por exemplo quando a internet volta).
let correndo=null,falhas=0,espera=0;
export function atualizar(forca=false){
  const c=estado.conf;if(!c||c.off)return Promise.resolve();
  if(estado.dados&&Math.abs(Date.now()-estado.dados.t)<HORA)return Promise.resolve();
  if(correndo?.conf===c)return correndo.busca;if(!forca&&Date.now()<espera)return Promise.resolve();
  const esta={conf:c};correndo=esta;estado.busy=true; // cada cidade tem a sua busca: a resposta da anterior é ignorada
  return esta.busca=(async()=>{
    avisa();
    try{
      const j=await pega(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability&timeformat=unixtime&forecast_days=3&past_days=7`),h=j.hourly||{};
      const horas=(h.time||[]).map((t,i)=>({t:t*1000,temp:h.temperature_2m?.[i],sens:h.apparent_temperature?.[i]??h.temperature_2m?.[i],umid:h.relative_humidity_2m?.[i]??0,chuva:h.precipitation_probability?.[i]??0})).filter(x=>Number.isFinite(x.t)&&Number.isFinite(x.temp));
      if(!horas.length)throw Error('O serviço de clima respondeu sem dados.');
      if(estado.conf!==c)return;
      estado.dados={t:Date.now(),horas};estado.erro='';falhas=0;espera=0;await setConf('climaDados',estado.dados);
    }catch(e){if(estado.conf===c){estado.erro=e.message;espera=Date.now()+Math.min(30,2**falhas++)*6e4}throw e}
    finally{if(correndo===esta){correndo=null;estado.busy=false}avisa()}
  })();
}
export const parte=h=>h<5?'noite':h<12?'manha':h<18?'tarde':'noite';
// Clima na hora pedida, ou null se não houver previsão para ela
export function em(quando){
  if(!estado.conf||estado.conf.off||!estado.dados)return null;
  const h=estado.dados.horas.reduce((a,b)=>!a||Math.abs(b.t-quando)<Math.abs(a.t-quando)?b:a,null);
  if(!h||Math.abs(h.t-quando)>1.5*HORA)return null;
  const faixa=h.sens>=26?'Calor':h.sens>=18?'Ameno':'Frio',umido=h.umid>=70;
  return {temp:Math.round(h.temp),faixa,umido,chuva:h.chuva>=50,texto:{Calor:'quente',Ameno:'ameno',Frio:'frio'}[faixa]+(h.chuva>=50?', pode chover':umido?' e úmido':h.umid<35?' e seco':'')};
}
