// As telas do app. Cada função devolve {node, refresh}: refresh atualiza sem perder o que está sendo digitado.
import {el,norm,parseMoney,money,moneyInput,plural,splitNotes,when,shrinkPhoto} from './util.js';
import * as D from './dados.js';
import * as S from './sync.js';
import * as IA from './ia.js';
import * as F from './arquivo.js';
import {AJUDA} from './ajuda.js';
import {go,back,leaveTo,toast,fail,ask,confirmBox,frame,arrow} from './ui.js';

const byName=(a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{sensitivity:'base'});
const sub=p=>[p.marca,p.ml?p.ml.toLocaleString('pt-BR')+' ml':''].filter(Boolean).join(', ');
const sum=l=>Math.round(l.reduce((s,p)=>s+(p.preco||0),0)*100)/100;
const field=(label,input,extra)=>el('label',{class:'campo'},label,input,extra);
const run=f=>async e=>{const b=e?.currentTarget;if(b?.disabled)return;if(b)b.disabled=true;try{await f(e)}catch(x){fail(x)}finally{if(b)b.disabled=false}};

// ---------- 1. Coleção ----------
const filtro={texto:'',familia:''};
export function colecao(){
  const total=el('div',{class:'total'}),chips=el('div',{class:'chips',role:'group','aria-label':'Família'}),grade=el('div',{class:'grade'}),vazio=el('div');
  const busca=el('input',{type:'search','aria-label':'Buscar perfume',placeholder:'Buscar por nome, marca ou nota',enterkeyhint:'search',autocomplete:'off',value:filtro.texto,oninput:()=>{filtro.texto=busca.value;cards()}});
  const caixa=el('label',{class:'busca'},el('svg',{class:'traco',viewBox:'0 0 24 24',width:20,height:20,'aria-hidden':'true'},el('circle',{cx:11,cy:11,r:7}),el('path',{d:'M16.5 16.5 21 21'})),busca);
  function cards(){
    const all=D.list('colecao').sort(byName),words=norm(filtro.texto).split(/\s+/).filter(Boolean);
    const show=all.filter(p=>(!filtro.familia||p.familia===filtro.familia)&&words.every(w=>norm([p.nome,p.marca,p.familia,...p.notas.topo,...p.notas.coracao,...p.notas.fundo].join(' ')).includes(w)));
    grade.replaceChildren(...show.map(p=>el('a',{class:'cartao',href:'#ficha/'+p.id},frame(p,124),el('div',{},el('strong',{text:p.nome}),el('span',{class:'suave',text:sub(p)}),p.preco!==null&&el('b',{text:money(p.preco)})))));
    vazio.replaceChildren();
    if(!all.length)vazio.append(el('div',{class:'vazio'},frame({familia:'Âmbar',id:'b'},96,'','' ),el('h2',{text:'Sua coleção começa aqui'}),el('p',{text:'Tire a foto de um frasco e guarde as notas e o valor.'}),el('a',{class:'btn',href:'#novo',text:'Adicionar perfume'}),
      !S.state.conf&&el('a',{class:'link',href:'#conexoes',style:'display:flex;align-items:center',text:'Já uso em outro celular'})));
    else if(!show.length)vazio.append(el('div',{class:'vazio'},el('p',{text:'Nenhum perfume encontrado com esta busca.'}),el('button',{class:'link',type:'button',text:'Limpar busca',onclick:()=>{filtro.texto=filtro.familia=busca.value='';refresh()}})));
  }
  function refresh(){
    const all=D.list('colecao'),fams=Object.keys(D.FAMILIAS).filter(f=>all.some(p=>p.familia===f)),sem=all.filter(p=>p.preco===null).length;
    if(!fams.includes(filtro.familia))filtro.familia='';
    total.hidden=caixa.hidden=!all.length;chips.hidden=!fams.length;
    total.replaceChildren(el('div',{},el('small',{text:sem?`Total pago (${sem} sem valor)`:'Total pago'}),el('span',{class:'num',text:money(sum(all))})),el('b',{text:plural(all.length,'perfume','perfumes')}));
    chips.replaceChildren(...['',...fams].map(f=>el('button',{type:'button','aria-pressed':String(f===filtro.familia),text:f||'Todos',onclick:()=>{filtro.familia=f;const x=chips.scrollLeft;refresh();chips.scrollLeft=x}})));
    cards();
  }
  refresh();return {node:[el('h1',{text:'Minha coleção'}),total,caixa,chips,grade,vazio],refresh};
}

// ---------- 2. Ficha ----------
const NIVEIS=[['topo','Topo','O primeiro cheiro, logo ao aplicar','#F0C062','M63 0 84 84H42z'],['coracao','Coração','Aparece quando o topo evapora','#5FA3AE','M41 0h44l21 84H20z'],['fundo','Fundo','O que fica na pele por mais tempo','#7A4A1E','M19 0h88l19 84H0z']];
export function ficha(id){
  if(!D.get(id))return null;
  let aberto='';const box=el('div',{style:'display:contents'});
  function refresh(){
    const p=D.get(id);if(!p){go('colecao',{replace:true});return}
    const edit=()=>go('editar/'+id),tem=NIVEIS.some(n=>p.notas[n[0]].length);
    const valor=(t,v,vago)=>v!==null?el('div',{class:'valor'},el('small',{text:t}),el('span',{class:'num',text:v})):el('button',{type:'button',class:'valor',onclick:edit},el('small',{text:t}),el('span',{class:'num vago',text:vago}));
    const capa=frame(p,216,'capa');
    capa.append(el('div',{class:'barra'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back(p.lista)},arrow('M15 5l-7 7 7 7')),el('button',{type:'button',class:'editar',text:'Editar',onclick:edit})));
    box.replaceChildren(capa,
      el('div',{},el('h1',{style:'font-size:30px;line-height:34px',text:p.nome}),el('span',{class:'suave',text:[sub(p),p.familia.toLowerCase()].filter(Boolean).join(', ')})),
      p.lista==='colecao'&&el('div',{class:'estrelas',role:'group','aria-label':'Minha nota'},[1,2,3,4,5].map(i=>el('button',{type:'button','aria-label':`Nota ${i} de 5`,'aria-pressed':String(i<=p.nota),onclick:run(async()=>{const a=D.get(id);await D.save({...a,nota:a.nota===i?0:i})})},
        el('svg',{viewBox:'0 0 24 24',width:26,height:26,'aria-hidden':'true',stroke:'#8A5410','stroke-width':1.6,'stroke-linejoin':'round',fill:i<=p.nota?'#F0C062':'none'},el('path',{d:'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.100 6.300L12 17.400l-5.600 3 1.100-6.300L3 9.700l6.200-.9z'}))))),
      p.lista==='colecao'?el('div',{class:'par'},valor('Valor pago',p.preco===null?null:money(p.preco),'Informar'),valor('Valor atual',p.atual===null?null:money(p.atual),'Informar')):
        el('div',{class:'par'},valor('Preço',p.preco===null?null:money(p.preco),'Informar'),valor('Prioridade',p.prioridade[0].toUpperCase()+p.prioridade.slice(1))),
      p.lista==='desejos'&&el('button',{type:'button',class:'btn',text:'Comprei',onclick:()=>comprei(p)}),
      el('h2',{text:'Pirâmide olfativa'}),
      tem?el('div',{class:'piramide'},NIVEIS.map(([k,nome,expl,cor,d])=>el('button',{type:'button','aria-pressed':String(aberto===k),onclick:()=>{aberto=aberto===k?'':k;refresh()}},
        el('svg',{viewBox:'0 0 126 84',preserveAspectRatio:'none','aria-hidden':'true'},el('path',{d,fill:cor})),el('span',{},el('b',{text:nome}),aberto===k?expl:p.notas[k].join(', ')||'Sem notas'))))
        :el('div',{class:'caixa'},el('p',{class:'suave',text:'As notas deste perfume ainda não foram preenchidas.'}),el('button',{type:'button',class:'btn neutro',text:'Preencher notas',onclick:edit})),
      p.obs&&el('h2',{text:'Observações'}),p.obs&&el('p',{class:'obs',text:p.obs}));
    [...box.childNodes].forEach(n=>{if(n.nodeType===3)n.remove()});
  }
  refresh();return {node:[box],refresh};
}

// ---------- 3. Adicionar e editar ----------
let draft=null; // rascunho em memória: o botão Voltar por engano não perde o que foi digitado
const VAZIO={lista:'colecao',nome:'',marca:'',ml:null,preco:null,atual:null,familia:'',nota:0,prioridade:'média',notas:{topo:[],coracao:[],fundo:[]},obs:'',foto:''};
export const leavingForm=to=>{const d=draft;if(!d||!d.sujo||d.rota===to)return;toast('Perfume não salvo.','Continuar',()=>{d.volta=true;draft=d;go(d.rota)})};
export function form(rota,id,lista){
  const p=id?D.get(id):{...VAZIO,lista:lista||'colecao'};if(!p)return null;
  if(!(draft&&draft.rota===rota&&draft.volta))draft={rota,sujo:false,url:'',buf:undefined,dica:'',alerta:false,v:{lista:p.lista,nome:p.nome,marca:p.marca,ml:p.ml?String(p.ml).replace('.',','):'',preco:moneyInput(p.preco),atual:moneyInput(p.atual),familia:p.familia,prioridade:p.prioridade,obs:p.obs,topo:p.notas.topo.join(', '),coracao:p.notas.coracao.join(', '),fundo:p.notas.fundo.join(', ')}};
  const d=draft,v=d.v;d.volta=false;let vivo=true,pedido=0;
  const bind=(k,n)=>{n.value=v[k];n.addEventListener('input',()=>{v[k]=n.value;d.sujo=true;n.removeAttribute('aria-invalid');n.parentNode.querySelector('.erro')?.remove()});return n};
  const inp=(k,props={})=>bind(k,el('input',{autocomplete:'off',...props}));
  const sel=(k,opts)=>{const n=el('select',{},opts.map(([a,b])=>el('option',{value:a,text:b})));return bind(k,n)};
  const I={nome:inp('nome',{maxlength:120,autocapitalize:'words',enterkeyhint:'next'}),marca:inp('marca',{maxlength:80,autocapitalize:'words'}),ml:inp('ml',{inputmode:'decimal',placeholder:'100'}),preco:inp('preco',{inputmode:'decimal',placeholder:'0,00'}),atual:inp('atual',{inputmode:'decimal',placeholder:'0,00'}),
    familia:sel('familia',[['','Escolher'],...Object.keys(D.FAMILIAS).map(f=>[f,f])]),prioridade:sel('prioridade',D.PRIORIDADES.map(x=>[x,x[0].toUpperCase()+x.slice(1)])),obs:bind('obs',el('textarea',{rows:3,maxlength:1000}))};
  const N={};for(const [k] of NIVEIS)N[k]=bind(k,el('textarea',{rows:1,placeholder:'Separe por vírgulas',maxlength:600,autocapitalize:'sentences'}));
  const set=(k,t)=>{v[k]=t;(I[k]||N[k]).value=t};

  // Foto
  const quadro=el('div',{style:'display:grid'}),atualiza=()=>{quadro.replaceChildren(frame({id:id||'novo',nome:v.nome,familia:v.familia,foto:d.buf===undefined?p.foto:''},92,'',d.url));tira.hidden=!(d.buf||(d.buf===undefined&&p.foto))};
  const pega=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;
    try{const buf=await shrinkPhoto(f);if(d.url)URL.revokeObjectURL(d.url);d.buf=buf;d.url=URL.createObjectURL(new Blob([buf],{type:'image/jpeg'}));d.sujo=true;atualiza();
      if(!v.nome.trim()&&!temNotas()&&navigator.onLine!==false&&await IA.hasKey())identifica()}catch(x){fail(x)}};
  const camera=el('input',{type:'file',accept:'image/*',capture:'environment',class:'arq',tabindex:-1,'aria-hidden':'true',onchange:pega}),galeria=el('input',{type:'file',accept:'image/*',class:'arq',tabindex:-1,'aria-hidden':'true',onchange:pega});
  const tira=el('button',{type:'button',class:'link',text:'Remover foto',onclick:()=>{d.buf=null;d.url='';d.sujo=true;atualiza()}});

  // Pirâmide
  const temNotas=()=>NIVEIS.some(([k])=>v[k].trim());
  const acao=el('button',{type:'button',class:'link',onclick:()=>{if(temNotas()){NIVEIS.forEach(([k])=>set(k,''));d.dica='';d.alerta=false;d.sujo=true;mostra()}else identifica()}}),dica=el('p',{class:'dica',role:'status'});
  let ocupado=false;
  // Altura da linha acompanha o texto (o iPhone não faz isso sozinho).
  const ajusta=()=>requestAnimationFrame(()=>Object.values(N).forEach(n=>{n.style.height='auto';n.style.height=Math.max(48,n.scrollHeight)+'px'}));
  const mostra=()=>{ajusta();acao.disabled=ocupado;acao.textContent=ocupado?'Identificando…':temNotas()?'Limpar':'Identificar com IA';acao.classList.toggle('girando',ocupado);
    dica.textContent=ocupado?'Procurando o perfume e as notas.':d.dica||(temNotas()?'Toque em uma linha para corrigir.':'')||'Tire uma foto ou preencha nome e marca e toque em Identificar com IA. Você também pode digitar as notas.';dica.classList.toggle('alerta',!ocupado&&d.alerta)};
  Object.values(N).forEach(n=>n.addEventListener('input',()=>{d.dica=d.alerta?'':d.dica;d.alerta=false;mostra()}));
  async function identifica(){
    const buf=d.buf===undefined?(p.foto?await D.getPhoto(p.foto):null):d.buf;
    if(!v.nome.trim()&&!buf){toast('Tire uma foto ou escreva o nome do perfume.');I.nome.focus();return}
    if(!await IA.hasKey()){const ok=await confirmBox('Conectar a IA','Para identificar a pirâmide, cole a chave gratuita do Gemini em Conexões. O que você preencheu aqui fica guardado.','Ir para Conexões');if(ok&&vivo){d.volta=true;go('conexoes')}return}
    const n=++pedido;ocupado=true;mostra();
    try{const r=await IA.identify({nome:v.nome.trim(),marca:v.marca.trim(),foto:buf});if(n!==pedido)return;
      if(!r.achou){d.dica='A IA não reconheceu este perfume. Confira nome e marca ou digite as notas.';d.alerta=true}
      else{if(!v.nome.trim())set('nome',r.nome);if(!v.marca.trim())set('marca',r.marca);if(!v.familia)set('familia',r.familia);
        if(!temNotas())NIVEIS.forEach(([k])=>set(k,r[k].join(', ')));d.sujo=true;d.alerta=r.certeza!=='alta';
        d.dica=d.alerta?'A IA não tem certeza. Confira o nome e as notas antes de salvar.':'Preenchida pela IA, que pode errar. Confira e toque em uma linha para corrigir.';if(vivo)atualiza()}
    }catch(x){if(n!==pedido)return;d.dica=x.message;d.alerta=true}
    finally{if(n===pedido){ocupado=false;mostra()}}
  }

  // Já tenho / Quero comprar
  const ja=el('button',{type:'button',text:'Já tenho',onclick:()=>troca('colecao')}),quero=el('button',{type:'button',text:'Quero comprar',onclick:()=>troca('desejos')});
  const salvar=el('button',{type:'button',class:'btn'}),fAtual=field('Valor atual (R$)',I.atual),fPrior=field('Prioridade',I.prioridade);
  const troca=l=>{if(v.lista!==l)d.sujo=true;v.lista=l;ja.setAttribute('aria-pressed',l==='colecao');quero.setAttribute('aria-pressed',l==='desejos');fAtual.hidden=l!=='colecao';fPrior.hidden=l!=='desejos';salvar.textContent=id?'Salvar alterações':l==='colecao'?'Salvar na coleção':'Salvar nos desejos'};
  const erro=(k,msg)=>{const n=I[k];n.setAttribute('aria-invalid','true');if(!n.parentNode.querySelector('.erro'))n.parentNode.append(el('span',{class:'erro',text:msg}));if(n.closest('details'))n.closest('details').open=true;n.focus()};
  salvar.addEventListener('click',run(async()=>{
    if(!v.nome.trim())return erro('nome','Escreva o nome');
    const num={};for(const k of ['atual','preco','ml']){num[k]=parseMoney(v[k]);if(Number.isNaN(num[k]))return erro(k,'Use só números')}
    if(!id&&D.all().some(x=>!x.excluido&&norm(x.nome)===norm(v.nome)&&norm(x.marca)===norm(v.marca)&&x.ml===num.ml)&&!await confirmBox('Perfume repetido','Já existe um perfume com este nome, marca e tamanho.','Salvar mesmo assim'))return;
    const base=id?D.get(id)||p:p;let foto=base.foto;if(d.buf===null)foto='';else if(d.buf)foto=await D.putPhoto(d.buf);
    await D.save({...base,id,lista:v.lista,nome:v.nome,marca:v.marca,...num,familia:v.familia,prioridade:v.prioridade,obs:v.obs,foto,notas:{topo:splitNotes(v.topo),coracao:splitNotes(v.coracao),fundo:splitNotes(v.fundo)}});
    pedido++;draft=null;toast(id?'Alterações salvas.':v.lista==='colecao'?'Perfume salvo na coleção.':'Perfume salvo nos desejos.');leaveTo(id?'ficha/'+id:v.lista);
  }));
  const excluir=id&&el('button',{type:'button',class:'btn perigo',text:'Excluir perfume',onclick:run(async()=>{
    const cur=D.get(id);if(!cur||!await confirmBox('Excluir perfume?',`${cur.nome} sai dos dois celulares.`,'Excluir','perigo'))return;
    await D.remove(id);draft=null;go(cur.lista,{replace:true});toast('Perfume excluído.','Desfazer',()=>D.save(cur))})});

  const mais=el('details',{open:!!id},el('summary',{text:'Mais detalhes'}),el('div',{},el('div',{class:'par'},field('Família',I.familia),fAtual,fPrior),field('Observações',I.obs)));
  troca(v.lista);atualiza();mostra();
  return {node:[el('div',{class:'linha'},el('h1',{class:'menor',text:id?'Editar perfume':'Novo perfume'}),el('button',{type:'button',class:'link',style:'color:var(--suave);font-size:16px',text:'Cancelar',onclick:()=>back(p.lista)})),
    el('div',{class:'fotoform'},quadro,el('div',{},el('button',{type:'button',class:'btn branco',text:'Tirar foto',onclick:()=>camera.click()}),el('button',{type:'button',class:'btn branco',text:'Escolher da galeria',onclick:()=>galeria.click()}),tira,camera,galeria)),
    el('div',{class:'par'},field('Nome',I.nome),field('Marca',I.marca),field('Tamanho (ml)',I.ml),field('Valor (R$)',I.preco)),
    el('div',{class:'dupla',role:'group','aria-label':'Onde guardar'},ja,quero),
    el('section',{class:'caixa notas'},el('div',{class:'linha'},el('h2',{style:'font-size:19px',text:'Pirâmide olfativa'}),acao),NIVEIS.map(([k,nome])=>el('label',{class:'nota'},nome,N[k])),dica),
    mais,excluir,el('div',{class:'fixo'},salvar)].filter(Boolean),refresh(){},leave(){vivo=false}};
}

// ---------- 4. Desejos ----------
async function comprei(p){
  const pago=el('input',{inputmode:'decimal',autocomplete:'off',placeholder:'0,00',value:moneyInput(p.preco)});
  const r=await ask({title:'Você comprou!',body:[`${p.nome} vai para a sua coleção.`,field('Quanto você pagou? (R$)',pago)],buttons:[{label:'Passar para a coleção',value:'ok'},{label:'Cancelar',value:'',kind:'neutro'}]});
  if(r!=='ok')return;
  const v=parseMoney(pago.value),cur=D.get(p.id);if(!cur)return;if(Number.isNaN(v))return toast('Use só números no valor.');
  try{await D.save({...cur,lista:'colecao',preco:v});toast(p.nome+' foi para a coleção.','Desfazer',()=>D.save(cur))}catch(e){fail(e)}
}
export function desejos(){
  const total=el('div',{class:'total claro'}),lista=el('div',{style:'display:contents'});
  function refresh(){
    const all=D.list('desejos').sort((a,b)=>D.PRIORIDADES.indexOf(a.prioridade)-D.PRIORIDADES.indexOf(b.prioridade)||byName(a,b)),sem=all.filter(p=>p.preco===null).length;
    total.hidden=!all.length;
    total.replaceChildren(el('div',{},el('small',{text:sem?`Para comprar todos (${sem} sem preço)`:'Para comprar todos'}),el('span',{class:'num',text:money(sum(all))})),el('b',{text:plural(all.length,'perfume','perfumes')}));
    lista.replaceChildren(...(all.length?all.map(p=>el('div',{class:'item'},el('a',{href:'#ficha/'+p.id,style:'display:grid','aria-label':'Abrir '+p.nome},frame(p,78)),
      el('div',{class:'info'},el('a',{href:'#ficha/'+p.id},el('strong',{text:p.nome}),el('span',{class:'suave',text:sub(p)}),el('span',{class:'suave',text:'Prioridade '+p.prioridade})),
        el('div',{class:'pe'},el('span',{class:'num',text:p.preco===null?'Sem preço':money(p.preco)}),el('button',{type:'button',class:'pilula',text:'Comprei',onclick:()=>comprei(p)})))))
      :[el('div',{class:'vazio'},el('h2',{text:'Nenhum desejo ainda'}),el('p',{text:'Guarde aqui os perfumes que quer comprar, com preço e prioridade.'}),el('a',{class:'btn',href:'#novo/desejos',text:'Adicionar desejo'}))]));
  }
  refresh();return {node:[el('h1',{text:'Quero comprar'}),total,lista],refresh};
}

// ---------- 5. Backup ----------
async function restaura(src,origem){
  const v=await ask({title:'Restaurar backup',body:[`${origem} tem ${plural(src.perfumes.filter(p=>!p.excluido).length,'perfume','perfumes')}.`+(src.ignored?` ${plural(src.ignored,'item inválido será ignorado','itens inválidos serão ignorados')}.`:''),
    'Juntar traz o que falta e mantém o que você já tem. Substituir deixa a coleção exatamente como no backup, nos dois celulares.'],
    buttons:[{label:'Juntar',value:'juntar'},{label:'Substituir tudo',value:'trocar',kind:'branco'},{label:'Cancelar',value:'',kind:'neutro'}]});
  if(!v)return;toast('Restaurando…');
  const antes=D.liveCopy();await src.photos();S.allowOverwrite();
  await (v==='trocar'?D.replaceAll(src.perfumes):D.joinFile(src.perfumes));
  toast('Backup restaurado.','Desfazer',()=>D.replaceAll(antes));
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
    if(!s.conf){t='Só neste celular';x='Conecte ao GitHub para ter backup automático e usar a coleção nos dois celulares.';b='Conectar ao GitHub';act=()=>go('conexoes')}
    else if(s.busy){t='Sincronizando…';x='Pode continuar usando o app.'}
    else if(s.kind==='key'){t='Precisa de atenção';x=s.error;b='Abrir Conexões';act=()=>go('conexoes')}
    else if(s.error){t=s.dirty?'Falta enviar':'Não sincronizado';x=s.error;b='Tentar de novo'}
    else if(s.dirty){t='Falta enviar';x='Há alterações salvas só neste celular.'}
    else{t='Tudo salvo';x=`Sincronizado ${when(s.last)}. ${plural(n.length,'perfume','perfumes')} e ${plural(f,'foto','fotos')}.`}
    estado.replaceChildren(el('div',{},el('h2',{text:t}),el('p',{text:x})),el('button',{type:'button',class:'btn ambar',text:b,disabled:s.busy,onclick:act}));
    autoBox.hidden=hist.hidden=!s.conf;auto.setAttribute('aria-checked',String(s.auto));lista();
  }
  const salvar=run(async()=>{
    toast('Preparando o arquivo…');const b=await F.build();
    const mb=(b.file.size/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1});
    const r=await new Promise(done=>{const ok=el('button',{type:'button',class:'btn',text:'Salvar arquivo'});let feito='';
      ok.addEventListener('click',()=>{F.deliver(b.file).then(m=>{feito=m;d.close()}).catch(e=>{fail(e);d.close()})});
      const d=el('dialog',{'aria-label':'Arquivo pronto'},el('div',{class:'corpo'},el('h2',{text:'Arquivo pronto'}),el('p',{text:`${plural(b.perfumes,'perfume','perfumes')} e ${plural(b.fotos,'foto','fotos')}, ${mb} MB. Guarde em Arquivos, no OneDrive ou onde preferir.`}),el('div',{class:'botoes'},ok,el('button',{type:'button',class:'btn neutro',text:'Cancelar',onclick:()=>d.close()}))));
      d.addEventListener('close',()=>{d.remove();done(feito)});document.body.append(d);d.showModal()});
    if(r)toast(r);
  });
  refresh();
  return {node:[el('h1',{text:'Backup'}),estado,autoBox,
    el('div',{class:'par'},el('button',{type:'button',class:'acao',onclick:salvar},el('b',{text:'Salvar arquivo'}),el('span',{class:'suave pequeno',text:'Guarda dados e fotos no celular ou na nuvem'})),
      el('button',{type:'button',class:'acao',onclick:()=>arq.click()},el('b',{text:'Restaurar'}),el('span',{class:'suave pequeno',text:'Recupera tudo de um arquivo salvo'}))),arq,
    el('a',{class:'ir linha',href:'#conexoes'},'Conexões do GitHub e da IA',arrow('M9 5l7 7-7 7',20)),hist,el('p',{class:'versao',text:'Meus Perfumes '+self.APP_VERSION})],refresh};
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
  testa(bi,ei,async()=>{await IA.connect(chave.value||(await D.getConf('gemini'))?.key||'');chave.value='';toast('IA conectada.')});
  async function refresh(){
    const g=S.state.conf,ruim=S.state.kind==='key',i=await IA.hasKey();
    sg.textContent=g?ruim?'Verifique a chave':'Conectado':'Não conectado';sg.classList.toggle('ok',!!g&&!ruim);token.placeholder=g?'Chave salva':'Cole a chave aqui';rg.hidden=!g;
    val.hidden=!(g&&S.state.expires);val.textContent='Chave válida até '+S.state.expires.split('-').reverse().join('/');
    si.textContent=i?'Conectada':'Não conectada';si.classList.toggle('ok',i);chave.placeholder=i?'Chave salva':'Cole a chave aqui';ri.hidden=!i;
  }
  refresh();
  const pe=(k,r)=>el('div',{class:'linha',style:'margin:-6px 0 -8px'},el('button',{type:'button',class:'link',text:'Como criar esta chave',onclick:()=>ajuda(k)}),r);
  return {node:[el('div',{class:'linha',style:'justify-content:flex-start'},el('button',{type:'button',class:'redondo','aria-label':'Voltar',onclick:()=>back('backup')},arrow('M15 5l-7 7 7 7')),el('h1',{class:'menor',text:'Conexões'})),
    el('p',{style:'color:var(--texto)',text:'Cole cada chave uma vez. Elas ficam só neste celular e não entram no backup.'}),
    el('section',{class:'caixa'},el('div',{class:'linha'},el('h2',{text:'Backup no GitHub'}),sg),field('Repositório particular',repo),field('Chave do GitHub',token),val,eg,bg,pe('github',rg)),
    el('section',{class:'caixa'},el('div',{class:'linha'},el('h2',{text:'IA da pirâmide'}),si),field('Chave do Gemini',chave),ei,bi,pe('gemini',ri))],refresh};
}
