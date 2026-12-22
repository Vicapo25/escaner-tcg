import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os';
// node tests/features.mjs <carpeta de salida> <carta EN Larvesta BLK 099 .webp>
const O = process.argv[2], CARD = process.argv[3], { s, port } = await serve({ '/': ROOT + '/docs' }); let fails = 0;
const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'OK  ' : 'FALLA', n, x); };
// etiqueta PSA simulada encima del marco
const psa = `${os.tmpdir()}/psa.png`, y = `${os.tmpdir()}/psa.y4m`;
execFileSync('python3', ['-c', `
from PIL import Image,ImageDraw,ImageFont
import glob,subprocess
f=subprocess.run("fc-list | grep 'DejaVuSans-Bold.ttf' | cut -d: -f1 | head -1",shell=True,capture_output=True,text=True).stdout.strip()
im=Image.new('RGB',(1440,2560),'#3a3a3a');d=ImageDraw.Draw(im);d.rectangle((180,250,1260,440),fill='white',outline='#c8102e',width=14)
F=ImageFont.truetype(f,38);d.text((210,275),'2025 POKEMON BLK EN',font=F,fill='black');d.text((210,325),'LARVESTA',font=F,fill='black');d.text((210,375),'ILLUSTRATION RARE',font=F,fill='black')
d.text((1230,275),'#099',font=F,fill='black',anchor='ra');d.text((1230,325),'GEM MT 10',font=F,fill='black',anchor='ra');d.text((1230,375),'118273645',font=F,fill='black',anchor='ra')
c=Image.open('${CARD}').convert('RGB').resize((945,1320),Image.LANCZOS);im.paste(c,(247,500));im.save('${psa}')`]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', psa, '-frames:v', '4', '-pix_fmt', 'yuv420p', y]);
const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' }, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y] });
const x = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'], acceptDownloads: true });
await x.addInitScript(() => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: 1440, height: 2560 } }); }; });
const p = await x.newPage(); p.on('pageerror', e => ok('sin errores JS', false, e.message)); await p.goto(`http://localhost:${port}/`);
await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 30000 });
await p.waitForSelector('#psa:not([hidden])', { timeout: 15000 }).catch(() => {});
ok('PSA leído de la etiqueta (simulada)', await p.getAttribute('#psa', 'href') === 'https://www.psacard.com/cert/118273645', await p.getAttribute('#psa', 'href'));
await p.waitForFunction(() => document.getElementById('pMeta').textContent.includes('099/086')); ok('carta del slab reconocida', true, await p.textContent('#pMeta')); await p.click('#pClose');
const T = id => p.textContent('#' + id), tap = async t => { for (const k of t) await p.locator('#keys button', { hasText: k }).first().click(); }, price = () => p.waitForFunction(() => document.getElementById('pTrend').textContent !== '…', null, { timeout: 12000 });
const find = async (lang, q) => { await p.click('#bFind'); await p.fill('#q', q); await p.locator('#found button', { hasText: lang === 'ja' ? 'JP' : 'EN/ES' }).first().click(); await price(); if (lang !== 'ja') await p.click(`#langs [data-l=${lang}]`); };
await p.click('#bFind'); await p.fill('#q', '118273645'); ok('PSA a mano', (await p.getAttribute('#qPsa', 'href')).endsWith('/118273645')); await p.click('#find .close');
await find('en', 'larvesta 015/086'); ok('versiones con precio distinto', (await p.locator('#pVars button').count()) === 4, (await p.locator('#pVars button').allTextContents()).join(', '));
const n0 = await T('pTrend'); await p.locator('#pVars button', { hasText: 'Master' }).click(); const n1 = await T('pTrend'); ok('Master Ball ≠ normal', n0 !== n1, `${n0} / ${n1}`); await p.screenshot({ path: O + '/variantes.png' }); await p.click('#pClose');
await find('en', 'BLK 99'); const tr = parseFloat((await T('pTrend')).replace(',', '.')), lim = Math.floor(tr * 80) / 100, f = v => v.toFixed(2).replace('.', ',');
await tap(f(lim)); ok('límite 80 % exacto → COMPRAR', await T('verdict') === 'COMPRAR', f(lim)); for (let i = 0; i < 6; i++) await tap('⌫'); await tap(f(lim + .01)); ok('un céntimo más → NO COMPRAR', await T('verdict') === 'NO COMPRAR', f(lim + .01));
ok('tendencia verde por encima', (await p.getAttribute('#pTrend', 'class')) === 'up'); for (let i = 0; i < 6; i++) await tap('⌫'); await tap(f(tr + 1)); ok('tendencia roja por debajo', (await p.getAttribute('#pTrend', 'class')) === 'down');
await p.click('#langs [data-l=es]'); await p.waitForFunction(() => document.querySelector('#langs .on').textContent === 'ES'); ok('cambio EN→ES en el panel', (await T('pMeta')).includes('Fulgor Negro'), await T('pMeta')); ok('nota del español', (await T('pNote')).includes('no específico del español'));
await price(); await tap('9'); await p.click('#bSave'); await p.waitForSelector('#panel', { state: 'hidden' });
await find('ja', 'SV11B 103'); ok('japonesa SV11B a mano', (await T('pMeta')).includes('103/086') && await p.textContent('#langs .on') === 'JP', `${await T('pName')} ${await T('pLow')} ${await T('pTrend')}`); await tap('3,5'); await p.click('#bSave'); await p.waitForSelector('#panel', { state: 'hidden' });
await p.click('#bCol'); await p.waitForSelector('.it'); ok('colección: 2 cartas', await p.locator('.it').count() === 2, await T('colSum')); await p.waitForTimeout(900); await p.screenshot({ path: O + '/coleccion.png' });
await p.click('#colF [data-f=ja]'); await p.waitForFunction(() => document.querySelectorAll('.it').length === 1); ok('filtro JP', true); await p.click('#colF [data-f=""]');
const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { navigator.canShare = undefined; document.getElementById('bExp').click(); })]); const file = O + '/export.json'; await d.saveAs(file); ok('exportar JSON', JSON.parse(fs.readFileSync(file)).cartas.length === 2);
for (let i = 0; i < 2; i++) { const n = await p.locator('.it').count(), z = p.locator('.it button').first(); await z.click(); await z.click(); await p.waitForFunction(n => document.querySelectorAll('.it').length === n - 1, n); } ok('borrar', await p.locator('.it').count() === 0);
await p.setInputFiles('#fImp', file); await p.waitForFunction(() => document.querySelectorAll('.it').length === 2); ok('importar JSON', true);
await p.setInputFiles('#fImp', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await p.waitForTimeout(300); ok('archivo inválido avisado', (await T('toast')).includes('no es una copia')); await p.click('#col .close');
await p.click('#bSet'); await p.fill('#sPct', '70'); await p.click('#set .close'); await find('en', 'BLK 99'); await tap(f(lim)); ok('70 % en ajustes cambia el veredicto', await T('verdict') === 'NO COMPRAR'); await p.click('#pClose');
await p.reload(); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 30000 }); ok('ajustes recordados', await p.evaluate(() => localStorage.pct === '70'));
await p.waitForSelector('html[data-offline=listo]', { state: 'attached', timeout: 20000 });
await x.setOffline(true); s.close(); s.closeAllConnections?.(); await p.reload(); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 30000 }).catch(() => {}); ok('abre y lee sin conexión', (await T('status')).startsWith('Apunta') || !(await p.locator('#panel').isHidden()), await T('status'));
await find('en', 'BLK 99'); ok('sin red: precio guardado', (await T('pTrend')).includes('€'), await T('pTrend')); await p.click('#pClose'); await find('en', 'BLK 98'); ok('sin red y sin copia: no inventa', await T('verdict') === 'Sin conexión', await T('verdict'));
await b.close();
// PSA 10: respuestas con la forma documentada de PokeInvest (la red real exige una clave personal)
{ const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } }), { s, port } = await serve({ '/': ROOT + '/docs' }), x = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await x.newPage(), calls = []; let mode = 200;
  await x.route('https://www.pokeinvest.io/api/**', r => { const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-api-key' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); const id = r.request().url().split('/').pop(); calls.push([id, r.request().headers()['x-api-key']]); const g = (usd, n) => [{ grader: 'CGC', grade: '10', median_usd: 1 }, { grader: 'PSA', grade: '10', median_usd: usd, sales: n, window_days: 90, basis: 'median', newest_sale: { usd, date: '2026-12-01' } }];
    r.fulfill({ status: mode, headers: cors, json: id === 'pi_9' ? { name: 'Manaphy [Reverse Holo] #25', page_url: 'https://www.pokeinvest.io/card/x', graded: g(18, 4) } : { name: 'Manaphy #25', page_url: 'https://www.pokeinvest.io/card/y', graded: id === '146679' ? g(44.95, 12) : [], other_printings: [{ name: 'Manaphy [Reverse Holo] #25', pokeinvest_id: 'pi_9' }] } }); });
  await p.goto(`http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 });
  const T = id => p.textContent('#' + id), open = async q => { await p.click('#bFind'); await p.fill('#q', q); await p.locator('#found button').first().click(); await p.waitForFunction(() => document.getElementById('pTrend').textContent !== '…', null, { timeout: 12000 }); }, key = async k => { await p.click('#bSet'); await p.fill('#sKey', k); await p.click('#set .close'); }, ten = async t => p.waitForFunction(t => document.getElementById('pTen').textContent.includes(t), t, { timeout: 6000 }).then(() => true, () => false);
  await open('manaphy 25/73'); const u = new URL(await p.getAttribute('#pPsa', 'href')); ok('PSA 10 sin clave: ventas de eBay', u.searchParams.get('LH_Sold') === '1' && /Manaphy 25 Shining Legends "PSA 10"/.test(u.searchParams.get('_nkw')) && !calls.length, u.searchParams.get('_nkw')); await p.click('#pClose');
  mode = 401; await key('mala'); await open('manaphy 25/73'); await p.waitForFunction(() => document.getElementById('pTenNote').textContent, null, { timeout: 6000 }); ok('clave mala: se avisa', (await T('pTenNote')).includes('no válida') && await ten('Ventas'), await T('pTenNote')); await p.click('#pClose');
  mode = 200; await key('pk_prueba'); await open('manaphy 25/73'); ok('PSA 10 con clave', await ten('44,95 $') && calls.at(-1).join() === '146679,pk_prueba', await T('pTenNote')); await p.click('#bAsk').catch(() => {}); await p.screenshot({ path: O + '/psa10.png' });
  if (await p.locator('#pVars button', { hasText: 'Reverse' }).count()) { await p.locator('#pVars button', { hasText: 'Reverse' }).click(); ok('la reverse tiene su propio PSA 10', await ten('18,00 $'), calls.map(c => c[0]).join()); } const n = calls.length; await p.click('#pClose'); await open('manaphy 25/73'); ok('segunda vez: no gasta consulta', await ten('44,95 $') && calls.length === n);
  await p.click('#pClose'); await open('BLK 98'); ok('sin ventas: no inventa', await ten('Sin ventas'), await T('pTen')); const h = (await p.locator('#panel').boundingBox()).height; ok('panel compacto', h < 190, Math.round(h) + ' px'); await b.close(); s.close(); }
console.log(fails ? fails + ' fallos' : 'todo bien'); process.exit(fails ? 1 : 0);
