# Genera un vídeo y4m de cámara falsa con una carta: scene.py carta salida.y4m [blur rot brillo ruido]
import sys,random
from PIL import Image,ImageFilter,ImageEnhance
src,out=sys.argv[1:3];blur,rot,bri,noise=[float(x) for x in (sys.argv[3:7] or [.6,.8,.95,10])]
W,H=1440,2560;vw,vh=390,844;k=max(vw/W,vh/H)              # misma cuenta que object-fit:cover
top=64;w=min(vw*.9,(vh-top-120)*63/88,520);h=w*88/63;x=(vw-w)/2;y=top+max(0,(vh-top-120-h)/2)*.4
cx=((x+w/2)-(vw-W*k)/2)/k;cy=((y+h/2)-(vh-H*k)/2)/k;cw=int(w/k*.97);ch=int(cw*88/63)
im=Image.open(src).convert('RGB').resize((cw,ch),Image.LANCZOS)
fr=[]
for i in range(3):
    s=Image.new('RGB',(W,H),(74,59,48));m=Image.new('L',(cw,ch),255)
    r=im.rotate(rot,expand=True,resample=Image.BICUBIC);rm=m.rotate(rot,expand=True)
    s.paste(r,(int(cx-r.width/2)+i*2,int(cy-r.height/2)-i),rm)
    s=ImageEnhance.Brightness(s.filter(ImageFilter.GaussianBlur(blur))).enhance(bri)
    if noise:
        n=Image.effect_noise((W,H),noise).convert('L');s=Image.blend(s,Image.merge('RGB',(n,n,n)),.04)
    fr.append(s.convert('YCbCr'))
with open(out,'wb') as f:
    f.write(b'YUV4MPEG2 W%d H%d F10:1 Ip A1:1 C420jpeg\n'%(W,H))
    for s in fr*2:
        Y,U,V=s.split();f.write(b'FRAME\n'+Y.tobytes()+U.resize((W//2,H//2)).tobytes()+V.resize((W//2,H//2)).tobytes())
