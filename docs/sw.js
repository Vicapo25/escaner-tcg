// Caché: la app abre sin red. Los precios van siempre a la red (la copia de respaldo está en IndexedDB).
const V = 'v44', APP = 'app-' + V, BIG = 'ocr-7', IMG = 'img-1';
const HOME = new URL('./', location.href).pathname, SHELL = ['./', 'app.css', 'manifest.webmanifest', 'js/main.js', 'js/vision.js', 'js/data.js', 'js/fotos.js', 'js/match.js', 'js/reader.js', 'js/db.js', 'js/extras.js', 'js/art.js', 'js/align.js', 'js/see.js', 'js/eye.js', 'js/wear.js', 'js/center.js', 'js/wear-worker.js', 'js/print.js', 'js/print-worker.js', 'js/fake.js', 'js/tag.js', 'js/tag-worker.js', 'data/etq.bin', 'data/art.json', 'data/tcg.json', 'data/index-en.json', 'data/prices.json', 'data/nuevas.json', 'data/fotos.json', 'data/respaldo.json', 'data/index-es.json', 'data/index-ja.json', 'data/art-ja.json', 'data/mas-art.json', 'js/red.js', 'js/pokeja.js', 'js/pokees.js', 'data/dorso.webp', 'data/dorso-ja.webp', 'icons/icon-192.png', 'icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => /^(app|ocr|img)-/.test(n) && ![APP, BIG, IMG].includes(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())));
const first = async (name, req, max) => {
  const c = await caches.open(name), hit = await c.match(req); if (hit) return hit;
  const r = await fetch(req); if (r.ok) { await c.put(req, r.clone()); if (max) { const k = await c.keys(); if (k.length > max) await c.delete(k[0]); } } return r;
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.hostname === 'assets.tcgdex.net') { if (e.request.mode === 'cors') e.respondWith(first(IMG, e.request, 400)); return; }
  if (u.origin !== location.origin || u.pathname.startsWith(HOME + 'vitrina/')) return;       // Vitrina es otra app y tiene su propia copia
  if (u.pathname.includes('/vendor/') || /\/(mas-)?art-\d+\.bin$/.test(u.pathname)) return e.respondWith(first(BIG, e.request));
  // los precios corregidos y las cartas nuevas cambian a diario sin cambiar de versión: primero la red, y la copia si no hay o tarda
  if (/\/data\/(prices|nuevas|fotos|respaldo)\.json$/.test(u.pathname)) return e.respondWith(caches.open(APP).then(async c => { try { const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) }); if (!r.ok) throw 0; await c.put(e.request, r.clone()); return r; } catch { return (await c.match(e.request)) || Response.error(); } }));
  e.respondWith(caches.open(APP).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request)));
});
