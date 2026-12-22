// ¿Se inventa una carta cuando la buena no está en el índice? node tests/bench-unseen.mjs <dirMuestra> <dirNegativos> <shard/total>
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs';
const [dir, neg, sh = '0/1'] = process.argv.slice(2), [S, T] = sh.split('/').map(Number), { s, port } = await serve({ '/': ROOT + '/docs', '/img/': dir, '/neg/': neg, '/tests/': ROOT + '/tests' });
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://localhost:${port}/tests/bench.html`);
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).filter((_, i) => i % T === S), negs = fs.readdirSync(neg).filter((_, i) => i % T === S);
const out = await p.evaluate(async ([cards, negs, S]) => {
  const A = await import('/js/art.js'), Q = await import('/js/see.js'), [m, bin] = await Promise.all([fetch('/data/art.json').then(r => r.json()), fetch('/data/art.bin').then(r => r.arrayBuffer())]), ids = []; for (const [l, st, ns] of m) for (const n of ns) ids.push([l, st, n]); A.setBank(ids, bin);
  const load = s => new Promise((ok, ko) => { const i = new Image; i.onload = () => ok(i); i.onerror = ko; i.src = s; }), res = []; let seed = 31 + S; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const row = (kind, f, I, l, skip) => { const L = l.filter(x => !skip.has(x.i)); if (!L.length) return; const t = new Set(A.twins(L[0].i).map(x => x.i)), r = L.find(x => !t.has(x.i)); res.push({ kind, f, top: A.idOf(L[0].i).join('/'), sim: L[0].sim, gap: L[0].sim - (r?.sim ?? 0), art: A.artSim(I, L[0]) }); };
  for (const k of cards) { const im = await load('/img/' + k.f), c = Object.assign(document.createElement('canvas'), { width: 300, height: 419 }), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#333'; x.fillRect(0, 0, 300, 419); x.filter = `blur(${rnd() * 2}px) brightness(${.6 + rnd() * .4})`; const z = .95 + rnd() * .08; x.drawImage(im, 150 - 150 * z + rnd() * 6 - 3, 209 - 209 * z + rnd() * 6 - 3, 300 * z, 419 * z);
    const I = A.integral(A.shrink(c)), l = A.findArt(I, { max: 60, deep: 60 }); row('buena', k.f, I, l, new Set); row('falta', k.f, I, l, new Set(A.twins(l[0].i, .6).map(t => t.i))); }
  for (const f of negs) { const im = await load('/neg/' + f), c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height);
    for (const q of Q.findQuads(d.data, c.width, c.height)) { const I = A.integral(Q.warp(d.data, c.width, c.height, q, A.SW, A.SH)); row('video', f, I, A.findArt(I), new Set); }
    for (let j = 0; j < 4; j++) { const w = 120 + rnd() * 200, h = w * 1.397, X = rnd() * (c.width - w), Y = rnd() * Math.max(1, c.height - h), I = A.integral(Q.warp(d.data, c.width, c.height, [[X, Y], [X + w, Y], [X + w, Y + h], [X, Y + h]], A.SW, A.SH)); row('video', f, I, A.findArt(I, { wide: true }), new Set); } }
  return res;
}, [cards, negs, S]); fs.writeFileSync(`${dir}/un${S}.json`, JSON.stringify(out)); await b.close(); s.close();
