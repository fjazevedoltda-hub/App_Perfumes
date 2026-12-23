// Backup em arquivo: um único .json com os perfumes e as fotos
import {toB64,fromB64,stamp,IS_IOS} from './util.js';
import * as D from './dados.js';

// Montado antes do toque em Salvar: o iPhone só abre o menu Compartilhar logo após o toque.
export async function build(){
  const recs=D.all().filter(p=>!p.excluido),have=await D.photoIds();
  const parts=[JSON.stringify({app:'meus-perfumes',schema:D.SCHEMA,salvo:new Date().toISOString(),perfumes:recs}).slice(0,-1),',"fotos":{'];let n=0;
  for(const id of new Set(recs.map(p=>p.foto).filter(Boolean)))if(have.has(id)){parts.push(`${n++?',':''}"${id}":"${toB64(await D.getPhoto(id))}"`)}
  parts.push('}}');
  return {file:new File(parts,`backup-perfumes-${stamp()}.json`,{type:'application/json'}),perfumes:recs.length,fotos:n};
}
export async function deliver(file){
  const share=IS_IOS&&[file,new File([file],file.name,{type:'text/plain'})].find(f=>navigator.canShare?.({files:[f]}));
  if(share){
    try{await navigator.share({files:[share]});return 'Backup salvo.'}
    catch(e){if(e?.name==='AbortError')return ''}
  }
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);return 'Backup salvo em Downloads.';
}
export async function read(file){
  let o;try{o=JSON.parse(await file.text())}catch{throw Error('Não consegui ler este arquivo. Escolha um backup do Meus Perfumes (.json).')}
  const r=D.parseCollection(o),fotos=o.fotos&&typeof o.fotos==='object'?o.fotos:{};
  return {...r,photos:async()=>{const have=await D.photoIds();
    for(const p of r.perfumes)if(p.foto&&!have.has(p.foto)&&typeof fotos[p.foto]==='string'){try{await D.putPhoto(fromB64(fotos[p.foto]),p.foto)}catch{/* foto danificada: o perfume entra sem ela */}}}};
}
