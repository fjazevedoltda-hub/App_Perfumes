// Aprende com os usos: em que clima, horário e ocasião cada perfume foi usado, e se combinou. Tudo no celular.
import * as D from './dados.js';
import {em,parte} from './clima.js';
import {daysBetween,stamp} from './util.js';

export const META=20; // usos para o hábito ter o peso total
export let ligado=true;
export async function abrir(){ligado=(await D.getConf('aprender'))!==false}
export async function liga(v){ligado=v;await D.setConf('aprender',v)}

// O momento que é anotado junto com o uso. Desligado, nada é anotado.
export const contexto=(t=Date.now(),saida='')=>ligado?{c:em(t)?.faixa||'',n:parte(new Date(t).getHours()),s:saida}:undefined;
const NOC={Calor:'no calor',Ameno:'em clima ameno',Frio:'no frio'},NON={manha:'de manhã',tarde:'à tarde',noite:'à noite'},NOS={Trabalho:'para trabalhar','Dia a dia':'no dia a dia',Especial:'em ocasião especial'};
export const descreve=e=>[NON[e.n],NOC[e.c],NOS[e.s]].filter(Boolean).join(', ');

// Usos com momento anotado e não esquecidos
export const entradas=()=>D.list('colecao').flatMap(p=>D.diasDeUso(p).filter(d=>p.diario[d]&&!p.diario[d].x).map(dia=>({p,dia,fam:D.fam(p),...p.diario[dia]})));

// De 0 a 1: quanto o momento de um uso se parece com o de agora. O que falta em um dos lados não conta.
function parecido(e,c){
  let soma=0,de=0;const v=(a,b,peso,quase=0)=>{if(!a||!b)return;de+=peso;soma+=a===b?peso:quase*peso};
  v(e.c,c.c,.4);v(e.n,c.n,.3,e.n!=='noite'&&c.n!=='noite'?.6:0);v(e.s,c.s,.3);
  return de?(soma/de)**2*Math.min(1,de/.6):.2;
}
const vezes=n=>n===1?'1 vez':n+' vezes';
const VALOR={'1':1.5,'0':.6,'-1':-1.5}; // usar sem responder vale menos que "Combinou"
const recente=dia=>.5**(Math.max(0,daysBetween(dia,stamp()))/180); // o peso cai pela metade a cada 180 dias
// Prepara o cálculo para o momento c={c,n,s}: devolve a função que dá os pontos do hábito de cada perfume.
export function habitos(c){
  if(!ligado)return ()=>null;
  const l=entradas().map(e=>({...e,v:VALOR[e.r]*parecido(e,c)*recente(e.dia)})),peso=Math.min(1,l.length/META);
  return p=>{
    let P=0,F=0;const f=D.fam(p);for(const e of l)if(e.p.id===p.id)P+=e.v;else if(f&&e.fam===f)F+=e.v;
    P+=D.diasDeUso(p).filter(d=>!p.diario[d]).length*.05; // usos antigos, só com o dia
    const pts=peso*(3.9*Math.tanh(P/3)+Math.tanh(F/4));let linha='',curto='';
    const meus=l.filter(e=>e.p.id===p.id);
    for(const ks of [['s','n'],['s'],['n'],['c']]){
      if(ks.some(k=>!c[k]))continue;const m=meus.filter(e=>ks.every(k=>e[k]===c[k]));if(m.length<2)continue;
      const onde=ks.map(k=>({s:NOS,n:NON,c:NOC})[k][c[k]]).join(' '),sim=m.filter(e=>e.r===1).length,nao=m.filter(e=>e.r===-1).length;
      linha=`Usado ${vezes(m.length)} ${onde}.`+(sim?` Combinou em ${sim}.`:'')+(nao?` Nem tanto em ${nao}.`:'');
      if(nao<=sim&&pts>.4)curto=`Você costuma usar ${onde}.`;break;
    }
    return {pts,linha,curto};
  };
}

// O que dá para dizer em frases. "base" são os usos por trás de cada uma: esquecer a frase é esquecer esses usos.
const PLURAL={'Âmbar':'âmbar','Floral':'florais','Couro':'couro','Chipre':'chipre'},plural=f=>PLURAL[f]||f.toLowerCase()+'s';
const maior=(l,k)=>{const g=new Map();for(const e of l){const x=k(e);if(x)g.set(x,[...(g.get(x)||[]),e])}return [...g].sort((a,b)=>b[1].length-a[1].length||(a[0]<b[0]?-1:1))};
const cap=s=>s[0].toUpperCase()+s.slice(1),usos=n=>n===1?'1 uso':n+' usos';
export function aprendi(){
  const l=entradas(),bons=l.filter(e=>e.r>=0),out=[];
  for(const c of ['Calor','Ameno','Frio']){
    const b=bons.filter(e=>e.c===c&&e.fam);if(b.length<3)continue;
    const g=maior(b,e=>e.fam);let u=g.slice(0,1);if(u[0][1].length/b.length<.5&&g[1]?.[1].length>1)u=g.slice(0,2);
    const base=u.flatMap(x=>x[1]);if(base.length<2||base.length/b.length<.5)continue;
    out.push({icone:'clima',titulo:`${cap(NOC[c])}, ${u.map(x=>plural(x[0])).join(' e ')}`,texto:`${base.length} de ${usos(b.length)}`,base});
  }
  const campeao=(filtro,onde,icone)=>{const g=maior(bons.filter(filtro),e=>e.p.id);if(!g.length||g[0][1].length<3||g[1]?.[1].length===g[0][1].length)return;
    const base=g[0][1],sim=base.filter(e=>e.r===1).length;out.push({icone,titulo:`${cap(onde)}, ${base[0].p.nome}`,texto:usos(base.length)+(sim?`, combinou em ${sim}`:''),base})};
  campeao(e=>e.n==='noite',NON.noite,'noite');for(const s of ['Trabalho','Especial'])campeao(e=>e.s===s,NOS[s],'saida');
  for(const c of ['Calor','Ameno','Frio'])for(const [,m] of maior(l.filter(e=>e.c===c),e=>e.p.id)){const base=m.filter(e=>e.r===-1);
    if(base.length>1&&base.length*2>=m.length)out.push({icone:'nao',titulo:`${cap(NOC[c])}, ${base[0].p.nome} não combina`,texto:`Nem tanto em ${base.length} de ${usos(m.length)}`,base})}
  return out;
}
export const esquecer=base=>D.anotar(base.map(e=>[e.p.id,e.dia]),{x:1});
export const lembrar=base=>D.anotar(base.map(e=>[e.p.id,e.dia]),{x:0});
