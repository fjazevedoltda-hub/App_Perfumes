// As telas do app. Cada função devolve {node, refresh}: refresh atualiza sem perder o que está sendo digitado.
import {el,norm,parseMoney,money,moneyInput,plural,splitNotes,when,shrinkPhoto,photoForAI,stamp} from './util.js';
import * as D from './dados.js';
import * as S from './sync.js';
import * as IA from './ia.js';
import * as F from './arquivo.js';
import {AJUDA} from './ajuda.js';
import {contexto} from './aprender.js';
import {go,back,leaveTo,toast,fail,ask,confirmBox,frame,arrow,fechaFora} from './ui.js';

const byName=(a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{sensitivity:'base'});
const sub=p=>[p.marca,p.ml?p.ml.toLocaleString('pt-BR')+' ml':'',p.unidades>1?p.unidades+' unidades':''].filter(Boolean).join(', ');
const sum=l=>Math.round(l.reduce((s,p)=>s+(p.preco||0),0)*100)/100;
const field=(label,input,extra)=>el('label',{class:'campo'},label,input,extra);
const run=f=>async e=>{const b=e?.currentTarget;if(b?.disabled)return;if(b)b.disabled=true;try{await f(e)}catch(x){fail(x)}finally{if(b)b.disabled=false}};

const CAM='M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',GAL='M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',PEN='M4 20l1-4L16 5l3 3L8 19z',CERTO='M5 12l5 5 9-10',GRADE='M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',LISTA='M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01';
const btn=(cls,d,text,onclick,props={})=>el('button',{type:'button',class:'btn '+cls,onclick,...props},d&&arrow(d,20),el('span',{text}));

const revisao=()=>el('p',{class:'revisao'},'Meus Perfumes ',el('b',{text:'revisão '+self.APP_VERSION}));

// ---------- Fotos ou lista (o app lembra a escolha) ----------
const pref=(k,v)=>{try{if(v===undefined)return localStorage.getItem('meus-perfumes-'+k)||'';localStorage.setItem('meus-perfumes-'+k,v)}catch{return ''}};
const ORDENS={
  prioridade:['Prioridade',(a,b)=>D.PRIORIDADES.indexOf(a.prioridade)-D.PRIORIDADES.indexOf(b.prioridade)||byName(a,b)],nome:['Nome',byName],
  marca:['Marca',(a,b)=>a.marca.localeCompare(b.marca,'pt-BR',{sensitivity:'base'})||byName(a,b)],valor:['Maior valor',(a,b)=>(b.preco??-1)-(a.preco??-1)||byName(a,b)],recentes:['Mais recentes',(a,b)=>b.criado-a.criado]};
function modos(l,titulo,refresh){
  const pad=l==='desejos'?'prioridade':'nome',m={lista:pref('ver-'+l)==='lista'},ops=Object.keys(ORDENS).filter(k=>l==='desejos'||k!=='prioridade');
  let ord=pref('ordem-'+l);if(!ops.includes(ord))ord=pad;
  const f=el('button',{type:'button','aria-label':'Ver em fotos',onclick:()=>troca(false)},arrow(GRADE)),t=el('button',{type:'button','aria-label':'Ver em lista',onclick:()=>troca(true)},arrow(LISTA));
  const s=el('select',{onchange:()=>{ord=s.value;pref('ordem-'+l,ord);refresh()}},ops.map(k=>el('option',{value:k,text:ORDENS[k][0]})));s.value=ord;
  m.ordem=el('label',{class:'ordem'},'Ordenar por',s);
  const pinta=()=>{f.setAttribute('aria-pressed',String(!m.lista));t.setAttribute('aria-pressed',String(m.lista))};
  const troca=v=>{m.lista=v;pref('ver-'+l,v?'lista':'fotos');pinta();refresh()};pinta();
  m.topo=el('div',{class:'linha'},el('h1',{class:'medio',text:titulo}),el('div',{class:'modo',role:'group','aria-label':'Modo de ver'},f,t));
  m.ordena=a=>a.sort(ORDENS[m.lista?ord:pad][1]);
  return m;
}
const linha=(p,extra,acao)=>el('div',{class:'reg'},el('a',{href:'#ficha/'+p.id},frame(p,38),el('span',{class:'nome'},el('strong',{text:p.nome}),el('span',{class:'suave',text:[sub(p),extra].filter(Boolean).join(', ')})),el('b',{text:p.preco===null?'':money(p.preco)})),acao);

// ---------- Repetidos ----------
// Devolve 'juntar', 'separar', 'engano' ou '' (fechou sem escolher).
function pergunta({a,b,urlB='',onde,conferindo=false}){
  const n=a.unidades+(b.unidades||1),des=onde==='desejos',mesmo=a.ml!==null&&a.ml===b.ml;
  const lado=(t,p,u)=>el('div',{class:'lado'},el('small',{text:t}),frame(p,92,'',u),el('strong',{text:p.nome}),el('span',{class:'suave',text:sub(p)}),el('b',{text:p.preco===null?'Sem valor':money(p.preco)}));
  const dia=p=>'Cadastrado '+when(p.criado).split(',')[0];
  return ask({cls:'folha',title:des?'Quer mais de um?':'Você tem mais de um?',
    body:[(conferindo?'Há dois cadastros deste perfume':des?'Este perfume já está nos seus desejos':'Este perfume já está na sua coleção')+(mesmo?', com o mesmo volume.':'. Confira o volume.'),
      el('div',{class:'par'},lado(conferindo?dia(a):des?'Já nos desejos':'Já na coleção',a),lado(conferindo?dia(b):'Adicionando agora',b,urlB))],
    buttons:[{label:`Sim, ${des?'quero':'tenho'} ${n} unidades`,value:'juntar'},{label:conferindo?'Não, manter só um':'Não, foi engano',value:'engano',kind:'neutro'},{label:'São diferentes, '+(conferindo?'manter os dois':'salvar separado'),value:'separar',kind:'texto'}]});
}
async function conferir(l){
  const r=D.repetidos(l)[0];if(!r)return;const q=await pergunta({a:r[0],b:r[1],onde:l,conferindo:true});if(!q)return;
  // Relê os dois: podem ter mudado no outro celular enquanto a janela estava aberta.
  const [a,b]=r.map(p=>structuredClone(D.get(p.id)));if(!a||!b)return toast('Este perfume mudou no outro celular. Confira de novo.');
  const j=D.juntar(a,b);
  if(q==='juntar')await D.mudar([j],[b.id]);
  else if(q==='engano')await D.mudar([{...j,unidades:a.unidades,preco:a.preco??b.preco,obs:a.obs||b.obs}],[b.id]);
  else await D.mudar([{...a,distintos:[...a.distintos,b.id]},{...b,distintos:[...b.distintos,a.id]}]);
  toast(q==='juntar'?`${a.nome}: ${j.unidades} unidades em um só cadastro.`:q==='engano'?'Ficou só um cadastro.':'Os dois cadastros continuam separados.','Desfazer',()=>D.mudar([a,b],[],q==='separar'?undefined:j));
}
const avisoRepetidos=l=>{const n=D.repetidos(l).length;return n?el('button',{type:'button',class:'aviso',onclick:run(()=>conferir(l))},el('span',{text:n===1?'1 perfume parece repetido':n+' perfumes parecem repetidos'}),el('u',{text:'Conferir'})):null};

// ---------- 1. Coleção ----------
const filtro={texto:'',familia:''};
export function colecao(){
  const total=el('div',{class:'total'}),chips=el('div',{class:'chips',role:'group','aria-label':'Família'}),aviso=el('div',{style:'display:contents'}),corpo=el('div',{style:'display:contents'});
  const m=modos('colecao','Minha coleção',()=>cards());
  const busca=el('input',{type:'search','aria-label':'Buscar perfume',placeholder:'Buscar por nome, marca ou nota',enterkeyhint:'search',autocomplete:'off',value:filtro.texto,oninput:()=>{filtro.texto=busca.value;cards()}});
  const caixa=el('label',{class:'busca'},el('svg',{class:'traco',viewBox:'0 0 24 24',width:20,height:20,'aria-hidden':'true'},el('circle',{cx:11,cy:11,r:7}),el('path',{d:'M16.5 16.5 21 21'})),busca);
  function cards(){
    const all=D.list('colecao'),words=norm(filtro.texto).split(/\s+/).filter(Boolean);
    const show=m.ordena(all.filter(p=>(!filtro.familia||D.fam(p)===filtro.familia)&&words.every(w=>norm([p.nome,p.marca,D.fam(p),...p.notas.topo,...p.notas.coracao,...p.notas.fundo].join(' ')).includes(w))));
    const lapis=(p,cls)=>el('a',{class:cls,href:'#editar/'+p.id,'aria-label':'Editar '+p.nome},arrow(PEN,20));
    if(!all.length)corpo.replaceChildren(el('div',{class:'vazio'},frame({familia:'Âmbar',id:'b'},96),el('h2',{text:'Sua coleção começa aqui'}),el('p',{text:'Tire a foto de um frasco e o app preenche os dados.'}),el('a',{class:'btn',href:'#novo',text:'Adicionar perfume'}),
      ...(S.state.conf?[]:[el('a',{class:'link',href:'#guiado',style:'display:flex;align-items:center',text:'Já uso em outro celular'})])));
    else if(!show.length)corpo.replaceChildren(el('div',{class:'vazio'},el('p',{text:'Nenhum perfume encontrado com esta busca.'}),el('button',{class:'link',type:'button',text:'Limpar busca',onclick:()=>{filtro.texto=filtro.familia=busca.value='';refresh()}})));
    else if(m.lista)corpo.replaceChildren(m.ordem,el('div',{class:'tabela'},show.map(p=>linha(p,'',lapis(p,'lapis')))));
    else corpo.replaceChildren(el('div',{class:'grade'},show.map(p=>el('div',{class:'celula'},el('a',{class:'cartao',href:'#ficha/'+p.id},frame(p,124),el('div',{},el('strong',{text:p.nome}),el('span',{class:'suave',text:sub(p)}),p.preco!==null&&el('b',{text:money(p.preco)}))),lapis(p,'redondo')))));
  }
  function refresh(){
    const all=D.list('colecao'),fams=Object.keys(D.FAMILIAS).filter(f=>all.some(p=>D.fam(p)===f)),sem=all.filter(p=>p.preco===null).length,un=all.reduce((s,p)=>s+p.unidades,0);
    if(!fams.includes(filtro.familia))filtro.familia='';
    total.hidden=caixa.hidden=m.topo.lastChild.hidden=!all.length;chips.hidden=!fams.length;
    total.replaceChildren(el('div',{},el('small',{text:sem?`Total pago (${sem} sem valor)`:'Total pago'}),el('span',{class:'num',text:money(sum(all))})),el('b',{},plural(all.length,'perfume','perfumes'),un>all.length&&el('br'),un>all.length&&un+' unidades'));
    chips.replaceChildren(...['',...fams].map(f=>el('button',{type:'button','aria-pressed':String(f===filtro.familia),text:f||'Todos',onclick:()=>{filtro.familia=f;const x=chips.scrollLeft;refresh();chips.scrollLeft=x}})));
    aviso.replaceChildren(...[avisoRepetidos('colecao')].filter(Boolean));cards();
  }
  refresh();return {node:[revisao(),m.topo,total,caixa,chips,aviso,corpo],refresh};
}

// ---------- 2. Ficha ----------
const NIVEIS=[['topo','Topo','O primeiro cheiro, logo ao aplicar','#F0C062','M63 0 84 84H42z'],['coracao','Coração','Aparece quando o topo evapora','#5FA3AE','M41 0h44l21 84H20z'],['fundo','Fundo','O que fica na pele por mais tempo','#7A4A1E','M19 0h88l19 84H0z']];
const dataCurta=d=>d.slice(8)+'/'+d.slice(5,7)+(d.slice(0,4)!==stamp().slice(0,4)?'/'+d.slice(2,4):'');
export function ficha(id){
  if(!D.get(id))return null;
  let aberto='';const box=el('div',{style:'display:contents'});
  function refresh(){
    const p=D.get(id);if(!p){go('colecao',{replace:true});return}
    const edit=()=>go('editar/'+id),tem=NIVEIS.some(n=>p.notas[n[0]].length);
    const valor=(t,v,vago)=>v!==null?el('div',{class:'valor'},el('small',{text:t}),el('span',{class:'num',text:v})):el('button',{type:'button',class:'valor',onclick:edit},el('small',{text:t}),el('span',{class:'num vago',text:vago}));
    const capa=frame(p,172,'capa'),col=p.lista==='colecao',dias=D.diasDeUso(p),hoje=p.usos[stamp()]>0;
    capa.append(el('div',{class:'barra'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back(p.lista)},arrow('M15 5l-7 7 7 7')),el('button',{type:'button',class:'redondo','aria-label':'Editar',onclick:edit},arrow(PEN,20))));
    const muda=f=>run(async()=>{const c=D.get(id);if(c)await D.save({...c,...f(c)})});
    const dado=(v,t)=>el('div',{},el('span',{class:'num',text:v}),el('small',{text:t}));
    const medida=(k,t,nomes)=>el('div',{class:'medida'},el('b',{text:t}),el('span',{class:'niveis',role:'group','aria-label':t},nomes.map((n,i)=>el('button',{type:'button','aria-label':n,'aria-pressed':String(i<p[k]),onclick:muda(c=>({[k]:c[k]===i+1?0:i+1}))},el('i')))),el('span',{class:'suave',text:p[k]?nomes[p[k]-1]:'Toque para avaliar'}));
    const custo=p.preco!==null&&dias.length?money(Math.round(p.preco/dias.length*100)/100):'Sem dado';
    box.replaceChildren(capa,el('div',{class:'corpof'},
      el('div',{},el('h1',{style:'font-size:28px;line-height:33px',text:p.nome}),el('span',{class:'suave',text:[sub(p),D.fam(p).toLowerCase()].filter(Boolean).join(', ')})),
      col&&el('div',{class:'estrelas',role:'group','aria-label':'Minha nota'},[1,2,3,4,5].map(i=>el('button',{type:'button','aria-label':`Nota ${i} de 5`,'aria-pressed':String(i<=p.nota),onclick:muda(c=>({nota:c.nota===i?0:i}))},
        el('svg',{viewBox:'0 0 24 24',width:26,height:26,'aria-hidden':'true',stroke:'#8A5410','stroke-width':1.6,'stroke-linejoin':'round',fill:i<=p.nota?'#F0C062':'none'},el('path',{d:'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.100 6.300L12 17.400l-5.600 3 1.100-6.300L3 9.700l6.200-.9z'}))))),
      col&&el('div',{class:'dados'},dado(dias.length,dias.length===1?'uso':'usos'),dado(dias.length?dataCurta(dias.at(-1)):'Nunca','último uso'),dado(custo,'por uso')),
      el('section',{class:'caixa junto'},el('h2',{text:'Pirâmide olfativa'}),
        tem?el('div',{class:'piramide'},NIVEIS.map(([k,nome,expl,cor])=>el('button',{type:'button','aria-pressed':String(aberto===k),onclick:()=>{aberto=aberto===k?'':k;refresh()}},el('i',{style:'background:'+cor}),el('b',{text:nome}),el('span',{text:aberto===k?expl:p.notas[k].join(', ')||'Sem notas'}))))
        :el('div',{style:'display:grid;gap:12px;padding-top:8px'},el('p',{class:'suave',text:'As notas deste perfume ainda não foram preenchidas.'}),btn('','','Preencher com IA',run(()=>completa(id))),btn('neutro','','Digitar as notas',edit))),
      col&&el('section',{class:'caixa junto'},el('h2',{text:'Na sua pele'}),medida('fixacao','Fixação',['Até 2 horas','2 a 4 horas','4 a 6 horas','6 a 8 horas','Mais de 8 horas']),medida('projecao','Projeção',['Muito suave','Suave','Moderada','Forte','Muito forte'])),
      col&&el('section',{},el('h2',{text:'Quando usar',style:'margin-bottom:10px'}),el('div',{class:'ocasioes'},D.OCASIOES.map(o=>el('button',{type:'button','aria-pressed':String(p.ocasioes.includes(o)),text:o,onclick:muda(c=>({ocasioes:c.ocasioes.includes(o)?c.ocasioes.filter(x=>x!==o):[...c.ocasioes,o]}))})))),
      col?el('div',{class:'par'},valor(p.unidades>1?'Valor pago (total)':'Valor pago',p.preco===null?null:money(p.preco),'Informar'),valor(p.unidades>1?'Valor atual (cada)':'Valor atual',p.atual===null?null:money(p.atual),'Informar')):
        el('div',{class:'par'},valor('Preço',p.preco===null?null:money(p.preco),'Informar'),valor('Prioridade',p.prioridade[0].toUpperCase()+p.prioridade.slice(1))),
      p.obs&&el('section',{},el('h2',{text:'Observações',style:'margin-bottom:6px'}),el('p',{class:'obs',text:p.obs}))),
      el('div',{class:'fixo'},col?btn(hoje?'neutro':'',CERTO,hoje?'Usado hoje. Desmarcar':'Usei hoje',run(()=>D.usar(id,!hoje,stamp(),contexto()))):btn('',CERTO,'Comprei',run(()=>comprei(p)))));
    [...box.childNodes].forEach(n=>{if(n.nodeType===3)n.remove()});
  }
  refresh();return {node:[box],refresh};
}

// Procura as notas de um perfume já salvo. Nunca troca notas que já existem.
async function completa(id,avisa=true){
  const p=D.get(id);if(!p||!await IA.hasKey()){if(avisa)go('conexoes');return}
  if(avisa)toast('Buscando as notas…');
  try{const r=await IA.identify({nome:p.nome,marca:p.marca}),c=D.get(id);
    if(!c||D.temNotas(c))return;
    if(!r.temNotas){if(avisa)toast('A IA não encontrou as notas. Confira nome e marca ou digite.');return}
    await D.save({...c,familia:c.familia||r.familia,notas:{topo:r.topo,coracao:r.coracao,fundo:r.fundo}});
    toast(`Pirâmide de ${c.nome} preenchida pela IA. Confira as notas.`);
  }catch(e){if(avisa)throw e}
}

// Preenche a família (e as notas que faltarem) dos perfumes da coleção, um de cada vez.
const semFamilia=()=>D.list('colecao').filter(p=>!D.fam(p));
async function preencheFamilias(){
  if(!await IA.hasKey()){go('conexoes');return toast('Cole a chave do Gemini para preencher com a IA.')}
  const todos=semFamilia(),lista=todos.slice(0,10);let feitos=0,erro='';
  for(const [i,p] of lista.entries()){
    toast(`Preenchendo ${i+1} de ${lista.length}: ${p.nome}`);
    try{const r=await IA.identify({nome:p.nome,marca:p.marca}),c=D.get(p.id);
      if(!c||c.familia||!r.familia)continue;
      await D.save({...c,familia:r.familia,notas:D.temNotas(c)?c.notas:{topo:r.topo,coracao:r.coracao,fundo:r.fundo}});feitos++;
    }catch(e){erro=e.message;break} // sem internet, sem cota ou chave inválida: os próximos falhariam também
  }
  const resto=semFamilia().length;
  toast((feitos?`Família preenchida em ${plural(feitos,'perfume','perfumes')}.`:erro?'':'A IA não encontrou a família. Preencha em Editar.')+(erro?' '+erro:feitos&&resto?` ${resto===1?'Falta 1':'Faltam '+resto}. Toque de novo para continuar.`:''));
}

// ---------- 3. Adicionar e editar ----------
let draft=null; // rascunho em memória: o botão Voltar por engano não perde o que foi digitado
const VAZIO={lista:'colecao',nome:'',marca:'',ml:null,preco:null,atual:null,familia:'',nota:0,prioridade:'média',notas:{topo:[],coracao:[],fundo:[]},obs:'',foto:'',unidades:1,distintos:[],fixacao:0,projecao:0,ocasioes:[],usos:{},diario:{}};
const VOLUMES=['30','50','75','100'];
export const leavingForm=to=>{const d=draft;if(!d||!d.sujo||d.volta||d.rota===to)return;toast('Perfume não salvo.','Continuar',()=>{d.volta=true;draft=d;go(d.rota)})};
const esperaIA=()=>!!draft?.volta&&draft.etapa==='semchave'&&history.state?.from===draft.rota;
export function form(rota,id,lista){
  const p=id?D.get(id):{...VAZIO,lista:lista||'colecao'};if(!p)return null;
  if(!(draft&&draft.rota===rota&&draft.volta))draft={rota,sujo:false,etapa:id?'dados':'foto',url:'',buf:undefined,dica:'',alerta:false,status:'',faltaMl:false,auto:{},v:{lista:p.lista,nome:p.nome,marca:p.marca,ml:p.ml?String(p.ml).replace('.',','):'',preco:moneyInput(p.preco),atual:moneyInput(p.atual),familia:p.familia,prioridade:p.prioridade,obs:p.obs,unidades:String(p.unidades),topo:p.notas.topo.join(', '),coracao:p.notas.coracao.join(', '),fundo:p.notas.fundo.join(', ')}};
  const d=draft,v=d.v;d.volta=false;let vivo=true,pedido=0,ocupado=false,outro=!!v.ml&&!VOLUMES.includes(v.ml);
  const root=el('div',{style:'display:contents'});
  const bind=(k,n)=>{n.value=v[k];n.addEventListener('input',()=>{v[k]=n.value;d.sujo=true;n.removeAttribute('aria-invalid');n.parentNode.querySelector('.erro')?.remove()});return n};
  const inp=(k,props={})=>bind(k,el('input',{autocomplete:'off',...props}));
  const sel=(k,opts)=>bind(k,el('select',{},opts.map(([a,b])=>el('option',{value:a,text:b}))));
  const I={nome:inp('nome',{maxlength:120,autocapitalize:'words'}),marca:inp('marca',{maxlength:80,autocapitalize:'words'}),ml:inp('ml',{inputmode:'decimal',placeholder:'Volume em ml','aria-label':'Outro volume, em ml'}),preco:inp('preco',{inputmode:'decimal',placeholder:'0,00'}),atual:inp('atual',{inputmode:'decimal',placeholder:'0,00'}),unidades:inp('unidades',{inputmode:'numeric'}),
    familia:sel('familia',[['','Escolher'],...Object.keys(D.FAMILIAS).map(f=>[f,f])]),prioridade:sel('prioridade',D.PRIORIDADES.map(x=>[x,x[0].toUpperCase()+x.slice(1)])),obs:bind('obs',el('textarea',{rows:3,maxlength:1000}))};
  const N={};for(const [k] of NIVEIS)N[k]=bind(k,el('textarea',{rows:1,placeholder:'Separe por vírgulas',maxlength:600,autocapitalize:'sentences'}));
  // Família vazia: o app define pelas notas e mostra qual é
  const pelasNotas=()=>({topo:splitNotes(v.topo),coracao:splitNotes(v.coracao),fundo:splitNotes(v.fundo)});
  const autoFam=()=>{const f=D.fam({notas:pelasNotas()});I.familia.options[0].textContent=f?`Pelas notas: ${f}`:'Escolher'};
  for(const n of Object.values(N))n.addEventListener('input',autoFam);autoFam();
  const set=(k,t)=>{v[k]=t;(I[k]||N[k]).value=t;if(N[k])autoFam()};

  // Foto
  const temFoto=()=>!!d.buf||(d.buf===undefined&&!!p.foto),quadro=(h,cls='')=>frame({id:id||'novo',nome:v.nome,familia:v.familia||D.fam({notas:pelasNotas()})||(id?'':'Âmbar'),foto:d.buf===undefined?p.foto:''},h,cls,d.url);
  const pega=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;
    try{
      const buf=await shrinkPhoto(f),grande=await photoForAI(f).catch(()=>null);if(d.url)URL.revokeObjectURL(d.url);d.buf=buf;d.grande=grande;d.url=URL.createObjectURL(new Blob([buf],{type:'image/jpeg'}));d.sujo=true;d.status='';
      // Foto de outro perfume: limpa o que a IA tinha preenchido e você não mudou.
      if(!id){for(const [k,t] of Object.entries(d.auto))if(v[k]===t)set(k,'');d.auto={};d.dica='';d.alerta=d.faltaMl=false;outro=!!v.ml&&!VOLUMES.includes(v.ml)}
      if(!vivo)return;
      if(id||v.nome.trim())return desenha();
      if(navigator.onLine===false){d.etapa='dados';d.dica='Sem internet para identificar. Preencha os dados ou toque em Identificar com IA mais tarde.';d.alerta=true;return desenha()}
      if(d.etapa==='dados'&&!await IA.hasKey())return desenha();
      identifica(true);
    }catch(x){fail(x)}};
  const camera=el('input',{type:'file',accept:'image/*',capture:'environment',class:'arq',tabindex:-1,'aria-hidden':'true',onchange:pega}),galeria=el('input',{type:'file',accept:'image/*',class:'arq',tabindex:-1,'aria-hidden':'true',onchange:pega});
  const trocaFoto=()=>{
    const w=el('dialog',{class:'folha','aria-label':'Foto do perfume'}),f=g=>()=>{g();w.close()};
    w.append(el('div',{class:'corpo'},el('h2',{text:'Foto do perfume'}),el('div',{class:'botoes'},btn('',CAM,'Tirar foto',f(()=>camera.click())),btn('branco',GAL,'Escolher da galeria',f(()=>galeria.click())),
      temFoto()&&btn('perigo','','Remover foto',f(()=>{if(d.url)URL.revokeObjectURL(d.url);d.buf=null;d.grande=null;d.url='';d.status='';d.sujo=true;desenha()})),btn('neutro','','Cancelar',()=>w.close()))));
    w.addEventListener('close',()=>w.remove());fechaFora(w);document.body.append(w);w.showModal()};

  // Volume
  const volumes=el('div',{class:'volumes',role:'group','aria-label':'Volume'}),faltaMl=el('span',{class:'falta',text:'Não aparece na foto. Escolha o volume.'});
  const vol=()=>{volumes.replaceChildren(...[...VOLUMES,'Outro'].map(n=>el('button',{type:'button','aria-pressed':String(n==='Outro'?outro:!outro&&v.ml===n),text:n==='Outro'?n:n+' ml',onclick:()=>{
      d.sujo=true;d.faltaMl=false;if(n==='Outro'){outro=!outro;set('ml','')}else{const igual=!outro&&v.ml===n;outro=false;set('ml',igual?'':n)}vol();if(outro)I.ml.focus()}})));I.ml.hidden=!outro;faltaMl.hidden=!d.faltaMl||!!v.ml};

  // Pirâmide
  const temNotas=()=>NIVEIS.some(([k])=>v[k].trim());
  // Altura da linha acompanha o texto (o iPhone não faz isso sozinho).
  const ajusta=()=>requestAnimationFrame(()=>Object.values(N).forEach(n=>{n.style.height='auto';n.style.height=Math.max(48,n.scrollHeight)+'px'}));
  const acao=el('button',{type:'button',class:'link',onclick:()=>{if(temNotas()){d.limpou=true;NIVEIS.forEach(([k])=>set(k,''));d.dica='';d.alerta=false;d.sujo=true;mostra()}else identifica(false)}}),dica=el('p',{class:'dica',role:'status'});
  const mostra=()=>{ajusta();acao.disabled=ocupado;acao.textContent=ocupado?'Identificando…':temNotas()?'Limpar':'Identificar com IA';acao.classList.toggle('girando',ocupado);
    dica.textContent=ocupado?d.passo||'Procurando o perfume e as notas.':d.dica||(temNotas()?'Toque em uma linha para corrigir.':'Escreva nome e marca: a IA preenche a pirâmide sozinha. Você também pode digitar.');dica.classList.toggle('alerta',!ocupado&&d.alerta)};
  Object.values(N).forEach(n=>n.addEventListener('input',()=>{d.dica='';d.alerta=false;mostra()}));

  // cheia: mostra a tela "Identificando…"; senão, só avisa na pirâmide
  async function identifica(cheia){
    const buf=d.buf===undefined?(p.foto?await D.getPhoto(p.foto):null):d.buf;
    if(!v.nome.trim()&&!buf){toast('Tire uma foto ou escreva o nome do perfume.');I.nome.focus();return}
    if(!await IA.hasKey()){if(!vivo)return;d.etapa='semchave';desenha();scrollTo(0,0);return}
    const n=++pedido;d.busca=quem();d.passo='';ocupado=true;if(cheia){d.etapa='lendo';if(vivo){desenha();scrollTo(0,0)}}else mostra();
    try{const r=await IA.identify({nome:v.nome.trim(),marca:v.marca.trim(),foto:v.nome.trim()&&v.marca.trim()&&v.ml&&!cheia?null:buf&&(d.grande||buf),aoLer:x=>{if(n!==pedido)return;d.passo=`Achei ${v.nome.trim()||x.nome}. Buscando as notas.`;if(vivo)d.etapa==='lendo'?desenha():mostra()},aoEsperar:()=>{if(n!==pedido||d.passo.startsWith('Achei'))return;d.passo='O Gemini está lento agora. Tentando outro caminho.';if(vivo)d.etapa==='lendo'?desenha():mostra()}});if(n!==pedido)return;
      if(!r.achou){d.status='nao';d.alerta=true;d.dica='A IA não reconheceu este perfume. Confira nome e marca ou digite as notas.'}
      else{
        const poe=(k,t)=>{if(!v[k].trim()&&t){set(k,t);d.auto[k]=t}};
        poe('nome',r.nome);poe('marca',r.marca);poe('familia',r.familia);if(!outro)poe('ml',r.ml?String(r.ml).replace('.',','):'');outro=outro||(!!v.ml&&!VOLUMES.includes(v.ml));d.faltaMl=!!buf&&!v.ml;
        if(!temNotas())NIVEIS.forEach(([k])=>poe(k,r[k].join(', ')));
        d.busca=quem();d.sujo=true;d.alerta=r.certeza!=='alta';d.status=d.alerta?'duvida':'ok';d.dica=d.alerta?'A IA não tem certeza. Confira o nome e as notas antes de salvar.':'Preenchida pela IA, que pode errar. Toque em uma linha para corrigir.';
        if(!r.temNotas&&!temNotas()){d.status='parcial';d.alerta=true;d.dica='Não encontrei as notas deste perfume. Confira o nome e a marca ou digite as notas.'}}
    }catch(x){if(n!==pedido)return;d.status='erro';d.dica=x.message;d.alerta=true}
    finally{if(n===pedido){ocupado=false;if(d.etapa==='lendo')d.etapa='dados';if(vivo){desenha();if(cheia)scrollTo(0,0)}}}
  }

  // Terminou de escrever nome e marca: preenche a pirâmide sozinho.
  const quem=()=>norm(v.nome)+'|'+norm(v.marca);
  async function sozinho(){
    if(!vivo||ocupado||d.etapa!=='dados'||d.limpou||v.nome.trim().length<3||d.busca===quem()||[I.nome,I.marca].includes(document.activeElement)||navigator.onLine===false)return;
    if(id&&temNotas())return;
    // Notas que vieram da IA para outro nome são trocadas; as que você digitou ficam.
    if(temNotas()){if(!NIVEIS.every(([k])=>v[k]===(d.auto[k]||'')))return;for(const k of ['topo','coracao','fundo','familia'])if(d.auto[k]&&v[k]===d.auto[k]){set(k,'');delete d.auto[k]}}
    if(await IA.hasKey()){if(vivo&&!ocupado)identifica(false)}
    else{d.dica='Para a IA preencher a pirâmide, toque em Identificar com IA e cole a chave gratuita.';d.alerta=false;mostra()}
  }
  for(const k of ['nome','marca'])I[k].addEventListener('blur',()=>setTimeout(sozinho,500));

  // Já tenho / Quero comprar
  const salvar=el('button',{type:'button',class:'btn'}),fAtual=field('Valor atual (R$)',I.atual),fPrior=field('Prioridade',I.prioridade),fUn=field('Unidades',I.unidades),rotPreco=el('span',{});
  const lados=[];const dupla=()=>{const b=['colecao','desejos'].map(l=>el('button',{type:'button',text:l==='colecao'?'Já tenho':'Quero comprar',onclick:()=>{d.sujo=true;troca(l)}}));lados.push(b);return el('div',{class:'dupla',role:'group','aria-label':'Onde guardar'},b)};
  const troca=l=>{v.lista=l;lados.forEach(b=>b.forEach((x,i)=>x.setAttribute('aria-pressed',String((i===0)===(l==='colecao')))));fAtual.hidden=l!=='colecao';fPrior.hidden=l!=='desejos';rot();salvar.textContent=id?'Salvar alterações':l==='colecao'?'Salvar na coleção':'Salvar nos desejos'};
  const rot=()=>{rotPreco.textContent=Number(v.unidades)>1?'Valor total (R$)':'Valor (R$)'};I.unidades.addEventListener('input',rot);
  const erro=(k,msg)=>{const n=I[k];n.setAttribute('aria-invalid','true');if(!n.parentNode.querySelector('.erro'))n.parentNode.append(el('span',{class:'erro',text:msg}));if(n.closest('details'))n.closest('details').open=true;n.focus()};
  const guarda=async()=>d.buf===null?'':d.buf?D.putPhoto(d.buf):undefined;
  const fim=(msg,para)=>{pedido++;draft=null;toast(msg);leaveTo(para);if(d.url)URL.revokeObjectURL(d.url)};
  salvar.addEventListener('click',run(async()=>{
    if(!v.nome.trim())return erro('nome','Escreva o nome');
    const num={};for(const k of ['atual','preco','ml']){num[k]=parseMoney(v[k]);if(Number.isNaN(num[k]))return erro(k,'Use só números')}
    if(num.ml===0)num.ml=null;
    const un=Number(v.unidades.trim()||1);if(!Number.isInteger(un)||un<1||un>999)return erro('unidades','Use um número inteiro');
    const base=id?D.get(id)||p:p,campos={id,lista:v.lista,nome:v.nome.trim(),marca:v.marca.trim(),...num,unidades:un,familia:v.familia,prioridade:v.prioridade,obs:v.obs,notas:{topo:splitNotes(v.topo),coracao:splitNotes(v.coracao),fundo:splitNotes(v.fundo)}},novo={...base,...campos};
    if(d.buf!==undefined)novo.foto='';
    const mudou=!id||D.chave(base)!==D.chave(novo)||base.lista!==novo.lista||base.ml!==novo.ml,rep=mudou?D.igual(novo,novo.lista,id):null,tenho=mudou&&!rep&&novo.lista==='desejos'?D.igual(novo,'colecao',id):null;
    if(tenho){const r=await ask({cls:'folha',title:'Você já tem este perfume',body:[`${tenho.nome} está na sua coleção${tenho.unidades>1?`, com ${tenho.unidades} unidades`:''}. Quer comprar outro?`],buttons:[{label:'Sim, quero mais um',value:'ok'},{label:'Não, foi engano',value:'engano',kind:'neutro'}]});
      if(!r)return;if(r==='engano'){if(!id)leaveTo('desejos');return}}
    if(rep){
      const r=await pergunta({a:rep,b:novo,urlB:d.url,onde:novo.lista});if(!r)return;
      if(r==='engano'){if(!id)leaveTo(novo.lista);return}
      if(r==='juntar'){const alvo=D.get(rep.id);if(!alvo)throw Error('Este perfume mudou no outro celular. Tente de novo.');
        const f=await guarda();if(f!==undefined)novo.foto=f;const j=D.juntar(D.get(alvo.id)||alvo,{...novo,usos:D.get(id)?.usos||novo.usos,diario:D.get(id)?.diario||novo.diario});await D.mudar([j],id?[id]:[]);return fim(`${j.nome}: agora são ${j.unidades} unidades.`,id?j.lista:novo.lista)}
      novo.distintos=[...(base.distintos||[]),rep.id];
    }
    const f=await guarda();
    // O que não está no formulário (nota, ocasiões, usos) vale como está agora, e não como estava ao abrir a janela.
    const final={...novo,...(D.get(id)||{}),...campos,foto:f!==undefined?f:(D.get(id)||novo).foto,distintos:novo.distintos};
    const salvo=await D.save(final);if(!D.temNotas(salvo)&&!d.limpou&&(ocupado||d.busca!==quem()))completa(salvo.id,false);fim(id?'Alterações salvas.':v.lista==='colecao'?'Perfume salvo na coleção.':'Perfume salvo nos desejos.',id&&history.state?.from==='ficha/'+id?'ficha/'+id:v.lista);
  }));
  const excluir=btn('perigo','','Excluir',run(async()=>{
    const cur=D.get(id);if(!cur||!await confirmBox('Excluir perfume?',`${cur.nome} sai dos dois celulares.`,'Excluir','perigo'))return;
    await D.remove(id);draft=null;go(cur.lista,{replace:true});toast('Perfume excluído.','Desfazer',()=>D.save(cur))}));

  const SITUACAO={ok:['Identificado pela IA','Confira os dados antes de salvar.'],duvida:['A IA não tem certeza','Confira nome, marca e notas.'],parcial:['Li nome e marca','Faltam as notas.'],nao:['Não reconhecido','Preencha os dados abaixo.'],erro:['Não identificado','Preencha os dados ou tente de novo.']};
  const topo=el('div',{class:'linha'},el('h1',{class:'menor',text:id?'Editar perfume':'Novo perfume'}),el('button',{type:'button',class:'link',style:'color:var(--suave);font-size:16px',text:'Cancelar',onclick:()=>back(p.lista)}));
  const cartaoFoto=el('div',{class:'fotoform'}),partes=el('div',{style:'display:contents'},cartaoFoto,dupla(),el('div',{class:'par nm'},field('Nome',I.nome),field('Marca',I.marca)),
    el('div',{class:'campo'},el('span',{text:'Volume'}),volumes,I.ml,faltaMl),field(rotPreco,I.preco),
    el('section',{class:'caixa notas'},el('div',{class:'linha'},el('h2',{style:'font-size:19px',text:'Pirâmide olfativa'}),acao),NIVEIS.map(([k,nome])=>el('label',{class:'nota'},nome,N[k],arrow(PEN,18))),dica),
    el('details',{open:!!id},el('summary',{text:'Mais detalhes'}),el('div',{},el('div',{class:'par'},field('Família',I.familia),fUn,fAtual,fPrior),field('Observações',I.obs))),
    el('div',{class:'fixo'+(id?' dois':'')},id&&excluir,salvar));
  const duplaFoto=dupla(),cena=el('div',{style:'display:contents'}),digitar=()=>{pedido++;ocupado=false;d.etapa='dados';desenha();scrollTo(0,0)};
  function desenha(){
    const e=d.etapa;
    if(e==='dados'){
      const s=SITUACAO[d.status];
      cartaoFoto.replaceChildren(quadro(74),el('div',{},s&&el('b',{class:'sit '+(d.status==='ok'?'ok':'')},d.status==='ok'&&arrow(CERTO),s[0])||'',s?el('span',{class:'suave pequeno',text:d.status==='erro'&&d.dica||s[1]}):'',(d.status==='erro'||d.status==='nao')&&temFoto()?el('button',{type:'button',class:'link',text:'Tentar de novo',onclick:()=>identifica(true)}):'',
        temFoto()?el('button',{type:'button',class:'link',text:'Trocar foto',onclick:trocaFoto}):btn('branco',CAM,'Colocar foto',trocaFoto)));
      vol();mostra();if(root.lastChild!==partes)root.replaceChildren(topo,camera,galeria,partes);
    }else if(e==='semchave'){
      cena.replaceChildren(quadro(170,'alto'),el('section',{class:'caixa'},el('h2',{style:'font-size:24px;line-height:28px',text:'Falta ligar a IA'}),el('p',{class:'texto',text:`Para o app reconhecer o perfume, cole uma vez a chave gratuita do Gemini neste celular. ${temFoto()?'Sua foto fica guardada enquanto isso.':'O que você digitou fica guardado enquanto isso.'}`}),
        btn('','','Ligar a IA agora',()=>{d.volta=true;go('conexoes')}),btn('neutro','','Digitar eu mesmo',digitar)));
      root.replaceChildren(topo,camera,galeria,cena);
    }else{
      const lendo=e==='lendo';
      cena.replaceChildren(duplaFoto,el('div',{class:'cena',role:'status'},quadro(200,'alto'),el('h2',{class:lendo?'girando':'',text:lendo?'Identificando…':'Mostre o perfume'}),el('p',{class:'texto',text:lendo?d.passo||'Lendo nome, marca, volume e notas.':'Fotografe o frasco ou a caixa. O app preenche o resto.'})),
        ...(lendo?[]:[btn('',CAM,'Tirar foto',()=>camera.click()),btn('branco',GAL,'Escolher da galeria',()=>galeria.click())]),el('button',{type:'button',class:'link',text:lendo?'Digitar eu mesmo':'Digitar sem foto',onclick:digitar}));
      root.replaceChildren(topo,camera,galeria,cena);
    }
  }
  troca(v.lista);desenha();
  // Voltou de Conexões com a IA ligada: continua de onde parou.
  if(d.etapa==='semchave')IA.hasKey().then(k=>{if(k&&vivo)identifica(true)});
  return {node:[root],refresh(){},leave(){vivo=false;if(d.etapa==='lendo'){pedido++;d.etapa='dados'}}};
}

// ---------- 4. Desejos ----------
async function comprei(p){
  const pago=el('input',{inputmode:'decimal',autocomplete:'off',placeholder:'0,00',value:moneyInput(p.preco)});
  const r=await ask({cls:'folha',title:'Você comprou!',body:['Confira os dados para salvar na coleção.',el('div',{class:'item'},frame(p,76),el('div',{class:'info',style:'justify-content:center;gap:0'},el('strong',{text:p.nome}),el('span',{class:'suave',text:sub(p)}),p.preco!==null&&el('span',{class:'suave',text:'Preço nos desejos: '+money(p.preco)}))),field('Quanto você pagou? (R$)',pago)],
    buttons:[{label:'Salvar na coleção',value:'ok'},{label:'Ainda não comprei',value:'',kind:'neutro'}]});
  if(r!=='ok')return;
  const v=parseMoney(pago.value);let cur=structuredClone(D.get(p.id));if(!cur)return;if(Number.isNaN(v))return toast('Use só números no valor.');
  let novo={...cur,lista:'colecao',preco:v};const rep=D.igual(novo,'colecao',p.id);
  try{
    if(rep){
      const a=structuredClone(rep),q=await pergunta({a,b:novo,onde:'colecao'});if(!q||q==='engano')return;
      // Relê: pode ter mudado no outro celular enquanto a janela estava aberta.
      cur=structuredClone(D.get(p.id));const alvo=structuredClone(D.get(a.id));if(!cur||!alvo)return toast('Este perfume mudou no outro celular. Tente de novo.');novo={...cur,lista:'colecao',preco:v};
      if(q==='juntar'){const j=D.juntar(alvo,novo);await D.mudar([j],[cur.id]);return toast(`${j.nome}: agora são ${j.unidades} unidades.`,'Desfazer',()=>D.mudar([alvo,cur],[],j))}
      novo.distintos=[...cur.distintos,a.id];
    }
    await D.save(novo);toast(p.nome+' foi para a coleção.','Desfazer',()=>D.save(cur));
  }catch(e){fail(e)}
}
export function desejos(){
  const total=el('div',{class:'total claro'}),aviso=el('div',{style:'display:contents'}),corpo=el('div',{style:'display:contents'}),m=modos('desejos','Quero comprar',()=>refresh());
  function refresh(){
    const all=m.ordena(D.list('desejos')),sem=all.filter(p=>p.preco===null).length;
    total.hidden=m.topo.lastChild.hidden=!all.length;
    total.replaceChildren(el('div',{},el('small',{text:sem?`Para comprar todos (${sem} sem preço)`:'Para comprar todos'}),el('span',{class:'num',text:money(sum(all))})),el('b',{text:plural(all.length,'perfume','perfumes')}));
    aviso.replaceChildren(...[avisoRepetidos('desejos')].filter(Boolean));
    if(!all.length)corpo.replaceChildren(el('div',{class:'vazio'},el('h2',{text:'Nenhum desejo ainda'}),el('p',{text:'Guarde aqui os perfumes que quer comprar, com preço e prioridade.'}),el('a',{class:'btn',href:'#novo/desejos',text:'Adicionar desejo'})));
    else if(m.lista)corpo.replaceChildren(m.ordem,el('div',{class:'tabela'},all.map(p=>linha(p,p.prioridade,el('button',{type:'button',class:'feito','aria-label':'Comprei '+p.nome,onclick:run(()=>comprei(p))},arrow(CERTO))))),el('p',{class:'legenda'},arrow(CERTO,18),'Comprei: passa para a coleção'));
    else corpo.replaceChildren(...all.map(p=>el('div',{class:'desejo'},el('a',{class:'item',href:'#ficha/'+p.id},frame(p,78),el('div',{class:'info',style:'justify-content:center;gap:1px'},el('strong',{text:p.nome}),el('span',{class:'suave',text:sub(p)}),el('span',{class:'suave',text:'Prioridade '+p.prioridade}),el('span',{class:'num',text:p.preco===null?'Sem preço':money(p.preco)}))),
      el('div',{class:'par'},el('a',{class:'btn neutro',href:'#editar/'+p.id},arrow(PEN,18),'Editar'),btn('',CERTO,'Comprei',run(()=>comprei(p)))))));
  }
  refresh();return {node:[revisao(),m.topo,total,aviso,corpo],refresh};
}

// ---------- 5. Backup ----------
async function restaura(src,origem){
  const v=await ask({title:'Restaurar backup',body:[`${origem} tem ${plural(src.perfumes.filter(p=>!p.excluido).length,'perfume','perfumes')}.`+(src.ignored?` ${plural(src.ignored,'item inválido será ignorado','itens inválidos serão ignorados')}.`:''),
    'Juntar traz o que falta e mantém o que você já tem. Substituir deixa a coleção exatamente como no backup, nos dois celulares.'],
    buttons:[{label:'Juntar',value:'juntar'},{label:'Substituir tudo',value:'trocar',kind:'branco'},{label:'Cancelar',value:'',kind:'neutro'}]});
  if(!v)return;toast('Restaurando…');
  const antes=D.liveCopy(),ruins=await src.photos()||0;S.allowOverwrite();
  await (v==='trocar'?D.replaceAll(src.perfumes):D.joinFile(src.perfumes));
  toast('Backup restaurado.'+(ruins?` ${plural(ruins,'foto estava danificada e ficou','fotos estavam danificadas e ficaram')} de fora.`:''),'Desfazer',()=>D.replaceAll(antes));
}
export function backup(){
  const estado=el('section',{class:'estado','aria-live':'polite'}),auto=el('button',{type:'button',class:'chave',role:'switch','aria-label':'Sincronização automática',onclick:()=>S.setAuto(!S.state.auto)},el('i')),autoBox=el('div',{class:'caixa'},el('div',{class:'linha'},el('div',{},el('b',{text:'Sincronização automática'}),el('p',{class:'suave pequeno',text:'Pelo repositório particular, a cada alteração'})),auto));
  const datas=el('div',{class:'datas'}),hist=el('section',{},el('h2',{text:'Backups anteriores',style:'margin-bottom:4px'}),datas);let carregou='';
  const arq=el('input',{type:'file',accept:'.json,application/json',class:'arq',tabindex:-1,'aria-hidden':'true',onchange:async e=>{const f=e.target.files[0];e.target.value='';if(f)try{await restaura(await F.read(f),'O arquivo')}catch(x){fail(x)}}});
  async function lista(){
    const key=S.state.conf?S.state.conf.repo+S.state.last:'';if(!key||key===carregou||S.state.busy)return;carregou=key;
    try{const l=await S.history();datas.replaceChildren(...(l.length?l.map(h=>el('button',{type:'button',onclick:run(async()=>{const q=when(h.date);toast('Abrindo o backup…');const o=await S.openVersion(h.sha);await restaura(o,'O backup de '+q)})},el('b',{text:when(h.date).replace(/^./,c=>c.toUpperCase())}),el('span',{class:'suave',text:h.label}))):[el('p',{class:'suave',text:'Ainda não há backups.'})]))}
    catch(e){carregou='';if(!datas.children.length)datas.replaceChildren(el('p',{class:'suave',text:e.message}))}
  }
  async function refresh(){
    const s=S.state,n=D.all().filter(p=>!p.excluido),f=n.filter(p=>p.foto).length;let t,x,b='Sincronizar agora',act=run(async()=>{await S.sync();toast('Tudo sincronizado.')});
    if(!s.conf){t='Só neste celular';x='Conecte ao GitHub para ter backup automático e usar a coleção nos dois celulares.';b='Ligar o backup';act=()=>go('guiado')}
    else if(s.busy){t='Sincronizando…';x='Pode continuar usando o app.'}
    else if(s.kind==='key'){t='Precisa de atenção';x=s.error;b='Corrigir passo a passo';act=()=>go('guiado')}
    else if(s.error){t=s.dirty?'Falta enviar':'Não sincronizado';x=s.error;b='Tentar de novo'}
    else if(s.dirty){t='Falta enviar';x='Há alterações salvas só neste celular.'}
    else{t='Tudo salvo';x=`Sincronizado ${when(s.last)}. ${plural(n.length,'perfume','perfumes')} e ${plural(f,'foto','fotos')}.`+(s.ruins?` ${plural(s.ruins,'foto está danificada','fotos estão danificadas')} no GitHub: coloque a foto de novo em Editar.`:'')}
    estado.replaceChildren(el('div',{},el('h2',{text:t}),el('p',{text:x})),el('button',{type:'button',class:'btn ambar',text:b,disabled:s.busy,onclick:act}));
    autoBox.hidden=hist.hidden=!s.conf;auto.setAttribute('aria-checked',String(s.auto));lista();
  }
  const salvar=run(async()=>{
    toast('Preparando o arquivo…');const b=await F.build();
    const mb=(b.file.size/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1});
    const r=await new Promise(done=>{const ok=el('button',{type:'button',class:'btn',text:'Salvar arquivo'});let feito='';
      ok.addEventListener('click',()=>{F.deliver(b.file).then(m=>{feito=m;d.close()}).catch(e=>{fail(e);d.close()})});
      const d=el('dialog',{'aria-label':'Arquivo pronto'},el('div',{class:'corpo'},el('h2',{text:'Arquivo pronto'}),el('p',{text:`${plural(b.perfumes,'perfume','perfumes')} e ${plural(b.fotos,'foto','fotos')}, ${mb} MB. Guarde em Arquivos, no OneDrive ou onde preferir.`}),el('div',{class:'botoes'},ok,el('button',{type:'button',class:'btn neutro',text:'Cancelar',onclick:()=>d.close()}))));
      d.addEventListener('close',()=>{d.remove();done(feito)});fechaFora(d);document.body.append(d);d.showModal()});
    if(r)toast(r);
  });
  refresh();
  return {node:[revisao(),el('h1',{text:'Ajustes'}),el('h2',{text:'Backup'}),estado,autoBox,
    el('div',{class:'par'},el('button',{type:'button',class:'acao',onclick:salvar},el('b',{text:'Salvar arquivo'}),el('span',{class:'suave pequeno',text:'Guarda dados e fotos no celular ou na nuvem'})),
      el('button',{type:'button',class:'acao',onclick:()=>arq.click()},el('b',{text:'Restaurar'}),el('span',{class:'suave pequeno',text:'Recupera tudo de um arquivo salvo'}))),arq,
    el('a',{class:'ir linha',href:'#conexoes'},'Conexões do GitHub e da IA',arrow('M9 5l7 7-7 7',20)),el('a',{class:'ir linha',href:'#aprendi'},'O que aprendi',arrow('M9 5l7 7-7 7',20)),el('a',{class:'ir linha',href:'#clima'},'Clima e cidade',arrow('M9 5l7 7-7 7',20)),hist,el('p',{class:'versao',text:`Meus Perfumes, revisão ${self.APP_VERSION} de ${self.APP_DATE}`})],refresh};
}

// ---------- 6. Conexões ----------
function ajuda(k){const a=AJUDA[k];return ask({title:a.titulo,body:[el('ol',{},a.passos.map(t=>el('li',{text:t}))),a.aviso&&el('p',{text:a.aviso}),el('a',{class:'btn ambar',href:a.link,target:'_blank',rel:'noopener noreferrer',text:a.botao})].filter(Boolean),buttons:[{label:'Fechar',value:'',kind:'neutro'}]})}
export function conexoes(){
  const user=location.hostname.endsWith('.github.io')?location.hostname.split('.')[0]:'fjazevedoltda-hub';
  const segredo=()=>el('input',{type:'text',class:'secreta',autocomplete:'off',autocapitalize:'off',autocorrect:'off',spellcheck:'false','data-1p-ignore':true});
  const repo=el('input',{type:'text',autocomplete:'off',autocapitalize:'off',autocorrect:'off',spellcheck:'false',value:S.state.conf?.repo||user+'/perfumes-backup'}),token=segredo(),chave=segredo();
  const sg=el('span',{class:'situacao',role:'status'}),si=el('span',{class:'situacao',role:'status'}),eg=el('p',{class:'erro',role:'alert',hidden:true}),ei=el('p',{class:'erro',role:'alert',hidden:true}),val=el('p',{class:'suave pequeno'});
  const tira=(f,t)=>el('button',{type:'button',class:'link',text:'Remover',onclick:run(async()=>{if(await confirmBox('Remover a chave?',t,'Remover','perigo')){await f();refresh()}})});
  const rg=tira(S.disconnect,'Este celular para de sincronizar. Os perfumes continuam nele e no GitHub.'),ri=tira(IA.removeKey,'A IA deixa de identificar perfumes neste celular.');
  const testa=(btn,err,f)=>btn.addEventListener('click',async()=>{btn.disabled=true;btn.textContent='Testando…';err.hidden=true;try{await f()}catch(e){err.textContent=e.message;err.hidden=false}finally{btn.disabled=false;btn.textContent='Testar e salvar';refresh()}});
  const bg=el('button',{type:'button',class:'btn',text:'Testar e salvar'}),bi=el('button',{type:'button',class:'btn',text:'Testar e salvar'});
  testa(bg,eg,async()=>{await S.connect(repo.value,token.value||S.state.conf?.token||'');token.value='';repo.value=S.state.conf.repo;toast('GitHub conectado. Sincronizando…');S.sync().then(()=>toast('Coleção sincronizada.')).catch(fail)});
  testa(bi,ei,async()=>{await IA.connect(chave.value||(await D.getConf('gemini'))?.key||'');chave.value='';if(esperaIA()){toast('IA ligada.');back()}else toast('IA conectada.')});
  async function refresh(){
    const g=S.state.conf,ruim=S.state.kind==='key',i=await IA.hasKey();
    sg.textContent=g?ruim?'Verifique a chave':'Conectado':'Não conectado';sg.classList.toggle('ok',!!g&&!ruim);token.placeholder=g?'Chave salva':'Cole a chave aqui';rg.hidden=!g;
    val.hidden=!(g&&S.state.expires);val.textContent='Chave válida até '+S.state.expires.split('-').reverse().join('/');
    si.textContent=i?'Conectada':'Não conectada';si.classList.toggle('ok',i);chave.placeholder=i?'Chave salva':'Cole a chave aqui';ri.hidden=!i;
  }
  refresh();
  const pe=(k,r)=>el('div',{class:'linha',style:'margin:-6px 0 -8px'},el('button',{type:'button',class:'link',text:'Como criar esta chave',onclick:()=>k==='github'?go('guiado'):ajuda(k)}),r);
  return {node:[el('div',{class:'linha',style:'justify-content:flex-start'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back('ajustes')},arrow('M15 5l-7 7 7 7')),el('h1',{class:'menor',text:'Conexões'})),
    el('p',{style:'color:var(--texto)',text:'Cole cada chave uma vez. Elas ficam só neste celular e não entram no backup.'}),
    el('section',{class:'caixa'},el('div',{class:'linha'},el('h2',{text:'Backup no GitHub'}),sg),field('Repositório particular',repo),field('Chave do GitHub',token),val,eg,bg,pe('github',rg)),
    el('section',{class:'caixa'},el('div',{class:'linha'},el('h2',{text:'IA da pirâmide'}),si),field('Chave do Gemini',chave),ei,bi,pe('gemini',ri))],refresh};
}
export {semFamilia,preencheFamilias,sub,btn,run,field,revisao,pref,dataCurta,CERTO};
