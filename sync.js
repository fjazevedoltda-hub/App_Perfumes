// Backup e sincronização pelo repositório particular do GitHub
import {toB64,fromB64,plural,isJpeg} from './util.js';
import * as D from './dados.js';

const API='https://api.github.com',FILE='colecao.json',PHOTO=/^fotos\/([A-Za-z0-9-]{8,64})\.jpg$/,BATCH=15;
export const state={conf:null,auto:true,busy:false,dirty:false,last:0,error:'',kind:'',status:0,expires:'',ruins:0}; // ruins: fotos danificadas no GitHub
const ruins=new Set(),procuradas=new Set(); // fotos danificadas (pelo sha) e fotos que faltam e já foram procuradas
let head='',overwrite=false,seq=0,timer=0,running=null;
const listeners=[];export const onState=f=>listeners.push(f);
const tell=()=>listeners.forEach(f=>f());

class ApiError extends Error{constructor(kind,msg,status){super(msg);this.kind=kind;this.status=status}}
async function api(conf,path,{method='GET',body,ok404=false}={}){
  let r;const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),60000);
  try{
    r=await fetch(API+'/repos/'+conf.repo+path,{method,cache:'no-store',signal:ctl.signal,
      headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+conf.token,'X-GitHub-Api-Version':'2022-11-28',...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined});
    const exp=r.headers.get('github-authentication-token-expiration');if(exp)state.expires=exp.slice(0,10);
    if(r.ok)return r.status===204?null:await r.json();
  }catch(e){throw new ApiError('offline','Sem internet agora. O envio será feito depois.',0)}finally{clearTimeout(t)}
  const j=await r.json().catch(()=>({})),m=String(j.message||'');
  if(ok404&&(r.status===404||r.status===409))return null;
  if(r.status===401)throw new ApiError('key','A chave do GitHub não é válida ou venceu. Crie outra e cole em Conexões.',401);
  if(r.status===429||(r.status===403&&(/rate limit/i.test(m)||r.headers.get('retry-after'))))throw new ApiError('limit','O GitHub pediu para esperar. O app tenta de novo em alguns minutos.',r.status);
  if(r.status===403)throw new ApiError('key','A chave não tem permissão para gravar. Em Permissions, escolha Contents: Read and write.',403);
  if(r.status===404)throw new ApiError('key','Repositório não encontrado. Confira o nome e se a chave foi criada para ele.',404);
  throw new ApiError('other','O GitHub respondeu com um erro ('+r.status+'). O app tenta de novo depois.',r.status);
}
const readBlob=async(conf,sha)=>fromB64((await api(conf,'/git/blobs/'+sha)).content);

export async function load(){
  state.conf=await D.getConf('github')||null;state.auto=(await D.getConf('auto'))!==false;
  state.dirty=!!await D.getConf('pendente');state.last=await D.getConf('ultima')||0;head=await D.getConf('head')||'';
  D.onChange(origin=>{if(origin!=='local')return;seq++;state.dirty=true;D.setConf('pendente',true).catch(()=>{});tell();
    if(state.conf&&state.auto){clearTimeout(timer);timer=setTimeout(()=>sync().catch(()=>{}),2000)}});
}

// Confere o repositório e a chave (leitura e gravação) antes de salvar.
export async function connect(repo,token){
  repo=repo.trim().replace(/^https?:\/\/github\.com\//i,'').replace(/(\.git)?\/*$/,'');token=token.trim();
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||repo.split('/').some(x=>/^\.+$/.test(x)))throw Error('Escreva o repositório como conta/nome, por exemplo fjazevedoltda-hub/perfumes-backup.');
  if(!token)throw Error('Cole a chave do GitHub.');
  if(!/^[\x21-\x7e]+$/.test(token))throw Error('A chave tem espaços ou caracteres estranhos. Copie e cole de novo.');
  state.expires='';const conf={repo,token},info=await api(conf,'');
  if(!info.private)throw Object.assign(Error('Este repositório é público. Use um repositório particular (Private) para guardar sua coleção.'),{kind:'publico'});
  conf.branch=info.default_branch||'main';
  if(!await api(conf,'/git/ref/heads/'+conf.branch,{ok404:true}))await create(conf);
  await api(conf,'/git/blobs',{method:'POST',body:{content:'teste',encoding:'utf-8'}});
  if(running)await running.catch(()=>{});
  head='';await D.setConf('head','');await D.setConf('github',conf);state.conf=conf;state.error='';state.kind='';state.status=0;state.dirty=true;tell();
}
const create=conf=>api(conf,'/contents/README.md',{method:'PUT',body:{message:'Início do backup',branch:conf.branch,
  content:toB64(new TextEncoder().encode('# Backup do app Meus Perfumes\n\nEste repositório é gravado pelo app. Não altere os arquivos à mão.\n'))}});
export async function disconnect(){clearTimeout(timer);if(running)await running.catch(()=>{});await D.setConf('github',undefined);await D.setConf('head','');head='';state.conf=null;state.error='';state.kind='';state.status=0;state.expires='';state.ruins=0;overwrite=false;tell()}
export async function setAuto(v){state.auto=v;await D.setConf('auto',v);tell();if(v)sync().catch(()=>{})}

export function sync(){
  if(!state.conf)return Promise.resolve();
  if(running)return running;
  clearTimeout(timer);state.busy=true;tell();
  running=(async()=>{
    try{
      let again=true,tries=0;
      while(again){
        const s=seq;
        try{again=await round(state.conf)}
        catch(e){if((e.status===422||e.status===409)&&++tries<5){await new Promise(r=>setTimeout(r,300*tries+Math.random()*400));continue}throw e}
        if(seq!==s)again=true;
      }
      state.dirty=false;state.error='';state.kind='';state.status=0;state.last=Date.now();
      await D.setConf('pendente',false);await D.setConf('ultima',state.last);
    }catch(e){state.error=e.message||'Não foi possível sincronizar.';state.kind=e.kind||'other';state.status=e.status||0;throw e}
    finally{state.busy=false;running=null;tell()}
  })();
  return running;
}

// Depois de restaurar uma data, permite trocar um arquivo danificado no GitHub pelo restaurado.
// Só vale para erro 'corrupt'. Backup feito por um app mais novo ('schema') nunca é trocado.
export const allowOverwrite=()=>{overwrite=true};
async function readTree(conf,commit){
  const c=await api(conf,'/git/commits/'+commit),t=await api(conf,'/git/trees/'+c.tree.sha+'?recursive=1');
  if(t.truncated)throw new ApiError('other','O repositório de backup tem arquivos demais.');
  const fotos=new Map();let col='';
  for(const f of t.tree){if(f.type!=='blob')continue;if(f.path===FILE)col=f.sha;const m=f.path.match(PHOTO);if(m)fotos.set(m[1],f.sha)}
  return {tree:c.tree.sha,col,fotos};
}
async function readCollection(conf,sha){
  const text=new TextDecoder().decode(await readBlob(conf,sha));let obj;
  try{obj=JSON.parse(text)}catch{throw new ApiError('corrupt','O arquivo de backup no GitHub está danificado. Restaure uma data anterior.')}
  const r=D.parseCollection(obj);
  // Se algo não foi entendido, não regrava por cima: evita perder dados.
  if(r.ignored)throw new ApiError('corrupt','O backup no GitHub tem '+plural(r.ignored,'item inválido','itens inválidos')+'. Restaure uma data anterior.');
  return {text,perfumes:r.perfumes};
}

// Uma rodada: lê, junta, envia. Devolve true se ainda faltar enviar fotos.
async function round(conf){
  let ref=await api(conf,'/git/ref/heads/'+conf.branch,{ok404:true});
  if(!ref){await create(conf);ref=await api(conf,'/git/ref/heads/'+conf.branch)}
  const sha=ref.object.sha;
  if(sha===head&&!state.dirty){ // nada mudou: só continua se faltar neste celular uma foto ainda não procurada
    const tem=await D.photoIds(),faltam=D.all().filter(p=>p.foto&&!tem.has(p.foto)&&!procuradas.has(p.foto));
    if(!faltam.length)return false;faltam.forEach(p=>procuradas.add(p.foto));
  }
  const remote=await readTree(conf,sha);let col={text:'',perfumes:[]};
  if(remote.col)try{col=await readCollection(conf,remote.col)}catch(e){if(!overwrite||e.kind!=='corrupt')throw e}
  await D.mergeIn(col.perfumes);
  const recs=D.all(),text=D.serialize(recs),used=new Set(recs.filter(p=>!p.excluido&&p.foto).map(p=>p.foto)),have=await D.photoIds();
  const up=[...used].filter(id=>!remote.fotos.has(id)&&have.has(id)),drop=[...remote.fotos.keys()].filter(id=>!used.has(id));
  let newHead=sha;
  if(text!==col.text||up.length||drop.length){
    const tree=[{path:FILE,mode:'100644',type:'blob',content:text}];
    for(const id of up.slice(0,BATCH)){
      const buf=await D.getPhoto(id);if(!buf)continue;
      const b=await api(conf,'/git/blobs',{method:'POST',body:{content:toB64(buf),encoding:'base64'}});
      tree.push({path:`fotos/${id}.jpg`,mode:'100644',type:'blob',sha:b.sha});
    }
    // Fotos sem uso saem da versão atual, mas continuam no histórico do GitHub.
    drop.forEach(id=>tree.push({path:`fotos/${id}.jpg`,mode:'100644',type:'blob',sha:null}));
    const t=await api(conf,'/git/trees',{method:'POST',body:{base_tree:remote.tree,tree}});
    const n=recs.filter(p=>!p.excluido).length;
    const c=await api(conf,'/git/commits',{method:'POST',body:{message:plural(n,'perfume','perfumes'),tree:t.sha,parents:[sha]}});
    await api(conf,'/git/refs/heads/'+conf.branch,{method:'PATCH',body:{sha:c.sha,force:false}});
    newHead=c.sha;
  }
  overwrite=false;let got=0;
  // Foto danificada no GitHub é pulada. Falta de internet interrompe, para tentar de novo depois.
  for(const id of used)if(!have.has(id)&&remote.fotos.has(id)&&!ruins.has(remote.fotos.get(id))){
    const buf=await readBlob(conf,remote.fotos.get(id));if(!isJpeg(buf)){ruins.add(remote.fotos.get(id));continue}
    await D.putPhoto(buf,id);if(++got%4===0)tell();
  }
  state.ruins=[...used].filter(id=>!have.has(id)&&ruins.has(remote.fotos.get(id))).length;
  if(got)tell();
  if(up.length>BATCH)return true;
  head=newHead;await D.setConf('head',head);return false;
}

// ---------- Backups anteriores ----------
export async function history(){
  const l=await api(state.conf,`/commits?path=${FILE}&per_page=30`);
  return l.map(c=>({sha:c.sha,date:c.commit.committer.date,label:/^\d+ perfumes?$/.test(c.commit.message)?c.commit.message:'Backup'}));
}
export async function openVersion(sha){
  const conf=state.conf,t=await readTree(conf,sha);if(!t.col)throw Error('Este backup está vazio.');
  const {perfumes}=await readCollection(conf,t.col);
  return {perfumes,photos:async()=>{const have=await D.photoIds();
    for(const p of perfumes)if(p.foto&&!have.has(p.foto)&&t.fotos.has(p.foto))await D.putPhoto(await readBlob(conf,t.fotos.get(p.foto)),p.foto)}};
}
