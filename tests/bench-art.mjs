// Reconocimiento por ilustración. node tests/bench-art.mjs <dirMuestra> <foto real|-> <n>
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs'; import path from 'path';
const [dir, real, N = 98] = process.argv.slice(2), { s, port } = await serve({ '/': ROOT + '/docs', '/img/': dir, '/tests/': ROOT + '/tests', '/real/': path.dirname(real === '-' ? dir + '/x' : real) });
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://localhost:${port}/tests/bench.html`);
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).slice(0, +N);
const out = await p.evaluate(async ([cards, real]) => {
  const A = await import('/js/art.js'), V = await import('/js/vision.js'); const t0 = performance.now(); const [m, bin] = await Promise.all([fetch('/data/art.json').then(r => r.json()), fetch('/data/art.bin').then(r => r.arrayBuffer())]); const ids = []; for (const [l, st, ns] of m) for (const n of ns) ids.push([l, st, n]); A.setBank(ids, bin); const load0 = performance.now() - t0;
  const load = s => new Promise((ok, ko) => { const i = new Image; i.onload = () => ok(i); i.onerror = ko; i.src = s; }), res = [];
  if (real) { const i = await load(real), c = V.canvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); const t = performance.now(), r = A.findArt(A.integral(c), 8); res.push({ f: 'REAL', ms: performance.now() - t, r }); }
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, G = 966, GH = G * V.CARD_RATIO;
  for (const k of cards) { const img = await load('/img/' + k.f);
    for (const [cn, zl, zh, rot, blur, bri, off] of [['mala', .82, .98, 2.5, 3.5, .8, .04], ['reflejo', .82, .98, 2.5, 3.5, .7, .04]]) {
      const c = V.canvas(G, GH), x = c.getContext('2d', { willReadFrequently: true }), cw = G * (zl + (zh - zl) * rnd()); x.fillStyle = '#1c1c1a'; x.fillRect(0, 0, G, GH); x.save(); x.translate(G * (.5 + off * (rnd() * 2 - 1)), GH * (.5 + off * (rnd() * 2 - 1))); x.rotate(rot * (rnd() * 2 - 1) * Math.PI / 180); x.filter = `blur(${blur}px) brightness(${bri}) sepia(.15)`; x.drawImage(img, -cw / 2, -cw * V.CARD_RATIO / 2, cw, cw * V.CARD_RATIO); x.restore();
      if (cn === 'reflejo') { const gx = G * (.2 + .6 * rnd()), gy = GH * (.2 + .5 * rnd()), g = x.createRadialGradient(gx, gy, 0, gx, gy, G * .3); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, G, GH); }
      const t = performance.now(); res.push({ f: k.f, cn, l: k.l, ms: performance.now() - t, r: A.findArt(A.integral(c), 8), ms2: performance.now() - t }); } }
  return { load0, res };
}, [cards, real === '-' ? null : '/real/' + path.basename(real)]);
fs.writeFileSync(dir + '/art.json', JSON.stringify(out)); await b.close(); s.close();
const f = r => r.map(x => `${x.lang}/${x.set}/${x.num} ${x.sim.toFixed(3)}`).join('  '); console.log('carga', Math.round(out.load0), 'ms');
if (real !== '-') console.log('REAL', Math.round(out.res[0].ms), 'ms\n  ' + f(out.res[0].r));
for (const cn of ['mala', 'reflejo']) { const q = out.res.filter(x => x.cn === cn); let top = 0, no = 0; const bad = [];
  for (const x of q) { const m = x.f.match(/^(\w\w)_(.+)_(.+)\.webp$/), L = m[1] === 'es' ? 'en' : m[1], hit = r => r.lang === L && r.set === m[2] && r.num.replace(/^0+/, '') === m[3].replace(/^0+/, ''); if (hit(x.r[0])) top++; else if (!x.r.some(hit)) { no++; } if (!hit(x.r[0])) bad.push(x.f + ' → ' + f(x.r.slice(0, 3))); }
  const mg = q.map(x => x.r[0].sim - x.r[1].sim).sort((a, b) => a - b), sm = q.map(x => x.r[0].sim).sort((a, b) => a - b); console.log(cn, 'sim p10/50', sm[q.length * .1 | 0].toFixed(2), sm[q.length >> 1].toFixed(2), 'primera', top, 'de', q.length, '· entre las 8', q.length - no, '·', Math.round(q.reduce((a, x) => a + x.ms2, 0) / q.length), 'ms'); console.log(bad.slice(0, 14).join('\n')); }
