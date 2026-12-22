// Capturas reales del móvil → qué reconoce el visor. node tests/real.mjs <salida|-> <foto…>
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs'; import path from 'path';
const [outDir, ...files] = process.argv.slice(2), { s, port } = await serve({ '/': ROOT + '/docs', '/tests/': ROOT + '/tests', '/real/': path.dirname(files[0]) });
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://localhost:${port}/tests/bench.html`);
const r = await p.evaluate(async files => {
  const w = new Worker('/js/eye.js', { type: 'module' }), ask = (m, t) => new Promise(ok => { w.onmessage = e => e.data.progress || ok(e.data); w.postMessage(m, t || []); }); await ask({ bank: '/data/art' }); const name = {}; for (const l of ['en', 'ja']) for (const q of (await (await fetch(`/data/index-${l}.json`)).json()).sets) for (const c of q.c) name[`${l}/${q.id}/${c[0]}`] = c[1]; const res = [];
  for (const f of files) { const i = new Image; i.src = '/real/' + f; await i.decode(); const W = 432, H = Math.round(W * i.height / i.width), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; w.postMessage({ reset: 1 }); let m; const first = {}, ms = [];
    for (let n = 1; n <= 14; n++) { x.filter = 'none'; x.drawImage(i, 0, 0, W, H); const d = x.getImageData(0, 0, W, H), t = performance.now(); m = await ask({ seq: n, w: W, h: H, max: 3, buf: d.data.buffer }, [d.data.buffer]); ms.push(Math.round(performance.now() - t)); if (m.error) throw Error(m.error); for (const k of m.cards) first[k.id] ??= n; }
    x.lineWidth = 2; const dr = (q, col) => { x.strokeStyle = col; x.beginPath(); q.forEach((p, j) => x[j ? 'lineTo' : 'moveTo'](p[0] * W, p[1] * H)); x.closePath(); x.stroke(); }; for (const k of m.cards) dr(k.quad, '#0f0'); for (const q of m.unknown) dr(q, '#f0f');
    res.push({ f, ms, png: c.toDataURL('image/png'), cards: m.cards.map(k => { const [l, st, n, sim] = k.ids[0]; return `${name[`${l}/${st}/${n}`]} ${l}/${st}/${n} ${sim.toFixed(2)} f${first[k.id]}`; }) }); }
  return res;
}, files.map(f => path.basename(f)));
for (const x of r) { console.log(x.f, '→', x.cards.length, 'cartas\n   ', x.cards.join('\n    '), '\n    ms', x.ms.join(',')); if (outDir !== '-') fs.writeFileSync(`${outDir}/real_${x.f.split('.')[0]}.png`, Buffer.from(x.png.split(',')[1], 'base64')); } await b.close(); s.close();
