// Vídeo grabado usando la app (se recorta su interfaz) → en qué fotograma se reconoce cada carta. node tests/replay.mjs <carpeta de nombre_NN.jpg> [filtro] [-v] ; cada grupo empieza de cero
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs';
const [dir, filter = '', verb] = process.argv.slice(2), G = {}; for (const f of fs.readdirSync(dir).sort()) { const m = f.match(/^(.+)_(\d+)\.jpg$/); if (m && m[1].match(filter)) (G[m[1]] ??= []).push(f); }
const { s, port } = await serve({ '/': ROOT + '/docs', '/tests/': ROOT + '/tests', '/fr/': dir }), b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {}), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => /CORS|ERR_FAILED/.test(m.text()) || console.log(m.text())); await p.goto(`http://localhost:${port}/tests/bench.html`);
await p.evaluate(async ([G, verb]) => {
  const w = new Worker('/js/eye.js', { type: 'module' }), ask = (m, t) => new Promise(ok => { w.onmessage = e => e.data.progress || ok(e.data); w.postMessage(m, t || []); }); await ask({ bank: '/data/art' });
  const imgs = { dorso: location.origin + '/data/dorso.webp' }; for (const l of ['en', 'ja', 'es']) for (const q of (await (await fetch(`/data/index-${l}.json`)).json()).sets) if (q.i) imgs[l + '/' + q.id] = q.i; w.postMessage({ imgs });
  const name = {}; for (const l of ['en', 'ja']) for (const q of (await (await fetch(`/data/index-${l}.json`)).json()).sets) for (const c of q.c) name[`${l}/${q.id}/${c[0]}`] = c[1];
  for (const [g, fs] of Object.entries(G)) {
    w.postMessage({ reset: 1 }); let line = '', ms = []; const got = {};
    for (const [n, f] of fs.entries()) {
      const i = new Image; i.src = '/fr/' + f; await i.decode(); const y0 = i.height * .105, h = i.height * .75, W = 432, H = Math.round(W * h / i.width), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, y0, i.width, h, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H), t = performance.now(), m = await ask({ seq: n, w: W, h: H, max: 3, buf: d.data.buffer }, [d.data.buffer]); ms.push(performance.now() - t); await new Promise(ok => setTimeout(ok, Math.max(0, 1000 / 6 - (performance.now() - t)))); if (m.error) console.log(m.error);
      const v = m.cards.filter(k => !k.miss); line += v.length || '·'; for (const k of v) { const [l, st, nu] = k.ids[0], id = `${name[`${l}/${st}/${nu}`] || l} ${l}/${st}/${nu}`; got[id] ??= n + 1; } if (verb) console.log(g, n + 1, JSON.stringify(v.map(k => k.ids[0].slice(0, 4).join('/'))), 'sin nombre', m.unknown.length, m.dbg ? JSON.stringify(m.dbg) : '');
    }
    console.log(g.padEnd(12), line.padEnd(38), Math.round(ms.reduce((a, b) => a + b) / ms.length) + ' ms', Object.entries(got).map(([k, n]) => `${k} f${n}`).join(' | '));
  }
}, [G, verb]); await b.close(); s.close();
