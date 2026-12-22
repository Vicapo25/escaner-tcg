// Fiabilidad del lector: node tests/bench.mjs <dirMuestra> [shard/total]
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs';
const dir = process.argv[2], [sh, tot] = (process.argv[3] || '0/1').split('/').map(Number), verbose = process.argv[4];
const { s, port } = await serve({ '/': ROOT + '/docs', '/tests/': ROOT + '/tests', '/img/': dir });
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => console.log('>', m.text()));
await p.goto(`http://localhost:${port}/tests/bench.html`);
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).filter((_, i) => i % tot === sh);
const res = await p.evaluate(async cards => {
  const V = await import('/js/vision.js');
  const w = await Tesseract.createWorker('eng', 1, { workerPath: '/vendor/worker.min.js', corePath: '/vendor', langPath: '/vendor', gzip: true, workerBlobURL: false });
  const load = s => new Promise((ok, ko) => { const i = new Image; i.onload = () => ok(i); i.onerror = ko; i.src = s; });
  let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const G = 900, GH = G * V.CARD_RATIO; // px reales del marco en un vídeo 1080×1920
  const conds = { nitida: [900, 0, 0, 1, 0, 0, 0], normal: [870, .8, .5, .95, 10, 6, -8], floja: [840, -1.6, .9, .8, 16, -12, 10] };
  const out = [];
  for (const k of cards) {
    const img = await load('/img/' + k.f);
    for (const cn in conds) {
      const [cw, rot, blur, bri, noise, ox, oy] = conds[cn], c = V.canvas(G, GH), x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#4a3b30'; x.fillRect(0, 0, G, GH); x.save(); x.translate(G / 2 + ox, GH / 2 + oy); x.rotate(rot * Math.PI / 180); x.filter = `blur(${blur}px) brightness(${bri})`;
      x.drawImage(img, -cw / 2, -cw * V.CARD_RATIO / 2, cw, cw * V.CARD_RATIO); x.restore();
      if (noise) { const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() - .5) * noise; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); }
      const t = performance.now(), reads = []; let code = '';
      for (const side of ['izq', 'der']) {
        for (const L of V.numberLines(c, side)) {
          await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789/' });
          const txt = (await w.recognize(L.c)).data.text.replace(/\s/g, ''); const m = txt.match(/(\d{2,3})\/(\d{2,3})/); reads.push(txt);
          if (m && !code) { const cb = V.codeBox(L); if (cb) { await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '' }); code = (await w.recognize(cb)).data.text.trim(); } }
        }
        if (reads.some(r => /\d{2,3}\/\d{2,3}/.test(r))) break;
      }
      const want = k.id.padStart(3, '0') + '/' + String(k.o).padStart(3, '0'), alt = k.id + '/' + k.o;
      const full = reads.map(r => r.match(/(\d{2,3})\/(\d{2,3})/)?.[0]).filter(Boolean);
      out.push({ f: k.f, cn, ok: full.some(r => r === want || r === alt), wrong: full.filter(r => r !== want && r !== alt), reads, want, code, a: k.a || k.set, ms: Math.round(performance.now() - t) });
    }
  }
  return out;
}, cards);
fs.writeFileSync(`${dir}/res${sh}.json`, JSON.stringify(res));
if (verbose) for (const r of res) console.log(r.ok ? 'ok ' : 'NO ', r.f, r.cn, r.want, JSON.stringify(r.reads), '|', r.a, '→', JSON.stringify(r.code), r.ms);
await b.close(); s.close();
