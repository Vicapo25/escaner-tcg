// Copias iguales e idioma: la cámara pasea por un álbum pintado y se mira qué acaba en la bandeja y qué banderas se enseñaron por el camino. node tests/copias.mjs [escena,…] [url]
import { chromium, serve, ROOT, suplente } from './lib.mjs';
import { S, pintor } from './album.mjs';
const [pick, base] = process.argv.slice(2), names = pick && pick !== '-' ? pick.split(',') : Object.keys(S); let bad = 0;
const srv = base ? null : await serve({ '/': ROOT + '/docs' }), url = base || `http://localhost:${srv.port}/vitrina/`, b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream'] });
for (const n of names) {
  const E = S[n], c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'], serviceWorkers: 'block' }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await suplente(c); if (process.env.VER) p.on('console', m => /^DBG/.test(m.text()) && console.log(m.text().slice(0, 300)));
  await c.addInitScript(`window.pintor = ${pintor}`); await c.addInitScript(({ escena, lento }) => {
    localStorage.debugVitrina = 1; const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; cv.getContext('2d').fillRect(0, 0, 1080, 1920); navigator.mediaDevices.getUserMedia = async () => cv.captureStream(30);
    window.paseo = async () => { const P = await pintor(escena, cv), a = performance.now(); let n = 0, t; while ((t = (performance.now() - a) / lento) < P.total) { P.en(t); n++; await new Promise(ok => setTimeout(ok, 33)); } return Math.round(n / (P.total * lento) * 1000); };
    window.vistas = new Map();
  }, { escena: E, lento: +process.env.LENTO || 1 });
  await p.goto(url + '?nosw&escanear'); await p.waitForSelector('.sn[data-listo]', { timeout: 60000 }); await p.evaluate(() => { const see = () => { for (const i of scanDbg.tray) { const f = [...document.querySelectorAll('.tray .tr')][scanDbg.tray.indexOf(i)]?.querySelector('.fl'); if (!f) continue; const k = f.className.replace(/fl | ?f-/g, ''), l = vistas.get(i) || vistas.set(i, []).get(i); if (l.at(-1) !== k) l.push(k); } requestAnimationFrame(see); }; see(); });
  const fps = await p.evaluate(() => paseo()); const got = () => p.evaluate(() => { const m = {}; for (const i of scanDbg.tray) { const k = `${i.key}/${i.lang}`; m[k] = (m[k] || 0) + i.n; } return Object.entries(m).map(([k, n]) => k + '×' + n).sort(); }); let G = await got(); const t = Date.now(); while (![E.es, E.o].some(e => e?.join() === G.join()) && Date.now() - t < (n === 'pagina' ? 15000 : 2500)) { await p.waitForTimeout(150); G = await got(); }
  const F = await p.evaluate(() => [...vistas].map(([i, l]) => `${i.key.split('|').slice(1).join('|')}: ${l.join('→')}`)), twice = F.filter(x => x.split('→').filter(y => /(^|: )(en|es|ja)$/.test(y)).length > 1), good = [E.es, E.o].some(e => e?.join() === G.join()) && !twice.length && !errs.length; if (!good) bad++;
  console.log(good ? 'OK  ' : 'FALLA', n.padEnd(8), G.join('  '), good ? '' : '\n       esperaba ' + E.es.join('  '), '\n      ', F.join(' ; '), errs.join(), fps + ' fps'); await c.close();
}
await b.close(); srv?.s.close(); console.log(bad ? bad + ' fallos' : 'todo bien'); process.exit(bad ? 1 : 0);
