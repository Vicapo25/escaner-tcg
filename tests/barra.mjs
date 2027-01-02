// La pastilla de la barra de abajo: centrada en su botón, con el icono y el nombre dentro, en móviles estrechos y anchos. node tests/barra.mjs [carpeta de fotos] [url]
import { chromium, serve, ROOT } from './lib.mjs';
const [dir, url] = process.argv.slice(2), srv = url ? null : await serve({ '/': ROOT + '/docs' }), base = url || `http://localhost:${srv.port}/vitrina/`, b = await chromium.launch({ proxy: url && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined }); let bad = 0;
for (const w of [320, 360, 393, 430, 820]) {
  const c = await b.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); await p.goto(base + '?nosw'); await p.waitForSelector('.tabs .on'); await p.waitForTimeout(700);
  for (const t of ['inicio', 'col', 'binders', 'buscar']) {
    await p.tap(`.tabs [data-t=${t}]`); await p.waitForTimeout(600);
    const m = await p.evaluate(() => { const R = e => e.getBoundingClientRect(), on = document.querySelector('.tabs .on'), P = R(document.querySelector('.tp')), B = R(document.querySelector('.tabs')), I = R(on.querySelector('.ic')), g = document.createRange(); g.selectNodeContents(on.querySelector('span:last-child')); const S = R(g), S2 = R(document.querySelector('.tabs .sc')), mid = r => r.left + r.width / 2; return { dx: mid(P) - mid(I), dt: mid(P) - mid(S), dy: P.top + P.height / 2 - B.top - B.height / 2, cont: (I.top - P.top) - (P.bottom - S.bottom), lado: Math.min(S.left - P.left, P.right - S.right), sc: Math.min(Math.abs(P.right - S2.left), Math.abs(P.left - S2.right)) }; });
    const ok = Math.abs(m.dx) < .4 && Math.abs(m.dt) < .4 && Math.abs(m.dy) < .4 && Math.abs(m.cont) < 2.6 && m.lado > 1.5; if (!ok) bad++; console.log(ok ? '✓' : '✗', w, t, Object.entries(m).map(([k, v]) => k + ' ' + v.toFixed(1)).join('  '));
    if (dir && w === 360) await p.screenshot({ path: `${dir}/barra-${t}.png`, clip: { x: 0, y: 680, width: w, height: 100 } });
  } await c.close();
}
await b.close(); srv?.s.close(); process.exit(bad ? 1 : 0);
