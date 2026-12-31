import glob, os, random, time, sys, json, base64, numpy as np, cv2, torch, torch.nn as nn, torch.nn.functional as Fn
cv2.setNumThreads(1); torch.set_num_threads(1); random.seed(1); np.random.seed(1); torch.manual_seed(1); TXT = 'texto' in sys.argv   # dos redes: la franja del nombre (tr/, cartas enteras a 300 px) y el texto del efecto (tr/, recorte 0,320,440,220 de la carta a 440×615)
W, H, Y0, Y1, X0, X1 = (172, 100, .61, .79, .07, .50) if TXT else (240, 44, .80, .96, .06, .94); CW, CH, CT = 440, 615, 320
names = sorted({f[:-7] for f in glob.glob('tr/*_EN.png')}); num = lambda n: os.path.basename(n).split('+')[1].split('_')[0]
nums = sorted({num(n) for n in names}); random.shuffle(nums); held = set(nums[:len(nums)//6]) | {'OP13-113', 'OP05-006', 'OP13-108', 'P-110', 'P-096', 'P-072', 'OP18-118', 'OP13-054'}; tr = [n for n in names if num(n) not in held]; te = [n for n in names if num(n) in held]
load = lambda l: [(cv2.imread(n + s + '.png', 0), y) for n in l for s, y in (('_EN', 0), ('_JP', 1))]; TR, TE = load(tr), load(te); print(len(TR), len(TE))
def norm(a): a = a.astype(np.float32); m = cv2.boxFilter(a, -1, (25, 25)); s = np.sqrt(np.maximum(0, cv2.boxFilter(a*a, -1, (25, 25)) - m*m)); return np.clip((a - m) / (s + 8), -2.5, 2.5)
def samp(g, r, hard=1.):
    h, w = (CH, CW) if TXT else g.shape; j = lambda s: r.gauss(0, s * hard); q = np.float32([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]); dx, dy, z, a = j(.02), j(.013) if r.random() < .4 else hard * r.uniform(-.045, .035), 1 + j(.035) + (hard * r.uniform(0, .07) if r.random() < .5 else 0), j(.02)
    c = q.mean(0); q = (q - c) * z; q[:, 1] *= 88/63; R = np.float32([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); q = q @ R.T; q[:, 1] *= 63/88; q = q + c + [dx, dy] + np.float32([[j(.006), j(.004)] for _ in range(4)])
    low = r.uniform(.45 if TXT else .42, 1.) if hard else .8; s = cv2.resize(g, None, fx=low, fy=low, interpolation=cv2.INTER_AREA); hh, ww = s.shape; kx, ky = ww / g.shape[1], hh / g.shape[0]; b = r.uniform(0, .9) if hard else .3
    if b > .2: s = cv2.GaussianBlur(s, (0, 0), b)
    if hard and r.random() < .25: k = np.zeros((5, 5), np.float32); k[2, :] = 1; k = cv2.warpAffine(k, cv2.getRotationMatrix2D((2, 2), r.uniform(0, 180), 1), (5, 5)); s = cv2.filter2D(s, -1, k / k.sum())
    s = s.astype(np.float32)
    if hard:
        s = 255 * (s / 255) ** r.uniform(.6, 1.6); s = s * r.uniform(.22, 1) + r.uniform(0, 90)
        if r.random() < .5: yy, xx = np.mgrid[0:hh, 0:ww]; cx, cy = r.uniform(0, ww * (.6 if TXT else 1)), r.uniform(*((.1, .9) if TXT else (.75, 1))) * hh; s = s + r.uniform(0, 130) * np.exp(-(((xx - cx) / (ww * r.uniform(.05, .3))) ** 2 + ((yy - cy) / (hh * r.uniform(*((.05, .6) if TXT else (.02, .2))))) ** 2))
        s = s + np.random.randn(hh, ww) * r.uniform(0, 6); s = np.clip(s, 0, 255).astype(np.uint8)
        if r.random() < .5: s = cv2.imdecode(cv2.imencode('.jpg', s, [1, r.randint(35, 90)])[1], 0)
    M = cv2.getPerspectiveTransform(np.float32((q * np.float32([w, h]) - [0, CT if TXT else 0]) * [kx, ky] - .5), np.float32([[0, 0], [W, 0], [W, H], [0, H]]) - .5); return norm(cv2.warpPerspective(s.astype(np.float32), M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))
class Net(nn.Module):
    def __init__(s): super().__init__(); s.c = nn.ModuleList([nn.Conv2d(1, 12, 5, 2, 2), nn.Conv2d(12, 20, 3, 2, 1), nn.Conv2d(20, 28, 3, 1, 1), nn.Conv2d(28, 28, 3, 2, 1)]); s.b = nn.ModuleList([nn.BatchNorm2d(c.out_channels) for c in s.c]); s.f = nn.Linear(56, 1)
    def forward(s, x):
        for c, b in zip(s.c, s.b): x = Fn.relu(b(c(x)))
        return s.f(torch.cat([x.mean((2, 3)), x.amax((2, 3))], 1))[:, 0]
if __name__ == '__main__':
    from multiprocessing import Pool
    def batch(seed):
        r = random.Random(seed); np.random.seed(seed % 2**31); L = [r.choice(TR) for _ in range(96)]; return np.stack([samp(g, r) for g, _ in L]), np.float32([y for _, y in L])
    r = random.Random(5); np.random.seed(5); VX = torch.tensor(np.stack([samp(g, r) for g, _ in TE]))[:, None]; VY = np.array([y for _, y in TE]); net = Net(); opt = torch.optim.AdamW(net.parameters(), 4e-3, weight_decay=1e-3); T = float(sys.argv[1]); t0 = time.time(); n = 0
    from threading import Semaphore; gate = Semaphore(24)   # sin tope, las muestras hechas de más se comen la memoria
    def seeds():
        for i in range(10**9): gate.acquire(); yield i
    torch.set_num_threads(2)
    with Pool(2) as P:
        for x, y in P.imap(batch, seeds(), 1):
            gate.release()
            e = (time.time() - t0) / T
            if e > 1: break
            for g in opt.param_groups: g['lr'] = 4e-3 * (.5 + .5 * np.cos(np.pi * e)) + 1e-5
            net.train(); l = Fn.binary_cross_entropy_with_logits(net(torch.tensor(x)[:, None]), torch.tensor(y) * .98 + .01); opt.zero_grad(); l.backward(); opt.step(); n += 1
            if n % 150 == 0: net.eval(); o = net(VX).detach().numpy(); print(n, f'{l.item():.3f}', 'acierto', ((o > 0) == VY).mean().round(4), flush=True); torch.save(net.state_dict(), 'net.pt')
        P.terminate()
    net.eval(); o = net(VX).detach().numpy(); print('final', n, ((o > 0) == VY).mean(), 'seguros', (np.abs(o) > 2).mean(), 'mal y seguros', ((np.abs(o) > 2) & ((o > 0) != VY)).mean()); torch.save(net.state_dict(), 'net.pt')
