# ¿La carta de Pokémon está en japonés? Las dos redes de entrenar.py (franja del nombre y zona del texto) con cartas de todas las épocas.
# python3 pokemon.py <segundos> [texto|mide] [procesos]   en una carpeta con cards.npy (cartas en gris de 440×615) y cards.json ([[idioma, set, número, ancho original]…])
import json, random, sys, time, numpy as np, cv2, torch, torch.nn.functional as Fn
from entrenar import Net, norm
cv2.setNumThreads(1); random.seed(1); np.random.seed(1); torch.manual_seed(1); TXT = 'texto' in sys.argv
W, H, Y0, Y1, X0, X1 = (256, 160, .50, .90, .06, .94) if TXT else (240, 52, .018, .16, .06, .94); CW, CH = 440, 615; TOP, BOT = (260, 600) if TXT else (0, 130)
C, M = np.load('cards.npy', mmap_mode='r'), json.load(open('cards.json')); sets = sorted({(m[0] if m[0] == 'ja' else 'w', m[1]) for m in M}); random.shuffle(sets); held = set(sets[:len(sets) // 6])
def soft(i):   # las japonesas de catálogo vienen a 353 px: todas a ese tamaño, o la red aprende quién está más nítida
    g = C[i]; g = cv2.resize(cv2.resize(g, (350, 489), interpolation=cv2.INTER_AREA), (CW, CH), interpolation=cv2.INTER_CUBIC) if M[i][3] > 370 else g; return g[TOP:BOT].copy()
TR, TE = {0: [], 1: []}, []
for i, m in enumerate(M): y = int(m[0] == 'ja'); k = ('ja' if y else 'w', m[1]); TE.append((soft(i), y, i)) if k in held else TR[y].append(soft(i))
def samp(g, r, hard=1.):
    h, w = CH, CW; j = lambda s: r.gauss(0, s * hard); q = np.float32([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]); dx, dy, z, a = j(.015), j(.011), 1 + j(.025), j(.015)
    c = q.mean(0); q = (q - c) * z; q[:, 1] *= 88/63; R = np.float32([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); q = q @ R.T; q[:, 1] *= 63/88; q = q + c + [dx, dy] + np.float32([[j(.005), j(.004)] for _ in range(4)])
    low = r.uniform(.42, 1.) if hard else .8; s = cv2.resize(g, None, fx=low, fy=low, interpolation=cv2.INTER_AREA); hh, ww = s.shape; kx, ky = ww / g.shape[1], hh / g.shape[0]; b = r.uniform(0, 1.) if hard else .3
    if b > .2: s = cv2.GaussianBlur(s, (0, 0), b)
    if hard and r.random() < .25: k = np.zeros((5, 5), np.float32); k[2, :] = 1; k = cv2.warpAffine(k, cv2.getRotationMatrix2D((2, 2), r.uniform(0, 180), 1), (5, 5)); s = cv2.filter2D(s, -1, k / max(1e-3, k.sum()))
    s = s.astype(np.float32)
    if hard:
        s = 255 * (s / 255) ** r.uniform(.6, 1.6); s = s * r.uniform(.22, 1) + r.uniform(0, 90)
        for _ in range(r.choice([0, 0, 1, 1, 2])): s = s + np.outer(r.uniform(0, 130) * np.exp(-((np.arange(hh, dtype=np.float32) - r.uniform(0, hh)) / (hh * r.uniform(.05, .6))) ** 2), np.exp(-((np.arange(ww, dtype=np.float32) - r.uniform(0, ww)) / (ww * r.uniform(.05, .3))) ** 2)).astype(np.float32)
        if r.random() < .25: s = s + cv2.resize(np.random.randn(max(2, hh // 6), max(2, ww // 6)).astype(np.float32), (ww, hh)) * r.uniform(3, 18)   # brillo de las holográficas
        s = s + np.random.randn(hh, ww) * r.uniform(0, 7); s = np.clip(s, 0, 255).astype(np.uint8)
        if r.random() < .5: s = cv2.imdecode(cv2.imencode('.jpg', s, [1, r.randint(30, 90)])[1], 0)
    P = cv2.getPerspectiveTransform(np.float32((q * np.float32([w, h]) - [0, TOP]) * [kx, ky] - .5), np.float32([[0, 0], [W, 0], [W, H], [0, H]]) - .5); return norm(cv2.warpPerspective(s.astype(np.float32), P, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))
def batch(seed): r = random.Random(seed); np.random.seed(seed % 2**31); Y = [r.random() < .5 for _ in range(80)]; return np.stack([samp(r.choice(TR[int(y)]), r) for y in Y]), np.float32(Y)
if __name__ == '__main__':
    from multiprocessing import Pool; from threading import Semaphore
    name = 'texto' if TXT else 'nombre'; print(name, len(TR[1]), len(TR[0]), 'reserva', len(TE), flush=True); r = random.Random(5); np.random.seed(5); VX = torch.tensor(np.stack([samp(g, r) for g, *_ in TE]))[:, None]; VY = np.array([y for _, y, _ in TE]); net = Net(); opt = torch.optim.AdamW(net.parameters(), 4e-3, weight_decay=1e-3); T = float(sys.argv[1]); t0 = time.time(); n = 0; gate = Semaphore(16); torch.set_num_threads(2)
    def seeds():
        i = 0
        while T > 0: gate.acquire(); i += 1; yield i
    if 'mide' in sys.argv: net.load_state_dict(torch.load(name + '.pt')); T = 0
    with Pool(int((sys.argv + ['2'])[-1]) if sys.argv[-1].isdigit() and len(sys.argv) > 2 else 2) as P:
        for x, y in P.imap_unordered(batch, seeds(), 1) if T else []:
            gate.release(); e = (time.time() - t0) / T
            if e > 1: T = 0; gate.release(99); break   # si el que pide muestras se queda esperando, el cierre no acaba nunca
            for g in opt.param_groups: g['lr'] = 4e-3 * (.5 + .5 * np.cos(np.pi * e)) + 1e-5
            net.train(); l = Fn.binary_cross_entropy_with_logits(net(torch.tensor(x)[:, None]), torch.tensor(y) * .98 + .01); opt.zero_grad(); l.backward(); opt.step(); n += 1
            if n % 200 == 0: net.eval(); o = net(VX).detach().numpy(); print(n, int(time.time() - t0), f'{l.item():.3f}', 'acierto', ((o > 0) == VY).mean().round(4), flush=True); torch.save(net.state_dict(), name + '.pt')
        P.terminate()
    net.eval(); o = net(VX).detach().numpy(); print('final', n, ((o > 0) == VY).mean(), 'seguros', (np.abs(o) > 2).mean(), 'mal y seguros', ((np.abs(o) > 2) & ((o > 0) != VY)).mean()); torch.save(net.state_dict(), name + '.pt'); json.dump([[*M[i], float(v)] for (_, _, i), v in zip(TE, o)], open(name + '.json', 'w'))
