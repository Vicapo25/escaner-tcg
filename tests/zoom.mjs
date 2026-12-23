// De lejos y de cerca con fotos reales: frontal, acercarse, dorso, recorrer los bordes y volver. node tests/zoom.mjs <frontal> <esquinas> <dorso> <esquinas> <salida> [url|-]
// esquinas = x,y,x,y,x,y,x,y de la carta en la foto (0-1). Imprime qué dice la app en cada momento.
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import os from 'os'; import fs from 'fs';
const [front, fq, back, bq, out, base] = process.argv.slice(2), y = `${os.tmpdir()}/zoom-${process.pid}.y4m`, W = 1080, H = 1920, FPS = 8;
execFileSync('python3', ['-I', '-c', `
import sys,math,subprocess
from PIL import Image,ImageFilter
def big(f,q):
    a=Image.open(f).convert('RGB');q=[float(v) for v in q.split(',')];c=[(q[i]*a.width,q[i+1]*a.height) for i in range(0,8,2)];return a,c,a.resize((60,80)).resize((${W},${H})).filter(ImageFilter.GaussianBlur(60))
P=[big(sys.argv[1],sys.argv[2]),big(sys.argv[3],sys.argv[4])]
K=[(0,0,.5,.5,.72),(2,0,.5,.5,.72),(3,0,.86,.4,1.9),(4.5,0,.86,.6,1.9),(5.4,0,.5,.5,.72),(5.5,1,.5,.5,.72),(7.5,1,.5,.5,.72),(8.5,1,.84,.16,2.1),(10,1,.84,.8,2.1),(11,1,.16,.84,2.1),(12.5,1,.16,.16,2.1),(13.5,1,.5,.5,.72),(15,1,.5,.5,.72)]
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','${W}x${H}','-r','${FPS}','-i','-','-pix_fmt','yuv420p',sys.argv[5]],stdin=subprocess.PIPE)
for n in range(int(15*${FPS})):
    t=n/${FPS};i=max(k for k in range(len(K)-1) if K[k][0]<=t);a,b=K[i],K[i+1];s=(t-a[0])/(b[0]-a[0]);s=s*s*(3-2*s);im,c,bg=P[a[1]];u,v,z=[a[j]+(b[j]-a[j])*s for j in (2,3,4)]
    x=(c[0][0]*(1-u)+c[1][0]*u)*(1-v)+(c[3][0]*(1-u)+c[2][0]*u)*v;yy=(c[0][1]*(1-u)+c[1][1]*u)*(1-v)+(c[3][1]*(1-u)+c[2][1]*u)*v
    k=math.dist(c[0],c[1])/(z*${W});an=.03*math.sin(t*2);x+=k*12*math.sin(t*3);yy+=k*10*math.cos(t*2.3);co,si=k*math.cos(an),k*math.sin(an);m=(co,-si,x-co*${W}/2+si*${H}*.46,si,co,yy-si*${W}/2-co*${H}*.46)
    f=im.transform((${W},${H}),Image.AFFINE,m,Image.BICUBIC);w=Image.new('L',im.size,255).transform((${W},${H}),Image.AFFINE,m);bg2=bg.copy();bg2.paste(f,(0,0),w);p.stdin.write(bg2.filter(ImageFilter.GaussianBlur(.8)).tobytes())
p.stdin.close();p.wait()`, front, fq, back, bq, y]);
const { s, port } = await serve({ '/': ROOT + '/docs' }), b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y] });
const x = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['camera'] });
await x.addInitScript(([W, H]) => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: W, height: H } }); }; }, [W, H]);
const p = await x.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(base && base !== '-' ? base : `http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 });
let last = ''; const t0 = Date.now(); let n = 0;
while (Date.now() - t0 < (+process.env.SEG || 32) * 1000) { const v = await p.evaluate(() => [[...document.querySelectorAll('.tag')].map(t => t.textContent + (t.classList.contains('off') ? '(perdida)' : '')).join(' + ') || '—', document.getElementById('panel').hidden ? '' : document.getElementById('pName').textContent, document.getElementById('pWear').textContent + ' ‖ ' + document.getElementById('pCenter').textContent, document.getElementById('status').textContent, document.getElementById('video').currentTime]); const k = v.slice(0, 4).join(' | '); if (k !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5), k); last = k; } if ((Date.now() - t0) / 1000 > n * 1.5) await p.screenshot({ path: `${out}/z_${String(n++).padStart(2, '0')}.jpg`, quality: 70, type: 'jpeg' }); await p.waitForTimeout(80); }
console.log(errs.length ? 'ERRORES ' + errs.join(' ; ') : 'sin errores'); await b.close(); s.close(); if (process.env.KEEP) fs.renameSync(y, process.env.KEEP); else fs.rmSync(y, { force: true });
