# escenas de cámara: python3 escena.py salida.mjpeg foto[,foto…]  (1 a 4 cartas, con desenfoque, ruido, sombra y brillo)
import sys,math,io,random,numpy as np
from PIL import Image,ImageDraw,ImageFilter
W,H=1080,1920; F=sys.argv[2].split(','); random.seed(len(F)*7+len(F[0])); B=Image.new('RGB',(W,H),(112,92,74)); d=ImageDraw.Draw(B)
for i in range(60): x,y=random.randrange(W),random.randrange(H); d.line((x,y,x+random.randrange(200,500),y+random.randrange(-20,20)),fill=(104,86,68),width=3)
P=[(640,220,400)] if len(F)==1 else [(430,80,300),(430,570,300),(430,80,1000),(430,570,1000)]
for f,(w,x,y) in zip(F,P):
    h=round(w*88/63); c=Image.open(f).convert('RGBA'); z=Image.new('RGBA',c.size,(255,255,255,255)); z.alpha_composite(c); c=z.convert('RGB').resize((w,h),Image.LANCZOS); m=Image.new('L',(w,h),0); ImageDraw.Draw(m).rounded_rectangle((0,0,w-1,h-1),radius=w*.045,fill=255); B.paste(c,(x,y),m)
a=np.asarray(B.filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32); yy,xx=np.mgrid[0:H,0:W]; a*=(.72+.28*(xx/W))[...,None]; a+=(60*np.exp(-(((xx-700)/260)**2+((yy-900)/160)**2)))[...,None]; a=a*np.array([1.04,1,.9]); B=Image.fromarray(np.clip(a,0,255).astype(np.uint8)); R=np.random.default_rng(1)
with open(sys.argv[1],'wb') as o:
    for i in range(40):
        t=2*math.pi*i/40; g=B.rotate(1.5*math.sin(t),Image.BILINEAR,translate=(7*math.sin(t),5*math.cos(t)),fillcolor=(112,92,74)); n=np.asarray(g).astype(np.int16)+R.normal(0,5,(H,W,1)).astype(np.int16); b=io.BytesIO(); Image.fromarray(np.clip(n,0,255).astype(np.uint8)).save(b,'JPEG',quality=86); o.write(b.getvalue())
