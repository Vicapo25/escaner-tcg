// Página de 9 con cuatro etiquetas y paso de página: se leen solas, no se inventa ninguna, y al pasar la página se van los precios y la ficha de la anterior. node tests/pagina.mjs <carpeta> [url|-]
import { chromium, serve, ROOT } from './lib.mjs'; import { execFileSync } from 'child_process'; import fs from 'fs';
const [dir, base] = process.argv.slice(2), W = 1080, H = 2340, f = `${dir}/pagina.mjpeg`; fs.mkdirSync(dir, { recursive: true }); let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'OK  ' : 'FALLA', n, x); };
const A = [['sv05', '165', '12 €'], ['sv05', '166', ''], ['me01', '152', ''], ['sv10.5b', '099', '20,00€'], ['sv10.5w', '101', '8 €'], ['me02', '097', '10 €'], ['sv10.5w', '013', ''], ['sv10.5w', '023', ''], ['sv03.5', '179', '']], B = [['sv08', '237', ''], ['me01', '137', ''], ['sv04', '191', ''], ['sv08', '198', ''], ['me01', '144', ''], ['sv04', '246', ''], ['sv10.5b', '033', ''], ['sv10.5b', '053', ''], ['sv10.5w', '078', '']];
await Promise.all([...A, ...B].map(async ([s, n]) => { const o = `${dir}/${s}-${n}.webp`; if (!fs.existsSync(o)) { const j = await (await fetch(`https://api.tcgdex.net/v2/en/cards/${s}-${n}`)).json(); fs.writeFileSync(o, Buffer.from(await (await fetch(j.image + '/high.webp')).arrayBuffer())); } }));
execFileSync('python3', ['-I', '-c', `
import sys,math,subprocess,io
from PIL import Image,ImageDraw,ImageFilter,ImageFont
F=subprocess.run("fc-list | grep 'DejaVuSans-Bold.ttf' | cut -d: -f1 | head -1",shell=True,capture_output=True,text=True).stdout.strip();W,H=${W},${H};w=216;h=302;V=sys.argv[2:];P=[]
for k in range(2):
    B=Image.new('RGB',(W,H),(150,118,84));D=ImageDraw.Draw(B);D.rectangle((90,640,W-90,1740),fill=(30,31,34));D.rectangle((0,0,60,60),fill=(0,0,255) if k else (255,0,0));L=V[k*18:k*18+18]
    for i in range(9):
        x=165+(i%3)*258;y=690+(i//3)*340;c=Image.open(L[i*2]).convert('RGB').resize((w,h),Image.LANCZOS);m=Image.new('L',(w,h),0);ImageDraw.Draw(m).rounded_rectangle((0,0,w-1,h-1),radius=10,fill=255);B.paste(c,(x,y),m)
        t=L[i*2+1]
        if t:
            n=Image.new('RGB',(360 if len(t)<5 else 520,190),'#f8f8fa');ImageDraw.Draw(n).text((n.width/2,95),t,font=ImageFont.truetype(F,110),anchor='mm',fill=(35,45,140));n=n.resize((int(n.width*.21),40),Image.LANCZOS).convert('RGBA').rotate(4,expand=True,resample=Image.BICUBIC);B.paste(n,(x-6+(i%3)*50,y+130),n)
    P.append(B.filter(ImageFilter.GaussianBlur(.8)))
def J(b,i):
    o=io.BytesIO();b.transform(b.size,Image.AFFINE,(1,0,6*math.sin(i*math.pi/30),0,1,5*math.cos(i*math.pi/30)),Image.BILINEAR).save(o,'JPEG',quality=88,subsampling=2);return o.getvalue()
def T(i):
    b=P[1].copy();z=max(2,int((W-180)*(1-(i+1)/24)));b.paste(P[0].crop((90,640,W-90,1740)).resize((z,1100)),(90,640));return b
A=[J(P[0],i) for i in range(60)];C=[J(P[1],i) for i in range(60)]
with open(sys.argv[1],'wb') as o:
    for i in range(480): o.write(A[i%60])
    for i in range(24): o.write(J(T(i),i))
    for i in range(24,264): o.write(C[i%60])
`, f, ...[...A, ...B].flatMap(([s, n, t]) => [`${dir}/${s}-${n}.webp`, t])]);
const { s, port } = await serve({ '/': ROOT + '/docs' }), b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + f] });
const c = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'], serviceWorkers: 'block' }); await c.addInitScript(([W, H]) => { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function () { return g.call(this, { video: { width: W, height: H } }); }; }, [W, H]);
const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(base && base !== '-' ? base : `http://localhost:${port}/`); await p.waitForFunction(() => document.documentElement.dataset.visor === 'listo', null, { timeout: 40000 });
await p.evaluate(() => { const v = document.querySelector('video'), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 4; window.page = () => { x.drawImage(v, 10, 10, 30, 30, 0, 0, 4, 4); const d = x.getImageData(0, 0, 4, 4).data; return d[0] > d[2] ? 'A' : 'B'; }; window.log = []; const see = () => { log.push([performance.now(), page(), [...document.querySelectorAll('.tag:not(.ya)')].filter(e => !e.hidden && e.style.visibility !== 'hidden' && +getComputedStyle(e).opacity > .4).map(e => e.ariaLabel)]); setTimeout(see, 60); }; see(); });
const now = k => p.waitForFunction(k => page() === k, k, { timeout: 40000, polling: 50 }), tags = () => p.evaluate(() => [...document.querySelectorAll('.tag')].map(e => e.ariaLabel)), WANT = [['Deerling', 12], ['Larvesta', 20], ['Litwick', 8], ['Dewgong', 10]];
if (await p.evaluate(() => page()) === 'A') await now('B'); await now('A'); const t0 = Date.now(), first = {}; let last = [];
while (Date.now() - t0 < 9000) { last = await tags(); for (const [n, v] of WANT) if (!first[n] && last.some(x => x.startsWith(n) && new RegExp(`piden ${v} €`).test(x))) first[n] = ((Date.now() - t0) / 1000).toFixed(1); await p.waitForTimeout(100); }
await p.screenshot({ path: `${dir}/pagina.png` }); ok('las nueve con precio', last.length === 9, last.length); ok('las cuatro etiquetas, sin tocar nada', WANT.every(([n]) => first[n]), JSON.stringify(first)); const free = last.filter(x => !WANT.some(([n]) => x.startsWith(n)) && /piden|¿/.test(x)); ok('las que no llevan, nada', !free.length, free.join(' | '));
await p.locator('.tag[aria-label^=Deerling]').evaluate(e => e.click()); await p.waitForTimeout(2500); ok('la ficha se abre con su precio', /12/.test(await p.textContent('#pAsk')) && (await p.textContent('#pName')) === 'Deerling', await p.textContent('#pAsk')); await now('B'); const t1 = Date.now();
await p.waitForFunction(() => document.getElementById('panel').hidden, null, { timeout: 12000, polling: 50 }).catch(() => {}); const gone = (Date.now() - t1) / 1000; ok('la ficha de la página anterior se quita sola', gone < 5, gone.toFixed(1) + ' s'); await p.waitForTimeout(2500); await p.screenshot({ path: `${dir}/pagina-b.png` });
const R = await p.evaluate(() => { const i = log.findLastIndex((l, k) => k && l[1] === 'B' && log[k - 1][1] === 'A'), t = log[i][0]; return log.slice(i).map(l => [Math.round(l[0] - t), l[2]]); }), old = /^(Deerling|Sawsbuck|Delibird|Larvesta|Litwick|Dewgong|Emboar|Samurott|Mr\. Mime)/, stale = R.filter(l => l[1].some(x => old.test(x))).at(-1)?.[0] ?? 0; ok('los precios de la página anterior se van enseguida', stale < 1100, stale + ' ms desde que empieza a pasarla (dura 800)'); ok('y salen los de la nueva', (await tags()).length > 6, (await tags()).join(' | '));
ok('sin errores', !errs.length, errs.join(';')); await b.close(); s.close(); fs.rmSync(f, { force: true }); console.log(bad ? bad + ' fallos' : 'todo bien'); process.exit(bad ? 1 : 0);
