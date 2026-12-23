// Tela Início (perfume do dia, semana, pouco usados) e passo a passo do backup
import {el,plural,stamp,daysAgo,daysBetween} from './util.js';
import * as D from './dados.js';
import * as S from './sync.js';
import {go,back,toast,fail,ask,frame,arrow} from './ui.js';
import {btn,run,field,revisao,pref,dataCurta,CERTO} from './telas.js';

// ---------- Início ----------
const SEMANA=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],DIAS=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const data=d=>new Date(d+'T12:00');
const mistura=t=>[...t].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
function sinal(){
  const s=S.state,dias=s.expires?daysBetween(stamp(),s.expires):99;let t='Tudo salvo',ok=true,para='ajustes';
  if(!s.conf){t='Ligar backup';ok=false;para='guiado'}
  else if(s.kind==='key'){t='Corrigir backup';ok=false;para='guiado'}
  else if(s.busy)t='Sincronizando…';
  else if(s.error||s.dirty){t='Falta enviar';ok=false}
  else if(dias<=10){t=dias<1?'Chave vence hoje':'Chave vence em '+plural(dias,'dia','dias');ok=false;para='guiado'}
  return el('button',{type:'button',class:'sinal'+(ok?' ok':''),onclick:()=>go(para)},ok&&!s.busy&&arrow(CERTO,18),t);
}
// Anotar ou corrigir o que foi usado em um dia
async function noDia(dia){
  const usados=D.usadosEm(dia),livres=D.list('colecao').filter(p=>!usados.includes(p)).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const s=el('select',{},el('option',{value:'',text:'Escolher perfume'}),livres.map(p=>el('option',{value:p.id,text:[p.nome,p.marca].filter(Boolean).join(', ')})));
  const r=await ask({cls:'folha',title:dia===stamp()?'Hoje':`${DIAS[data(dia).getDay()]}, ${dataCurta(dia)}`,
    body:[usados.length?'Você usou '+usados.map(p=>p.nome).join(' e ')+'.':'Nenhum perfume anotado.',...(livres.length?[field('Anotar perfume',s)]:[])],
    buttons:[...(livres.length?[{label:'Anotar',value:'ok'}]:[]),...(usados.length?[{label:usados.length>1?'Desmarcar todos':'Desmarcar',value:'tirar',kind:'perigo'}]:[]),{label:'Cancelar',value:'',kind:'neutro'}]});
  if(r==='ok'){if(!s.value)return toast('Escolha um perfume para anotar.');await D.usar(s.value,true,dia);toast('Uso anotado.')}
  if(r==='tirar'){for(const p of usados)await D.usar(p.id,false,dia);toast('Uso desmarcado.','Desfazer',async()=>{for(const p of usados)await D.usar(p.id,true,dia)})}
}
export function inicio(){
  let vez=0,fila='';const root=el('div',{style:'display:contents'});
  function refresh(){
    const hoje=stamp(),h=new Date().getHours(),todos=D.list('colecao'),ultimo=p=>D.diasDeUso(p).at(-1)||'';
    const topo=[revisao(),el('div',{class:'linha'},el('h1',{class:'medio',text:h<5?'Boa noite':h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'}),sinal())];
    if(!todos.length){root.replaceChildren(...topo,el('div',{class:'vazio'},frame({familia:'Âmbar',id:'b'},96),el('h2',{text:'Comece pela primeira foto'}),el('p',{text:'Fotografe um frasco e o app preenche nome, marca, volume e notas.'}),el('a',{class:'btn',href:'#novo',text:'Adicionar perfume'}),!S.state.conf&&el('button',{type:'button',class:'link',text:'Já uso em outro celular',onclick:()=>go('guiado')})));return}
    // Primeiro os de hoje; depois os parados há mais tempo. Empates mudam de um dia para o outro.
    const usados=D.usadosEm(hoje).filter(p=>p.lista==='colecao'),resto=todos.filter(p=>!usados.includes(p)).sort((a,b)=>ultimo(a).localeCompare(ultimo(b))||mistura(hoje+a.id)-mistura(hoje+b.id)),ordem=[...usados,...resto];
    const chave=usados.map(p=>p.id).join();if(chave!==fila){fila=chave;vez=0}
    const p=ordem[vez%ordem.length],usado=usados.includes(p),n=D.diasDeUso(p).length,parado=n?daysBetween(ultimo(p),hoje):0;
    const motivo=usado?'Anotado na sua semana.':!n?'Você ainda não anotou nenhum uso.':parado===1?'Você usou ontem.':`Você não usa há ${parado} dias.`;
    const cartao=el('section',{class:'hoje'},el('a',{href:'#ficha/'+p.id},frame(p,112),el('div',{},el('small',{text:usado?'Perfume de hoje':'Que tal hoje?'}),el('h2',{text:p.nome}),el('p',{text:motivo}))),
      el('div',{class:'par'},btn('ambar','',usado?'Desmarcar':'Usei hoje',run(()=>D.usar(p.id,!usado))),btn('escuro','','Ver outro',()=>{vez++;refresh()},{disabled:ordem.length<2})));
    const semana=el('div',{class:'semana'},[6,5,4,3,2,1,0].map(i=>{const d=daysAgo(i),u=D.usadosEm(d);
      return el('button',{type:'button',class:i?'':'atual','aria-label':`${i?DIAS[data(d).getDay()]+', '+dataCurta(d):'Hoje'}: ${u.map(x=>x.nome).join(' e ')||'nada anotado'}`,onclick:()=>noDia(d).catch(fail)},u.length?frame(u[0],36):el('span',{class:'nada'}),i?SEMANA[data(d).getDay()]:'Hoje')}));
    const poucos=resto.filter(x=>x!==p).sort((a,b)=>D.diasDeUso(a).length-D.diasDeUso(b).length||a.nome.localeCompare(b.nome)).slice(0,2);
    root.replaceChildren(...topo,cartao,el('section',{class:'bloco'},el('h2',{text:'Sua semana'}),semana),
      ...(poucos.length?[el('section',{class:'bloco'},el('div',{class:'linha'},el('h2',{text:'Pouco usados'}),el('a',{class:'link',href:'#colecao',style:'display:flex;align-items:center;margin:-10px 0',text:'Ver coleção'})),
        el('div',{class:'par poucos'},poucos.map(x=>el('a',{href:'#ficha/'+x.id},frame(x,52),el('span',{},el('strong',{text:x.nome}),el('span',{class:'suave',text:D.diasDeUso(x).length?plural(D.diasDeUso(x).length,'uso','usos'):'Sem uso anotado'}))))))]:[]));
  }
  refresh();return {node:[root],refresh};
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
  if(passo<4&&S.state.conf&&!guia.erro){passo=2;guia.erro={status:/venceu/.test(S.state.error)?401:/permissão/.test(S.state.error)?403:404,message:S.state.error};guia.token=S.state.conf.token}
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
