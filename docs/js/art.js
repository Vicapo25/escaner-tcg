// Reconoce la carta por su ilustración, sin leer texto. Aguanta desenfoque y mal encuadre.
// Cada carta es una huella de 10×12 celdas RGB (360 bytes) en data/art.bin; todo ocurre en el móvil.
export const GW = 10, GH = 12, DIM = GW * GH * 3, SW = 90, SH = 126, BYTES = DIM / 2;
const X0 = .08, X1 = .92, Y0 = .08, Y1 = .86;

/** Sumas acumuladas de una carta RGBA de SW×SH, para promediar cualquier rectángulo al instante. */
export function integral(d) {
  const W = SW + 1, I = new Float64Array(W * (SH + 1) * 3);
  for (let y = 0; y < SH; y++) for (let ch = 0; ch < 3; ch++) { let r = 0; for (let X = 0; X < SW; X++) { r += d[(y * SW + X) * 4 + ch]; I[((y + 1) * W + X + 1) * 3 + ch] = I[(y * W + X + 1) * 3 + ch] + r; } }
  return I;
}
/** Reduce una imagen del DOM a SW×SH RGBA por pasos (solo para generar el índice y las pruebas). */
export function shrink(src, w = src.naturalWidth || src.width, h = src.naturalHeight || src.height) {
  const cv = (a, b) => Object.assign(document.createElement('canvas'), { width: Math.round(a), height: Math.round(b) });
  let s = src, a = w, b = h; while (a > SW * 2.2) { const c = cv(a / 2, b / 2), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, c.width, c.height); s = c; a = c.width; b = c.height; }
  const c = cv(SW, SH), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, SW, SH); return x.getImageData(0, 0, SW, SH).data;
}
const cl = (v, m) => v < 0 ? 0 : v > m ? m : v;
/** Huella normalizada con la carta a escala z y centro desplazado (dx, dy) respecto al marco. */
export function vec(I, z = 1, dx = 0, dy = 0, gw = GW, gh = GH, raw = false) {
  const v = new Float32Array(gw * gh * 3), W = SW + 1, xs = [], ys = [];
  for (let i = 0; i <= gw; i++) xs.push(cl(Math.round((.5 + dx + (X0 + (X1 - X0) * i / gw - .5) * z) * SW), SW));
  for (let i = 0; i <= gh; i++) ys.push(cl(Math.round((.5 + dy + (Y0 + (Y1 - Y0) * i / gh - .5) * z) * SH), SH));
  for (let ch = 0; ch < 3; ch++) {
    let m = 0; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const a = ys[y] * W, b = ys[y + 1] * W, n = (ys[y + 1] - ys[y]) * (xs[x + 1] - xs[x]) || 1, t = (I[(b + xs[x + 1]) * 3 + ch] - I[(b + xs[x]) * 3 + ch] - I[(a + xs[x + 1]) * 3 + ch] + I[(a + xs[x]) * 3 + ch]) / n; v[(y * gw + x) * 3 + ch] = t; m += t; }
    m /= gw * gh; for (let i = ch; i < v.length; i += 3) v[i] -= m;
  }
  if (raw) return v;
  let q = 0; for (const a of v) q += a * a; q = Math.sqrt(q) || 1; for (let i = 0; i < v.length; i++) v[i] /= q; return v;
}
/** Huella en 4 bits por valor. La escala no importa: al cargar se normaliza. */
export function pack(v) {
  let q = 0; for (const a of v) q += a * a; const k = 7 / (2.6 * Math.sqrt(q / v.length) || 1), o = new Uint8Array(BYTES), z = a => Math.max(-7, Math.min(7, Math.round(a * k))) + 8;
  for (let i = 0; i < BYTES; i++) o[i] = z(v[i * 2]) << 4 | z(v[i * 2 + 1]); return o;
}

/** Contraste local: cada celda menos la media de su entorno 3×3. Quita sombras, tono de luz y brillos suaves. */
function local(v, o, ch, out, p, skip) {
  let q = 0;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) for (let c = 0; c < ch; c++) {
    let m = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) m += v[o + ((y + j < 0 ? 0 : y + j >= GH ? GH - 1 : y + j) * GW + (x + i < 0 ? 0 : x + i >= GW ? GW - 1 : x + i)) * ch + c];
    const k = (y * GW + x) * ch + c, d = v[o + k] - m / 9; out[p + k] = d; q += d * d;
  }
  return 1 / (Math.sqrt(q) || 1);
}
const NL = GW * GH, luma = (v, o, out) => { for (let i = 0; i < NL; i++) out[i] = v[o + i * 3] * .3 + v[o + i * 3 + 1] * .59 + v[o + i * 3 + 2] * .11; return out; };
/** Consulta en un encuadre: huella local en color y en brillo. */
function query(I, z, dx, dy, color) {
  const v = vec(I, z, dx, dy), ch = color ? 3 : 1, src = color ? v : luma(v, 0, new Float32Array(NL)), out = new Float32Array(NL * ch), k = local(src, 0, ch, out, 0);
  for (let i = 0; i < out.length; i++) out[i] *= k; return out;
}

let bank, simd = null;
/* Comparar con todo el índice es lo que más tarda: si el navegador puede, se hace en WebAssembly de 16 en 16 valores (tools/dots.wat). */
const DOTS = 'AGFzbQEAAAABCQFgBX9/f39/AAMCAQAFAwEAAQcMAgFtAgAEZG90cwAACpwBAZkBAgJ7An8DQP0MAAAAAAAAAAAAAAAAAAAAACEFIAAhByADIQgDQCAB/QAEACEGIAUgBv2HASAH/QAEAP26ASAG/YgBIAf9AAQQ/boB/a4B/a4BIQUgAUEQaiEBIAdBIGohByAIQQFrIggNAAsgBCAF/RsAIAX9GwFqIAX9GwIgBf0bA2pqNgIAIARBBGohBCACQQFrIgINAAsL';
function loadSimd({ n, c, F }) {
  try {
    const { m, dots } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(DOTS), x => x.charCodeAt(0)))).exports, a = 128, b = 368, C = 1024, A = C + n * a, O = A + n * b, end = O + n * 4; m.grow(Math.ceil(end / 65536) - 1);
    const u = new Int8Array(m.buffer); for (let i = 0; i < n; i++) { u.set(c.subarray(i * NL, i * NL + NL), C + i * a); u.set(F.subarray(i * DIM, i * DIM + DIM), A + i * b); }
    const q = new Int16Array(m.buffer, 0, 368), o = new Int32Array(m.buffer, O, n); return (v, k, color) => { q.fill(0); for (let i = 0; i < v.length; i++) q[i] = Math.round(v[i] * k); dots(0, color ? A : C, n, color ? 23 : 8, O); return o; };
  } catch { return null; }
}
/** Huella del dorso (EN/ES): se busca y se sigue como una carta más. */
const BACK = 'NGZnZ4d4d4d4iJiJiJqrd2yVh2qVqWmGylmWqFiGNXmFiHiHiIZ4Z3d2h1mHNWVou83eu7mJZ5NYJHNXVoia3uuHhkpT11maNpNHmbvMzLiIVmqYuGp2eKJGZozN3diIZmu73dqqzNVnJGZ4zMqqmZzM7uu7zNmaJGJGZ4mZiIqqu7zNiaRXNGJGJGNXZ4qrzNu8RXNWmId2ZmVoZ4iJiHiGh1NGmXqVmGyliGqWuViGuVdm';
/** Huella del dorso japonés. */
const BACKJ = 'aaJZRZVpZ5iJeJZpZ5mqmEmGZ4ulmXmXy0iImXd4RVh1qFqXmHqYiHmXumZ4NGZouJ2Y2W2XupmrZ6Z5RXd5qJlEmIl3t3i9eceKZYiKmZvLu7u7vLrMnNibdWqZqru8vMvMmrm9rNisVXd4iZq7zczMu7usq8eLElNFN1aXm6y72JybmLaLEjEkJVSHmqy62Ix4ZpRqRDZTVURVVmh2h2h1mGRoRDZSVThyZTdkmDZmqVmW';
/** ids: [[lang, set, num], …] en el mismo orden que las huellas. */
export function setBank(ids, bytes) {
  const n = ids.length, f = new Int8Array(n * DIM), F = new Int8Array(n * DIM), inv = new Float32Array(n), c = new Int8Array(n * NL), t = new Float32Array(DIM), l = new Float32Array(NL), tl = new Float32Array(NL), cinv = new Float32Array(n);
  for (let i = 0; i < n * BYTES; i++) { f[i * 2] = (bytes[i] >> 4) - 8; f[i * 2 + 1] = (bytes[i] & 15) - 8; }
  for (let i = 0; i < n; i++) {
    let k = local(f, i * DIM, 3, t, 0), q = 0; for (let j = 0, o = i * DIM; j < DIM; j++) q += (F[o + j] = Math.max(-127, Math.min(127, Math.round(t[j] * k * 500)))) ** 2; inv[i] = 1 / (Math.sqrt(q) || 1);
    k = local(luma(f, i * DIM, l), 0, 1, tl, 0); q = 0; for (let j = 0, o = i * NL; j < NL; j++) q += (c[o + j] = Math.max(-127, Math.min(127, Math.round(tl[j] * k * 300)))) ** 2; cinv[i] = 1 / (Math.sqrt(q) || 1);
  }
  bank = { ids, f, F, inv, c, cinv, n }; simd = loadSimd(bank);
}
const WIDE = [], NEAR = [], IN = [];
for (const z of [.72, .78, .84, .9, .96, 1.02]) for (const dx of [-.06, 0, .06]) for (const dy of [-.075, -.025, .025, .075]) WIDE.push([z, dx, dy]);
for (const z of [.84, .9, .96, 1.02]) for (const dx of [-.03, .03]) for (const dy of [-.03, .03]) IN.push([z, dx, dy]);
for (const z of [.93, 1, 1.07]) for (const dy of [-.02, .02]) NEAR.push([z, 0, dy]);
const simOf = (q, i) => { const { F, inv } = bank; let s = 0; const o = i * DIM; for (let a = 0; a < DIM; a++) s += q[a] * F[o + a]; return s * inv[i]; };
/** Ajusta el encuadre para una carta concreta. */
export function fit(I, i, [z, dx, dy] = [1, 0, 0], cache = new Map()) {
  const sim = (z, dx, dy) => { const k = Math.round(z * 1e3) + ',' + Math.round(dx * 1e3) + ',' + Math.round(dy * 1e3); let q = cache.get(k); if (!q) cache.set(k, q = query(I, z, dx, dy, true)); return simOf(q, i); };
  let s = sim(z, dx, dy);
  for (const st of [.03, .015, .008]) for (let go = 1, g = 0; go && g < 5; g++) { go = 0; for (const [a, b, e] of [[st, 0, 0], [-st, 0, 0], [0, st, 0], [0, -st, 0], [0, 0, st], [0, 0, -st]]) { const t = sim(z + a, dx + b, dy + e); if (t > s) { s = t; z += a; dx += b; dy += e; go = 1; } } }
  return { i, sim: s, z, dx, dy };
}
/** Parecido con una carta tal cual está encuadrada, sin mover nada. */
export const one = (I, i) => simOf(query(I, 1, 0, 0, true), i);
/** Cartas más parecidas, de mayor a menor. wide = la carta puede estar mal encuadrada. */
export function findArt(I, { wide = false, max = 12, deep = wide ? 160 : 40 } = {}) {
  if (!bank) return []; const { n, c, cinv } = bank, best = new Float32Array(n).fill(-1), arg = new Uint8Array(n), pos = wide === 'in' ? IN : wide ? WIDE : NEAR;
  pos.forEach(([z, dx, dy], p) => {
    const q = query(I, z, dx, dy, false);
    if (simd) { const d = simd(q, 8192), k = 1 / 8192; for (let i = 0; i < n; i++) { const s = d[i] * cinv[i] * k; if (s > best[i]) { best[i] = s; arg[i] = p; } } return; }
    for (let i = 0, o = 0; i < n; i++, o += NL) { let s = 0; for (let k = 0; k < NL; k += 4) s += q[k] * c[o + k] + q[k + 1] * c[o + k + 1] + q[k + 2] * c[o + k + 2] + q[k + 3] * c[o + k + 3]; s *= cinv[i]; if (s > best[i]) { best[i] = s; arg[i] = p; } }
  });
  const cut = Math.max(.12, Float32Array.from(best).sort()[n - Math.min(n, deep)]), cache = new Map(), out = [];   // zona lisa: todas empatan a 0, no hay nada que afinar
  for (let i = 0; i < n; i++) if (best[i] >= cut) out.push(fit(I, i, pos[arg[i]], cache));
  return out.sort((a, b) => b.sim - a.sim).slice(0, max);
}
/** Cartas con la misma ilustración (reediciones y versión japonesa). */
export function twins(i, min = .72) {
  const { n, F, inv } = bank, out = [], o = i * DIM;
  if (simd) { const d = simd(F.subarray(o, o + DIM), 1, true); for (let j = 0; j < n; j++) { const s = d[j] * inv[i] * inv[j]; if (s >= min || j === i) out.push({ i: j, same: s }); } return out.sort((a, b) => b.same - a.same); }
  for (let j = 0, p = 0; j < n; j++, p += DIM) { let s = 0; for (let a = 0; a < DIM; a++) s += F[o + a] * F[p + a]; s *= inv[i] * inv[j]; if (s >= min || j === i) out.push({ i: j, same: s }); }
  return out.sort((a, b) => b.same - a.same);
}
/** La misma ilustración en el otro mundo (japonesa ↔ occidental), mirando solo el dibujo: hay japonesas cuya imagen de catálogo es la versión con fondo de Poké Ball, y entera parece otra carta. */
export function across(i, min = .8) {
  const { n, F, ids } = bank, ja = ids[i][0] === 'ja', K = []; for (let y = 1; y < 6; y++) for (let x = 1; x < GW - 1; x++) K.push(i * DIM + (y * GW + x) * 3);
  const L = K.length, a = new Float32Array(L * 3), norm = (o, v) => { let s = 0; for (let c = 0; c < 3; c++) { let m = 0; for (let k = 0; k < L; k++) m += v[k * 3 + c] = F[K[k] + o + c]; m /= L; for (let k = 0; k < L; k++) s += (v[k * 3 + c] -= m) ** 2; } return Math.sqrt(s) || 1; }, A = norm(0, a), b = new Float32Array(L * 3), out = [];
  for (let j = 0; j < n; j++) { if (ids[j][0] === 'dorso' || (ids[j][0] === 'ja') === ja) continue; const B = norm((j - i) * DIM, b); let s = 0; for (let k = 0; k < b.length; k++) s += a[k] * b[k]; if (s / A / B > min) out.push({ i: j, same: s / A / B }); }
  return out.sort((x, y) => y.same - x.same);
}
/** Descarga el índice en trozos, con reintentos si alguno se atasca. */
export async function loadBank(base, onProgress = () => {}, more = []) {
  const get = async (u, kind) => { for (let t = 0; ; t++) { const c = new AbortController(), x = setTimeout(() => c.abort(), 9000 + t * 9000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Error('HTTP ' + r.status); return await r[kind](); } catch (e) { if (t >= 4) throw e; } finally { clearTimeout(x); } } };
  const m = await get(base + '.json', 'json'), ids = [], parts = Array(m.parts); for (const [l, s, ns] of m.sets) for (const n of ns) ids.push([l, s, n]); let next = 0, done = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < m.parts) { const k = next++; parts[k] = new Uint8Array(await get(`${base}-${k}.bin`, 'arrayBuffer')); onProgress(++done / m.parts); } }));
  const base0 = ids.length; let extra = new Uint8Array(0);           // cartas nuevas: van aparte y, si fallan, el visor sigue con las de siempre
  try { const x = await (await fetch(base.replace(/[^/]*$/, 'nuevas.json'), { signal: AbortSignal.timeout(8000) })).json(), b = Uint8Array.from(atob(x.bin), c => c.charCodeAt(0)), l = x.ids.flatMap(([a, s, ns]) => ns.map(n => [a, s, n])); if (l.length * BYTES === b.length) { ids.push(...l); extra = b; } } catch { /* sin novedades */ }
  const plus = [];                                              // otros juegos (Vitrina): mismo formato; si uno falla, los demás siguen
  for (const u of more) try { const x = await get(u + '.json', 'json'), l = x.sets.flatMap(([a, s, ns]) => ns.map(n => [a, s, n])), b = await Promise.all(Array.from({ length: x.parts }, (_, k) => get(`${u}-${k}.bin${x.v ? '?v=' + x.v : ''}`, 'arrayBuffer'))); if (b.reduce((t, y) => t + y.byteLength, 0) !== l.length * BYTES) throw Error('índice incompleto'); ids.push(...l); plus.push(...b.map(y => new Uint8Array(y))); } catch (e) { console.warn(u, e); }
  const n = ids.length, all = new Uint8Array((n + 2) * BYTES); let o = 0; for (const p of parts) { if (o + p.length > base0 * BYTES) break; all.set(p, o); o += p.length; } if (o !== base0 * BYTES) throw Error('índice incompleto'); all.set(extra, o); o += extra.length; for (const p of plus) { all.set(p, o); o += p.length; }
  ids.push(['dorso', '', ''], ['dorso', 'ja', '']); for (const h of [BACK, BACKJ]) { all.set(Uint8Array.from(atob(h), c => c.charCodeAt(0)), o); o += BYTES; } setBank(ids, all); return n;
}
export const idOf = i => bank.ids[i], backId = ja => bank.n - (ja ? 1 : 2);

/** ¿Es esta carta? Dibujo coincidente, o parecido global muy alto y muy por delante de cualquier otra (brillos, dibujos oscuros). */
/* Medido en seis grabaciones reales: quitando del índice la carta buena, la mejor equivocada con parecido > .65 nunca saca más de .10 de ventaja. */
export const sure = (sim, gap, art) => sim > .62 && art > .8 || sim > .66 && gap > .2 && art > .6 || sim > .7 && gap > .28 && art > .45 || sim > .8 && gap > .2 && art > .3;

/** Parecido solo del interior del dibujo (sin marco ni plantilla). 0 si esa zona es lisa. */
export function artSim(I, { i, z, dx, dy }) {
  const v = vec(I, z, dx, dy, GW, GH, true), { f } = bank, o = i * DIM; let ab = 0, aa = 0, bb = 0;
  for (let ch = 0; ch < 3; ch++) {
    let ma = 0, mb = 0, n = 0; for (let y = 1; y < 5; y++) for (let x = 1; x < GW - 1; x++) { const k = (y * GW + x) * 3 + ch; ma += v[k]; mb += f[o + k]; n++; } ma /= n; mb /= n;
    for (let y = 1; y < 5; y++) for (let x = 1; x < GW - 1; x++) { const k = (y * GW + x) * 3 + ch, a = v[k] - ma, b = f[o + k] - mb; ab += a * b; aa += a * a; bb += b * b; }
  }
  // un dibujo cambia en muchas celdas; un recuadro liso, solo en sus bordes
  let rich = 0; for (let y = 1; y < 5; y++) for (let x = 1; x < GW - 1; x++) { const k = (y * GW + x) * 3; let d = 0; for (let ch = 0; ch < 3; ch++) d = Math.max(d, Math.abs(v[k + ch] - v[k + ch + 3]) , Math.abs(v[k + ch] - v[k + ch - 3])); if (d > 4) rich++; }
  return aa / 96 < 9 || rich < 10 ? 0 : ab / (Math.sqrt(aa * bb) || 1);
}
