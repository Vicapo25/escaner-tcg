import sys,time,pickle,numpy as np,torch,torch.nn as nn,torch.nn.functional as F
AB='_0123456789,€'; kind,EP,TH=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); torch.set_num_threads(TH); torch.manual_seed(1); MAXT=float(sys.argv[4])
def cb(a,b,k=3,s=1,p=1,g=1,d=1): return nn.Sequential(nn.Conv2d(a,b,k,s,p,groups=g,dilation=d,bias=False),nn.BatchNorm2d(b,eps=1e-3,momentum=.03))
class Rec(nn.Module):
    def __init__(s):
        super().__init__(); s.c=nn.ModuleList([cb(1,16),cb(16,32),cb(32,48),cb(48,64),cb(64,96,(4,3),1,(0,1))]); s.o=nn.Conv2d(96,13,1)
    def forward(s,x):
        for i,c in enumerate(s.c):
            x=F.relu(c(x)); 
            if i<2: x=F.max_pool2d(x,2)
            elif i==2: x=F.max_pool2d(x,(2,1))
        return s.o(F.dropout2d(x,.12,s.training))[:,:,0]
C=56; DIL=[1,2,3,1,2]
class Det(nn.Module):
    def __init__(s):
        super().__init__(); s.a=nn.ModuleList([cb(3,12,3,2,0),cb(12,24,3,2,0),cb(24,C,3,2,0)]); s.d=nn.ModuleList([cb(C,C,3,1,d,C,d) for d in DIL]); s.p=nn.ModuleList([cb(C,C,1,1,0) for _ in DIL]); s.o=nn.Conv2d(C,5,1); nn.init.normal_(s.o.weight,0,.01); s.o.bias.data=torch.tensor([-4.,1,1,1,1])
    def forward(s,x):
        for c in s.a: x=F.relu(c(F.pad(x,(0,1,0,1))))
        for d,p in zip(s.d,s.p): x=x+F.relu(p(F.relu(d(x))))
        return s.o(x)
N=Rec() if kind=='rec' else Det(); R=np.random.default_rng(0); OUT=f'{kind}.pt'
if len(sys.argv)>5: N.load_state_dict(torch.load(sys.argv[5]))
if kind=='rec':
    z=[np.load(f'data/r{p}.npz') for p in (0,1,2,3,4)]; X=np.concatenate([a['X'] for a in z]); T=np.concatenate([a['T'] for a in z]); v=np.load('data/r90.npz'); VX,VT=v['X'],v['T']; E=[[AB.index(c) for c in t] for t in T]; B=96
    def batch(j):
        x=torch.from_numpy(X[j].astype(np.float32))/255; n=len(j); x=x+torch.randn_like(x)*torch.rand(n,1,1)*.06; x=x.clamp(0,1)**torch.exp(torch.rand(n,1,1)*.8-.4); f=torch.rand(n,1,1)<.03; return torch.where(f,1-x,x)[:,None]*2-1
    def loss(j): o=N(batch(j)).permute(2,0,1).log_softmax(-1); l=[E[i] for i in j]; return F.ctc_loss(o,torch.tensor([c for a in l for c in a],dtype=torch.long),torch.full((len(j),),32),torch.tensor([len(a) for a in l]),blank=0,zero_infinity=True)
    def test():
        D=[]
        for i in range(0,len(VX),500): D+=N(torch.from_numpy(VX[i:i+500].astype(np.float32))[:,None]/127.5-1).argmax(1).tolist()
        D=[''.join(AB[c] for i,c in enumerate(a) if c and (i==0 or a[i-1]!=c)) for a in D]; n=lambda t:t.replace('€',''); g=[(a,b) for a,b in zip(D,VT) if b]; return 'exactos %.4f'%np.mean([n(a)==n(b) for a,b in g]),'vacíos leídos',sum(any(c.isdigit() for c in a) for a,b in zip(D,VT) if not b),'/',sum(b=='' for b in VT)
else:
    z=[np.load(f'data/d{p}.npz') for p in (0,1,2,3,4)]; X=np.concatenate([a['X'] for a in z]); Bx=np.concatenate([a['B'] for a in z]); v=np.load('data/d90.npz'); VX,VB=v['X'],v['B']; B=24; yy,xx=np.mgrid[0:44,0:32]*8+4.; G=torch.tensor(np.stack([xx,yy]),dtype=torch.float32)
    HT=np.zeros((len(X),44,32),np.float32); IG=np.zeros_like(HT)
    for i,b in enumerate(Bx):
        if b[2]<=b[0]: continue
        cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2; p=(abs(xx-cx)<=max(4.2,(b[2]-b[0])*.22))&(abs(yy-cy)<=max(4.2,(b[3]-b[1])*.3)); HT[i][p]=1; IG[i][(xx>b[0]-4)&(xx<b[2]+4)&(yy>b[1]-4)&(yy<b[3]+4)&~p]=1
    def boxes(o): d=torch.exp(o[:,1:].clamp(-3,4))*8; return torch.cat([G-d[:,:2],G+d[:,2:]],1)
    def loss(j):
        x=torch.from_numpy(X[j]).permute(0,3,1,2).float(); n=len(j); x=((x-128)*(torch.rand(n,1,1,1)*.45+.75)+128+torch.rand(n,1,1,1)*50-25).clamp(0,255); o=N(x/127.5-1); h=torch.from_numpy(HT[j]); ig=torch.from_numpy(IG[j]); q=o[:,0].sigmoid(); ce=F.binary_cross_entropy_with_logits(o[:,0],h,reduction='none'); f=ce*torch.where(h>0,(1-q)**2*.75,q**2*.25)*(1-ig); npos=h.sum().clamp(min=1); a=boxes(o); b=torch.from_numpy(Bx[j])[:,:,None,None]
        I=(torch.minimum(a[:,2],b[:,2])-torch.maximum(a[:,0],b[:,0])).clamp(min=0)*(torch.minimum(a[:,3],b[:,3])-torch.maximum(a[:,1],b[:,1])).clamp(min=0); U=(a[:,2]-a[:,0])*(a[:,3]-a[:,1])+(b[:,2]-b[:,0])*(b[:,3]-b[:,1])-I; return f.sum()/npos*3+((1-I/(U+1e-6)+.3*((a-b).abs().mean(1)/12).clamp(max=4))*h).sum()/npos
    def test():
        hit=fp=0; io=[]
        for i in range(0,len(VX),50):
            o=N(torch.from_numpy(VX[i:i+50]).permute(0,3,1,2).float()/127.5-1); c=o[:,0].sigmoid().numpy(); b=boxes(o).permute(0,2,3,1).numpy()
            for k in range(len(c)):
                m=c[k].argmax(); sc=c[k].flat[m]; q=b[k].reshape(-1,4)[m]; g=VB[i+k]
                if g[2]<=0: fp+=sc>.5; continue
                I=max(0,min(q[2],g[2])-max(q[0],g[0]))*max(0,min(q[3],g[3])-max(q[1],g[1])); u=(q[2]-q[0])*(q[3]-q[1])+(g[2]-g[0])*(g[3]-g[1])-I; io.append(I/u); hit+=sc>.5 and I/u>.5
        return 'localizadas',hit,'/',len(io),'IoU %.3f'%np.median(io),'falsas',int(fp),'/',int((VB[:,2]<=0).sum())
t0=time.time(); opt=torch.optim.AdamW(N.parameters(),3e-3 if len(sys.argv)<6 else 1.6e-3,weight_decay=1e-4); n=len(X)//B; N.train(); i=0
for _ in range(4): opt.zero_grad(); loss(np.arange(B)).backward()
t1=time.time()
for _ in range(10): opt.zero_grad(); loss(np.arange(B)).backward()
dt=(time.time()-t1)/10; total=int(min(EP*n,MAXT/dt/1.08)); print('ms/paso',round(dt*1000),'pasos',total,'épocas',round(total/n,1),flush=True)
sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda k:min(1,(k+1)/200)*(.01+.99*.5*(1+np.cos(np.pi*min(1,k/total))))); acc=0; q=R.permutation(len(X)); every=max(1,total//8)
for k in range(total):
    j=k%n
    if j==0 and k: q=R.permutation(len(X))
    opt.zero_grad(); l=loss(np.sort(q[j*B:j*B+B])); l.backward(); nn.utils.clip_grad_norm_(N.parameters(),4.); opt.step(); sch.step(); acc=.98*acc+.02*float(l.detach()) if k>50 else float(l.detach())
    if (k+1)%every==0 or k==total-1: N.eval(); torch.set_grad_enabled(False); print(k+1,round(time.time()-t0),'pérdida %.3f'%acc,*test(),flush=True); torch.set_grad_enabled(True); N.train(); torch.save(N.state_dict(),OUT)
print('FIN')
