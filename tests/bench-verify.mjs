// Confirmar con la foto de catálogo: ¿acierta con la buena y rechaza las demás? node tests/bench-verify.mjs <dirMuestra> <i/n>   (necesita red)
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs';
const [dir, sh = '0/1'] = process.argv.slice(2), [S, T] = sh.split('/').map(Number), { s, port } = await serve({ '/': ROOT + '/docs', '/img/': dir, '/tests/': ROOT + '/tests' });
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {}), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://localhost:${port}/tests/bench.html`);
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).filter((_, i) => i % T === S);
console.log(JSON.stringify(await p.evaluate(async ([cards, S]) => {
  const A = await import('/js/art.js'), Q = await import('/js/see.js'), G = await import('/js/align.js'); await A.loadBank('/data/art'); const base = {}; for (const l of ['en', 'ja']) for (const q of (await (await fetch(`/data/index-${l}.json`)).json()).sets) base[l + '/' + q.id] = q.i;
  const tpl = async ([l, s, n]) => { try { const r = await fetch(`${base[l + '/' + s]}/${n}/low.webp`); if (!r.ok) return null; const c = new OffscreenCanvas(96, 134), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(await createImageBitmap(await r.blob()), 0, 0, 96, 134); return G.template(x.getImageData(0, 0, 96, 134).data); } catch { return null; } };
  let seed = 77 + S; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = [];
  for (const k of cards) {
    const im = new Image; im.src = '/img/' + k.f; await im.decode(); const W = 432, H = 700, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#26231f'; x.fillRect(0, 0, W, H);
    const w = 300 + rnd() * 90, h = w * 1.397, ox = (W - w) / 2 + rnd() * 16 - 8, oy = (H - h) / 2 + rnd() * 30 - 15; x.save(); x.translate(W / 2, H / 2); x.rotate((rnd() - .5) * .1); x.translate(-W / 2, -H / 2); x.filter = `blur(${rnd() * 2}px) brightness(${.55 + rnd() * .5})`; x.drawImage(im, ox, oy, w, h); x.filter = 'none';
    const g = x.createLinearGradient(ox, oy, ox + w, oy + h), m = rnd() * .7; g.addColorStop(Math.max(0, m - .12), 'rgba(255,255,255,0)'); g.addColorStop(m + .05, `rgba(255,255,255,${.2 + rnd() * .35})`); g.addColorStop(m + .22, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(ox, oy, w, h); x.restore();   // reflejo de funda
    const d = x.getImageData(0, 0, W, H), e = () => (rnd() - .5) * w * .08, q = [[ox + e(), oy + e()], [ox + w + e(), oy + e()], [ox + w + e(), oy + h + e()], [ox + e(), oy + h + e()]], I = A.integral(Q.warp(d.data, W, H, q, A.SW, A.SH)), l = A.findArt(I, { wide: 'in', max: 40 }), id = [...Array(1)].map(() => k.f)[0], L = G.grays({ d: d.data, w: W, h: H }), M = Q.homography(q);
    const run = async list => { let best = null; for (const y of list) { const t = await tpl(A.idOf(y.i)); if (!t) continue; const a = .5 + y.dx - y.z / 2, b = .5 + y.dx + y.z / 2, u = .5 + y.dy - y.z / 2, v = .5 + y.dy + y.z / 2, r = G.align(L, [Q.at(M, a, u), Q.at(M, b, u), Q.at(M, b, v), Q.at(M, a, v)], t); if (r && (!best || r.score > best.s)) best = { s: +r.score.toFixed(3), a: +r.art.toFixed(2), id: A.idOf(y.i).join('/') }; } return best; };
    const tw = new Set(A.twins(l[0].i, .6).map(t => t.i)); out.push({ f: k.f, top: A.idOf(l[0].i).join('/'), sim: +l[0].sim.toFixed(2), good: await run(l.slice(0, 1)), bad: await run(l.filter(y => !tw.has(y.i)).slice(0, 6)) });
  }
  return out;
}, [cards, S]))); await b.close(); s.close();
