// Precio pegado a la carta: una nota amarilla y una etiqueta blanca que tapa los PS, ante la cámara falsa. node tests/tag.mjs <carpeta> <carta EN Larvesta BLK 099 .webp> [url|-]
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import fs from 'fs';
const [dir, card, base] = process.argv.slice(2), W = 720, H = 1280; fs.mkdirSync(dir, { recursive: true }); let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'OK  ' : 'FALLA', n, x); };
for (const [name, text, paper, w, x, y] of [['nota', '6,50 €', '#fff078', .36, .58, .7], ['etiqueta', '12,95 €', '#ffffff', .34, .65, .012], ['sin', '', '#fff', 0, 0, 0]]) {
  const f = `${dir}/${name}.y4m`; execFileSync('python3', ['-I', '-c', `
import sys,math,subprocess
from PIL import Image,ImageDraw,ImageFilter,ImageFont
c=Image.open(sys.argv[1]).convert('RGB').resize((900,1257),Image.LANCZOS);t,paper,w,x,y=sys.argv[2],sys.argv[3],*map(float,sys.argv[4:7])
F=subprocess.run("fc-list | grep 'DejaVuSans-Bold.ttf' | cut -d: -f1 | head -1",shell=True,capture_output=True,text=True).stdout.strip()
if t:
    n=Image.new('RGB',(560,190),paper);ImageDraw.Draw(n).text((280,95),t,font=ImageFont.truetype(F,104),anchor='mm',fill=(25,25,40));W=int(900*w);n=n.resize((W,int(W*190/560)),Image.LANCZOS).convert('RGBA').rotate(4,expand=True,resample=Image.BICUBIC);c.paste(n,(int(x*900),int(y*1257)),n)
w=450;h=int(w*88/63);k=Image.new('L',(w,h),0);ImageDraw.Draw(k).rounded_rectangle((0,0,w-1,h-1),radius=w*.049,fill=255);c=c.resize((w,h),Image.LANCZOS)
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','${W}x${H}','-r','10','-i','-','-pix_fmt','yuv420p',sys.argv[7]],stdin=subprocess.PIPE)
for i in range(30):
    a=1.5*math.sin(i*math.pi/15);b=Image.new('RGB',(${W},${H}),(176,138,96));q=c.rotate(a,expand=True,resample=Image.BICUBIC);r=k.rotate(a,expand=True,resample=Image.BICUBIC);b.paste(q,(int(360-q.width/2+6*math.sin(i*math.pi/7)),int(690-q.height/2)),r);p.stdin.write(b.filter(ImageFilter.GaussianBlur(.8)).tobytes())
p.stdin.close();p.wait()`, card, text, paper, w, x, y, f].map(String));
  const { s, port } = await serve({ '/': ROOT + '/docs' }), b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + f] });
  const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'], serviceWorkers: 'block' }); await c.addInitScript(([W, H]) => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: W, height: H } }); }; }, [W, H]);
  const p = await c.newPage(), errs = [], T = id => p.textContent('#' + id); p.on('pageerror', e => errs.push(e.message)); await p.goto(base && base !== '-' ? base : `http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 }); await p.waitForFunction(() => /€/.test(document.getElementById('pTrend').textContent) && !document.querySelector('#pTrend .odo'), null, { timeout: 20000 }); const t0 = Date.now();
  if (text) { await p.waitForFunction(() => document.getElementById('verdict').textContent, null, { timeout: 15000 }).catch(() => {}); const t = Date.now() - t0; await p.waitForTimeout(1500); const v = parseFloat(text.replace(',', '.')); ok(name + ': precio leído y veredicto sin tocar nada', /ETIQUETA/.test(await T('kAsk')) && parseFloat((await T('pAsk')).replace(',', '.')) === v && (await T('verdict')) === (v < 10 ? 'COMPRAR' : 'NO COMPRAR'), `${await T('kAsk')} ${await T('pAsk')} ${await T('verdict')} ${(t / 1000).toFixed(1)} s`); }
  await p.waitForTimeout(text ? 1500 : 9000); ok(name + ': no la toma por falsa ni por gastada', !/Sospecha/.test(await T('cFake')) && !/Claro|Fuerte/.test(await T('cFront')), await T('cFake') + ' ' + await T('cFront')); if (!text) ok('sin etiqueta no inventa un precio', !(await T('pAsk')) && (await T('kAsk')) === 'PIDEN', await T('pAsk'));
  await p.screenshot({ path: `${dir}/${name}.png` }); if (text) { await p.click('#bAsk'); await p.locator('#keys button', { hasText: '8' }).first().click(); await p.waitForTimeout(2500); ok(name + ': lo escrito a mano manda', (await T('pAsk')).trim() === '8 €' && (await T('kAsk')) === 'PIDEN', await T('pAsk')); }
  ok(name + ': sin errores', !errs.length, errs.join(';')); await b.close(); s.close(); fs.rmSync(f, { force: true });
}
console.log(bad ? bad + ' fallos' : 'todo bien'); process.exit(bad ? 1 : 0);
