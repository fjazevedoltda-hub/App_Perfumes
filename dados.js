// Dados no celular (IndexedDB): perfumes, fotos e configurações
import {uid,isJpeg,norm,stamp} from './util.js';

export const SCHEMA=3; // 2: unidades e distintos (V1.1). 3: usos, fixação, projeção e ocasiões (V1.3)
export const FAMILIAS={
  'Aromático':['#CFE3E6','#3F8C99'],'Amadeirado':['#E6DCCB','#A2662A'],'Floral':['#F3DADF','#D27488'],
  'Âmbar':['#F6E2BC','#D9932B'],'Cítrico':['#F1EFB9','#B9A81F'],'Aquático':['#D2E0F3','#4C7CBF'],
  'Frutado':['#F6D9CB','#D2673F'],'Gourmand':['#EAD9D0','#8A5140'],'Chipre':['#DAE5CC','#6B8B43'],'Couro':['#DDD6D1','#6A5347']
};
export const OCASIOES=['Trabalho','Dia a dia','Noite','Especial','Calor','Ameno','Frio'];
export const PRIORIDADES=['alta','média','baixa'];
let db;
const items=new Map(); // todos os registros, inclusive os excluídos (marcados), para a sincronização
const listeners=[];
export const onChange=f=>listeners.push(f);
const notify=origin=>listeners.forEach(f=>f(origin));

const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
function tx(stores,mode,work){return new Promise((ok,no)=>{
  const t=db.transaction(stores,mode);let out;
  t.oncomplete=()=>ok(out);t.onabort=t.onerror=()=>no(t.error||Error('Falha ao salvar'));
  out=work(t);
})}

export async function open(){
  const r=indexedDB.open('meus-perfumes',1);
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('perfumes',{keyPath:'id'});d.createObjectStore('fotos');d.createObjectStore('config')};
  db=await req(r);db.onversionchange=()=>db.close();
  for(const p of await req(db.transaction('perfumes').objectStore('perfumes').getAll())){const c=clean(p);if(c)items.set(c.id,c)}
}
export const getConf=k=>req(db.transaction('config').objectStore('config').get(k));
export const setConf=(k,v)=>tx(['config'],'readwrite',t=>{v===undefined?t.objectStore('config').delete(k):t.objectStore('config').put(v,k)});

export const get=id=>{const p=items.get(id);return p&&!p.excluido?p:null};
export const raw=id=>items.get(id);
export const all=()=>[...items.values()];
export const list=l=>all().filter(p=>!p.excluido&&p.lista===l);

// ---------- Validação (arquivo e GitHub) ----------
const txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const notas=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()).slice(0,20).map(x=>x.trim().slice(0,60)):[];
const nivel=v=>[1,2,3,4,5].includes(v)?v:0;
// Usos: {"AAAA-MM-DD": momento}. Positivo = usei; negativo = desmarquei. Assim os dois celulares se somam sem conflito.
const usos=o=>{const r={};if(o&&typeof o==='object')for(const k of Object.keys(o).sort())if(/^\d{4}-\d\d-\d\d$/.test(k)&&Number.isFinite(o[k])&&o[k]!==0)r[k]=o[k];return r};
const ID=/^[A-Za-z0-9-]{8,64}$/;
export function clean(o){
  if(!o||typeof o!=='object'||!ID.test(o.id||'')||!Number.isFinite(o.alterado))return null;
  if(o.excluido)return {id:o.id,excluido:true,alterado:o.alterado};
  if(!txt(o.nome,120))return null;
  const n=o.notas&&typeof o.notas==='object'?o.notas:{};
  return {id:o.id,lista:o.lista==='desejos'?'desejos':'colecao',nome:txt(o.nome,120),marca:txt(o.marca,80),ml:num(o.ml),
    preco:num(o.preco),atual:num(o.atual),familia:FAMILIAS[o.familia]?o.familia:'',nota:[1,2,3,4,5].includes(o.nota)?o.nota:0,
    prioridade:PRIORIDADES.includes(o.prioridade)?o.prioridade:'média',notas:{topo:notas(n.topo),coracao:notas(n.coracao),fundo:notas(n.fundo)},
    obs:txt(o.obs,1000),fixacao:nivel(o.fixacao),projecao:nivel(o.projecao),ocasioes:Array.isArray(o.ocasioes)?OCASIOES.filter(x=>o.ocasioes.includes(x)):[],usos:usos(o.usos),unidades:Number.isInteger(o.unidades)&&o.unidades>0&&o.unidades<1000?o.unidades:1,
    distintos:Array.isArray(o.distintos)?[...new Set(o.distintos.filter(x=>typeof x==='string'&&ID.test(x)))].sort().slice(0,30):[],foto:ID.test(o.foto||'')?o.foto:'',criado:Number.isFinite(o.criado)?o.criado:o.alterado,alterado:o.alterado};
}
export function parseCollection(o){
  if(!o||o.app!=='meus-perfumes'||!Array.isArray(o.perfumes))throw Error('Este arquivo não é um backup do Meus Perfumes.');
  if(o.schema>SCHEMA)throw Error('Este backup é de uma versão mais nova do app. Atualize o app primeiro.');
  const ok=[];let ignored=0;const seen=new Set();
  for(const x of o.perfumes){const c=clean(x);if(c&&!seen.has(c.id)){seen.add(c.id);ok.push(c)}else ignored++}
  if(o.perfumes.length&&!ok.length)throw Error('Nenhum perfume válido foi encontrado no backup.');
  return {perfumes:ok,ignored};
}
export const serialize=recs=>JSON.stringify({app:'meus-perfumes',schema:SCHEMA,perfumes:[...recs].sort((a,b)=>a.id<b.id?-1:1).map(clean).filter(Boolean)},null,1);

// ---------- Usos ----------
const funde=(a={},b={})=>{const o={...a};for(const [k,v] of Object.entries(b))if(!(k in o)||Math.abs(v)>Math.abs(o[k])||(Math.abs(v)===Math.abs(o[k])&&v>o[k]))o[k]=v;return usos(o)};
// Deixa os usos exatamente como o desejado, registrando o que foi tirado (para valer também no outro celular).
const ajusta=(quer={},cur={})=>{const o={...cur},t=k=>Math.max(Date.now(),Math.abs(cur[k]||0)+1);
  for(const [k,v] of Object.entries(quer))if(v>0&&!(cur[k]>0))o[k]=k in cur?t(k):v;
  for(const k in cur)if(cur[k]>0&&!(quer[k]>0))o[k]=-t(k);return usos(o)};
export const diasDeUso=p=>Object.keys(p.usos||{}).filter(k=>p.usos[k]>0).sort();
export const usadosEm=dia=>all().filter(p=>!p.excluido&&p.usos?.[dia]>0).sort((a,b)=>a.usos[dia]-b.usos[dia]);
export function usar(id,sim=true,dia=stamp()){
  const p=get(id);if(!p||(p.usos[dia]>0)===sim)return Promise.resolve();
  const t=Math.max(Date.now(),Math.abs(p.usos[dia]||0)+1);
  return write([{...p,usos:usos({...p.usos,[dia]:sim?t:-t})}],'local'); // não muda "alterado": não disputa com edições do outro celular
}

// ---------- Gravação ----------
// Sempre maior que a data anterior, mesmo se o relógio do celular estiver atrasado.
const stampFor=id=>Math.max(Date.now(),(items.get(id)?.alterado||0)+1);
async function write(recs,origin){
  // Atualiza a memória antes de gravar: toques seguidos partem sempre do valor mais novo. Se a gravação falhar, volta atrás.
  const antes=recs.map(r=>items.get(r.id));recs.forEach(r=>items.set(r.id,r));
  try{await tx(['perfumes'],'readwrite',t=>{const s=t.objectStore('perfumes');recs.forEach(r=>s.put(r))})}
  catch(e){recs.forEach((r,i)=>{if(items.get(r.id)===r)antes[i]?items.set(r.id,antes[i]):items.delete(r.id)});throw e}
  if(recs.length)notify(origin);
}
export async function save(o){
  const id=o.id||uid(),rec=clean({...o,id,usos:ajusta(o.usos,items.get(id)?.usos),criado:items.get(id)?.criado||o.criado||Date.now(),alterado:stampFor(id)});
  if(!rec)throw Error('Informe o nome do perfume.');
  await write([rec],'local');return rec;
}
export const remove=id=>write([{id,excluido:true,alterado:stampFor(id)}],'local');

// Várias mudanças de uma vez (juntar repetidos, desfazer): ou tudo é salvo, ou nada.
export const mudar=(salvar,tirar=[])=>write([...salvar.map(r=>clean({...r,excluido:false,usos:ajusta(r.usos,items.get(r.id)?.usos),alterado:stampFor(r.id)})),...tirar.map(id=>({id,excluido:true,alterado:stampFor(id)}))],'local');

// ---------- Repetidos ----------
export const chave=p=>{
  const t=s=>norm(s).replace(/eau de toilette/g,'edt').replace(/eau de parfum/g,'edp').replace(/[^a-z0-9]+/g,' ').trim(),m=t(p.marca);let n=t(p.nome);
  if(m&&n.startsWith(m+' '))n=n.slice(m.length+1);return n+'|'+m;
};
// Mesmo nome e marca, e mesmo volume (ou volume não informado em um deles).
const parecidos=(a,b)=>(a.ml===b.ml||a.ml===null||b.ml===null)&&!a.distintos?.includes(b.id)&&!b.distintos?.includes(a.id);
export const igual=(p,lista,menos)=>{const k=chave(p);return list(lista).filter(x=>x.id!==menos&&chave(x)===k&&parecidos(x,p)).sort((a,b)=>a.criado-b.criado)[0]||null};
export function repetidos(lista){
  const g=new Map(),out=[];for(const p of list(lista).sort((a,b)=>a.criado-b.criado||(a.id<b.id?-1:1))){const k=chave(p),l=g.get(k)||[],a=l.find(x=>parecidos(x,p));if(a)out.push([a,p]);l.push(p);g.set(k,l)}
  return out;
}
export const temNotas=p=>['topo','coracao','fundo'].some(k=>p.notas?.[k]?.length);
export const juntar=(a,b)=>({...a,unidades:a.unidades+(b.unidades||1),preco:a.preco===null&&b.preco===null?null:Math.round(((a.preco||0)+(b.preco||0))*100)/100,
  ml:a.ml??b.ml,atual:a.atual??b.atual,foto:a.foto||b.foto,familia:a.familia||b.familia,nota:a.nota||b.nota,fixacao:a.fixacao||b.fixacao||0,projecao:a.projecao||b.projecao||0,ocasioes:[...new Set([...(a.ocasioes||[]),...(b.ocasioes||[])])],usos:funde(a.usos,b.usos),notas:temNotas(a)?a.notas:b.notas,obs:a.obs&&b.obs&&a.obs!==b.obs?a.obs+'\n'+b.obs:a.obs||b.obs});

export const newer=(a,b)=>a.alterado!==b.alterado?a.alterado>b.alterado:JSON.stringify(a)>JSON.stringify(b);
// Junta o que veio do GitHub: em cada perfume, vale a alteração mais recente.
const junta=(cur,r)=>{if(!cur)return r;const w=newer(r,cur)?r:cur;return cur.excluido||r.excluido?w:{...w,usos:funde(cur.usos,r.usos)}};
const mudou=(cur,r)=>JSON.stringify(clean(cur))!==JSON.stringify(clean(r));
export const mergeIn=recs=>write(recs.map(r=>junta(items.get(r.id),r)).filter(r=>!items.get(r.id)||mudou(items.get(r.id),r)),'sync');
// Junta um arquivo: traz o que falta (mesmo o que foi excluído) e mantém a versão mais recente do que já existe.
export const joinFile=recs=>write(recs.filter(r=>!r.excluido).map(r=>get(r.id)?junta(get(r.id),r):{...r,alterado:stampFor(r.id)}).filter(r=>!get(r.id)||mudou(get(r.id),r)),'local');
// Volta a coleção exatamente para o estado do backup.
export function replaceAll(recs){
  const keep=new Set(recs.filter(r=>!r.excluido).map(r=>r.id));
  return write([...recs.filter(r=>!r.excluido).map(r=>clean({...r,usos:ajusta(r.usos,items.get(r.id)?.usos),alterado:stampFor(r.id)})),
    ...all().filter(p=>!p.excluido&&!keep.has(p.id)).map(p=>({id:p.id,excluido:true,alterado:stampFor(p.id)}))],'local');
}
export const liveCopy=()=>structuredClone(all().filter(p=>!p.excluido));

// ---------- Fotos ----------
const urls=new Map();
export const getPhoto=id=>req(db.transaction('fotos').objectStore('fotos').get(id));
export const photoIds=async()=>new Set(await req(db.transaction('fotos').objectStore('fotos').getAllKeys()));
export async function putPhoto(buf,id=uid()){
  if(!isJpeg(buf))throw Error('Foto inválida.');
  await tx(['fotos'],'readwrite',t=>{t.objectStore('fotos').put(buf,id)});return id;
}
export async function photoUrl(id){
  if(!id)return '';if(urls.has(id))return urls.get(id);
  const b=await getPhoto(id);if(!b)return '';
  if(!urls.has(id))urls.set(id,URL.createObjectURL(new Blob([b],{type:'image/jpeg'})));return urls.get(id);
}
// Ao abrir o app, apaga do celular as fotos que nenhum perfume usa mais.
export async function cleanPhotos(){
  const used=new Set(all().map(p=>p.foto).filter(Boolean)),drop=[...await photoIds()].filter(k=>!used.has(k));
  if(drop.length)await tx(['fotos'],'readwrite',t=>{drop.forEach(k=>t.objectStore('fotos').delete(k))});
}
export async function protect(){try{return !!(await navigator.storage?.persisted?.()||await navigator.storage?.persist?.())}catch{return false}}
