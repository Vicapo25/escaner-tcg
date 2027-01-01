// Redes pequeñas que dicen si una carta está en japonés, sin leerla. Los pesos van en vitrina/js/idioma.js (One Piece) y pokeja.js (Pokémon); los saca tools/idioma/exportar.py.
import { homography, at, warp } from './see.js';
const R = 12;
const load = N => N.l ??= (() => { const b = Uint8Array.from(atob(N.b), c => c.charCodeAt(0)), n = new DataView(b.buffer).getUint32(0, true), l = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), q = new Int8Array(b.buffer, 4 + n); let o = 0; return l.map(L => { const w = new Float32Array(L.n * L.o); for (let i = 0; i < L.o; i++) for (let j = 0; j < L.n; j++) w[i * L.n + j] = q[o++] * L.s[i]; return { ...L, w }; }); })();
/** Contraste local en ventanas de 25×25, reflejando los bordes. */
function even(g, W, H) {
  const o = new Float32Array(W * H), mir = (i, n) => i < 0 ? -i : i >= n ? 2 * n - 2 - i : i, run = (f, n, at) => { let s = 0; for (let k = -R; k <= R; k++) s += f(mir(k, n)); for (let i = 0; i < n; i++) { at(i, s / 25); s += f(mir(i + R + 1, n)) - f(mir(i - R, n)); } };
  const box = f => { const a = new Float64Array(W * H), b = new Float32Array(W * H); for (let y = 0; y < H; y++) run(x => f[y * W + x], W, (x, v) => { a[y * W + x] = v; }); for (let x = 0; x < W; x++) run(y => a[y * W + x], H, (y, v) => { b[y * W + x] = v; }); return b; }, m = box(g), v = box(g.map(z => z * z));
  for (let i = 0; i < o.length; i++) o[i] = Math.max(-2.5, Math.min(2.5, (g[i] - m[i]) / (Math.sqrt(Math.max(0, v[i] - m[i] * m[i])) + 8))); return o;
}
function conv({ d, c, h, w }, { k, st, p, o: O, w: K, b }) {
  const Y = ((h + 2 * p - k) / st | 0) + 1, X = ((w + 2 * p - k) / st | 0) + 1, r = new Float32Array(O * Y * X), n = c * k * k;
  for (let o = 0; o < O; o++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { let s = b[o]; for (let j = 0; j < k; j++) { const yy = y * st - p + j; if (yy < 0 || yy >= h) continue; for (let i = 0; i < k; i++) { const xx = x * st - p + i; if (xx < 0 || xx >= w) continue; for (let m = 0, q = yy * w + xx, z = o * n + j * k + i; m < c; m++, q += h * w, z += k * k) s += d[q] * K[z]; } } if (s > 0) r[(o * Y + y) * X + x] = s; }
  return { d: r, c: O, h: Y, w: X };
}
/** NETS: zona de la carta que mira cada red y sus pesos. Lo que devuelve: img: RGBA; quad: esquinas de la carta; what: 0 el nombre, 1 el texto. Positivo = japonés; más de 2 en cualquier sentido, bastante claro. null si esa zona no se ve. */
export const reader = NETS => (img, quad, what = 0) => {
  const N = NETS[what], { W, H, X0, X1, Y0, Y1 } = N, M = homography(quad), q = [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]].map(p => at(M, ...p)); if (q.some(p => p[0] < 0 || p[1] < 0 || p[0] > img.w || p[1] > img.h)) return null;
  const c = warp(img.d, img.w, img.h, q, W, H), g = new Float32Array(W * H); for (let i = 0; i < g.length; i++) g[i] = c[i * 4] * .299 + c[i * 4 + 1] * .587 + c[i * 4 + 2] * .114;
  const L = load(N); let x = { d: even(g, W, H), c: 1, h: H, w: W }; for (const l of L.slice(0, -1)) x = conv(x, l);
  const n = x.h * x.w, F = L.at(-1); let s = F.b[0]; for (let i = 0; i < x.c; i++) { let a = 0, t = 0; for (let j = 0; j < n; j++) { const v = x.d[i * n + j]; a += v; if (v > t) t = v; } s += a / n * F.w[i] + t * F.w[x.c + i]; } return s;
};
