# nombre.pt y texto.pt → docs/vitrina/js/idioma.js (pesos en 8 bits dentro del propio archivo). python3 exportar.py nombre.pt texto.pt
import sys, json, struct, base64, os, numpy as np, torch
F = sys.argv[1:]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from entrenar import Net
def pack(f):
    n = Net(); n.load_state_dict(torch.load(f)); n.eval(); H, B = [], b''
    for c, b in zip(n.c, n.b):
        g = b.weight / torch.sqrt(b.running_var + b.eps); w = (c.weight * g[:, None, None, None]).detach().numpy(); t = (b.bias + (c.bias - b.running_mean) * g).detach().numpy(); w = w.reshape(len(w), -1); s = np.abs(w).max(1) / 127
        B += np.round(w / s[:, None]).astype(np.int8).tobytes(); H.append(dict(k=c.kernel_size[0], st=c.stride[0], p=c.padding[0], o=len(w), n=w.shape[1], s=[float('%.5g' % v) for v in s], b=[float('%.5g' % v) for v in t]))
    w = n.f.weight.detach().numpy(); s = np.abs(w).max() / 127; B += np.round(w / s).astype(np.int8).tobytes(); H.append(dict(o=1, n=w.size, s=[float('%.5g' % s)], b=[float('%.5g' % n.f.bias.item())]))
    h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4); return base64.b64encode(struct.pack('<I', len(h)) + h + B).decode()
D = os.path.dirname(os.path.abspath(__file__)); t = open(D + '/plantilla.js').read()
for i, f in enumerate(F): t = t.replace('@@%d' % i, pack(f))
open(D + '/../../docs/vitrina/js/idioma.js', 'w').write(t); print(len(t), 'bytes')
