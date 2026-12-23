// Início do app: abre os dados, desenha a tela, sincroniza e avisa sobre versão nova
import {$} from './util.js';
import * as D from './dados.js';
import * as S from './sync.js';
import * as T from './telas.js';
import * as I from './inicio.js';
import * as C from './clima.js';
import * as A from './aprender.js';
import {path,setDraw,go,goTab} from './ui.js';

const app=$('app'),scrolls={};let view=null,route='';
function screen(r){
  const [a,b]=r.split('/');
  if(a==='desejos')return T.desejos();if(a==='ajustes'||a==='backup')return T.backup();if(a==='guiado')return I.guiado();if(a==='clima')return I.clima();if(a==='aprendi')return I.aprendi();if(a==='colecao')return T.colecao();if(a==='conexoes')return T.conexoes();
  if(a==='ficha')return T.ficha(b);if(a==='novo')return T.form(r,'',b);if(a==='editar')return T.form(r,b);
  return I.inicio();
}
function draw(){
  const r=path();if(route)scrolls[route]=scrollY;
  view?.leave?.();if(/^(novo|editar)/.test(route)&&route!==r)T.leavingForm(r);
  const next=screen(r);if(!next){go('colecao',{replace:true});return}
  const from=route;view=next;route=r;app.replaceChildren(...[].concat(next.node).filter(Boolean));
  const base=r.split('/')[0],full=/^(ficha|novo|editar|conexoes|guiado|clima|aprendi)$/.test(base);
  $('nav').hidden=full;app.classList.toggle('sem-nav',full);
  app.classList.remove('entra');void app.offsetWidth;app.classList.add('entra');
  document.querySelectorAll('.nav a').forEach(a=>a.dataset.tab===base?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  scrollTo(0,full&&!/^(ficha|novo|editar)/.test(from)?0:base==='ficha'||!full?scrolls[r]||0:0);
  if(from)app.focus({preventScroll:true});
}
// Links internos passam pela navegação do app.
document.addEventListener('click',e=>{const a=e.target.closest?.('a[href^="#"]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();
  const to=a.getAttribute('href').slice(1);if(a.dataset.tab&&to!=='novo')goTab(to);else go(to==='novo'&&path().startsWith('desejos')?'novo/desejos':to)});

function dot(){$('dot').hidden=!(S.state.kind==='key'||(S.state.kind==='other'&&S.state.error))}
const wake=()=>{if(S.state.conf&&S.state.auto&&document.visibilityState==='visible'&&navigator.onLine!==false)S.sync().catch(()=>{})};

async function start(){
  try{await D.open();await S.load();await C.abrir();await A.abrir()}
  catch(e){console.error(e);$('boot').textContent='Não consegui abrir os dados neste celular. Feche o app e abra de novo. Se estiver em navegação privada, saia dela. ('+(e?.name||'Erro')+': '+(e?.message||'sem detalhe')+')';return}
  setDraw(draw);if(!history.state)history.replaceState({d:0,from:''},'','#'+path());draw();
  D.onChange(()=>view?.refresh?.());S.onState(()=>{dot();view?.refresh?.()});
  C.onClima(()=>{if(route==='inicio')view?.refresh?.()});C.atualizar().catch(()=>{});
  D.cleanPhotos().catch(()=>{});D.protect();wake();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){wake();check();C.atualizar().catch(()=>{});if(route==='inicio')view?.refresh?.()}else if(S.state.dirty&&S.state.auto&&S.state.conf)S.sync().catch(()=>{})});
  addEventListener('online',()=>{wake();C.atualizar(true).catch(()=>{})});setInterval(()=>{wake();if(document.visibilityState==='visible')C.atualizar().catch(()=>{})},60000);
}
start();

// ---------- Versão nova ----------
let reg=null,pedindo=false,lastCheck=0;
function offer(w){if(!w||!navigator.serviceWorker.controller)return;$('update').hidden=false;$('updateBtn').onclick=()=>{pedindo=true;w.postMessage('skipWaiting')}}
function follow(r){reg=r;offer(r.waiting);r.addEventListener('updatefound',()=>{const w=r.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')offer(w)})})}
async function check(){
  if(!reg||Date.now()-lastCheck<30000)return;lastCheck=Date.now();
  try{const v=(await (await fetch('version.js?check='+Date.now(),{cache:'no-store'})).text()).match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];
    if(v&&v!==self.APP_VERSION)await navigator.serviceWorker.register('sw.js?v='+encodeURIComponent(v),{updateViaCache:'none'})}catch{}
}
if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(pedindo)location.reload()});
  navigator.serviceWorker.register('sw.js?v='+encodeURIComponent(self.APP_VERSION),{updateViaCache:'none'}).then(async r=>{follow(r);await navigator.serviceWorker.ready;r.active?.postMessage('repair');check()}).catch(()=>{});
}
