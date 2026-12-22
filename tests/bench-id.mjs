// Identificación completa sobre la muestra, con varios fotogramas por carta. node tests/bench-id.mjs dir shard/total
import { chromium, serve, ROOT } from './lib.mjs'; import fs from 'fs';
const dir = process.argv[2], [sh, tot] = process.argv[3].split('/').map(Number);
const { s, port } = await serve({ '/': ROOT + '/docs', '/tests/': ROOT + '/tests', '/img/': dir });
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`http://localhost:${port}/tests/bench.html`); await p.evaluate(() => { const b = document.createElement('base'); b.href = '/'; document.head.prepend(b); });
const cards = JSON.parse(fs.readFileSync(dir + '/sample.json')).filter((_, i) => i % tot === sh);
const out = await p.evaluate(async cards => {
  const V = await import('/js/vision.js'), R = await import('/js/reader.js'), D = await import('/js/data.js');
  await Promise.all(D.LANGS.map(D.loadIndex)); await R.initOCR();
  const load = s => new Promise((ok, ko) => { const i = new Image; i.onload = () => ok(i); i.onerror = ko; i.src = s; });
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = [], G = 1017, GH = G * V.CARD_RATIO; // marco real con vídeo 1440×2560
  const conds = { normal: [.97, .8, .6, .95, 10], floja: [.93, 1.8, 1.05, .8, 16] };
  for (const k of cards) { const img = await load('/img/' + k.f);
    for (const cn in conds) { const [z, rot, blur, bri, noise] = conds[cn], votes = new R.Votes(1e9); let r = null, n = 0, last; const t = performance.now();
      const frame = () => {
        const c = V.canvas(G, GH), x = c.getContext('2d', { willReadFrequently: true }), cw = G * z * (1 + (rnd() - .5) * .04);
        x.fillStyle = '#4a3b30'; x.fillRect(0, 0, G, GH); x.save(); x.translate(G / 2 + (rnd() - .5) * 20, GH / 2 + (rnd() - .5) * 20); x.rotate(rot * (rnd() * 2 - 1) * Math.PI / 180); x.filter = `blur(${blur}px) brightness(${bri})`; x.drawImage(img, -cw / 2, -cw * V.CARD_RATIO / 2, cw, cw * V.CARD_RATIO); x.restore();
        const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const q = (rnd() - .5) * noise; d.data[i] += q; d.data[i + 1] += q; d.data[i + 2] += q; } x.putImageData(d, 0, 0); return c; };
      for (; n < 8 && !r; n++) { const c = frame();
        const f = await R.readFrame(c); if (!f) continue; const v = votes.add(f); if (!v.ready) continue; const q = await R.decide(f.num, f.den, v.codes, c); if (q?.choose && v.n < 5 && n < 7) continue; r = q; last = c;
      }
      const hit = c => c.set === k.set && D.normNum(c.num) === D.normNum(k.id), g = r?.card; let lang = g?.lang, tl = 0;
      if (g && g.lang !== 'ja') { // igual que autoLang/refineLang en main.js
        let en = Math.min(g.en, 2) * 1.5 + (r.text?.en || 0), es = Math.min(g.es, 2) * 1.5 + (r.text?.es || 0), k = r.text ? 1 : 0; const t1 = performance.now();
        for (; Math.abs(es - en) < 2.5 && k < 5; k++) { const x = await R.textLang(k ? frame() : last, R.TEXT_ZONES[k % 3 === 2 ? 2 : 0]); en += x.en; es += x.es; }
        lang = Math.abs(es - en) < 1 ? 'duda' : es > en ? 'es' : 'en'; tl = Math.round(performance.now() - t1); }
      out.push({ f: k.f, cn, n, tl, ms: Math.round(performance.now() - t), res: !r ? 'sin lectura' : g ? hit(g) ? lang === k.l ? 'bien' : lang === 'duda' ? 'bien, idioma dudoso' : 'bien, IDIOMA MAL' : 'MAL' : r.choose.some(hit) ? 'pregunta' : 'MAL pregunta', got: g ? [g.lang, g.set, g.num, g.art?.toFixed(2), g.codeS.toFixed(2)].join(' ') : (r?.choose || []).map(c => [c.lang, c.set, c.art?.toFixed(2), c.codeS.toFixed(2)].join(' ')).join(' ; ') });
    } }
  return out;
}, cards);
fs.writeFileSync(`${dir}/id${sh}.json`, JSON.stringify(out)); await b.close(); s.close();
