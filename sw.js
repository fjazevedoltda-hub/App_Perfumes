// JG Perfumes: funcionamento sem internet. A versão vem de version.js (não edite aqui).
importScripts('./version.js');
const VERSION = new URL(self.location).searchParams.get('v') || self.APP_VERSION;
const PREFIX = 'meus-perfumes-',
  CACHE = PREFIX + VERSION;
const FILES = [
  './',
  './index.html',
  './styles.css',
  './version.js',
  './tema.js',
  './socorro.js',
  './teclado.js',
  './gesto.js',
  './ocasiao.js',
  './manifest.webmanifest',
  './main.js',
  './atualiza.js',
  './telas.js',
  './marcas.js',
  './listas.js',
  './filtros.js',
  './backups.js',
  './recorte.js',
  './valor.js',
  './historico.js',
  './guia.js',
  './telaguia.js',
  './sugestoes.js',
  './minis.js',
  './ficha.js',
  './fila.js',
  './varios.js',
  './organizar.js',
  './anotar.js',
  './escolher.js',
  './inicio.js',
  './clima.js',
  './regra.js',
  './familia.js',
  './aprender.js',
  './ui.js',
  './comum.js',
  './util.js',
  './dados.js',
  './sync.js',
  './ia.js',
  './arquivo.js',
  './ajuda.js',
  './figtree-400.woff2',
  './figtree-600.woff2',
  './figtree-700.woff2',
  './familjen.woff2',
  './icone-192.png',
  './icone-512.png',
  './icone-android.png',
  './icone-180.png',
];

// Busca um arquivo publicado. O "?v=" evita receber do GitHub um arquivo antigo que ele ainda tenha guardado.
const busca = nome => fetch(nome + '?v=' + encodeURIComponent(VERSION), { cache: 'reload' });

// Conta que identifica o conteúdo de um arquivo (SHA-256), igual à de arquivos.json.
const conta = async conteudo =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', conteudo))]
    .map(n => n.toString(16).padStart(2, '0'))
    .join('');

// Avisa as telas abertas quais arquivos não estão certos no GitHub (atualiza.js mostra os nomes).
async function avisa(faltam) {
  for (const tela of await self.clients.matchAll({ includeUncontrolled: true }))
    tela.postMessage({ versao: VERSION, faltam });
}

// Baixa os arquivos para a cópia offline. Só grava depois que todos chegaram, se version.js for mesmo desta versão
// e se cada arquivo for igual ao de arquivos.json: nunca mistura duas versões, mesmo que o envio ao GitHub fique incompleto.
const fill = async list => {
  const versao = await busca('./version.js');
  if (!versao.ok || !(await versao.text()).includes(`'${VERSION}'`))
    throw Error('A versão ainda está sendo publicada.');
  const resposta = await busca('./arquivos.json'),
    certos = resposta.ok ? await resposta.json() : null,
    faltam = certos?.versao === VERSION ? [] : ['arquivos.json']; // a lista precisa ser desta versão
  if (!certos?.arquivos) {
    await avisa(['arquivos.json']);
    throw Error('Falta arquivos.json.');
  }
  const prontos = await Promise.all(
    list.map(async f => {
      const nome = f === './' ? 'index.html' : f.slice(2),
        r = await busca(f),
        certo = certos.arquivos[nome];
      if (!r.ok || (certo && (await conta(await r.clone().arrayBuffer())) !== certo)) faltam.push(nome);
      return [f, r];
    }),
  );
  if (faltam.length) {
    await avisa([...new Set(faltam)]);
    throw Error('Envio incompleto: ' + faltam);
  }
  const c = await caches.open(CACHE);
  for (const [f, r] of prontos) if (f !== './sw.js') await c.put(f, r);
};

self.addEventListener('install', e =>
  e.waitUntil(
    (async () => {
      const had = await caches.has(CACHE);
      await fill([...FILES, './sw.js']); // sw.js só é conferido, não guardado
      if (had) self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      // Apaga só as cópias antigas DESTE app: outros apps no mesmo endereço do GitHub têm as deles.
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

// Outro app no mesmo endereço pode apagar a cópia offline deste. Aqui ela é refeita,
// mas só se a versão publicada ainda for a mesma (para nunca misturar arquivos de versões diferentes).
async function repair() {
  const c = await caches.open(CACHE),
    missing = [];
  for (const f of FILES) if (!(await c.match(f))) missing.push(f);
  if (!missing.length) return;
  const txt = await (await fetch('./version.js?check=' + Date.now(), { cache: 'no-store' })).text();
  if (txt.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1] === VERSION) await fill(missing);
}
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data === 'repair') e.waitUntil(repair().catch(() => {}));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.searchParams.has('check'))
    return;
  e.respondWith(
    (async () => {
      const c = await caches.open(CACHE);
      return (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request);
    })(),
  );
});
