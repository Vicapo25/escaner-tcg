// Desgaste de punta a punta: frontal y luego dorso ante la cámara falsa. node tests/wear.mjs <frontal> <dorso.png> <l,t,r,b del dorso> <salida.png> [url|-] [precios que piden, separados por /]
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import os from 'os'; import fs from 'fs';
const [front, back, box, png, base, asks] = process.argv.slice(2), y = `${os.tmpdir()}/wear-${process.pid}.y4m`, W = 1080, H = 1920;
execFileSync('python3', ['-c', `
import sys,math
from PIL import Image,ImageDraw,ImageFilter
import subprocess
F=Image.open(sys.argv[1]).convert('RGB');B=Image.open(sys.argv[2]).convert('RGB').crop(tuple(map(int,sys.argv[3].split(','))))
def scene(c,i,w=640):
    h=int(w*88/63);z=2;c=c.resize((w*z,h*z),Image.LANCZOS);m=Image.new('L',c.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,w*z-1,h*z-1),radius=w*z*.049,fill=255)
    bg=Image.new('RGB',(${W},${H}),(58,74,66));a=2+1.5*math.sin(i/5);c=c.rotate(a,expand=True,resample=Image.BICUBIC);m=m.rotate(a,expand=True,resample=Image.BICUBIC);s=(c.width//z,c.height//z)
    bg.paste(c.resize(s,Image.LANCZOS),(int(${W}/2-s[0]/2+8*math.sin(i/4)),int(${H}*.6-s[1]/2+6*math.cos(i/3))),m.resize(s,Image.LANCZOS));return bg.filter(ImageFilter.GaussianBlur(.6))
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','${W}x${H}','-r','8','-i','-','-pix_fmt','yuv420p',sys.argv[4]],stdin=subprocess.PIPE)
for i in range(24):p.stdin.write(scene(F,i).tobytes())
for i in range(64):p.stdin.write(scene(B,i).tobytes())
p.stdin.close();p.wait()`, front, back, box, y]);
const { s, port } = await serve({ '/': ROOT + '/docs' }), b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y] });
const x = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'] });
await x.addInitScript(([W, H]) => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: W, height: H } }); }; }, [W, H]);
const p = await x.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(base && base !== '-' ? base : `http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 });
await p.waitForSelector('#panel:not([hidden])', { timeout: 25000 }).catch(() => {}); const antes = await p.textContent('#pWear');
await p.waitForFunction(() => /^(Dorso: sin|Desgaste)/.test(document.getElementById('pWear').textContent), null, { timeout: 25000 }).catch(() => {}); await p.waitForTimeout(700); await p.screenshot({ path: png });
console.log(await p.textContent('#pName'), '|', antes, '→', await p.textContent('#pWear'), '| etiqueta:', await p.evaluate(() => [...document.querySelectorAll('.tag')].map(t => t.textContent).join(' · ')), '| panel', await p.evaluate(() => Math.round(document.getElementById('panel').getBoundingClientRect().height)), 'px', errs.join(' ; '));
if (asks) { if (await p.locator('#pad').isHidden()) await p.click('#bAsk'); for (const n of asks.split('/')) { for (let i = 0; i < 6; i++) await p.locator('#keys button', { hasText: '⌫' }).click(); for (const k of n) await p.locator('#keys button', { hasText: k }).first().click(); console.log('  piden', n, '→', await p.textContent('#verdict'), await p.getAttribute('#verdict', 'data-v')); } await p.screenshot({ path: png.replace('.png', '-pide.png') }); }
await b.close(); s.close(); fs.rmSync(y, { force: true });
