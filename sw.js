/* Çevrimdışı çalışma. Dosyalardan birini değiştirince sürümü artır. */
const CACHE = 'mayin-8';
const FILES = ['./', 'index.html', 'engine.js', 'app.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'mayin-kolay.webp', 'mayin-orta.webp', 'mayin-zor.webp', 'mayin-uzman.webp', 'mayin-okyanus.webp',
  'kare-kolay.webp', 'kare-orta.webp', 'kare-zor.webp', 'kare-uzman.webp', 'kare-okyanus.webp',
  'zemin-kolay.webp', 'zemin-orta.webp', 'zemin-zor.webp', 'zemin-uzman.webp', 'zemin-okyanus.webp', 'isik.webp'];
const FONT = 'https://fonts.googleapis.com/css2?family=Sofia+Sans+Semi+Condensed:ital,wght@0,400..900;1,400..900&display=swap';

async function saveFonts(cache) {
  const res = await fetch(FONT);
  const css = await res.clone().text();
  await cache.put(FONT, res);
  // Türkçe için yalnızca latin ve latin-ext parçaları gerekir.
  const urls = [...css.matchAll(/\/\* latin(?:-ext)? \*\/[^}]*?url\((https:[^)]+)\)/g)].map(m => m[1]);
  await Promise.all([...new Set(urls)].map(async u => cache.put(u, await fetch(u))));
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await saveFonts(cache).catch(() => {}); // Yazı tipi inmezse oyun yine çalışır.
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('mayin-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreVary: true, ignoreSearch: e.request.mode === 'navigate' }).then(hit => hit || fetch(e.request)));
});
