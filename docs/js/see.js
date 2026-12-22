// Encuentra cartas en cualquier parte de la imagen y las endereza. Sin DOM: corre en el worker.
const RATIO = 88 / 63;
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const center = q => [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];

function hull(P) {
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const H = [], cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (const p of P) { while (H.length > 1 && cr(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); }
  const n = H.length + 1; for (let i = P.length - 2; i >= 0; i--) { while (H.length >= n && cr(H[H.length - 2], H[H.length - 1], P[i]) <= 0) H.pop(); H.push(P[i]); }
  H.pop(); return H;
}
/** Polígono convexo → cuadrilátero que lo envuelve, quitando cada vez el lado que menos área añade. */
function toQuad(H) {
  H = H.slice();
  while (H.length > 4) {
    let bi = -1, ba = 1e9, bp; const n = H.length;
    for (let i = 0; i < n; i++) {
      const a = H[(i + n - 1) % n], b = H[i], c = H[(i + 1) % n], d = H[(i + 2) % n], rx = b[0] - a[0], ry = b[1] - a[1], sx = c[0] - d[0], sy = c[1] - d[1], k = rx * sy - ry * sx; if (k >= -1e-9 && k <= 1e-9) continue;
      const t = ((d[0] - a[0]) * sy - (d[1] - a[1]) * sx) / k, u = ((d[0] - a[0]) * ry - (d[1] - a[1]) * rx) / k; if (t < 1 || u < 1) continue;
      const p = [a[0] + rx * t, a[1] + ry * t], q = Math.abs((b[0] - p[0]) * (c[1] - p[1]) - (b[1] - p[1]) * (c[0] - p[0])) / 2; if (q < ba) { ba = q; bi = i; bp = p; }
    }
    if (bi < 0) return null; const j = (bi + 1) % n; H[bi] = bp; H.splice(j, 1);
  }
  return H.length === 4 ? H : null;
}
/** Ordena: arriba-izq, arriba-der, abajo-der, abajo-izq, con el lado corto arriba. null si no tiene forma de carta. */
function asCard(q, w, h) {
  if (area(q) < 0) q = q.slice().reverse();
  const s = [0, 1, 2, 3].map(i => dist(q[i], q[(i + 1) % 4])), a = (s[0] + s[2]) / 2, b = (s[1] + s[3]) / 2, r = Math.max(a, b) / Math.min(a, b);
  if (r < 1.2 || r > 1.62 || Math.min(s[0], s[2]) / Math.max(s[0], s[2]) < .72 || Math.min(s[1], s[3]) / Math.max(s[1], s[3]) < .72) return null;
  let i = a < b ? 0 : 1; const top = k => (q[k][1] + q[(k + 1) % 4][1]) / 2; if (Math.abs(top(i) - top((i + 2) % 4)) > 1 ? top(i) > top((i + 2) % 4) : q[i][0] > q[(i + 2) % 4][0]) i = (i + 2) % 4;
  q = [0, 1, 2, 3].map(k => q[(i + k) % 4]); if (q.some(p => p[0] < -w * .06 || p[1] < -h * .04 || p[0] > w * 1.06 || p[1] > h * 1.04)) return null; return q;
}

/** Cuadriláteros con forma de carta en una imagen RGBA, en píxeles de esa imagen. */
export function findQuads(d, W, H, w = 240) {
  const k = W / w, h = Math.round(H / k), n = w * h, R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), ks = Math.max(1, Math.round(k));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, c = 0; const Y = (y * k) | 0, X = (x * k) | 0; for (let j = 0; j < ks && Y + j < H; j++) for (let i = 0; i < ks && X + i < W; i++) { const o = ((Y + j) * W + X + i) * 4; r += d[o]; g += d[o + 1]; b += d[o + 2]; c++; } const p = y * w + x; R[p] = r / c; G[p] = g / c; B[p] = b / c; }
  const gray = new Uint8Array(n), sat = new Uint8Array(n), edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) { gray[i] = R[i] * .3 + G[i] * .59 + B[i] * .11; sat[i] = Math.max(R[i], G[i], B[i]) - Math.min(R[i], G[i], B[i]); }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x; let m = 0; for (const C of [R, G, B]) { const a = Math.abs(C[p + 1] - C[p - 1]) + Math.abs(C[p + w] - C[p - w]); if (a > m) m = a; } edge[p] = Math.min(255, m); }
  const q = (A, f) => { const c = new Uint32Array(256); for (const v of A) c[v]++; let s = 0, i = 0; for (; i < 255; i++) { s += c[i]; if (s >= n * f) break; } return i; };
  const jobs = [], seen = new Set(), add = (A, t, up) => { const key = (A === gray ? 'g' : A === sat ? 's' : 'e') + t + up; if (!seen.has(key)) { seen.add(key); jobs.push([A, t, up]); } };
  const g0 = q(gray, .02), g1 = q(gray, .98); for (let i = 1; i < 10; i++) { const t = Math.round(g0 + (g1 - g0) * i / 10); add(gray, t, 1); add(gray, t, 0); }
  for (const f of [.3, .55, .8]) { const t = q(sat, f); add(sat, t, 1); add(sat, t, 0); }
  for (const f of [.7, .82, .9]) { const t = Math.max(8, q(edge, f)); add(edge, t, 1); add(edge, t, 0); }
  const lab = new Int32Array(n), st = new Int32Array(n), found = [], minW = w * .1;
  for (const [A, t, up] of jobs) {
    lab.fill(0); let id = 0;
    for (let s0 = 0; s0 < n; s0++) {
      if (lab[s0] || (A[s0] > t) !== !!up) continue; id++; let top = 0, cnt = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[top++] = s0; lab[s0] = id;
      let head = 0;                   // la pila guarda todos los píxeles: sirve de lista
      while (head < top) { const p = st[head++], x = p % w, y = (p / w) | 0; cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && !lab[p - 1] && (A[p - 1] > t) === !!up) { lab[p - 1] = id; st[top++] = p - 1; } if (x < w - 1 && !lab[p + 1] && (A[p + 1] > t) === !!up) { lab[p + 1] = id; st[top++] = p + 1; }
        if (y > 0 && !lab[p - w] && (A[p - w] > t) === !!up) { lab[p - w] = id; st[top++] = p - w; } if (y < h - 1 && !lab[p + w] && (A[p + w] > t) === !!up) { lab[p + w] = id; st[top++] = p + w; } }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (bw < minW || bh < minW || cnt < 60 || (x0 === 0) + (y0 === 0) + (x1 === w - 1) + (y1 === h - 1) > 1 || bw / bh > 1.75 || bh / bw > 1.75) continue;
      const L = new Int32Array(bh).fill(w), Rr = new Int32Array(bh).fill(-1); for (let i = 0; i < top; i++) { const p = st[i], x = p % w, y = ((p / w) | 0) - y0; if (x < L[y]) L[y] = x; if (x > Rr[y]) Rr[y] = x; }
      const P = []; for (let y = 0; y < bh; y++) if (Rr[y] >= 0) { P.push([L[y], y + y0], [Rr[y] + 1, y + y0], [L[y], y + y0 + 1], [Rr[y] + 1, y + y0 + 1]); }
      const Hu = hull(P), ha = Math.abs(area(Hu)); if (ha < minW * minW * RATIO) continue; const Q = toQuad(Hu); if (!Q) continue; const fill = ha / Math.abs(area(Q)); if (fill < .88) continue;
      const c = asCard(Q, w, h); if (c) found.push({ q: c, a: Math.abs(area(c)), s: fill - Math.abs(dist(c[1], c[2]) / dist(c[0], c[1]) - RATIO) * .35 });
    }
  }
  // agrupa los que son la misma carta y se queda con el más fiable y repetido
  found.sort((a, b) => b.s - a.s); const out = [];
  for (const f of found) { const c = center(f.q), m = out.find(o => { const e = Math.sqrt(o.a); return dist(center(o.q), c) < e * .13 && f.a / o.a > .62 && f.a / o.a < 1.6; }); if (m) { m.n++; if (f.a > m.a * 1.03 && f.s > m.s - .04) { m.q = f.q; m.a = f.a; } } else out.push({ ...f, n: 1 }); }
  return out.sort((a, b) => (b.s + Math.min(b.n, 8) * .03 + Math.sqrt(b.a / n) * .3) - (a.s + Math.min(a.n, 8) * .03 + Math.sqrt(a.a / n) * .3)).slice(0, 16).map(o => o.q.map(p => [p[0] * k, p[1] * k]));
}

/** Transformación del cuadrado unidad al cuadrilátero. */
export function homography([a, b, c, d]) {
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], x1 = b[0] - c[0], x2 = d[0] - c[0], y1 = b[1] - c[1], y2 = d[1] - c[1], D = x1 * y2 - x2 * y1 || 1e-9, g = (sx * y2 - x2 * sy) / D, h = (x1 * sy - sx * y1) / D;
  return [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h];
}
export const at = (M, u, v) => { const z = M[6] * u + M[7] * v + 1; return [(M[0] * u + M[1] * v + M[2]) / z, (M[3] * u + M[4] * v + M[5]) / z]; };
/** Endereza la carta a w×h RGBA. Fuera de la imagen repite el borde. */
export function warp(d, W, H, quad, w, h, out = new Uint8ClampedArray(w * h * 4)) {
  const M = homography(quad), n = Math.max(1, Math.min(4, Math.round(dist(quad[0], quad[1]) / w)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (x + (i + .5) / n) / w, v = (y + (j + .5) / n) / h, z = M[6] * u + M[7] * v + 1; let X = (M[0] * u + M[1] * v + M[2]) / z - .5, Y = (M[3] * u + M[4] * v + M[5]) / z - .5; X = X < 0 ? 0 : X > W - 1.001 ? W - 1.001 : X; Y = Y < 0 ? 0 : Y > H - 1.001 ? H - 1.001 : Y;
      const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, o = (yi * W + xi) * 4, p = o + W * 4, A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, E = fx * fy;
      r += d[o] * A + d[o + 4] * B + d[p] * C + d[p + 4] * E; g += d[o + 1] * A + d[o + 5] * B + d[p + 1] * C + d[p + 5] * E; b += d[o + 2] * A + d[o + 6] * B + d[p + 2] * C + d[p + 6] * E;
    }
    const o = (y * w + x) * 4, m = n * n; out[o] = r / m; out[o + 1] = g / m; out[o + 2] = b / m; out[o + 3] = 255;
  }
  return out;
}
