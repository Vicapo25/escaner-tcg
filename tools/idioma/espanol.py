# ¿La carta de Pokémon está en español o en inglés? Una red pequeña mira la zona del texto, sin leerlo. Se entrena con parejas de la misma carta en los dos idiomas, para que no aprenda el dibujo.
# python3 espanol.py <segundos> [mide]   en una carpeta con par.npy (N×2×727×520, en gris: inglesa y española) y par.json ([[set, número, …]…])
import json, os, random, sys, time, numpy as np, cv2, torch, torch.nn as nn, torch.nn.functional as Fn
from entrenar import norm
cv2.setNumThreads(1); random.seed(1); np.random.seed(1); torch.manual_seed(1)
W, H, Y0, Y1, X0, X1 = 400, 264, .50, .92, .06, .94; CW, CH = 520, 727; TOP, BOT = 320, 712
if os.path.exists('par.npy'): C, M = np.load('par.npy', mmap_mode='r'), json.load(open('par.json')); sets = sorted({m[0] for m in M}); random.shuffle(sets); held = set(sets[:len(sets) // 6]); A = np.array(C[:, :, TOP:BOT]); TR = [i for i, m in enumerate(M) if m[0] not in held]; TE = [i for i, m in enumerate(M) if m[0] in held]
def samp(g, r, hard=1.):
    h, w = CH, CW; j = lambda s: r.gauss(0, s * hard); q = np.float32([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]); dx, dy, z, a = j(.012), j(.009), 1 + j(.02), j(.012)
    c = q.mean(0); q = (q - c) * z; q[:, 1] *= 88/63; R = np.float32([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); q = q @ R.T; q[:, 1] *= 63/88; q = q + c + [dx, dy] + np.float32([[j(.004), j(.003)] for _ in range(4)])
    low = r.uniform(.55, 1.) if hard else .85; s = cv2.resize(g, None, fx=low, fy=low, interpolation=cv2.INTER_AREA); hh, ww = s.shape; kx, ky = ww / g.shape[1], hh / g.shape[0]; b = r.uniform(0, .9) if hard else .3
    if b > .2: s = cv2.GaussianBlur(s, (0, 0), b)
    if hard and r.random() < .2: k = np.zeros((5, 5), np.float32); k[2, :] = 1; k = cv2.warpAffine(k, cv2.getRotationMatrix2D((2, 2), r.uniform(0, 180), 1), (5, 5)); s = cv2.filter2D(s, -1, k / max(1e-3, k.sum()))
    s = s.astype(np.float32)
    if hard:
        s = 255 * (s / 255) ** r.uniform(.6, 1.6); s = s * r.uniform(.25, 1) + r.uniform(0, 90)
        for _ in range(r.choice([0, 0, 1, 1, 2])): s = s + np.outer(r.uniform(0, 130) * np.exp(-((np.arange(hh, dtype=np.float32) - r.uniform(0, hh)) / (hh * r.uniform(.05, .6))) ** 2), np.exp(-((np.arange(ww, dtype=np.float32) - r.uniform(0, ww)) / (ww * r.uniform(.05, .3))) ** 2)).astype(np.float32)
        if r.random() < .25: s = s + cv2.resize(np.random.randn(max(2, hh // 6), max(2, ww // 6)).astype(np.float32), (ww, hh)) * r.uniform(3, 18)
        s = s + np.random.randn(hh, ww) * r.uniform(0, 6); s = np.clip(s, 0, 255).astype(np.uint8)
        if r.random() < .5: s = cv2.imdecode(cv2.imencode('.jpg', s, [1, r.randint(35, 90)])[1], 0)
    P = cv2.getPerspectiveTransform(np.float32((q * np.float32([w, h]) - [0, TOP]) * [kx, ky] - .5), np.float32([[0, 0], [W, 0], [W, H], [0, H]]) - .5); return norm(cv2.warpPerspective(s.astype(np.float32), P, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))
class Net(nn.Module):
    def __init__(s): super().__init__(); s.c = nn.ModuleList([nn.Conv2d(1, 12, 5, 2, 2), nn.Conv2d(12, 24, 3, 2, 1), nn.Conv2d(24, 32, 3, 1, 1), nn.Conv2d(32, 40, 3, 2, 1), nn.Conv2d(40, 40, 3, 1, 1)]); s.b = nn.ModuleList([nn.BatchNorm2d(c.out_channels) for c in s.c]); s.f = nn.Linear(80, 1)
    def forward(s, x):
        for c, b in zip(s.c, s.b): x = Fn.relu(b(c(x)))
        return s.f(torch.cat([x.mean((2, 3)), x.amax((2, 3))], 1))[:, 0]
def batch(seed): r = random.Random(seed); np.random.seed(seed % 2**31); I = [r.choice(TR) for _ in range(24)]; return np.stack([samp(A[i, z], r) for i in I for z in (0, 1)]), np.float32([z for _ in I for z in (0, 1)])
if __name__ == '__main__':
    from multiprocessing import Pool; from threading import Semaphore
    print(len(TR), 'parejas; reserva', len(TE), sorted(held), flush=True); r = random.Random(5); np.random.seed(5); VX = torch.tensor(np.stack([samp(A[i, z], r) for i in TE for z in (0, 1)]))[:, None]; VY = np.array([z for _ in TE for z in (0, 1)]); net = Net(); opt = torch.optim.AdamW(net.parameters(), 4e-3, weight_decay=1e-3); T = float(sys.argv[1]); t0 = time.time(); n = 0; gate = Semaphore(12); torch.set_num_threads(3)
    see = lambda: (net.eval(), torch.cat([net(VX[k:k + 64]) for k in range(0, len(VX), 64)]).detach().numpy())[1]
    def seeds():
        i = 0
        while T > 0: gate.acquire(); i += 1; yield i
    if 'mide' in sys.argv: net.load_state_dict(torch.load('espanol.pt')); T = 0
    with Pool(2) as P:
        for x, y in P.imap_unordered(batch, seeds(), 1) if T else []:
            gate.release(); e = (time.time() - t0) / T
            if e > 1: T = 0; gate.release(99); break
            for g in opt.param_groups: g['lr'] = 4e-3 * min(1, .1 + n / 150) * (.5 + .5 * np.cos(np.pi * e)) + 1e-5
            net.train(); l = Fn.binary_cross_entropy_with_logits(net(torch.tensor(x)[:, None]), torch.tensor(y) * .98 + .01); opt.zero_grad(); l.backward(); opt.step(); n += 1
            if n % 200 == 0: o = see(); print(n, int(time.time() - t0), f'{l.item():.3f}', 'acierto', ((o > 0) == VY).mean().round(4), flush=True); torch.save(net.state_dict(), 'espanol.pt')
        P.terminate()
    o = see(); print('final', n, 'acierto', ((o > 0) == VY).mean(), 'seguros', (np.abs(o) > 2).mean(), 'mal y seguros', ((np.abs(o) > 2) & ((o > 0) != VY)).mean()); torch.save(net.state_dict(), 'espanol.pt'); json.dump([[*M[i][:2], z, float(v)] for (i, z), v in zip([(i, z) for i in TE for z in (0, 1)], o)], open('espanol.json', 'w'))
