// Tela Início (sugestão por clima e horário, semana), cidade do clima e passo a passo do backup
import {el,plural,stamp,daysAgo,daysBetween} from './util.js';
import * as D from './dados.js';
import * as S from './sync.js';
import * as C from './clima.js';
import * as A from './aprender.js';
import {ordena,semClima,SAIDAS} from './regra.js';
import {go,back,toast,fail,ask,frame,arrow} from './ui.js';
import {semFamilia,preencheFamilias,btn,run,field,revisao,pref,dataCurta,CERTO} from './telas.js';

// ---------- Início ----------
const parte=C.parte;
const SEMANA=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],DIAS=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const data=d=>new Date(d+'T12:00');
function sinal(){
  const s=S.state,dias=s.expires?daysBetween(stamp(),s.expires):99;let t='Tudo salvo',ok=true,para='ajustes';
  if(!s.conf){t='Ligar backup';ok=false;para='guiado'}
  else if(s.kind==='key'){t='Corrigir backup';ok=false;para='guiado'}
  else if(s.busy)t='Sincronizando…';
  else if(s.error||s.dirty){t='Falta enviar';ok=false}
  else if(dias<=10){t=dias<1?'Chave vence hoje':'Chave vence em '+plural(dias,'dia','dias');ok=false;para='guiado'}
  return el('button',{type:'button',class:'sinal'+(ok?' ok':''),onclick:()=>go(para)},ok&&!s.busy&&arrow(CERTO,18),t);
}
// Anotar um uso esquecido ({dia}) ou corrigir um que já existe ({dia,p})
const HORA={manha:9,tarde:15,noite:20},PERIODOS=[['manha','De manhã'],['tarde','À tarde'],['noite','À noite']];
function escolhe(rotulo,ops,atual,muda){
  const g=el('div',{class:'ocasioes',role:'group','aria-label':rotulo},ops.map(([v,t])=>el('button',{type:'button','aria-pressed':String(v===atual),text:t,onclick:e=>{atual=atual===v?'':v;muda(atual);[...g.children].forEach(b=>b.setAttribute('aria-pressed',String(b===e.currentTarget&&!!atual)))}})));
  return el('div',{class:'campo'},rotulo,g);
}
async function quando({dia,p}){
  const e=p?.diario[dia],hoje=stamp();let n=e?.n||(p||dia!==hoje?'':parte(new Date().getHours())),s=e?.s||'';
  const todos=D.list('colecao').sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));if(p&&!todos.includes(p))todos.push(p);
  const qual=el('select',{},!p&&el('option',{value:'',text:'Escolher perfume'}),todos.map(x=>el('option',{value:x.id,text:[x.nome,x.marca].filter(Boolean).join(', ')})));if(p)qual.value=p.id;
  const data=el('input',{type:'date',max:hoje,value:dia});
  const r=await ask({cls:'folha',title:p?'Corrigir uso':'Anotar uso',body:[field('Perfume',qual),field('Dia',data),...(A.ligado?[escolhe('Horário',PERIODOS,n,v=>n=v),escolhe('Para onde você foi?',SAIDAS.map(o=>[o,o]),s,v=>s=v)]:[])],
    buttons:[{label:'Salvar',value:'ok'},...(p?[{label:'Desmarcar',value:'tirar',kind:'perigo'}]:[]),{label:'Cancelar',value:'',kind:'neutro'}]});
  if(r==='tirar'){await D.usar(p.id,false,dia);return toast('Uso desmarcado.','Desfazer',()=>D.usar(p.id,true,dia))}
  if(r!=='ok')return;
  const id=qual.value,d=data.value;if(!id)return toast('Escolha um perfume para anotar.');if(!/^\d{4}-\d\d-\d\d$/.test(d)||d>hoje)return toast('Escolha um dia até hoje.');
  const mesmo=p&&id===p.id,mesmoDia=mesmo&&d===dia,novo=D.get(id);if(!novo)return;
  // O clima é o daquele dia e período (a previsão guarda 7 dias para trás). Sem horário, fica sem clima.
  let m;if(A.ligado){const t=new Date(d+'T00:00');t.setHours(HORA[n]||0);m={c:n?mesmoDia&&n===e?.n&&e.c||A.contexto(t.getTime()).c:'',n,s,x:0}}
  // Tudo em uma gravação só: não há como ficar anotado em dois dias se o app fechar no meio.
  const jaTinha=novo.usos[d]>0,muda=[{id,dia:d,sim:true,momento:m&&{...m,r:mesmo?e?.r||0:novo.diario[d]?.r||0}}];
  if(p&&!mesmoDia)muda.push({id:p.id,dia,sim:false});
  const antes=muda.map(x=>D.estadoDia(x.id,x.dia));await D.fixar(muda);
  toast(p?'Uso corrigido.':jaTinha?'Esse uso já existia. Atualizei os dados.':'Uso anotado.','Desfazer',()=>D.fixar(antes));
}
async function noDia(dia){
  const usados=D.usadosEm(dia);if(!usados.length)return quando({dia});
  const r=await ask({cls:'folha',title:dia===stamp()?'Hoje':`${DIAS[data(dia).getDay()]}, ${dataCurta(dia)}`,
    body:[el('div',{class:'motivos usos'},usados.map(p=>el('div',{},frame(p,40),el('span',{},el('b',{text:p.nome}),el('span',{class:'suave',text:A.ligado&&p.diario[dia]&&A.descreve(p.diario[dia])||'Sem horário anotado'})))))],
    buttons:[...usados.map(p=>({label:usados.length>1?'Corrigir '+p.nome:'Corrigir',value:p.id})),{label:'Anotar outro perfume',value:'novo',kind:'neutro'},{label:'Fechar',value:'',kind:'texto'}]});
  if(r==='novo')return quando({dia});if(r)return quando({dia,p:D.get(r)});
}
const SOL='M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5',LUA='M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',CHUVA='M7 14.500a4 4 0 0 1-.5-8A6 6 0 0 1 18 6a4.300 4.300 0 0 1 0 8.500zM8 18l-1 2.500M12.500 18l-1 2.500M17 18l-1 2.500';
const ICONE={clima:SOL,hora:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2',saida:'M4 8h16v11H4zM9 8V5h6v3',parado:'M4 7a9 9 0 1 1-1 6M3 3v5h5',nota:'M12 3l2.800 5.800 6.200.9-4.500 4.400 1.100 6.300L12 17.400l-5.600 3 1.100-6.300L3 9.700l6.200-.9z'};
const HAB='M4 19V10M10 19V5M16 19v-7M2 19h20',XIS='M6 6l12 12M18 6L6 18',SETA='M9 5l7 7-7 7';
const PIN='M12 21s-7-6.300-7-11.500a7 7 0 0 1 14 0C19 14.700 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z';
const NOMES={manha:['de manhã','É de manhã'],tarde:['à tarde','É de tarde'],noite:['à noite','É de noite']};
// Agora, e o próximo momento útil: hoje à noite ou amanhã de manhã
function momentos(){
  const a=new Date(),p=parte(a.getHours()),d=new Date(a);d.setMinutes(0,0,0);let depois;
  if(p==='noite'){if(a.getHours()>=5)d.setDate(d.getDate()+1);d.setHours(9);depois={rot:a.getHours()<5?'Hoje de manhã':'Amanhã de manhã',titulo:a.getHours()<5?'Para hoje de manhã':'Para amanhã de manhã',t:d.getTime(),noite:false,periodo:'De manhã',amanha:true}}
  else{d.setHours(20);depois={rot:'Hoje à noite',titulo:'Para hoje à noite',t:d.getTime(),noite:true,periodo:'À noite'}}
  return [{agora:true,rot:'Agora, '+NOMES[p][0],titulo:'Para agora',t:a.getTime(),noite:p==='noite',periodo:NOMES[p][1]},depois];
}
let saida='Dia a dia';
export function inicio(){
  let vez=0,fila='',qual=0;const root=el('div',{style:'display:contents'});
  const usei=(id,m)=>D.usar(id,true,stamp(),A.contexto(m.agora?Date.now():m.t,saida)); // em "Agora" vale a hora do toque, mesmo com a tela aberta há horas
  const anda=()=>{const n=A.entradas().length;return el('a',{class:'caixa anda',href:'#aprendi'},el('span',{class:'linha'},el('b',{text:n<A.META?'Aprendendo seu gosto':'Seu gosto'}),arrow(SETA,20)),barra(n),el('span',{class:'suave',text:conta(n)}))};
  async function porque(s,m,clima){
    const r=await ask({cls:'folha',title:`Por que ${s.p.nome}?`,body:[...s.linhas.filter(l=>l[0]==='habito').map(([,t,x])=>el('div',{class:'motivos habito'},el('div',{},el('i',{},arrow(HAB)),el('span',{},el('b',{text:t}),el('span',{class:'suave',text:x}))))),el('div',{class:'motivos'},s.linhas.filter(l=>l[0]!=='habito').map(([k,t,x])=>el('div',{},el('i',{},arrow(k==='clima'&&clima?.chuva?CHUVA:ICONE[k])),el('span',{},el('b',{text:t}),el('span',{class:'suave',text:x})))))],
      buttons:[...(m.amanha?[]:[{label:'Usei hoje',value:'usei'}]),{label:'Ver outro',value:'outro',kind:m.amanha?'':'neutro'},...(clima?[{label:'Não combina com este clima',value:'nao',kind:'texto'}]:[]),{label:'Fechar',value:'',kind:'texto'}]});
    if(r==='usei')await usei(s.p.id,m);
    if(r==='outro'){vez++;refresh()}
    if(r==='nao'){const c=structuredClone(D.get(s.p.id));if(!c)return;await D.save({...c,ocasioes:semClima(c.ocasioes,clima.faixa)});toast(`${c.nome} não será sugerido ${{Calor:'no calor',Ameno:'em clima ameno',Frio:'no frio'}[clima.faixa]}.`,'Desfazer',()=>D.save(c))}
  }
  function refresh(){
    const hoje=stamp(),h=new Date().getHours(),todos=D.list('colecao'),ms=momentos(),m=ms[qual],clima=C.em(m.t),conf=C.estado.conf;
    const grau=el('a',{class:'grau',href:'#clima','aria-label':clima?`${clima.temp} graus. Mudar a cidade`:'Ligar o clima'},clima?arrow(clima.chuva?CHUVA:m.noite?LUA:SOL,26):arrow(PIN,20),el('span',{class:clima?'num':'',text:clima?clima.temp+'°':conf&&!conf.off?C.estado.busy?'Buscando':'Sem clima':conf?.off?'Clima':'Ligar clima'}));
    const topo=[revisao(),el('div',{class:'linha'},el('h1',{class:'medio',text:h<5?'Boa noite':h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'}),grau),
      el('div',{class:'linha sub'},el('span',{class:'suave',text:clima?`${conf.nome}, ${clima.texto}`:conf&&!conf.off?conf.nome+(C.estado.erro?': sem previsão agora':''):'Sugestão pelo horário'}),sinal())];
    if(!todos.length){root.replaceChildren(...topo,el('div',{class:'vazio'},frame({familia:'Âmbar',id:'b'},96),el('h2',{text:'Comece pela primeira foto'}),el('p',{text:'Fotografe um frasco e o app preenche nome, marca, volume e notas.'}),el('a',{class:'btn',href:'#novo',text:'Adicionar perfume'}),!S.state.conf&&el('button',{type:'button',class:'link',text:'Já uso em outro celular',onclick:()=>go('guiado')})));return}
    const usados=m.amanha?[]:D.usadosEm(hoje).filter(p=>p.lista==='colecao'),chave=usados.map(p=>p.id).join()+qual+saida;if(chave!==fila){fila=chave;vez=0}
    const pontua=(l,m)=>{const clima=C.em(m.t);return ordena(l,{clima,noite:m.noite,periodo:m.periodo,saida,hoje,habito:A.habitos({c:clima?.faixa||'',n:parte(new Date(m.t).getHours()),s:saida})})},lista=pontua(todos.filter(p=>!usados.includes(p)),m),total=(qual===0?usados.length:0)+lista.length;
    if(!total){qual=0;return refresh()}
    const n=vez%total,jaUsado=qual===0&&n<usados.length,s=jaUsado?null:lista[n-(qual===0?usados.length:0)],p=jaUsado?usados[n]:s.p;
    const nota=jaUsado&&A.ligado?p.diario[hoje]||{r:0}:null,momento=nota&&!nota.x?A.descreve(nota):'',responde=v=>run(()=>D.anotar([[p.id,hoje]],{r:v,x:0}));
    const cartao=el('section',{class:'hoje'},el('a',{href:'#ficha/'+p.id},frame(p,112),el('div',{},el('small',{text:jaUsado?'Perfume de hoje':m.titulo}),el('h2',{text:p.nome}),el('p',{text:!jaUsado?s.curto:!nota?'Anotado na sua semana.':nota.r===1?'Anotado. Ele sobe em dias assim.':nota.r===-1?'Anotado. Ele desce em dias assim.':'Combinou com o dia?'}))),
      nota&&el('div',{class:'linha momento'},el('p',{text:momento?'Anotado: '+momento:'Sem horário anotado'}),el('button',{type:'button',class:'link claro',text:'Corrigir',onclick:()=>quando({dia:hoje,p}).catch(fail)})),
      nota&&(nota.r?btn('escuro','','Mudar resposta',responde(0)):el('div',{class:'par'},btn('ambar','','Combinou',responde(1)),btn('escuro','','Nem tanto',responde(-1)))),
      nota?el('div',{class:'par'},el('button',{type:'button',class:'link claro',text:'Desmarcar',onclick:run(()=>D.usar(p.id,false))}),el('button',{type:'button',class:'link claro',text:'Ver outro',disabled:total<2,onclick:()=>{vez++;refresh()}})):
      el('div',{class:'par'},jaUsado?btn('ambar','','Desmarcar',run(()=>D.usar(p.id,false))):m.amanha?btn('ambar','','Ver outro',()=>{vez++;refresh()},{disabled:total<2}):btn('ambar','','Usei hoje',run(()=>usei(p.id,m))),
        jaUsado?btn('escuro','','Ver outro',()=>{vez++;refresh()},{disabled:total<2}):btn('escuro','','Por que este?',()=>porque(s,m,clima).catch(fail))));
    const modo=el('div',{class:'dupla',role:'group','aria-label':'Horário'},ms.map((x,i)=>el('button',{type:'button','aria-pressed':String(i===qual),text:x.rot,onclick:()=>{qual=i;refresh()}})));
    const onde=el('section',{class:'bloco'},el('h2',{text:'Para onde você vai?'}),el('div',{class:'ocasioes'},SAIDAS.map(o=>el('button',{type:'button','aria-pressed':String(saida===o),text:o,onclick:()=>{saida=saida===o?'':o;refresh()}}))));
    const outros=lista.filter(x=>x!==s).slice(0,2),faltam=semFamilia().length;
    // Depois do "Usei hoje", mostra a sugestão do próximo momento
    const prox=jaUsado?pontua(todos.filter(p=>!usados.includes(p)),ms[1])[0]:null;
    const semana=el('div',{class:'semana'},[6,5,4,3,2,1,0].map(i=>{const d=daysAgo(i),u=D.usadosEm(d);
      return el('button',{type:'button',class:i?'':'atual','aria-label':`${i?DIAS[data(d).getDay()]+', '+dataCurta(d):'Hoje'}: ${u.map(x=>x.nome).join(' e ')||'nada anotado'}`,onclick:()=>noDia(d).catch(fail)},u.length?frame(u[0],36):el('span',{class:'nada'}),i?SEMANA[data(d).getDay()]:'Hoje')}));
    const aprende=A.ligado&&[anda()]||[];
    root.replaceChildren(...topo,modo,cartao,...(jaUsado?aprende:[onde]),
      ...(prox?[el('section',{class:'bloco'},el('h2',{text:ms[1].titulo}),el('button',{type:'button',class:'prox',onclick:()=>{qual=1;refresh();scrollTo(0,0)}},frame(prox.p,52),el('span',{},el('strong',{text:prox.p.nome}),el('span',{class:'suave',text:prox.curto}))))]:[]),
      ...(!jaUsado&&outros.length?[el('section',{class:'bloco'},el('h2',{text:'Também combinam'}),el('div',{class:'par poucos'},outros.map(x=>el('a',{href:'#ficha/'+x.p.id},frame(x.p,52),el('span',{},el('strong',{text:x.p.nome}),el('span',{class:'suave',text:D.fam(x.p)||'Sem família'}))))))]:[]),
      el('section',{class:'bloco'},el('h2',{text:'Sua semana'}),semana),...(jaUsado?[]:aprende),
      ...(faltam?[el('button',{type:'button',class:'aviso',onclick:run(preencheFamilias)},el('span',{text:faltam===1?'1 perfume sem família':faltam+' perfumes sem família'}),el('u',{text:'Preencher com IA'}))]:[]));
  }
  refresh();return {node:[root],refresh};
}

// ---------- O que aprendi ----------
const barra=n=>el('span',{class:'progresso','aria-hidden':'true'},el('i',{style:`width:${Math.min(100,n/A.META*100)}%`})),conta=n=>n<A.META?`${n} de ${A.META} usos anotados`:n+' usos anotados';
export function aprendi(){
  const root=el('div',{style:'display:contents'});
  function refresh(){
    const l=A.aprendi(),todas=A.entradas(),I={clima:SOL,noite:LUA,saida:ICONE.saida,nao:XIS};
    const apaga=(base,msg)=>run(async()=>{await A.esquecer(base);toast(msg,'Desfazer',()=>A.lembrar(base))});
    root.replaceChildren(el('div',{class:'linha',style:'justify-content:flex-start'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back('inicio')},arrow('M15 5l-7 7 7 7')),el('h1',{class:'menor',text:'O que aprendi'})),
      el('section',{class:'caixa'},el('div',{class:'linha'},el('div',{},el('b',{text:'Aprender com meu uso'}),el('p',{class:'suave pequeno',text:'Esta chave vale só neste celular.'})),el('button',{type:'button',class:'chave',role:'switch','aria-label':'Aprender com meu uso','aria-checked':String(A.ligado),onclick:run(async()=>{await A.liga(!A.ligado);refresh()})},el('i')))),
      el('section',{class:'caixa'},el('b',{text:conta(todas.length)}),barra(todas.length),el('p',{class:'suave pequeno',text:todas.length<A.META?'Quanto mais usos, mais o seu hábito pesa na sugestão.':'Seu hábito já tem o peso total na sugestão.'})),
      l.length?el('section',{class:'motivos aprendi'},l.map(x=>el('div',{},el('i',{},arrow(I[x.icone])),el('span',{},el('b',{text:x.titulo}),el('span',{class:'suave',text:x.texto})),el('button',{type:'button','aria-label':'Esquecer: '+x.titulo,onclick:apaga(x.base,'Esquecido.')},arrow(XIS,20)))),el('p',{class:'suave pequeno',text:'Toque no X para o app esquecer os usos por trás da frase. Sua semana não muda.'})):
        el('section',{class:'caixa'},el('p',{class:'suave',text:'Ainda não há um padrão claro. Toque em "Usei hoje" na hora de passar o perfume e diga se combinou.'})),
      el('div',{class:'bloco',style:'margin-top:auto;text-align:center'},el('p',{class:'suave pequeno',text:'O aprendizado vai no seu backup e vale nos dois celulares.'}),
        todas.length&&el('button',{type:'button',class:'link',text:'Esquecer tudo e recomeçar',onclick:run(async()=>{if(await ask({title:'Esquecer tudo?',body:'O app volta à regra inicial. Seus perfumes e a sua semana continuam iguais.',buttons:[{label:'Esquecer tudo',value:'ok',kind:'perigo'},{label:'Cancelar',value:'',kind:'neutro'}]})==='ok'){await A.esquecer(todas);toast('Aprendizado apagado.','Desfazer',()=>A.lembrar(todas))}})})));
  }
  refresh();return {node:[root],refresh};
}

// ---------- Clima e cidade ----------
export function clima(){
  const conf=C.estado.conf;let escolha=conf&&!conf.off?conf:null,achados=escolha?[escolha]:[],vez=0,relogio;
  const busca=el('input',{type:'search',autocomplete:'off',autocapitalize:'words',enterkeyhint:'search',placeholder:'Por exemplo, São Paulo'}),lista=el('div',{class:'bloco',role:'status'});
  const mostra=msg=>lista.replaceChildren(...(msg?[el('p',{class:'suave',text:msg})]:achados.map(c=>el('button',{type:'button',class:'cidade','aria-pressed':String(c===escolha),onclick:()=>{escolha=c;mostra()}},arrow(PIN,24),el('span',{},c.nome,c.local&&el('small',{text:c.local})),c===escolha?arrow(CERTO):el('span')))));
  async function procura(){
    const t=busca.value.trim(),n=++vez;if(t.length<3)return;mostra('Buscando…');
    try{const l=await C.buscarCidade(t);if(n!==vez)return;achados=l;escolha=l[0]||null;mostra(l.length?'':'Nenhuma cidade com esse nome.')}catch(e){if(n===vez)mostra(e.message)}
  }
  busca.addEventListener('input',()=>{clearTimeout(relogio);relogio=setTimeout(procura,600)});busca.addEventListener('keydown',e=>{if(e.key==='Enter'){clearTimeout(relogio);procura();busca.blur()}});
  mostra();
  return {node:[el('div',{class:'linha',style:'justify-content:flex-start'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back('inicio')},arrow('M15 5l-7 7 7 7')),el('h1',{class:'menor',text:'Clima'})),
    el('section',{class:'caixa'},el('h2',{text:'Sua cidade'}),field('Buscar cidade',busca),lista,btn('neutro',PIN,'Usar minha localização',run(async()=>{vez++;mostra('Procurando sua posição…');try{const c=await C.localizar();achados=[c];escolha=c;mostra()}catch(e){mostra(e.message)}}))),
    el('section',{class:'problema'},el('h2',{text:'O que sai do celular'}),el('p',{text:'Só a posição aproximada da cidade, para consultar o tempo no Open-Meteo. Seus perfumes não são enviados. A localização exata não é guardada.'})),
    el('div',{class:'bloco',style:'margin-top:auto'},btn('','','Salvar',run(async()=>{if(!escolha)return toast('Escolha uma cidade.');await C.salvar(escolha);toast(C.estado.erro||'Clima ligado.');back('inicio')})),
      el('button',{type:'button',class:'link',text:'Sugerir sem usar o clima',onclick:run(async()=>{await C.salvar({off:true});toast('Sugestões só pelo horário.');back('inicio')})}),
      el('a',{class:'versao',href:'https://open-meteo.com/',target:'_blank',rel:'noopener noreferrer',text:'Dados de clima: Open-Meteo.com, CC BY 4.0'}))],refresh(){},leave(){vez++;clearTimeout(relogio)}};
}

// ---------- Backup passo a passo ----------
const NOME='perfumes-backup',dono=()=>location.hostname.endsWith('.github.io')?location.hostname.split('.')[0]:'fjazevedoltda-hub';
const LISTA='https://github.com/settings/personal-access-tokens';
const LINK={repo:()=>`https://github.com/new?name=${NOME}&owner=${dono()}&visibility=private`,chave:()=>`${LISTA}/new?name=Perfumes&target_name=${dono()}&expires_in=366&contents=write`};
function problema(e){
  if(e.kind==='publico')return ['O repositório está público','Sua coleção ficaria visível para qualquer pessoa. No GitHub, abra Settings do perfumes-backup e, no fim da página, use Change visibility para mudar para Private.',`https://github.com/${dono()}/${NOME}/settings`];
  if(e.status===404)return ['A chave não abre o '+NOME,`No GitHub, toque na chave, em Edit, e em Repository access escolha ${NOME}. A chave continua a mesma. Se o repositório ainda não existe, volte ao passo 1.`,LISTA];
  if(e.status===403)return ['A chave não pode gravar','No GitHub, toque na chave, em Edit, e em Permissions mude Contents para Read and write. A chave continua a mesma.',LISTA];
  if(e.status===401)return ['Esta chave não vale mais','Ela venceu, foi apagada ou não foi copiada inteira. Crie outra e cole abaixo.',LINK.chave()];
  return ['Ainda não conectou',e.message,''];
}
const guia={erro:null,token:''}; // a chave fica só na memória até a conexão dar certo
export function guiado(){
  const root=el('div',{style:'display:contents'}),repo=()=>S.state.conf?.repo||dono()+'/'+NOME;let passo=S.state.conf&&S.state.kind!=='key'?4:Math.min(2,Number(pref('guia'))||1);
  if(passo<4&&S.state.conf&&!guia.erro){passo=2;guia.erro={status:S.state.status||404,message:S.state.error};guia.token=S.state.conf.token}
  const vai=n=>{passo=n;if(n<3)pref('guia',String(n));desenha();scrollTo(0,0)};
  const abre=(href,texto,cls='')=>el('a',{class:'btn '+cls,href,target:'_blank',rel:'noopener noreferrer',text:texto});
  async function conecta(){
    if(!guia.token.trim())return toast('Cole a chave do GitHub.');
    passo=3;desenha();
    try{await S.connect(repo(),guia.token);guia.erro=null;guia.token='';passo=4;desenha();S.sync().catch(()=>{})}
    catch(e){guia.erro=e;passo=2;desenha();scrollTo(0,0)}
  }
  function desenha(){
    const estado=n=>passo>n?{class:'feito1'}:passo===n?{'aria-current':'step'}:{};
    const li=(n,t,x)=>el('li',estado(n),el('i',{},passo>n?arrow(CERTO,20):String(n)),el('div',{},el('b',{text:t}),el('span',{class:'suave',text:x})));
    const passos=el('ol',{class:'passos'},li(1,'Criar o repositório',`Particular, com o nome ${NOME}`),li(2,'Dar acesso à chave',guia.erro&&passo===2?'Falta corrigir um ponto':'Só para esse repositório'),li(3,'Conectar e enviar',passo===3?'Conferindo com o GitHub…':'O app confere e faz o primeiro backup'));
    const token=el('input',{type:'text',class:'secreta',autocomplete:'off',autocapitalize:'off',autocorrect:'off',spellcheck:'false','data-1p-ignore':true,placeholder:'Cole a chave aqui',value:guia.token,oninput:()=>{guia.token=token.value}});
    let corpo=[];
    if(passo===1)corpo=[el('section',{class:'caixa'},el('p',{class:'texto',text:`O GitHub abre com o nome e a opção Private já preenchidos. Entre na conta ${dono()} e toque em Create repository.`})),el('div',{class:'bloco',style:'margin-top:auto'},abre(LINK.repo(),'Abrir no GitHub'),btn('neutro','','Já criei o repositório',()=>vai(2)))];
    if(passo===2&&guia.erro){const [t,x,href]=problema(guia.erro);
      corpo=[el('section',{class:'problema',role:'alert'},el('h2',{text:t}),el('p',{text:x})),field('Chave do GitHub',token),el('div',{class:'bloco',style:'margin-top:auto'},href&&abre(href,'Abrir no GitHub'),btn('neutro','','Já corrigi, testar de novo',conecta),el('button',{type:'button',class:'link',text:'Voltar ao passo 1',onclick:()=>{guia.erro=null;vai(1)}}))]}
    else if(passo===2)corpo=[el('section',{class:'caixa'},el('p',{class:'texto',text:'A página abre com nome, validade e permissão preenchidos. Falta só isto:'}),
        el('ol',{class:'instrucoes'},el('li',{},'Em Repository access, marque ',el('b',{text:'Only select repositories'}),'.'),el('li',{},'Escolha ',el('b',{text:NOME}),', e não o repositório do app.'),el('li',{},'Toque em ',el('b',{text:'Generate token'}),' e copie a chave.')),abre(LINK.chave(),'Abrir no GitHub'),field('Chave do GitHub',token)),
      el('div',{class:'bloco',style:'margin-top:auto'},btn('','','Conectar',conecta),el('button',{type:'button',class:'link',text:'Voltar ao passo 1',onclick:()=>vai(1)}))];
    if(passo===3)corpo=[el('section',{class:'caixa'},el('p',{class:'texto girando',role:'status',text:'Conectando…'}))];
    if(passo===4)corpo=[el('section',{class:'caixa',role:'status'},el('h2',{text:S.state.busy?'Enviando a coleção…':S.state.error?'Conectado, mas falta enviar':'Backup ligado'}),el('p',{class:'texto',text:S.state.error||'Daqui em diante, cada alteração vai sozinha para o seu repositório particular. No outro celular, repita este passo a passo com o mesmo repositório.'}),S.state.expires&&el('p',{class:'suave',text:'A chave vale até '+S.state.expires.split('-').reverse().join('/')+'.'})),
      el('div',{class:'bloco',style:'margin-top:auto'},btn('','','Ir para o Início',()=>go('inicio',{replace:true})))];
    root.replaceChildren(el('div',{class:'linha',style:'justify-content:flex-start'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back('ajustes')},arrow('M15 5l-7 7 7 7')),el('h1',{class:'menor',text:'Ligar o backup'})),passos,...corpo);
  }
  desenha();
  return {node:[root],refresh(){if(passo===4)desenha()}};
}
