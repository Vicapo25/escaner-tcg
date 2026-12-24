// Un trozo de grabación de pantalla real hace de cámara y se anota cada cambio de la ficha. node tests/clip.mjs <vídeo> <inicio s> <duración s> [salida.png] [url|-]
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import os from 'os'; import fs from 'fs';
const [clip, from, dur, png, base] = process.argv.slice(2), y = `${os.tmpdir()}/clip-${process.pid}.mjpeg`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', from, '-t', dur, '-i', clip, '-vf', 'fps=30,scale=720:1560', '-q:v', '2', '-an', y]);
const { s, port } = await serve({ '/': ROOT + '/docs' }), b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y] });
const x = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'] });
await x.addInitScript(() => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: 720, height: 1560 } }); }; });
const p = await x.newPage(), errs = []; if (process.env.SINLEER) await p.route('**/vendor/**', r => r.abort()); p.on('pageerror', e => errs.push(e.message)); await p.goto(base && base !== '-' ? base : `http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 });
const t0 = Date.now(); let last = '', n = 0;
while (Date.now() - t0 < dur * 1000) {
  const v = await p.evaluate(() => { const g = i => { const e = document.getElementById(i); return e?.querySelector('.odo') ? '↻' : e?.textContent || ''; }, P = document.getElementById('panel'); return P.hidden ? '—' : [g('pName'), g('pMeta').split(' · ')[0], document.querySelector('#langs .on')?.textContent + (document.getElementById('langs').dataset.auto === 'leyendo' ? '…' : ''), g('pTrend'), g('kAsk') + g('pAsk'), g('pCond'), g('vSub') + ' ' + g('verdict') + (P.classList.contains('old') ? ' (atenuado)' : ''), g('cFront'), g('cBack'), g('cCenter'), g('cFake'), Math.round(P.getBoundingClientRect().height) + 'px'].join(' | '); });
  if (v !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5), last = v); if (process.env.SHOTS) await p.screenshot({ path: `${png}.${n++}.png` }); } await p.waitForTimeout(100);
}
if (png) await p.screenshot({ path: png }); console.log(errs.length ? 'ERRORES ' + errs.join(' ; ') : 'sin errores'); await b.close(); s.close(); fs.rmSync(y, { force: true });
