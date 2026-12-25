// Lee el precio de una etiqueta o de un post-it pegado a la carta. Dos redes pequeñas entrenadas para esto (data/etq.bin, ~170 KB): una busca dónde está el precio y la otra lee las cifras. Todo en el móvil.
export const TW = 256, TH = 352, UP = 3, FILL = .64;                         // imagen de búsqueda; la de lectura es tres veces mayor
const AB = '_0123456789,€';
export function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), q = new Int8Array(buf, 4 + n); let at = 0;
  const net = l => l.map(o => { const [kh, kw, i, c] = o.k, w = new Float32Array(kh * kw * i * c); for (let j = 0; j < w.length; j++) w[j] = q[at++] * o.s[j % c]; return { ...o, w, b: Float32Array.from(o.b) }; });
  return { det: net(h.det), rec: net(h.rec) };
}
/* Casi todo el tiempo se va en las convoluciones: si el navegador puede, se hacen en WebAssembly de 4 en 4 canales (tools/conv.wat). Así caben las nueve cartas de una página en cada mirada. */
const CONV = 'AGFzbQEAAAABFgFgEn9/f39/f39/f39/f39/f39/fwADAgEABQMBAAEHDAIBbQIABGNvbnYAAArBAwG+AwQLfwF9AXsDfyAJQQJ0ISAgA0ECdCEhA0BBACETA0AgBiAFICD8CgAAIAYgIGohHEEAIRQDQCASIApsIAxrIBQgC2xqIRYgFiABSQRAQQAhFQNAIBMgCmwgDWsgFSALbGohFyAXIAJJBEAgACAWIAJsIBdqICFsaiEYIBQgCGwgFWohHyAQBEAgBCAfICBsaiEaIAYhGwNAIBsgG/0ABAAgGP0ABAAgGv0ABAD95gH95AH9CwQAIBhBEGohGCAaQRBqIRogG0EQaiIbIBxJDQALBSAEIB8gA2wgIGxqIRogGCAhaiEZA0AgGCoCACEdIB1DAAAAAFsEQCAaICBqIRoFIB39EyEeIAYhGwNAIBsgG/0ABAAgHiAa/QAEAP3mAf3kAf0LBAAgGkEQaiEaIBtBEGoiGyAcSQ0ACwsgGEEEaiIYIBlJDQALCwsgFUEBaiIVIAhJDQALCyAUQQFqIhQgB0kNAAsgEQRAIAYhGwNAIBsgG/0ABAD9DAAAAAAAAAAAAAAAAAAAAAD96QH9CwQAIBtBEGoiGyAcSQ0ACwsgHCEGIBNBAWoiEyAPSQ0ACyASQQFqIhIgDkkNAAsL';
let fast; const HOLD = new Map();
function wasm() {
  if (fast !== undefined) return fast; try { const { m, conv } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(CONV), x => x.charCodeAt(0)))).exports; fast = { m, conv, top: 16 }; } catch { fast = null; } return fast;   // los pesos se quedan dentro; detrás, sitio para la entrada y la salida
}
function conv4({ d, h, w, c }, L, relu, H, W) {
  const M = wasm(), O = L.k[3]; if (!M || O % 4 || L.dw && c !== O) return null; const room = n => { const lack = n - M.m.buffer.byteLength; if (lack > 0) M.m.grow(Math.ceil(lack / 65536)); };
  let at = HOLD.get(L); if (!at) { at = [M.top, M.top + L.w.byteLength]; M.top = at[1] + L.b.byteLength + 15 & ~15; room(M.top); new Float32Array(M.m.buffer, at[0], L.w.length).set(L.w); new Float32Array(M.m.buffer, at[1], L.b.length).set(L.b); HOLD.set(L, at); }
  const i = M.top, o = i + d.byteLength + 15 & ~15, n = H * W * O; room(o + n * 4); new Float32Array(M.m.buffer, i, d.length).set(d); const [pt, , pl] = L.p; M.conv(i, h, w, c, at[0], at[1], o, L.k[0], L.k[1], O, L.st || 1, L.di || 1, pt, pl, H, W, L.dw ? 1 : 0, relu ? 1 : 0);
  return { d: new Float32Array(M.m.buffer, o, n).slice(), h: H, w: W, c: O };
}
/** Convolución normal o por canal (`dw`), con ReLU opcional. Los ceros se saltan: tras una ReLU son la mitad. */
function conv({ d, h, w, c }, L, relu = true) {
  const [kh, kw, , O] = L.k, s = L.st || 1, D = L.di || 1, [pt, pb, pl, pr] = L.p, H = ((h + pt + pb - (kh - 1) * D - 1) / s | 0) + 1, W = ((w + pl + pr - (kw - 1) * D - 1) / s | 0) + 1, quick = conv4({ d, h, w, c }, L, relu, H, W); if (quick) return quick;
  const out = new Float32Array(H * W * O), a = new Float32Array(O), K = L.w, B = L.b;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    a.set(B);
    for (let j = 0; j < kh; j++) { const yy = y * s - pt + j * D; if (yy < 0 || yy >= h) continue;
      for (let i = 0; i < kw; i++) { const xx = x * s - pl + i * D; if (xx < 0 || xx >= w) continue; const p = (yy * w + xx) * c;
        if (L.dw) { const k = (j * kw + i) * O; for (let o = 0; o < O; o++) a[o] += d[p + o] * K[k + o]; }
        else for (let m = 0, k = (j * kw + i) * c * O; m < c; m++, k += O) { const v = d[p + m]; if (v !== 0) for (let o = 0; o < O; o++) a[o] += v * K[k + o]; } } }
    const q = (y * W + x) * O; if (relu) for (let o = 0; o < O; o++) out[q + o] = a[o] > 0 ? a[o] : 0; else out.set(a, q);
  }
  return { d: out, h: H, w: W, c: O };
}
function pool({ d, h, w, c }, ph, pw) {
  const H = h / ph | 0, W = w / pw | 0, o = new Float32Array(H * W * c).fill(-1e9);
  for (let y = 0; y < H * ph; y++) for (let x = 0; x < W * pw; x++) { const p = (y * w + x) * c, q = ((y / ph | 0) * W + (x / pw | 0)) * c; for (let i = 0; i < c; i++) if (d[p + i] > o[q + i]) o[q + i] = d[p + i]; }
  return { d: o, h: H, w: W, c };
}
/** Dónde puede haber un precio: [{ s, x0, y0, x1, y1 }] en px de TW × TH, el más probable primero. */
export function find(N, rgba) {
  let x = { d: new Float32Array(TW * TH * 3), h: TH, w: TW, c: 3 }; const W = TW * UP;
  for (let y = 0; y < TH; y++) for (let i = 0; i < TW; i++) for (let k = 0; k < 3; k++) { let v = 0; for (let j = 0; j < UP; j++) for (let l = 0; l < UP; l++) v += rgba[((y * UP + j) * W + i * UP + l) * 4 + k]; x.d[(y * TW + i) * 3 + k] = v / (UP * UP) / 127.5 - 1; }
  const L = N.det; for (let i = 0; i < 3; i++) x = conv(x, L[i]);
  for (let i = 3; i < L.length - 1; i += 2) { const y = conv(conv(x, L[i]), L[i + 1]); for (let k = 0; k < x.d.length; k++) x.d[k] += y.d[k]; }
  const o = conv(x, L.at(-1), false), l = []; for (let i = 0; i < o.h * o.w; i++) { const s = 1 / (1 + Math.exp(-o.d[i * 5])); if (s < .35) continue; const cx = i % o.w * 8 + 4, cy = (i / o.w | 0) * 8 + 4, e = k => Math.exp(Math.max(-3, Math.min(4, o.d[i * 5 + k]))) * 8; l.push({ s, x0: cx - e(1), y0: cy - e(2), x1: cx + e(3), y1: cy + e(4) }); }
  l.sort((a, b) => b.s - a.s); const r = []; for (const a of l) { if (r.length > 2) break; if (!r.some(b => { const I = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); return I > .3 * Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)); })) r.push(a); } return r;
}
/** Lee las cifras de una caja (px de TW × TH) en la imagen grande: { t, p }. */
export function read(N, rgba, b, gx, gy) {
  const W = TW * UP, H = TH * UP, cx = (b.x0 + b.x1) / 2 * UP, cy = (b.y0 + b.y1) / 2 * UP, w = (b.x1 - b.x0) * UP * gx, h = (b.y1 - b.y0) * UP * gy, tw = Math.max(16, Math.min(128, Math.round(32 * w / h))), g = new Float32Array(32 * tw), n = Math.max(1, Math.min(4, Math.round(h / 32)));
  for (let y = 0; y < 32; y++) for (let x = 0; x < tw; x++) { let v = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const X = Math.max(0, Math.min(W - 1.001, cx - w / 2 + (x + (i + .5) / n) * w / tw - .5)), Y = Math.max(0, Math.min(H - 1.001, cy - h / 2 + (y + (j + .5) / n) * h / 32 - .5)), a = X | 0, c = Y | 0, u = X - a, t = Y - c, G = (p, q) => { const o = (q * W + p) * 4; return rgba[o] * .1 + rgba[o + 1] * .6 + rgba[o + 2] * .3; };
    v += (G(a, c) * (1 - u) + G(a + 1, c) * u) * (1 - t) + (G(a, c + 1) * (1 - u) + G(a + 1, c + 1) * u) * t; } g[y * tw + x] = v / (n * n); }
  const s = Float32Array.from(g).sort(), lo = s[s.length * .02 | 0], hi = s[s.length * .85 | 0], z = Math.max(20, hi - lo), f = v => Math.max(0, Math.min(1.3, (v - lo) / z)) / 1.3 * 2 - 1, m = f(s[s.length >> 1]), d = new Float32Array(32 * 128).fill(m); for (let y = 0; y < 32; y++) for (let x = 0; x < tw; x++) d[y * 128 + x] = f(g[y * tw + x]);
  const L = N.rec; let x = { d, h: 32, w: 128, c: 1 }; for (let i = 0; i < 5; i++) { x = conv(x, L[i]); if (i < 2) x = pool(x, 2, 2); else if (i === 2) x = pool(x, 2, 1); } const o = conv(x, L[5], false), C = AB.length; let t = '', p = 1, was = 0;
  for (let i = 0; i < o.w; i++) { let k = 0, sum = 0, mx = -1e9; for (let j = 0; j < C; j++) if (o.d[i * C + j] > mx) { mx = o.d[i * C + j]; k = j; } for (let j = 0; j < C; j++) sum += Math.exp(o.d[i * C + j] - mx); if (i * 4 < tw + 8) p = Math.min(p, 1 / sum); if (k && k !== was) t += AB[k]; was = k; }
  return { t, p };
}
/** «12,50€» → 12.5; «1,250» → 1250. null si no tiene forma de precio. */
export function value(t) {
  const m = /^€?(\d{1,4})(?:,(\d{1,3}))?€?$/.exec(t); if (!m || /^0\d/.test(m[1])) return null; const v = m[2]?.length === 3 ? (m[1].length < 3 ? +(m[1] + m[2]) : null) : +(m[1] + '.' + (m[2] || 0)); return v > 0 ? v : null;
}
/** Zona de la carta que tapa la pegatina, en partes de la carta: el papel sobresale alrededor de las cifras. */
const place = b => { const m = (b.y1 - b.y0) * .8, w = TW * FILL, h = w * 88 / 63, X = x => (x - TW / 2) / w + .5, Y = y => (y - TH / 2) / h + .5; return [X(b.x0 - m), Y(b.y0 - m), X(b.x1 + m), Y(b.y1 + m)]; };
/* La misma etiqueta con más y menos aire alrededor: gana lo que más se repite. */
const CROPS = [[1.1, 1.2], [1.25, 1.35], [1.45, 1.5], [1.7, 1.5], [1.35, 1.25]];
/** ¿`a` es `b` con alguna cifra comida («2,00€» de «20,00€»)? Es el fallo típico de la lectura; añadir cifras que no están, casi nunca. */
const eaten = (a, b) => { a = a.replace('€', ''); b = b.replace('€', ''); if (a.length >= b.length) return false; let i = 0; for (const c of b) if (c === a[i]) i++; return i === a.length; };
/** { v, t, p, q, boxes }: precio leído y su seguridad (sin `v` si no se lee ninguno) y zonas tapadas. */
export function price(N, rgba, lim) {
  let best = null; const m = (b, k) => (b[k + 0] + b[k + 2]) / 2, all = find(N, rgba).filter(b => { if (lim == null) return true; const z = place(b), x = m(z, 0), y = m(z, 1); return x > -lim && x < 1 + lim && y > -lim && y < 1 + lim; });   // con más cartas a la vista, la etiqueta de la de al lado no cuenta
  for (const b of all) {
    const G = new Map(); for (const [x, y] of CROPS) { const r = read(N, rgba, b, x, y), v = value(r.t); if (v === null) continue; const g = G.get(v) || { v, t: r.t, p: 0, w: 0, n: 0 }; if (r.p > g.p) { g.p = r.p; g.t = r.t; } g.w += r.p; g.n++; G.set(v, g); }
    const l = [...G.values()].sort((x, y) => y.w - x.w); let r = l[0]; if (!r) continue; r = l.find(x => x.w > r.w * .5 && eaten(r.t, x.t)) || r;
    const two = r.n > 2, q = b.s * r.p * (two ? 1 : .6); if (!best || q > best.q) best = { v: r.v, t: r.t, p: r.p, s: b.s, q, two, box: b };
  } return { ...best, boxes: all.filter(b => b.s > .5).map(place) };
}
/** Se descarta solo lo muy dudoso: lo que decide es que se repita. «650» sobre una carta que ronda los 13 € es 6,50: la coma no se ha visto. */
export function sense(r, trend) {
  if (!(r?.q > .15)) return null; if (r.v >= 100 && trend && !r.t.includes(',') && r.v > trend * 12 && r.v / 100 > trend / 12) return { ...r, v: r.v / 100 }; return r;
}
/** Varias miradas de acuerdo: { v, sure }, o null si aún no lo está. Un precio disparatado para esa carta necesita más. */
export function agree(V, trend) {
  const sum = new Map(); let all = 0; for (const r of V) if (r) { const o = sum.get(r.v) || { v: r.v, t: r.t, n: 0, q: 0, p: 0, two: 0, e: 0 }; if (r.t.length > o.t.length) o.t = r.t; o.n++; o.e += /€|,\d\d$/.test(r.t); o.q += r.q; o.p += r.p; o.two += r.two; sum.set(r.v, o); all += r.q; }
  const l = [...sum.values()].sort((a, b) => b.q - a.q); let o = l[0]; if (!o) return null; o = l.find(x => x.n > 1 && x.q > o.q * .4 && eaten(o.t, x.t)) || o;
  for (const x of l) if (x !== o && eaten(x.t, o.t)) all -= x.q * .7;                                       // las que se comen una cifra no la contradicen del todo
  const one = sum.size === 1 && o.e >= o.n - 1, quick = one && o.n > 1 && o.two > 1 && o.e > 1 && o.q > 1;   // todas dicen lo mismo y con su «€» o sus céntimos: no hace falta esperar más
  if (!quick && (o.n < 3 || o.q < all * .6 || o.q < 1.5 && !(o.n > 3 && o.q > .9 && o.n > V.length * .6 && o.two > 1))) return null;
  if (trend && o.v < trend * .2) return { v: o.v, sure: one && o.n > 4 && o.two > 3 && o.p / o.n > .7 && /,\d\d€?$/.test(o.t) };   // regalada: antes una cifra comida que una ganga. Solo se da por segura con sus céntimos a la vista y cinco lecturas iguales
  return { v: o.v, sure: one && o.n > 3 && o.two > 2 || o.n > 2 && o.p / o.n > .8 && o.two > o.n * .6 && o.q > all * .8 || o.n > 4 && o.two > 3 && o.q > all * .85 };
}
