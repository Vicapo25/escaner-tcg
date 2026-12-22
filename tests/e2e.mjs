// Prueba completa: cámara falsa → lectura → precio en vivo. node tests/e2e.mjs carta.webp idiomaEsperado pide salida.png
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import os from 'os'; import path from 'path'; import fs from 'fs';
const [img, lang, ask, png, base] = process.argv.slice(2), y4m = path.join(os.tmpdir(), `cam-${process.pid}.y4m`);
if (img !== '-') execFileSync('python3', [ROOT + '/tests/scene.py', img, y4m]);
const { s, port } = await serve({ '/': ROOT + '/docs' }), url = base || `http://localhost:${port}/`;
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(img !== '-' ? ['--use-file-for-fake-video-capture=' + y4m] : [])] });
const x = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'] });
// Chromium de escritorio no gira el sensor como un móvil: se pide el vídeo vertical tal cual
await x.addInitScript(() => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function (c) { return g.call(this, { video: { width: 1440, height: 2560 } }); }; });
const p = await x.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push(r.url() + ' ' + r.failure()?.errorText)); p.on('console', m => !/Estimating resolution/.test(m.text()) && m.type() !== 'log' && errs.push(m.text()));
const t0 = Date.now(); await p.goto(url);
await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 }).catch(() => {}); const t1 = Date.now();
let seen = 'nada'; try { await p.waitForFunction(() => !document.getElementById('panel').hidden || !document.getElementById('choose').hidden, null, { timeout: 20000 }); seen = await p.evaluate(() => document.getElementById('panel').hidden ? 'elegir' : 'panel'); } catch {}
const t2 = Date.now(); let txt = '';
if (seen === 'panel') { await p.waitForFunction(() => document.getElementById('pTrend').textContent !== '…', null, { timeout: 12000 }).catch(() => {}); await p.waitForFunction(() => document.getElementById('langs').dataset.auto !== 'leyendo' || !document.getElementById('choose').hidden, null, { timeout: 20000 }).catch(() => {}); if (await p.locator('#choose').isVisible()) seen = 'panel→elegir'; else if (ask !== '-') { await p.click('#bAsk'); for (const k of ask) await p.locator('#keys button', { hasText: k }).first().click(); } }
await p.waitForFunction(() => document.getElementById('langs').dataset.auto !== 'leyendo', null, { timeout: 15000 }).catch(() => {}); const t3 = Date.now();
txt = await p.evaluate(() => ['pName', 'pMeta', 'pNote', 'pLow', 'pTrend', 'pAvg', 'pAsk', 'verdict'].map(i => document.getElementById(i).textContent).join(' | ') + ' || ' + document.getElementById('pTrend').className + ' || opciones: ' + document.getElementById('chooseList').innerText.replace(/\n/g, ' '));
txt += ' || etiquetas: ' + await p.evaluate(() => [...document.querySelectorAll('.tag')].map(t => t.ariaLabel + (t.classList.contains('best') ? ' ★' : '')).join(' · ')) + ' || ' + await p.evaluate(() => document.getElementById('status').textContent);
await p.screenshot({ path: png });
console.log(img.split(',').map(f => path.basename(f)).join(','), `[esperado ${lang}]`, seen, `lector listo ${t1 - t0} ms, identificada +${t2 - t1} ms, idioma +${t3 - t2} ms\n  `, txt, errs.length ? '\n  ERR ' + [...new Set(errs)].slice(0, 5).join('\n  ') : '');
await b.close(); s.close(); fs.rmSync(y4m, { force: true });
