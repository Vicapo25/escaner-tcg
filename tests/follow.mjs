// ¿Va el marco pegado a la carta mientras se mueve? node tests/follow.mjs <carta.webp> [url]
// La cámara es un lienzo con la carta en movimiento y un punto magenta encima; se compara dónde está el punto en el vídeo y dónde el marco dibujado.
import { chromium, serve, ROOT } from './lib.mjs'; import path from 'path';
const [img, base] = process.argv.slice(2), { s, port } = await serve({ '/': ROOT + '/docs', '/real/': path.dirname(path.resolve(img)) }), url = base || `http://localhost:${port}/`;
const b = await chromium.launch(), x = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
await x.addInitScript(src => {
  navigator.mediaDevices.getUserMedia = async () => {
    const i = new Image; i.src = src; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: 720, height: 1280 }), g = c.getContext('2d'), bg = Object.assign(document.createElement('canvas'), { width: 900, height: 1500 }), h = bg.getContext('2d');
    for (let k = 0; k < 900; k++) { const v = 95 + (k * 37 % 60); h.fillStyle = `rgb(${v + 30},${v + 12},${v - 10})`; h.fillRect(k * 131 % 900, k * 71 % 1500, 60 + k % 90, 3 + k % 9); }
    const t0 = performance.now(); window.amp = 0; let ph = 0, last = t0;
    const f = () => { const t = performance.now(); ph += (t - last) / 1000; last = t; const X = 210 + window.amp * Math.sin(ph * 2 * Math.PI * .6), Y = 420 + window.amp * .5 * Math.sin(ph * 2 * Math.PI * .43); g.drawImage(bg, X - 260, Y - 480); g.drawImage(i, X, Y, 300, 419); g.fillStyle = '#f0f'; g.fillRect(X + 140, Y - 60, 20, 20); }; setInterval(f, 33); f(); return c.captureStream(30);
  };
}, `http://localhost:${port}/real/${path.basename(img)}`);
const p = await x.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(url);
await p.waitForFunction(() => !document.getElementById('panel').hidden, null, { timeout: 40000 }); await p.waitForTimeout(1500);
const run = amp => p.evaluate(async amp => {
  window.amp = amp; await new Promise(r => setTimeout(r, 900)); const v = document.querySelector('video'), L = document.getElementById('lines'), k = Math.max(innerWidth / v.videoWidth, innerHeight / v.videoHeight), c = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }), g = c.getContext('2d', { willReadFrequently: true }), out = [], end = performance.now() + 5000;
  while (performance.now() < end) {
    await new Promise(requestAnimationFrame); const w = v.videoWidth * k, h = v.videoHeight * k; g.drawImage(v, (innerWidth - w) / 2, (innerHeight - h) / 2, w, h); const d = g.getImageData(0, 0, c.width, c.height).data; let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) { const o = (y * c.width + x) * 4; if (d[o] > 215 && d[o + 1] < 60 && d[o + 2] > 215) { sx += x; sy += y; n++; } }
    const e = L.getContext('2d').getImageData(0, 0, L.width, L.height).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < L.height; y += 2) for (let x = 0; x < L.width; x += 2) if (e[(y * L.width + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (n && x1 > 0) { const r = L.width / innerWidth; out.push([(x0 + x1) / 2 / r - sx / n, (y0 + y1) / 2 / r - sy / n]); }
  } return out;
}, amp);
const m = a => a.reduce((x, y) => x + y, 0) / a.length, still = await run(0), cx = m(still.map(v => v[0])), cy = m(still.map(v => v[1]));
for (const amp of [0, 60, 120]) { const r = (await run(amp)).map(v => Math.hypot(v[0] - cx, v[1] - cy)).sort((a, b) => a - b); console.log(`balanceo ±${Math.round(amp * .66)} px: desvío medio ${m(r).toFixed(1)} px, peor 5 % ${r[r.length * .95 | 0].toFixed(1)} px (${r.length} muestras)`); }
await b.close(); s.close();
