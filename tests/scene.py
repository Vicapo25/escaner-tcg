# Genera un vídeo y4m de cámara falsa con una carta: scene.py carta salida.y4m [blur rot brillo ruido]
import sys,random
from PIL import Image,ImageFilter,ImageEnhance
src,out=sys.argv[1:3];blur,rot,bri,noise=[float(x) for x in (sys.argv[3:7] or [.6,.8,.95,10])]
W,H=1440,2560;vw,vh=390,844;k=max(vw/W,vh/H)              # misma cuenta que object-fit:cover
fw=vw/k;srcs=src.split(',')                               # fw = ancho visible del vídeo
raw=src.startswith('raw:');cards=[]                       # raw:foto llena la pantalla; a,b,c… reparte varias cartas
if raw: ph=Image.open(src[4:]).convert('RGB');ph=ph.resize((int(fw),int(fw*ph.height/ph.width)),Image.LANCZOS)
else:
    n=len(srcs);cols=1 if n==1 else 2;cw=int(fw*(.6 if n==1 else .4));ch=int(cw*88/63);rows=(n+cols-1)//cols
    for i,p in enumerate(srcs):
        cards.append((Image.open(p).convert('RGB').resize((cw,ch),Image.LANCZOS),W/2+((i%cols)-(cols-1)/2)*fw*.47,H*(.56 if n==1 else .52)+((i//cols)-(rows-1)/2)*ch*1.12,rot*(1 if i%2 else -1)*(1+i*.6)))
fr=[]
for i in range(3):
    s=Image.new('RGB',(W,H),(74,59,48))
    if raw: s.paste(ph,(int((W-fw)/2)+i*2,int(H*.05)))
    for im,cx,cy,a in cards:
        r=im.rotate(a,expand=True,resample=Image.BICUBIC);rm=Image.new('L',im.size,255).rotate(a,expand=True)
        s.paste(r,(int(cx-r.width/2)+i*2,int(cy-r.height/2)-i),rm)
    s=ImageEnhance.Brightness(s.filter(ImageFilter.GaussianBlur(blur))).enhance(bri)
    if noise:
        n=Image.effect_noise((W,H),noise).convert('L');s=Image.blend(s,Image.merge('RGB',(n,n,n)),.04)
    fr.append(s.convert('YCbCr'))
with open(out,'wb') as f:
    f.write(b'YUV4MPEG2 W%d H%d F10:1 Ip A1:1 C420jpeg\n'%(W,H))
    for s in fr*2:
        Y,U,V=s.split();f.write(b'FRAME\n'+Y.tobytes()+U.resize((W//2,H//2)).tobytes()+V.resize((W//2,H//2)).tobytes())
