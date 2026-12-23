// Señales de falsa de punta a punta: la carta oficial, la misma con los PS cambiados y la misma en dorado, ante la cámara falsa. node tests/fake.mjs <carpeta> [parte/total] [url|-]
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import fs from 'fs';
const [dir, part = '0/1', base] = process.argv.slice(2), [k0, kn] = part.split('/').map(Number), W = 1080, H = 1920; fs.mkdirSync(dir, { recursive: true }); let bad = 0;
const CARDS = [['me04-116', 'en/me/me04/116'], ['me02.5-290', 'en/me/me02.5/290'], ['sv05-166', 'en/sv/sv05/166']], jobs = CARDS.flatMap(c => ['oficial', 'ps', 'metal'].map(m => [...c, m])).filter((_, i) => i % kn === k0);
for (const [id, u, mode] of jobs) {
  const f = `${dir}/${id}.webp`, y = `${dir}/${id}-${mode}.y4m`; if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(`https://assets.tcgdex.net/${u}/high.webp`)).arrayBuffer()));
  execFileSync('python3', ['-I', '-c', `
import sys,math,subprocess
from PIL import Image,ImageDraw,ImageFilter,ImageFont,ImageOps
c=Image.open(sys.argv[1]).convert('RGB').resize((1200,1676),Image.LANCZOS);m=sys.argv[2]
if m=='ps':
    d=ImageDraw.Draw(c);d.text((1035,92),'9950',font=ImageFont.load_default(104),anchor='rm',fill=(200,20,25),stroke_width=7,stroke_fill='white')
if m=='metal': c=ImageOps.colorize(ImageOps.grayscale(c),(70,45,5),(255,240,185),(205,165,70))
w=700;h=int(w*88/63);k=Image.new('L',(w,h),0);ImageDraw.Draw(k).rounded_rectangle((0,0,w-1,h-1),radius=w*.049,fill=255);c=c.resize((w,h),Image.LANCZOS)
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','${W}x${H}','-r','8','-i','-','-pix_fmt','yuv420p',sys.argv[3]],stdin=subprocess.PIPE)
for i in range(32):
    a=2*math.sin(i*math.pi/16);b=Image.new('RGB',(${W},${H}),(52,56,60));q=c.rotate(a,expand=True,resample=Image.BICUBIC);r=k.rotate(a,expand=True,resample=Image.BICUBIC);b.paste(q,(int(540-q.width/2+8*math.sin(i*math.pi/8)),int(1130-q.height/2)),r);p.stdin.write(b.filter(ImageFilter.GaussianBlur(1)).point(lambda v:int(v*.9+8)).tobytes())
p.stdin.close();p.wait()`, f, mode, y]);
  const { s, port } = await serve({ '/': ROOT + '/docs' }), b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y] });
  const x = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['camera'] }); await x.addInitScript(([W, H]) => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: W, height: H } }); }; }, [W, H]);
  const p = await x.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(base && base !== '-' ? base : `http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 }); const t = Date.now();
  await p.waitForFunction(() => /Sospecha|Sin avisos/.test(document.getElementById('cFake').textContent), null, { timeout: 25000 }).catch(() => {}); const T = id => p.textContent('#' + id), got = await T('cFake'), ok = /Sospecha/.test(got) === (mode !== 'oficial') && /Sospecha|Sin avisos/.test(got) && !errs.length; if (!ok) bad++;
  console.log(ok ? 'OK  ' : 'FALLA', id, mode, '→', await T('pName'), '|', got, '|', (await T('pFake')).slice(0, 90), '|', await T('verdict'), ((Date.now() - t) / 1000).toFixed(1) + ' s', errs.join(';')); await p.screenshot({ path: `${dir}/${id}-${mode}.png`, timeout: 60000 }); await b.close(); s.close(); fs.rmSync(y, { force: true });
}
console.log(bad ? bad + ' fallos' : 'todo bien'); process.exit(bad ? 1 : 0);
