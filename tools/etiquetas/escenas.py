import numpy as np, cv2, glob, random, sys, os
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
cv2.setNumThreads(1)
HF=sorted(glob.glob('fonts/h_*.ttf')); PF=sorted(glob.glob('fonts/p_*.ttf')); HAS={}
def has(f,ch='€'):
    if f not in HAS:
        try: HAS[f]=ord('€') in TTFont(f,lazy=True).getBestCmap()
        except Exception: HAS[f]=False
    return HAS[f]
M=np.load('data/mnist.npz'); MX,MY=M['x_train'],M['y_train']; BY=[np.where(MY==d)[0] for d in range(10)]
FC={}
def font(f,s):
    k=(f,s)
    if k not in FC:
        if len(FC)>400: FC.clear()
        FC[k]=ImageFont.truetype(f,s)
        try:
            ax=FC[k].get_variation_axes(); FC[k].set_variation_by_axes([random.randint(max(400,int(a['minimum'])),int(a['maximum'])) if (a['name'] in(b'Weight','Weight')) and a['maximum']>400 else a['default'] for a in ax])
        except Exception: pass
    return FC[k]
def price(R):
    r=R.random()
    if r<.42: n=R.choice([R.randint(1,20),R.randint(1,99),R.randint(100,999),5*R.randint(1,40)]); c=None
    elif r<.95: n=R.choice([R.randint(0,9),R.randint(1,30),R.randint(10,99),R.randint(100,400)]); c=R.choice(['50','50','99','95','90','00','25','75',f'{R.randint(0,99):02d}',f'{R.randint(0,99):02d}'])
    else: return f'{R.randint(1,9)}.{R.randint(0,999):03d}',None
    return str(n),c
def seg_mnist(ch,h,R):
    im=MX[R.choice(BY[int(ch)])].copy(); ys,xs=np.where(im>60); im=im[ys.min():ys.max()+1,xs.min():xs.max()+1]
    H,W=im.shape; im=cv2.resize(im,(max(3,int(W*4)),H*4),interpolation=cv2.INTER_CUBIC); H,W=im.shape; t=R.randint(6,9)
    if ch=='7' and R.random()<.6: y=int(H*R.uniform(.42,.6)); im=np.pad(im,((0,0),(8,8))); W+=16; cv2.line(im,(int(W*.12),y+R.randint(-4,4)),(int(W*.88),y+R.randint(-6,3)),255,t)
    if ch=='1' and R.random()<.6:
        p=R.randint(16,40); im=np.pad(im,((4,4),(p,6))); H,W=im.shape; xs=np.where(im[:16].max(0)>90)[0]; x=int(xs.mean()) if len(xs) else W//2; cv2.line(im,(x,8),(max(3,x-R.randint(14,p)),int(H*R.uniform(.22,.5))),255,t)
        if R.random()<.15: cv2.line(im,(int(W*.2),H-6),(W-5,H-6),255,t)
    k=R.choice([0,1,2,3])
    if k: im=cv2.dilate(im,np.ones((k,k),np.uint8))
    return cv2.resize(im,(max(3,int(W*h/H)),h),interpolation=cv2.INTER_AREA)
def ink_line(R,h=None):
    """devuelve máscara de tinta (uint8), texto objetivo"""
    n,c=price(R); h=h or R.randint(56,72); hand=R.random(); sep=R.choice([',',',','.','.',"'"]); eu=R.choice(['€','€','€','','','€<','E','€s']); up=c is not None and R.random()<.2
    parts=[('d',ch) if ch!='.' else ('s','.') for ch in n]
    if c: parts+= ([('u',ch) for ch in c] if up else [('s',sep)]+[('d',ch) for ch in c])
    elif R.random()<.05: parts+=[('s',','),('x','-')]
    tgt=n.replace('.',',')+(','+c if c else '')
    if eu=='€<': parts=[('e','€')]+([('g','')] if R.random()<.5 else [])+parts; tgt='€'+tgt
    elif eu in('€','€s'): parts+=([('g','')] if R.random()<.5 else [])+[('e' if eu=='€' else 'es','€')]; tgt+='€'
    elif eu=='E' and R.random()<.4: parts+=[('g',''),('t',R.choice(['EUR','eur','Eur','euros','EUROS']))]
    f=R.choice(HF) if hand<.75 else R.choice(PF); fe=f if has(f) else R.choice([x for x in (HF if hand<.75 else PF) if has(x)]); mn=hand<.38; out=[]; gap=R.uniform(-.02,.16)*h if mn else R.uniform(-.03,.05)*h
    F=font(f,int(h*1.35)); FE=font(fe,int(h*1.35))
    def glyph(ch,F,hh=None,keep=False):
        b=F.getbbox(ch); w=max(2,b[2]-b[0]); H=max(2,b[3]-b[1]); im=Image.new('L',(w+4,H+4)); ImageDraw.Draw(im).text((2-b[0],2-b[1]),ch,font=F,fill=255); a=np.array(im)
        if hh: a=cv2.resize(a,(max(2,int(a.shape[1]*hh/a.shape[0])),hh),interpolation=cv2.INTER_AREA)
        return a
    try: dh=max(2,F.getbbox('8')[3]-F.getbbox('8')[1])
    except Exception: dh=h
    K=h/dh
    for k,ch in parts:
        if k=='g': out.append((np.zeros((2,int(h*R.uniform(.1,.35))),np.uint8),0)); continue
        if k in 'du': 
            hh=int(h*(R.uniform(.9,1.08) if mn or hand<.75 else 1)*(R.uniform(.42,.65) if k=='u' else 1)); 
            a=seg_mnist(ch,hh,R) if mn else glyph(ch,F); 
            if not mn: a=cv2.resize(a,(max(2,int(a.shape[1]*K*(hh/h))),max(2,int(a.shape[0]*K*(hh/h)))),interpolation=cv2.INTER_AREA if K<1 else cv2.INTER_LINEAR)
            y=0 if k=='u' else (h-a.shape[0])//2+(R.randint(-4,4) if mn else 0)
        elif k=='s':
            t=max(3,int(h*R.uniform(.08,.15))); 
            if ch=="'": a=np.zeros((int(h*.35),t+5),np.uint8); cv2.line(a,(t//2+2,2),(t//2,a.shape[0]-3),255,t); y=0
            elif ch=='.' : a=np.zeros((t+2,t+2),np.uint8); cv2.circle(a,(t//2+1,t//2+1),t//2+1,255,-1); y=h-t-R.randint(0,3)
            else: a=np.zeros((int(h*R.uniform(.24,.4)),t+8),np.uint8); cv2.line(a,(t//2+6,t//2+1),(t//2+R.randint(0,3),a.shape[0]-3),255,t); y=h-int(h*.13)
        elif k=='x': a=np.zeros((8,int(h*.45)),np.uint8); a[1:7]=255; y=h//2
        elif k=='t': a=glyph(ch,F); a=cv2.resize(a,(max(2,int(a.shape[1]*K*.8)),max(2,int(a.shape[0]*K*.8)))); y=h-a.shape[0]
        else:
            hh=int(h*(R.uniform(.85,1.1) if k=='e' else R.uniform(.4,.7)))
            if hand<.75 and R.random()<.45:
                a=np.zeros((hh,int(hh*.95)),np.uint8); t=max(3,int(h*R.uniform(.07,.13))); q=a.shape[1]; cv2.ellipse(a,(int(q*.58),hh//2),(int(q*.33),int(hh*.42)),0,R.randint(38,60),R.randint(300,325),255,t); j=R.randint(-3,3); cv2.line(a,(3,int(hh*.4)+j),(int(q*.72),int(hh*.4)-j),255,t); 
                if R.random()<.88: cv2.line(a,(3,int(hh*.6)+j),(int(q*.66),int(hh*.6)),255,t)
            else: a=glyph('€',FE,hh)
            y=(h-hh)//2 if k=='e' else R.choice([0,h-hh])
        out.append((a,y))
    pad=int(h*.35); W=int(sum(a.shape[1]+max(gap,-3) for a,_ in out))+pad*2+20; C=np.zeros((h+pad*2,W),np.uint8); x=pad
    for a,y in out:
        y0=pad+y; H,w=a.shape; y0=max(0,min(C.shape[0]-H,y0)) if H<=C.shape[0] else 0; a=a[:C.shape[0]]; x1=int(max(0,x)); w=min(w,W-x1); C[y0:y0+a.shape[0],x1:x1+w]=np.maximum(C[y0:y0+a.shape[0],x1:x1+w],a[:,:w]); x+=w+gap+(R.uniform(0,.04)*h if mn else 0)
    ys,xs=np.where(C>60); C=C[:, :min(W,xs.max()+pad)]
    if R.random()<.5: s=R.uniform(-.25,.25); C=cv2.warpAffine(C,np.float32([[1,s,-s*C.shape[0]/2],[0,1,0]]),(C.shape[1],C.shape[0]))
    if R.random()<.12 and hand>=.75: C[::R.choice([4,5,6])]=0
    if R.random()<.25: C=cv2.erode(C,np.ones((2,2),np.uint8)) if R.random()<.4 else cv2.dilate(C,np.ones((3,3),np.uint8))
    return C,tgt,hand
PAPER=[(255,255,255),(250,248,240),(245,245,235),(255,244,110),(255,240,140),(252,232,60),(255,170,60),(255,140,40),(255,120,170),(255,160,200),(130,235,120),(170,250,90),(150,215,250),(225,205,170),(255,90,60)]
INK=[(20,20,25),(20,20,25),(25,30,60),(20,40,150),(15,60,190),(190,20,25),(210,30,40),(15,110,50),(70,70,75)]
def label(R):
    """etiqueta RGB + alfa + caja del texto + texto"""
    C,t,hand=ink_line(R); h,w=C.shape; p=np.array(R.choice(PAPER[:3] if R.random()<.45 else PAPER),float)*R.uniform(.86,1); top=int(h*R.choice([0,0,.15,.3,.6,1.0])); bot=int(h*R.choice([0,0,.1,.3,.7])); l=int(h*R.uniform(0,.5)); r=int(h*R.uniform(0,.5))
    H,W=h+top+bot,w+l+r; im=np.ones((H,W,3))*p; al=np.ones((H,W),np.uint8)*255
    ink=np.array(R.choice(INK),float); 
    if p.sum()<430: ink=np.array((20,20,25.))
    if R.random()<.04: p2=ink; im[:]=p2; ink=np.array((250,250,250.))
    im+=cv2.resize(np.random.normal(0,1,(max(2,H//24),max(2,W//24),3)),(W,H))*R.uniform(0,7)
    a=(C.astype(float)/255*R.uniform(.78,1))[...,None]; im[top:top+h,l:l+w]=im[top:top+h,l:l+w]*(1-a)+ink*a; P=Image.fromarray(np.clip(im,0,255).astype(np.uint8)); D=ImageDraw.Draw(P); f=font(R.choice(PF),max(10,int(h*.2)))
    small=lambda:R.choice(['PVP','PRECIO','P.V.P.','Oferta','Pokemon','CARTAS','NM','EX','Holo','Ref. '+str(R.randint(100,9999)),'OFERTA','Tienda','LP','IVA incl.','30/12/26'])
    if top>=h*.3: D.text((l+R.randint(0,30),R.randint(1,max(1,int(top*.25)))),small(),font=f,fill=tuple(int(v) for v in (ink if R.random()<.5 else np.array((190,20,25)))))
    if bot>=h*.3: D.text((l+R.randint(0,30),H-bot+R.randint(0,max(1,int(bot*.1)))),small(),font=f,fill=tuple(int(v) for v in ink))
    if R.random()<.12: D.rectangle((2,2,W-3,H-3),outline=tuple(int(v) for v in ink),width=R.randint(2,5))
    if R.random()<.12: D.line((0,H-3,W,H-3),fill=(200,20,20),width=R.randint(3,8))
    im=np.array(P); s=R.random()
    if s<.12 and W<H*2.3:
        S=int(max(H,W)*1.12); B=np.ones((S,S,3))*p; oy,ox=(S-H)//2,(S-W)//2; B[oy:oy+H,ox:ox+W]=im; im=B.astype(np.uint8); al=np.zeros((S,S),np.uint8); cv2.circle(al,(S//2,S//2),S//2-1,255,-1); return im,al,(ox+l,oy+top,ox+l+w,oy+top+h),C,t,int(h*.35)*.5
    if s<.4: 
        q=int(min(H,W)*R.uniform(.05,.25)); al[:]=0; cv2.rectangle(al,(q,0),(W-q,H),255,-1); cv2.rectangle(al,(0,q),(W,H-q),255,-1); [cv2.circle(al,c,q,255,-1) for c in ((q,q),(W-q-1,q),(q,H-q-1),(W-q-1,H-q-1))]
    elif s<.52:
        for x in range(0,W,14): cv2.circle(al,(x,0),5,0,-1); cv2.circle(al,(x,H),5,0,-1)
    return im,al,(l,top,l+w,top+h),C,t,int(h*.35)*.5
def tint(rgb): return rgb[...,1]*.6+rgb[...,2]*.3+rgb[...,0]*.1
def degrade(im,R,mx=1.6):
    if R.random()<.7: im=cv2.GaussianBlur(im,(0,0),R.uniform(.3,mx))
    if R.random()<.15: k=R.randint(3,6); K=np.zeros((k,k),np.float32); K[k//2]=1/k; im=cv2.filter2D(im,-1,K if R.random()<.5 else K.T)
    im=im.astype(np.float32); H,W=im.shape[:2]; g=np.linspace(R.uniform(.65,1.1),R.uniform(.65,1.1),W)[None,:,None]*np.linspace(R.uniform(.8,1.1),R.uniform(.8,1.1),H)[:,None,None]; im=im*g*np.array([R.uniform(.82,1.08) for _ in range(3)])+R.uniform(-15,15)
    if R.random()<.12: c=(R.randint(0,W),R.randint(0,H)); m=np.zeros((H,W),np.float32); cv2.circle(m,c,R.randint(4,max(5,H//3)),1,-1); im+=cv2.GaussianBlur(m,(0,0),max(1,H/12))[...,None]*R.uniform(60,190)
    im+=np.random.normal(0,R.uniform(1,9),im.shape); im=np.clip(im,0,255).astype(np.uint8)
    if R.random()<.5: im=cv2.imdecode(cv2.imencode('.jpg',im,[1,R.randint(35,90)])[1],1)
    return im
def norm(g):
    g=g.astype(np.float32); lo,hi=np.percentile(g,2),np.percentile(g,85); return np.clip((g-lo)/max(20,hi-lo),0,1.3)/1.3*255
def crop(R,CARDS):
    """recorte de lectura 32x128 y texto"""
    im,al,(x0,y0,x1,y1),C,t,pad=label(R); H,W=al.shape; bg=CARDS[R.randrange(len(CARDS))]; bh,bw=bg.shape[:2]; m=60; y=R.randint(0,bh-60); x=R.randint(0,bw-60); B=cv2.resize(bg[y:y+R.randint(50,300),x:x+R.randint(50,300)],(W+2*m,H+2*m)).astype(np.float32); A=(al/255.)[...,None]; B[m:m+H,m:m+W]=B[m:m+H,m:m+W]*(1-A)+im*A
    w,h=x1-x0-2*pad,y1-y0-2*pad; cx,cy=(x0+x1)/2+m,(y0+y1)/2+m; bw_=w*R.uniform(1.04,1.5); bh_=h*R.uniform(1.05,1.75); cx+=R.uniform(-.06,.06)*w; cy+=R.uniform(-.12,.12)*h; a=np.deg2rad(R.gauss(0,5)); ca,sa=np.cos(a),np.sin(a); u,v=np.array((ca,sa)),np.array((-sa,ca)); pj=lambda:R.uniform(-.05,.05)*h
    q=np.float32([np.array((cx,cy))+u*sx*bw_/2+v*sy*bh_/2+(pj(),pj()) for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))]); tw=int(np.clip(32*bw_/bh_,16,128)); s=R.uniform(.7,3.) ; ow,oh=int(tw*s),int(32*s)
    o=cv2.warpPerspective(B,cv2.getPerspectiveTransform(q,np.float32([[0,0],[ow,0],[ow,oh],[0,oh]])),(ow,oh),flags=cv2.INTER_AREA if s<1 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    o=degrade(np.clip(o,0,255).astype(np.uint8),R,1.0*s); g=cv2.resize(tint(o.astype(np.float32)),(tw,32),interpolation=cv2.INTER_AREA); g=norm(g); O=np.full((32,128),float(np.median(g)),np.float32); O[:,:tw]=g; return O.astype(np.uint8),t
def loadcards(seed,k=70):
    fs=sorted(glob.glob('cards/*.webp')); random.Random(seed).shuffle(fs); return [np.array(Image.open(f).convert('RGB').resize((400,559))) for f in fs[:k]]
