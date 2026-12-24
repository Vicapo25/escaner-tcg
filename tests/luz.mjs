// La luz se enciende y se apaga. Cámara simulada como la de Android: conserva la linterna si no se le pide otra cosa. node tests/luz.mjs [carpeta docs]
import { chromium, serve, ROOT } from './lib.mjs';
const { s, port } = await serve({ '/': process.argv[2] || ROOT + '/docs' }), b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }); let bad = 0;
const say = (ok, t, x = '') => { console.log(ok ? 'OK  ' : 'MAL ', t, x); if (!ok) bad++; };
for (const kind of ['normal', 'no obedece', 'da error']) {
  const x = await b.newContext({ viewport: { width: 360, height: 780 }, permissions: ['camera'] }), errs = [];
  await x.addInitScript(kind => {
    window.L = { on: false, opened: 0 }; const P = MediaStreamTrack.prototype, g = MediaDevices.prototype.getUserMedia, cap = P.getCapabilities, set = P.getSettings, stop = P.stop;
    MediaDevices.prototype.getUserMedia = function (c) { L.opened++; return g.call(this, c); };
    P.getCapabilities = function () { return { ...cap.call(this), torch: true, zoom: { min: 1, max: 8 }, focusMode: ['continuous', 'single-shot'] }; };
    P.getSettings = function () { return { ...set.call(this), torch: L.on }; }; P.stop = function () { L.on = false; return stop.call(this); };
    P.applyConstraints = async function (c) { const t = (c.advanced || []).find(a => 'torch' in a); if (!t) return; if (!t.torch && kind === 'da error') throw new DOMException('no', 'OperationError'); if (t.torch || kind === 'normal') L.on = t.torch; };
  }, kind);
  const p = await x.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://localhost:${port}/`); await p.waitForSelector('#bTorch:not([hidden])', { timeout: 20000 }); await p.waitForTimeout(300);
  const st = () => p.evaluate(() => ({ luz: L.on, boton: document.getElementById('bTorch').classList.contains('on'), veces: L.opened, video: !!document.querySelector('video').videoWidth })), tap = async () => { await p.click('#bTorch', { force: true }); await p.waitForTimeout(1500); return st(); };
  const a = await st(), r = [await tap(), await tap(), await tap(), await tap()], t = JSON.stringify(r.map(v => +v.luz)); say(!a.luz && t === '[1,0,1,0]' && r.every(v => v.boton === v.luz && v.video), `${kind}: enciende, apaga, enciende, apaga`, t); say(kind === 'normal' ? r[3].veces === a.veces : r[3].veces > a.veces, `${kind}: ${kind === 'normal' ? 'sin reabrir la cámara' : 'reabre la cámara para apagarla'}`); say(!errs.length, 'sin errores', errs.join(' ')); await x.close();
}
console.log(bad ? bad + ' fallos' : 'todo bien'); await b.close(); s.close(); process.exit(bad ? 1 : 0);
