// Visor en vivo con varias cartas a la vez, giradas y en perspectiva. node tests/bench-live.mjs <dirMuestra> <foto real> <shard/total>
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs'; import path from 'path';
const [dir, real, sh = '0/1', shots] = process.argv.slice(2), [S, T] = sh.split('/').map(Number), { s, port } = await serve({ '/': ROOT + '/docs', '/img/': dir, '/tests/': ROOT + '/tests', '/real/': path.dirname(real) });
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://localhost:${port}/tests/bench.html`);
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).filter((_, i) => i % T === S);
const out = await p.evaluate(async ([cards, real, S]) => {
  const w = new Worker('/js/eye.js', { type: 'module' }), ask = (m, tr) => new Promise(ok => { w.onmessage = e => e.data.progress || ok(e.data); w.postMessage(m, tr || []); });
  await ask({ bank: '/data/art' }); const load = s => new Promise((ok, ko) => { const i = new Image; i.onload = () => ok(i); i.onerror = ko; i.src = s; }), W = 432, H = 880, res = [], c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true });
  const send = () => { const d = x.getImageData(0, 0, W, H); return ask({ seq: 1, w: W, h: H, max: 3, buf: d.data.buffer }, [d.data.buffer]); };
  const run = async (name, want, draw, n = 6) => { w.postMessage({ reset: 1 }); let r, ms = [], first = 0; for (let i = 0; i < n; i++) { draw(i); const t = performance.now(); r = await send(); ms.push(Math.round(performance.now() - t)); if (r.error) throw Error(r.error); if (!first && want.length && r.cards.length >= want.length) first = i + 1; }
    x.lineWidth = 3; for (const k of r.cards) { x.strokeStyle = '#0f0'; x.beginPath(); k.quad.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * W, p[1] * H)); x.closePath(); x.stroke(); } for (const q of r.unknown) { x.strokeStyle = '#f00'; x.beginPath(); q.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * W, p[1] * H)); x.closePath(); x.stroke(); }
    res.push({ name, want, got: r.cards.map(k => ({ top: k.ids[0].slice(0, 4), ids: k.ids.map(i => i.slice(0, 3).join('/')) })), ms, det: r.ms, first, png: c.toDataURL('image/jpeg', .8) }); };
  const R = await load(real); await run('REAL', ['en/sv10.5w/101'], () => { const h = W * R.naturalHeight / R.naturalWidth; x.fillRect(0, 0, W, H); x.drawImage(R, 0, 0, W, h); });
  let seed = 7 + S; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const bg = k => { const g = x.createLinearGradient(0, 0, W, H); const P = [['#6b4a2f', '#a57b52'], ['#22252b', '#3b3f48'], ['#cfcac0', '#e6e2da'], ['#2f5d3a', '#1f3d28']][k % 4]; g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); x.filter = 'none'; x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${rnd() * 255 | 0},${rnd() * 255 | 0},${rnd() * 255 | 0},.12)`; x.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 90, 3 + rnd() * 14); } };
  const id = k => { const m = k.f.match(/^(\w\w)_(.+)_(.+)\.webp$/); return `${m[1] === 'es' ? 'en' : m[1]}/${m[2]}/${m[3]}`; };
  const put = (im, cx, cy, cw, rot) => { x.save(); x.translate(cx, cy); x.rotate(rot * Math.PI / 180); const h = cw * 88 / 63; x.beginPath(); x.roundRect(-cw / 2, -h / 2, cw, h, cw * .045); x.clip(); x.drawImage(im, -cw / 2, -h / 2, cw, h); x.restore(); };
  const im = await Promise.all(cards.map(k => load('/img/' + k.f)));
  for (let i = 0; i + 6 <= cards.length && i < 24; i += 6) {
    const L = [0, 1, 2, 3, 4, 5].map(j => ({ r: rnd() * 16 - 8, a: rnd() * 14 - 7, b: rnd() * 14 - 7 }));
    await run('6 cartas', [0, 1, 2, 3, 4, 5].map(j => id(cards[i + j])), n => { bg(i / 6); x.filter = 'blur(.7px) brightness(.85)'; for (let j = 0; j < 6; j++) put(im[i + j], W * (j % 2 ? .74 : .27) + L[j].a + n, H * (.2 + .29 * (j >> 1)) + L[j].b, 150, L[j].r); x.filter = 'none'; }, 7);
    if (i + 9 <= cards.length) await run('carpeta 9', [0, 1, 2, 3, 4, 5, 6, 7, 8].map(j => id(cards[i + j])), n => {
      x.filter = 'none'; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = ['#15161a', '#e9e7e2', '#23314d'][i / 6 % 3]; x.fillRect(0, 0, W, H); x.setTransform(1, .03, -.05, 1, 30 + n, 0); x.filter = 'blur(.8px) brightness(.85)';
      for (let j = 0; j < 9; j++) { const cx = 66 + (j % 3) * 134, cy = 210 + ((j / 3) | 0) * 186; x.fillStyle = 'rgba(160,170,180,.25)'; x.fillRect(cx - 65, cy - 91, 130, 182); put(im[i + j], cx, cy, 122, 0); if (j % 2) { const g = x.createLinearGradient(cx - 60, cy - 90, cx + 60, cy + 90); g.addColorStop(.35, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.5)'); g.addColorStop(.6, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - 65, cy - 91, 130, 182); } }
      x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; }, 14);
    await run('1 en mano', [id(cards[i])], n => { bg(i / 6 + 1); x.filter = 'blur(1px) brightness(.8)'; put(im[i], W * .5 + n * 3, H * .42, 250, L[0].r * 1.5); x.filter = 'none'; x.fillStyle = '#c98f6b'; x.beginPath(); x.ellipse(W * .3, H * .66, 80, 38, .5, 0, 7); x.ellipse(W * .72, H * .62, 45, 90, .2, 0, 7); x.fill(); }, 8);
    await run('del revés', [id(cards[i + 1])], n => { bg(i / 6 + 2); put(im[i + 1], W * .45, H * .5, 220, 176); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(W * .5, H * .45, 60, 30, .4, 0, 7); x.fill(); }, 4);
    await run('sin cartas', [], n => { bg(i / 6 + n); x.fillStyle = '#ddd'; x.fillRect(120 + n * 4, 200, 180, 251); x.fillStyle = '#345'; x.fillRect(135 + n * 4, 230, 150, 90); }, 6);
  }
  return res;
}, [cards, '/real/' + path.basename(real), S]);
await b.close(); s.close(); let k = 0; for (const r of out) { const ok = r.want.filter(w => r.got.some(g => g.ids.some(i => { const [a, c] = i.split('/').slice(1).map(z => z.replace(/^0+/, '')), [e, f] = w.split('/').slice(1).map(z => z.replace(/^0+/, '')); return a === e && c === f; }))).length; console.log(r.name.padEnd(11), `${ok}/${r.want.length}`, 'vistas', r.got.length, '· completas en fotograma', r.first || '-', '· ms', r.ms.join(','), '· bordes', Math.round(r.det[0]), r.name === 'sin cartas' && r.got.length ? JSON.stringify(r.got.map(g => g.top)) : ''); if (shots) fs.writeFileSync(`${shots}/live_${S}_${k++}.jpg`, Buffer.from(r.png.split(',')[1], 'base64')); }
