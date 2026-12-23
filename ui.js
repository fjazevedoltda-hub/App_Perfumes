// Peças comuns: navegação, aviso com Desfazer, janelas e desenho do frasco
import {$,el} from './util.js';
import {photoUrl,FAMILIAS,fam} from './dados.js';

// ---------- Navegação (o botão Voltar do Android funciona) ----------
export const TABS=['inicio','colecao','desejos','ajustes'];
export const path=()=>location.hash.slice(1)||'inicio';
let draw=()=>{};export const setDraw=f=>{draw=f};
const st=()=>history.state||{d:0,from:''};
export function go(to,{replace=false}={}){
  const s=st();if(to===path()&&!replace)return;
  if(replace)history.replaceState(s,'','#'+to);else history.pushState({d:s.d+1,from:path()},'','#'+to);draw();
}
export function goTab(to){
  const cur=path();if(cur===to)return scrollTo({top:0,behavior:'smooth'});
  if(st().from===to&&st().d>0)return history.back();
  go(to,{replace:TABS.includes(cur)&&cur!=='inicio'});
}
export const back=(fallback='inicio')=>st().d>0?history.back():go(fallback,{replace:true});
export const leaveTo=to=>st().d>0&&st().from===to?history.back():go(to,{replace:true});
addEventListener('popstate',()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close(''));draw()});

// ---------- Aviso ----------
let tt;
export function toast(msg,label,run){
  const t=$('toast'),b=t.querySelector('button');clearTimeout(tt);
  t.querySelector('span').textContent=msg;b.hidden=!label;b.textContent=label||'';
  b.onclick=()=>{t.hidden=true;Promise.resolve(run?.()).catch(fail)};t.hidden=false;tt=setTimeout(()=>{t.hidden=true},label?8000:4500);
}
export const fail=e=>toast(e?.name==='QuotaExceededError'?'O celular está sem espaço. Libere espaço e tente de novo.':e?.message||'Algo deu errado. Tente de novo.');

// ---------- Janelas ----------
// Fecha ao tocar fora da janela. Tocar na borda interna não fecha.
export const fechaFora=d=>d.addEventListener('click',e=>{const r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close('')});
export function ask({title,body=[],buttons,cls=''}){
  return new Promise(done=>{
    const d=el('dialog',{'aria-label':title,class:cls}),kids=[].concat(body).map(b=>typeof b==='string'?el('p',{text:b}):b);
    const f=el('form',{method:'dialog'},el('h2',{text:title}),...kids,
      el('div',{class:'botoes'},buttons.map(b=>el('button',{class:'btn '+(b.kind||''),value:b.value,text:b.label,type:b.value===''?'button':'submit',onclick:b.value===''?()=>d.close(''):undefined}))));
    d.append(f);d.addEventListener('close',()=>{done(d.returnValue);d.remove()});
    fechaFora(d);
    document.body.append(d);d.showModal();
  });
}
export const confirmBox=(title,text,label,kind='')=>ask({title,body:text,buttons:[{label,value:'ok',kind},{label:'Cancelar',value:'',kind:'neutro'}]}).then(v=>v==='ok');

// ---------- Frasco e foto ----------
const FORMAS=[
  ['M36 36h28c14 6 20 16 20 30v49a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5V66c0-14 6-24 20-30z','M22 68h56v43a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z'],
  ['M22 36h56a5 5 0 0 1 5 5v74a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5V41a5 5 0 0 1 5-5z','M23 58h54v53a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z'],
  ['M50 36c26 0 42 18 42 42s-16 42-42 42S8 102 8 78s16-42 42-42z','M16 70h68c3 26-12 44-34 44S13 96 16 70z']];
function bottle(p,h){
  const f=FORMAS[[...(p.id||p.nome||'a')].reduce((s,c)=>s+c.charCodeAt(0),0)%3];
  return el('svg',{class:'frasco',viewBox:'0 0 100 124',width:h*100/124,height:h,'aria-hidden':'true'},
    el('rect',{x:38,y:4,width:24,height:24,rx:3,fill:'#10312F'}),el('rect',{x:43,y:28,width:14,height:8,fill:'#9DB3AF'}),
    el('path',{d:f[0],fill:'#fff'}),el('path',{d:f[1],fill:FAMILIAS[fam(p)]?.[1]||'#7F9793'}));
}
const seen='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){seen.unobserve(e.target);e.target.load?.()}}),{rootMargin:'400px'}):null;
export function frame(p,h,cls='',src=''){
  const n=el('div',{class:'quadro '+cls,style:'--q:'+(FAMILIAS[fam(p)]?.[0]||'#D9E3E0')},bottle(p,h));
  const put=u=>{if(u)n.append(el('img',{src:u,alt:'Foto de '+(p.nome||'perfume')}))};
  if(src)put(src);else if(p.foto){n.load=()=>photoUrl(p.foto).then(put).catch(()=>{});seen?seen.observe(n):n.load()}
  return n;
}
export const arrow=(d,w=22)=>el('svg',{class:'traco',viewBox:'0 0 24 24',width:w,height:w,'aria-hidden':'true'},el('path',{d}));
