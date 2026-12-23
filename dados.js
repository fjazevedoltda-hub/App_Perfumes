// Dados no celular (IndexedDB): perfumes, fotos e configurações
import {uid,isJpeg,norm,stamp} from './util.js';
import {familiaDe} from './familia.js';
// Família para mostrar e sugerir: a escolhida ou, se estiver vazia, a calculada pelas notas (não é gravada)
const calculadas=new WeakMap();
export const fam=p=>{if(p.familia||!p.notas)return p.familia||'';if(!calculadas.has(p.notas))calculadas.set(p.notas,familiaDe(p.notas));return calculadas.get(p.notas)};

export const SCHEMA=4; // 4: diario (V1.5). 2: unidades e distintos (V1.1). 3: usos, fixação, projeção e ocasiões (V1.3)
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
const diaOk=k=>{const t=/^\d{4}-\d\d-\d\d$/.test(k)?new Date(k+'T12:00Z'):NaN;return !isNaN(t)&&t.toISOString().slice(0,10)===k}; // recusa 2026-99-99
const usos=o=>{const r={};if(o&&typeof o==='object')for(const k of Object.keys(o).sort())if(diaOk(k)&&Number.isFinite(o[k])&&o[k]!==0)r[k]=o[k];return r};
// Diário: o momento de cada uso. {t: quando foi anotado, c: clima, n: período, s: ocasião, r: 1 combinou, -1 nem tanto, x: 1 esquecido}
const um=(v,l)=>l.includes(v)?v:'';
const diario=o=>{const r={};if(o&&typeof o==='object')for(const k of Object.keys(o).sort()){const e=o[k];if(diaOk(k)&&e&&Number.isFinite(e.t)&&e.t>0)
  r[k]={t:e.t,c:um(e.c,['Calor','Ameno','Frio']),n:um(e.n,['manha','tarde','noite']),s:um(e.s,['Dia a dia','Trabalho','Especial']),r:e.r===1||e.r===-1?e.r:0,x:e.x===1?1:0}}return r};
const ID=/^[A-Za-z0-9-]{8,64}$/;
export function clean(o){
  if(!o||typeof o!=='object'||typeof o.id!=='string'||!ID.test(o.id)||!Number.isFinite(o.alterado))return null;
  if(o.excluido===true)return {id:o.id,excluido:true,alterado:o.alterado};
  if(!txt(o.nome,120))return null;
  const n=o.notas&&typeof o.notas==='object'?o.notas:{};
  return {id:o.id,lista:o.lista==='desejos'?'desejos':'colecao',nome:txt(o.nome,120),marca:txt(o.marca,80),ml:num(o.ml),
    preco:num(o.preco),atual:num(o.atual),familia:FAMILIAS[o.familia]?o.familia:'',nota:[1,2,3,4,5].includes(o.nota)?o.nota:0,
    prioridade:PRIORIDADES.includes(o.prioridade)?o.prioridade:'média',notas:{topo:notas(n.topo),coracao:notas(n.coracao),fundo:notas(n.fundo)},
    obs:txt(o.obs,1000),fixacao:nivel(o.fixacao),projecao:nivel(o.projecao),ocasioes:Array.isArray(o.ocasioes)?OCASIOES.filter(x=>o.ocasioes.includes(x)):[],usos:usos(o.usos),diario:diario(o.diario),unidades:Number.isInteger(o.unidades)&&o.unidades>0&&o.unidades<1000?o.unidades:1,
    distintos:Array.isArray(o.distintos)?[...new Set(o.distintos.filter(x=>typeof x==='string'&&ID.test(x)))].sort().slice(0,30):[],foto:typeof o.foto==='string'&&ID.test(o.foto)?o.foto:'',criado:Number.isFinite(o.criado)?o.criado:o.alterado,alterado:o.alterado};
}
// Tipos de erro: 'corrupt' (arquivo danificado, pode ser trocado por um restaurado) e 'schema' (feito por um app mais novo, nunca pode ser trocado).
const erro=(kind,msg)=>Object.assign(Error(msg),{kind});
export function parseCollection(o){
  if(!o||o.app!=='meus-perfumes'||!Array.isArray(o.perfumes))throw erro('corrupt','Este arquivo não é um backup do Meus Perfumes.');
  if(o.schema>SCHEMA)throw erro('schema','Este backup é de uma versão mais nova do app. Atualize o app primeiro.');
  const ok=[];let ignored=0;const seen=new Set();
  for(const x of o.perfumes){const c=clean(x);if(c&&!seen.has(c.id)){seen.add(c.id);ok.push(c)}else ignored++}
  if(o.perfumes.length&&!ok.length)throw erro('corrupt','Nenhum perfume válido foi encontrado no backup.');
  return {perfumes:ok,ignored};
}
export const serialize=recs=>JSON.stringify({app:'meus-perfumes',schema:SCHEMA,perfumes:[...recs].sort((a,b)=>a.id<b.id?-1:1).map(clean).filter(Boolean)},null,1);

// ---------- Usos ----------
const funde=(a={},b={})=>{const o={...a};for(const [k,v] of Object.entries(b))if(!(k in o)||Math.abs(v)>Math.abs(o[k])||(Math.abs(v)===Math.abs(o[k])&&v>o[k]))o[k]=v;return usos(o)};
// No diário vale a anotação mais recente de cada dia.
const fundeD=(a={},b={})=>{const o={...a};for(const [k,v] of Object.entries(b))if(!o[k]||v.t>o[k].t||(v.t===o[k].t&&JSON.stringify(v)>JSON.stringify(o[k])))o[k]=v;return diario(o)};
const ajustaD=(quer={},cur={})=>{const o={...cur};for(const [k,v] of Object.entries(diario(quer)))if(!cur[k]||JSON.stringify({...v,t:0})!==JSON.stringify({...cur[k],t:0}))o[k]={...v,t:Math.max(Date.now(),(cur[k]?.t||0)+1)};
  for(const k in cur)if(!quer[k]&&!cur[k].x)o[k]={...cur[k],x:1,t:Math.max(Date.now(),cur[k].t+1)};return diario(o)};
// Deixa os usos exatamente como o desejado, registrando o que foi tirado (para valer também no outro celular).
// Com "base", só tira os dias que estavam nela: o que chegou do outro celular depois fica.
const ajusta=(quer={},cur={},base)=>{const o={...cur},t=k=>Math.max(Date.now(),Math.abs(cur[k]||0)+1);
  for(const [k,v] of Object.entries(quer))if(v>0&&!(cur[k]>0))o[k]=t(k);
  for(const k in cur)if(cur[k]>0&&!(quer[k]>0)&&(!base||base[k]>0))o[k]=-t(k);return usos(o)};
export const diasDeUso=p=>Object.keys(p.usos||{}).filter(k=>p.usos[k]>0).sort();
export const usadosEm=dia=>all().filter(p=>!p.excluido&&p.usos?.[dia]>0).sort((a,b)=>a.usos[dia]-b.usos[dia]);
export function usar(id,sim=true,dia=stamp(),momento){
  const p=get(id);if(!p||(p.usos[dia]>0)===sim)return Promise.resolve();
  const t=Math.max(Date.now(),Math.abs(p.usos[dia]||0)+1);
  return write([{...p,usos:usos({...p.usos,[dia]:sim?t:-t}),...(sim&&momento?{diario:diario({...p.diario,[dia]:{...momento,t:Math.max(t,(p.diario[dia]?.t||0)+1),r:0,x:0}})}:{})}],'local'); // não muda "alterado": não disputa com edições do outro celular
}

// Muda anotações do diário: lista de [perfume, dia] e o que muda (r: resposta, x: esquecido)
export function anotar(lista,muda){
  const m=new Map();for(const [id,dia] of lista){const p=m.get(id)||get(id);if(!p)continue;const e=p.diario[dia]||{t:0};m.set(id,{...p,diario:diario({...p.diario,[dia]:{...e,...muda,t:Math.max(Date.now(),e.t+1)}})})}
  return write([...m.values()],'local');
}

// Situação de um dia, e volta de várias de uma vez (uma só gravação: ou tudo, ou nada).
// Cada item: {id, dia, sim: usado ou não, momento: anotação do diário}
export const estadoDia=(id,dia)=>{const p=get(id);return {id,dia,sim:p?.usos[dia]>0,momento:p?.diario[dia]||{x:1}}};
export function fixar(lista){
  const m=new Map();
  for(const {id,dia,sim,momento} of lista){
    const p=m.get(id)||get(id);if(!p)continue;const u=p.usos[dia]||0,t=Math.max(Date.now(),Math.abs(u)+1);
    m.set(id,{...p,usos:usos({...p.usos,[dia]:sim===u>0?u:sim?t:-t}),diario:momento?diario({...p.diario,[dia]:{...momento,t:Math.max(Date.now(),(p.diario[dia]?.t||0)+1)}}):p.diario});
  }
  return write([...m.values()],'local');
}

// ---------- Gravação ----------
// Sempre maior que a data anterior, mesmo se o relógio do celular estiver atrasado.
const stampFor=id=>Math.max(Date.now(),(items.get(id)?.alterado||0)+1);
async function write(recs,origin){
  recs=[...new Map(recs.map(r=>[r.id,r])).values()];if(!recs.length)return;
  // Atualiza a memória antes de gravar: toques seguidos partem sempre do valor mais novo. Se a gravação falhar, volta atrás.
  const antes=recs.map(r=>items.get(r.id));recs.forEach(r=>items.set(r.id,r));
  try{await tx(['perfumes'],'readwrite',t=>{const s=t.objectStore('perfumes');recs.forEach(r=>s.put(r))})}
  catch(e){recs.forEach((r,i)=>{if(items.get(r.id)===r)antes[i]?items.set(r.id,antes[i]):items.delete(r.id)});throw e}
  notify(origin);
}
// Salva os dados do perfume. Os usos só se somam: o que chegou do outro celular com a tela aberta não se perde. Para desmarcar, use usar().
export async function save(o){
  const id=o.id||uid(),rec=clean({...o,id,usos:funde(items.get(id)?.usos,o.usos),diario:fundeD(items.get(id)?.diario,o.diario),criado:items.get(id)?.criado||o.criado||Date.now(),alterado:stampFor(id)});
  if(!rec)throw Error('Informe o nome do perfume.');
  await write([rec],'local');return rec;
}
export const remove=id=>write([{id,excluido:true,alterado:stampFor(id)}],'local');

// Várias mudanças de uma vez (juntar repetidos, desfazer): ou tudo é salvo, ou nada.
// Em "Desfazer", "base" é o registro que a mudança tinha criado: só os usos que vieram dela saem.
export const mudar=(salvar,tirar=[],base)=>write([...salvar.map(r=>clean({...r,excluido:false,usos:base?ajusta(r.usos,items.get(r.id)?.usos,base.usos):funde(items.get(r.id)?.usos,r.usos),diario:fundeD(items.get(r.id)?.diario,r.diario),alterado:stampFor(r.id)})).filter(Boolean),...tirar.map(id=>({id,excluido:true,alterado:stampFor(id)}))],'local');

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
  ml:a.ml??b.ml,atual:a.atual??b.atual,foto:a.foto||b.foto,familia:a.familia||b.familia,nota:a.nota||b.nota,fixacao:a.fixacao||b.fixacao||0,projecao:a.projecao||b.projecao||0,ocasioes:[...new Set([...(a.ocasioes||[]),...(b.ocasioes||[])])],usos:funde(a.usos,b.usos),diario:fundeD(a.diario,b.diario),notas:temNotas(a)?a.notas:b.notas,obs:a.obs&&b.obs&&a.obs!==b.obs?a.obs+'\n'+b.obs:a.obs||b.obs});

export const newer=(a,b)=>a.alterado!==b.alterado?a.alterado>b.alterado:JSON.stringify(a)>JSON.stringify(b);
// Junta o que veio do GitHub: em cada perfume, vale a alteração mais recente.
const junta=(cur,r)=>{if(!cur)return r;const w=newer(r,cur)?r:cur;return cur.excluido||r.excluido?w:{...w,usos:funde(cur.usos,r.usos),diario:fundeD(cur.diario,r.diario)}};
const mudou=(cur,r)=>JSON.stringify(clean(cur))!==JSON.stringify(clean(r));
export const mergeIn=recs=>write(recs.map(r=>junta(items.get(r.id),r)).filter(r=>!items.get(r.id)||mudou(items.get(r.id),r)),'sync');
// Junta um arquivo: traz o que falta (mesmo o que foi excluído) e mantém a versão mais recente do que já existe.
export const joinFile=recs=>write(recs.filter(r=>!r.excluido).map(r=>get(r.id)?junta(get(r.id),r):{...r,alterado:stampFor(r.id)}).filter(r=>!get(r.id)||mudou(get(r.id),r)),'local');
// Volta a coleção exatamente para o estado do backup.
export function replaceAll(recs){
  const keep=new Set(recs.filter(r=>!r.excluido).map(r=>r.id));
  return write([...recs.filter(r=>!r.excluido).map(r=>clean({...r,usos:ajusta(r.usos,items.get(r.id)?.usos),diario:ajustaD(r.diario,items.get(r.id)?.diario),alterado:stampFor(r.id)})),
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
  for(const k of [...urls.keys()])if(!used.has(k)){URL.revokeObjectURL(urls.get(k));urls.delete(k)}
  if(drop.length)await tx(['fotos'],'readwrite',t=>{drop.forEach(k=>t.objectStore('fotos').delete(k))});
}
export async function protect(){try{return !!(await navigator.storage?.persisted?.()||await navigator.storage?.persist?.())}catch{return false}}
