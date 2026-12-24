import json,struct,numpy as np,torch
Q=[]
def fold(sd,k):
    w=sd[k+'.0.weight'].numpy().transpose(2,3,1,0); g=(sd[k+'.1.weight']/torch.sqrt(sd[k+'.1.running_var']+1e-3)).numpy(); return w*g,sd[k+'.1.bias'].numpy()-sd[k+'.1.running_mean'].numpy()*g
def layer(w,b,pad,**o):
    m=np.abs(w).max((0,1,2))/127+1e-12; Q.append(np.clip(np.round(w/m),-127,127).astype(np.int8).ravel()); return dict(k=list(w.shape),s=[float('%.6g'%v) for v in m],b=[float('%.5g'%v) for v in b],p=pad,**o)
raw=lambda sd:(sd['o.weight'].numpy().transpose(2,3,1,0),sd['o.bias'].numpy())
d=torch.load('det.pt'); D=[layer(*fold(d,f'a.{i}'),[0,1,0,1],st=2) for i in range(3)]
for j,k in enumerate([1,2,3,1,2]): D.append(layer(*fold(d,f'd.{j}'),[k]*4,di=k,dw=1)); D.append(layer(*fold(d,f'p.{j}'),[0]*4))
D.append(layer(*raw(d),[0]*4)); r=torch.load('rec.pt'); R=[layer(*fold(r,f'c.{i}'),[1,1,1,1] if i<4 else [0,0,1,1]) for i in range(5)]+[layer(*raw(r),[0]*4)]
h=json.dumps(dict(det=D,rec=R),separators=(',',':')).encode(); q=np.concatenate(Q).tobytes(); open('../../docs/data/etq.bin','wb').write(struct.pack('<I',len(h))+h+q); print('KB',round((len(h)+len(q))/1024))
