// Guarda o app no tablet pra abrir sem internet. As músicas ficam no IndexedDB, não aqui.
const CACHE = 'app-musica-v13';
const ARQUIVOS = ['./', 'musica.js', 'manifest.webmanifest', 'icone.svg'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)));
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (nome !== CACHE) await caches.delete(nome);
  await self.clients.claim();
})()));

// Versão nova primeiro; sem internet, ou se ela demorar 2 segundos, abre a guardada.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const rede = fetch(e.request).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(e.request, r.clone());
    return r;
  });
  e.waitUntil(rede.catch(() => {}));
  e.respondWith((async () => {
    const guardado = await caches.match(e.request);
    if (!guardado) return rede;
    const demorou = new Promise(ok => setTimeout(ok, 2000, guardado));
    return Promise.race([rede.then(r => r.ok ? r : guardado, () => guardado), demorou]);
  })());
});
