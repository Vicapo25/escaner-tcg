// Detección de idioma por el texto de la carta. node tests/bench-lang.mjs dir shard/total
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs';
const dir = process.argv[2], [sh, tot] = process.argv[3].split('/').map(Number);
const { s, port } = await serve({ '/': ROOT + '/docs', '/tests/': ROOT + '/tests', '/img/': dir });
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`http://localhost:${port}/tests/bench.html`); await p.evaluate(() => { const b = document.createElement('base'); b.href = '/'; document.head.prepend(b); });
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).filter((_, i) => i % tot === sh);
const out = await p.evaluate(async cards => {
  const V = await import('/js/vision.js'), R = await import('/js/reader.js'); await R.initOCR();
  const load = s => new Promise((ok, ko) => { const i = new Image; i.onload = () => ok(i); i.onerror = ko; i.src = s; });
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = [], G = 1017, GH = G * V.CARD_RATIO;
  for (const k of cards) { const img = await load('/img/' + k.f);
    for (const [cn, z, rot, blur, bri, noise] of [['normal', .97, .8, .6, .95, 10], ['floja', .93, 1.8, 1.05, .8, 16]]) {
      const c = V.canvas(G, GH), x = c.getContext('2d', { willReadFrequently: true }), cw = G * z; x.fillStyle = '#4a3b30'; x.fillRect(0, 0, G, GH); x.save(); x.translate(G / 2, GH / 2); x.rotate(rot * (rnd() * 2 - 1) * Math.PI / 180); x.filter = `blur(${blur}px) brightness(${bri})`; x.drawImage(img, -cw / 2, -cw * V.CARD_RATIO / 2, cw, cw * V.CARD_RATIO); x.restore();
      const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const q = (rnd() - .5) * noise; d.data[i] += q; d.data[i + 1] += q; d.data[i + 2] += q; } x.putImageData(d, 0, 0);
      const z3 = []; for (const zone of R.TEXT_ZONES) { const t = performance.now(), r = await R.textLang(c, zone); z3.push([+r.en.toFixed(1), +r.es.toFixed(1), Math.round(performance.now() - t)]); } out.push({ f: k.f, l: k.l, cn, z3 });
    } }
  return out;
}, cards);
fs.writeFileSync(`${dir}/lang${sh}.json`, JSON.stringify(out)); await b.close(); s.close();
