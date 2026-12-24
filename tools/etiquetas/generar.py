import sys,random,numpy as np,cv2,os
from escenas import *
kind,part,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); R=random.Random(part*7919+11); np.random.seed(part*31+7); val=part>=90; CA=loadcards(9,276); CA=CA[230:] if val else CA[:230]
if val: 
    import escenas as gen; gen.MX,gen.MY=gen.M['x_test'],gen.M['y_test']; gen.BY=[np.where(gen.MY==d)[0] for d in range(10)]
if kind=='r':
    X=np.zeros((n,32,128),np.uint8); T=[]
    for i in range(n):
        if R.random()<.09:
            b=R.choice(CA); h=R.randint(14,60); w=int(h*R.uniform(1,4)); w=min(w,390); y=R.randint(0,558-h); x=R.randint(0,399-w); g=tint(degrade(cv2.resize(b[y:y+h,x:x+w],(w*2,h*2)),R).astype(np.float32)); tw=int(np.clip(32*w/h,16,128)); g=norm(cv2.resize(g,(tw,32),interpolation=cv2.INTER_AREA)); O=np.full((32,128),float(np.median(g)),np.float32); O[:,:tw]=g; X[i]=O.astype(np.uint8); T.append(''); continue
        X[i],t=crop(R,CA); T.append(t)
    np.savez(f'data/r{part}.npz',X=X,T=np.array(T))
else:
    W,H=256,352; X=np.zeros((n,H,W,3),np.uint8); B=np.zeros((n,4),np.float32)
    def tex():
        s=R.random(); c=np.array([R.randint(20,235) for _ in range(3)],float)
        if s<.4: c=np.ones(3)*c.mean()+np.random.normal(0,14,3)
        im=np.ones((H,W,3))*c
        if s<.75: im+=cv2.resize(np.random.normal(0,1,(R.randint(3,90),R.randint(3,20),3)).mean(2,keepdims=True).repeat(3,2),(W,H),interpolation=cv2.INTER_CUBIC)*R.uniform(4,34)
        if R.random()<.3: k=R.choice(CA); im=cv2.resize(k,(W,H)).astype(float)*R.uniform(.5,1)
        return im
    for i in range(n):
        im=tex(); cw=R.uniform(.42,.8)*W; ch=cw*88/63; cx,cy=W/2+R.uniform(-22,22),H/2+R.uniform(-22,22); a=np.deg2rad(R.gauss(0,4)); u=np.array((np.cos(a),np.sin(a))); v=np.array((-u[1],u[0])); pj=lambda:np.array((R.uniform(-5,5),R.uniform(-5,5)))
        q=np.float32([np.array((cx,cy))+u*sx*cw/2+v*sy*ch/2+pj() for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))]); k=R.choice(CA); P=cv2.getPerspectiveTransform(np.float32([[0,0],[400,0],[400,559],[0,559]]),q)
        k2=cv2.GaussianBlur(k,(0,0),max(.3,400/cw*.42)); f=cv2.warpPerspective(k2,P,(W,H)); m=cv2.warpPerspective(np.full(k.shape[:2],255,np.uint8),P,(W,H))[...,None]/255.
        if R.random()<.3: # funda
            z=R.uniform(1.04,1.14); qs=np.float32((q-q.mean(0))*z+q.mean(0)+(0,-R.uniform(0,8))); s=np.zeros((H,W),np.uint8); cv2.fillConvexPoly(s,qs.astype(int),255); im=im*(1-s[...,None]/255*.18)+s[...,None]/255*.18*255
        im=im*(1-m)+f*m
        n_l=0 if R.random()<.3 else 1
        def put(im,target):
            L,al,(x0,y0,x1,y1),C,t,pad=label(R); Lh,Lw=al.shape; tw=R.choice([R.uniform(.12,.3),R.uniform(.2,.5)])*cw; th=(y1-y0-2*pad)/(x1-x0-2*pad)*tw
            if th<7: tw*=7/th
            if tw>cw*.8: tw=cw*.8
            s=tw/(x1-x0-2*pad); on=R.random()<.72
            px,py=(R.uniform(-.42,.42)*cw,R.uniform(-.47,.47)*ch) if on else R.choice([(R.uniform(-.4,.4)*cw,R.choice([-1,1])*(ch/2+R.uniform(8,24))),(R.choice([-1,1])*(cw/2+R.uniform(8,26)),R.uniform(-.45,.45)*ch)])
            c=np.array((cx,cy))+u*px+v*py; b=a+np.deg2rad(R.gauss(0,5)); ub=np.array((np.cos(b),np.sin(b)))*s; vb=np.array((-ub[1],ub[0])); o=c-ub*(x0+x1)/2-vb*(y0+y1)/2; A=np.float32([[ub[0],vb[0],o[0]],[ub[1],vb[1],o[1]]])
            L=cv2.GaussianBlur(L,(0,0),max(.3,.42/s)); l=cv2.warpAffine(L,A,(W,H),flags=cv2.INTER_LINEAR); mm=cv2.warpAffine(al,A,(W,H))[...,None]/255.
            sh=cv2.GaussianBlur(np.roll(mm[...,0],(1,1),(0,1)),(0,0),1.5)[...,None]; im=im*(1-.35*sh*(1-mm)); im=im*(1-mm)+l*mm
            pts=np.array([[x0+pad,y0+pad],[x1-pad,y0+pad],[x1-pad,y1-pad],[x0+pad,y1-pad]]); p=(A[:,:2]@pts.T).T+A[:,2]; bx=np.array([p[:,0].min(),p[:,1].min(),p[:,0].max(),p[:,1].max()])
            if s*Lw>0 and (bx[0]<2 or bx[1]<2 or bx[2]>W-3 or bx[3]>H-3): return im,'x'
            return im,bx
        if n_l:
            for _ in range(6):
                j,b=put(im,1)
                if not isinstance(b,str): im=j; B[i]=b; break
        elif R.random()<.45: # cartelito sin precio
            tt=R.choice(['NM','EX','LP','PSA 10','NUEVO','HOLO','GRADED','ES','Reservada','Pokemon','2x1','A-12','4/102','Nº 7']); F=font(R.choice(HF+PF),40); bb=F.getbbox(tt); w,h=bb[2]-bb[0]+30,bb[3]-bb[1]+24; J=Image.new('RGB',(max(20,w),max(20,h)),R.choice(PAPER)); ImageDraw.Draw(J).text((15-bb[0],12-bb[1]),tt,font=F,fill=R.choice(INK)); s=R.uniform(.15,.4)*cw/w; J=cv2.resize(np.array(J),(max(8,int(w*s)),max(6,int(h*s))),interpolation=cv2.INTER_AREA); y,x=int(cy+R.uniform(-.4,.35)*ch),int(cx+R.uniform(-.45,.2)*cw); y,x=max(0,min(H-J.shape[0]-1,y)),max(0,min(W-J.shape[1]-1,x)); im[y:y+J.shape[0],x:x+J.shape[1]]=J
        X[i]=degrade(np.clip(im,0,255).astype(np.uint8),R,.9)
    np.savez(f'data/d{part}.npz',X=X,B=B)
