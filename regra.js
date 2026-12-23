// Regra da sugestão: soma pontos por clima, horário, ocasião, gosto e variedade. Tudo no celular.
import {diasDeUso,fam as familia} from './dados.js';
import {daysBetween} from './util.js';

// Quanto cada família combina com o clima e com o período (de -3 a 3)
const CLIMA={
  Calor:{'Cítrico':3,'Aquático':3,'Aromático':2,'Frutado':1,'Floral':1,'Chipre':0,'Amadeirado':-1,'Âmbar':-2,'Gourmand':-3,'Couro':-3},
  Ameno:{'Aromático':2,'Amadeirado':2,'Floral':2,'Chipre':2,'Cítrico':1,'Aquático':1,'Frutado':1,'Âmbar':1,'Gourmand':0,'Couro':0},
  Frio:{'Âmbar':3,'Gourmand':3,'Couro':3,'Amadeirado':2,'Chipre':1,'Floral':0,'Aromático':0,'Frutado':-1,'Cítrico':-2,'Aquático':-3}};
const HORA={
  dia:{'Cítrico':1,'Aquático':1,'Aromático':1,'Floral':1,'Frutado':1,'Couro':-1,'Gourmand':-1},
  noite:{'Âmbar':2,'Gourmand':2,'Couro':2,'Amadeirado':1,'Chipre':1,'Floral':1,'Cítrico':-1,'Aquático':-1}};
export const CLIMAS=['Calor','Ameno','Frio'],SAIDAS=['Dia a dia','Trabalho','Especial'];
const NO={Calor:'no calor',Ameno:'em clima ameno',Frio:'no frio'},PARA={Calor:'para calor',Ameno:'para clima ameno',Frio:'para frio'};
const mistura=t=>[...t].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);

// ctx: {clima, noite, periodo, saida, hoje}. O que a pessoa marcou vale mais que a regra da família.
export function avalia(p,{clima,noite,periodo,saida,hoje,habito}){
  let pts=0,curto='';const linhas=[],fam=familia(p),tags=p.ocasioes;
  if(clima){
    const marcou=tags.filter(t=>CLIMAS.includes(t)),f=clima.faixa;let x;
    if(marcou.length){const ok=marcou.includes(f);pts+=ok?5:-5;x=ok?`Você marcou ${PARA[f]}`:`Você marcou ${marcou.map(t=>PARA[t]).join(' e ')}`;if(ok)curto=x+'.'}
    else if(fam){const n=CLIMA[f][fam]??0;pts+=n;x=n>=2?`${fam} costuma ir bem ${NO[f]}`:n>=0?`${fam} funciona ${NO[f]}`:`${fam} é mais usado em outro clima`;if(n>=2)curto=`${fam}, vai bem ${NO[f]}.`}
    else x='Preencha a família para acertar mais';
    linhas.push(['clima',`${clima.temp}°, ${clima.texto}`,x]);
  }
  {
    const marcou=tags.includes('Noite'),n=(noite?HORA.noite:HORA.dia)[fam]??0;let x;
    if(noite&&marcou){pts+=4;x='Você marcou para a noite';curto||=x+'.'}
    else if(!noite&&marcou&&!tags.includes('Dia a dia')&&!tags.includes('Trabalho')){pts-=3;x='Você marcou para a noite'}
    else{pts+=n;x=!fam?'Sem família para comparar':n>0?`${fam} combina com este horário`:n<0?`${fam} é mais usado ${noite?'de dia':'à noite'}`:`${fam} serve em qualquer horário`;if(n>=2)curto||=`${fam}, bom para a noite.`}
    linhas.push(['hora',periodo,x]);
  }
  const hab=habito?.(p);if(hab){
    // O hábito nunca vence o que a pessoa marcou para este clima ou para a noite
    const m=clima&&tags.some(t=>CLIMAS.includes(t))?tags.includes(clima.faixa)?1:-1:tags.includes('Noite')?noite?1:tags.includes('Dia a dia')||tags.includes('Trabalho')?0:-1:0;pts+=m>0?Math.max(-1,hab.pts):m<0?Math.min(1,hab.pts):hab.pts;if(hab.linha)linhas.unshift(['habito','Seu hábito',hab.linha]);if(hab.curto&&!curto.startsWith('Você marcou'))curto=hab.curto}
  const saidas=tags.filter(t=>SAIDAS.includes(t));
  if(saida&&saidas.length){const ok=saidas.includes(saida);pts+=ok?4:-3;if(ok)linhas.push(['saida',saida,'Você marcou para esta ocasião'])}
  const d=diasDeUso(p).at(-1),n=d?Math.max(0,daysBetween(d,hoje)):null;
  pts+=n===null?1:n<=1?-3:n===2?-1.5:Math.min(n,30)/10;
  linhas.push(['parado',n===null?'Ainda sem uso anotado':n===0?'Já usado hoje':n===1?'Usado ontem':`Parado há ${n} dias`,n===null||n>2?'Ajuda a variar a coleção':'Usado há pouco tempo']);
  if(p.nota){pts+=p.nota-3;linhas.push(['nota',`Sua nota: ${p.nota} ${p.nota===1?'estrela':'estrelas'}`,p.nota>=4?'Os que você gosta mais têm preferência':'Sua nota também pesa na escolha'])}
  curto||=p.nota>=4?'Um dos seus favoritos.':n===null?'Você ainda não anotou nenhum uso.':n>2?`Você não usa há ${n} dias.`:'Para variar.';
  return {p,pts,curto,linhas,desempate:mistura(hoje+p.id)};
}
export const ordena=(perfumes,ctx)=>perfumes.map(p=>avalia(p,ctx)).sort((a,b)=>b.pts-a.pts||a.desempate-b.desempate);
// "Não combina com este clima": tira o clima atual do "Quando usar"
export function semClima(tags,faixa){
  const atuais=tags.filter(t=>CLIMAS.includes(t)),fica=(atuais.length?atuais:CLIMAS).filter(t=>t!==faixa);
  return [...tags.filter(t=>!CLIMAS.includes(t)),...(fica.length?fica:CLIMAS.filter(t=>t!==faixa))];
}
