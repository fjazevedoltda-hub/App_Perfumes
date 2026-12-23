// Meus Perfumes: funcionamento sem internet. A versão vem de version.js (não edite aqui).
importScripts('./version.js');
const VERSION=new URL(self.location).searchParams.get('v')||self.APP_VERSION;
const PREFIX='meus-perfumes-',CACHE=PREFIX+VERSION;
const FILES=['./','./index.html','./styles.css','./version.js','./manifest.webmanifest',
  './main.js','./telas.js','./inicio.js','./clima.js','./regra.js','./familia.js','./aprender.js','./ui.js','./util.js','./dados.js','./sync.js','./ia.js','./arquivo.js','./ajuda.js',
  './figtree-400.woff2','./figtree-600.woff2','./figtree-700.woff2','./familjen.woff2',
  './icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png'];
const fill=async list=>{const c=await caches.open(CACHE);await c.addAll(list.map(f=>new Request(f,{cache:'reload'})))};

self.addEventListener('install',e=>e.waitUntil((async()=>{
  const had=await caches.has(CACHE);await fill(FILES);if(had)self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // Apaga só as cópias antigas DESTE app: outros apps no mesmo endereço do GitHub têm as deles.
  for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));

// Outro app no mesmo endereço pode apagar a cópia offline deste. Aqui ela é refeita,
// mas só se a versão publicada ainda for a mesma (para nunca misturar arquivos de versões diferentes).
async function repair(){
  const c=await caches.open(CACHE),missing=[];
  for(const f of FILES)if(!await c.match(f))missing.push(f);
  if(!missing.length)return;
  const txt=await (await fetch('./version.js?check='+Date.now(),{cache:'no-store'})).text();
  if(txt.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1]===VERSION)await fill(missing);
}
self.addEventListener('message',e=>{
  if(e.data==='skipWaiting')self.skipWaiting();
  if(e.data==='repair')e.waitUntil(repair().catch(()=>{}));
});
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==self.location.origin||url.searchParams.has('check'))return;
  e.respondWith((async()=>{const c=await caches.open(CACHE);return (await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)})());
});
