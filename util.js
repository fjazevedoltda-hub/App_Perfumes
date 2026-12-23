// Funções de apoio: textos, valores, datas, criação de elementos e redução de fotos
export const $=id=>document.getElementById(id);
export const uid=()=>crypto.randomUUID?crypto.randomUUID():[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
export const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const IS_IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

// Cria elementos sem usar HTML em texto (nomes digitados nunca viram código).
export function el(tag,props={},...kids){
  const svg=['svg','path','rect','circle'].includes(tag);
  const n=svg?document.createElementNS('http://www.w3.org/2000/svg',tag):document.createElement(tag);
  for(const [k,v] of Object.entries(props)){
    if(v===undefined||v===null||v===false)continue;
    if(k.startsWith('on'))n.addEventListener(k.slice(2),v);
    else if(k==='text')n.textContent=v;
    else if(k==='value')n.value=v;
    else if(k==='style')n.style.cssText=v;
    else n.setAttribute(k,v===true?'':v);
  }
  n.append(...kids.flat().filter(x=>x!==null&&x!==undefined&&x!==false));
  return n;
}

// "1.090,50", "1090.5", "1.090" e "1,090.50" viram número; vazio vira null; texto inválido vira NaN.
export function parseMoney(t){
  let s=String(t??'').replace(/[R$\s\u00a0]/g,'');if(!s)return null;
  if(!/^[\d.,]+$/.test(s))return NaN;
  if(/^\d{1,3}(,\d{3})+\.\d+$/.test(s))s=s.replace(/,/g,''); // formato dos Estados Unidos
  else if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  const n=Number(s);return Number.isFinite(n)?Math.round(n*100)/100:NaN;
}
export const money=n=>n===null||n===undefined?'':'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
export const moneyInput=n=>n===null||n===undefined?'':n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
export const plural=(n,um,varios)=>n+' '+(n===1?um:varios);
export const splitNotes=t=>String(t||'').split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean).slice(0,20).map(s=>s.slice(0,60));

const pad=n=>String(n).padStart(2,'0');
export const stamp=(d=new Date())=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
// Dias entre duas datas AAAA-MM-DD, e data de N dias atrás
export const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00Z')-Date.parse(a+'T00:00Z'))/864e5);
export const daysAgo=n=>{const d=new Date();d.setDate(d.getDate()-n);return stamp(d)};
export function when(t){
  const d=new Date(t),h=pad(d.getHours())+':'+pad(d.getMinutes()),y=new Date();y.setDate(y.getDate()-1);
  if(stamp(d)===stamp())return 'hoje, às '+h;if(stamp(d)===stamp(y))return 'ontem, às '+h;
  return `${pad(d.getDate())}/${pad(d.getMonth()+1)}${d.getFullYear()!==new Date().getFullYear()?'/'+d.getFullYear():''}, às ${h}`;
}

export function toB64(buf){const b=new Uint8Array(buf);let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
export function fromB64(t){const s=atob(String(t).replace(/\s/g,'')),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b.buffer}
export const isJpeg=buf=>{const b=new Uint8Array(buf);return b.length>3&&b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF};

// Reduz a foto (lado maior 1200 px, até cerca de 200 KB). Também remove localização e outros dados da foto.
// Para a IA vai uma cópia maior (lado maior 1600 px), só durante a identificação: letras pequenas ficam legíveis.
export const photoForAI=file=>shrinkPhoto(file,1600,.88,900000);
export async function shrinkPhoto(file,side=1200,q=.82,max=210000){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;
    try{await img.decode()}catch{throw Error('Não consegui abrir esta foto. Tente outra ou tire uma nova.')}
    let blob=null;
    for(let i=0;i<7;i++){
      const k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
      blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));c.width=c.height=0;
      if(!blob)throw Error('Não consegui preparar esta foto. Tente de novo.');
      if(blob.size<=max)break;
      if(q>.6)q-=.1;else side=Math.round(side*.8);
    }
    return await blob.arrayBuffer();
  }finally{URL.revokeObjectURL(url)}
}
