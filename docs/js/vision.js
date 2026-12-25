// Visión en el dispositivo: localiza "NNN/NNN" en la esquina inferior y limpia los trazos para el OCR.
// Todo trabaja sobre un canvas con la carta ya recortada al marco guía (proporción 63×88).
export const CARD_RATIO = 88 / 63;

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
const ctx2d = c => c.getContext('2d', { willReadFrequently: true });

/** Recorta una zona (fracciones 0-1 de la carta) y la devuelve en gris a `pxPerCard` px por ancho de carta. */
export function grayRegion(card, [l, t, r, b], pxPerCard) {
  const k = pxPerCard / card.width, sw = card.width * (r - l), sh = card.height * (b - t);
  const c = canvas(sw * k, sh * k), x = ctx2d(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(card, card.width * l, card.height * t, sw, sh, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return { g, w: c.width, h: c.height };
}

/** Pasa una zona gris a canvas con el contraste estirado, para leer texto corrido. */
export function grayCanvas({ g, w, h }) {
  const c = canvas(w, h), x = ctx2d(c), d = x.createImageData(w, h), n = new Uint32Array(256); for (const v of g) n[v]++;
  const pct = p => { let a = 0; for (let i = 0; i < 256; i++) { a += n[i]; if (a >= g.length * p) return i; } return 255; }, lo = pct(.01), k = 255 / Math.max(30, pct(.99) - lo);
  for (let i = 0; i < g.length; i++) { const v = (g[i] - lo) * k; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
}

/** Iguala el contraste zona a zona (resta la media de alrededor y divide por su variación): sin esto, una pegatina blanca o un reflejo dejan el resto del texto ilegible. */
export function level({ g, w, h }, r) {
  const W = w + 1, A = new Float64Array(W * (h + 1)), B = new Float64Array(W * (h + 1)), o = new Uint8Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0, a = 0, b = 0, i = y * w; x < w; x++, i++) { const v = g[i], k = (y + 1) * W + x + 1; A[k] = A[k - W] + (a += v); B[k] = B[k - W] + (b += v * v); }
  for (let y = 0; y < h; y++) { const p = Math.max(0, y - r) * W, q = Math.min(h, y + r) * W; for (let x = 0, i = y * w; x < w; x++, i++) { const c = Math.max(0, x - r), d = Math.min(w, x + r), n = (d - c) * (q - p) / W, m = (A[q + d] - A[p + d] - A[q + c] + A[p + c]) / n, s = Math.sqrt(Math.max(0, (B[q + d] - B[p + d] - B[q + c] + B[p + c]) / n - m * m)); o[i] = Math.max(0, Math.min(255, 200 + (g[i] - m) / Math.max(s, 9) * 62)); } }
  return { g: o, w, h };
}

/** Componentes conexos (8-vecinos) de los píxeles con mask=1. */
function components(mask, w, h) {
  const lab = new Int32Array(w * h), out = [], st = new Int32Array(w * h);
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || lab[s]) continue;
    const id = out.length + 1; let n = 0, top = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    st[top++] = s; lab[s] = id;
    while (top) {
      const p = st[--top], x = p % w, y = (p / w) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X; if (mask[q] && !lab[q]) { lab[q] = id; st[top++] = q; }
      }
    }
    out.push({ id, n, x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return { lab, comps: out };
}

/** Busca renglones de trazos con tamaño de dígito. dh = alto de dígito esperado en px. */
function findRows(img, dh) {
  const { g, w, h } = img, rows = [];
  const hist = new Uint32Array(256); for (const v of g) hist[v]++;
  const pct = p => { let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= g.length * p) return i; } return 255; };
  const lo = pct(.02), hi = pct(.98), span = Math.max(30, hi - lo);
  for (const dark of [true, false]) for (const f of [.25, .38, .5, .62, .74]) {
    const T = lo + span * f, mask = new Uint8Array(w * h);
    for (let i = 0; i < g.length; i++) mask[i] = dark ? g[i] < T : g[i] > T;
    const { lab, comps } = components(mask, w, h);
    const ok = comps.filter(c => c.h > dh * .6 && c.h < dh * 1.6 && c.w < dh * 1.25 && c.n > dh * dh * .07
      && c.x0 > 0 && c.y0 > 0 && c.x1 < w - 1 && c.y1 < h - 1).sort((a, b) => a.x0 - b.x0);
    const used = new Set();
    for (const s of ok) {
      if (used.has(s.id)) continue;
      const row = [s];
      for (const c of ok) {
        if (c.x0 <= s.x0 || used.has(c.id) || c === s) continue;
        const p = row[row.length - 1];
        if (c.x0 - p.x1 > dh * .75) break;
        if (Math.abs((c.y0 + c.y1) - (p.y0 + p.y1)) / 2 < dh * .3 && c.h / p.h > .6 && c.h / p.h < 1.65 && c.x1 > p.x1) row.push(c);
      }
      if (row.length < 5 || row.length > 14) continue;
      row.forEach(c => used.add(c.id));
      const hs = row.map(c => c.h).sort((a, b) => a - b), med = hs[hs.length >> 1];
      const dev = row.reduce((a, c) => a + Math.abs(c.h - med), 0) / row.length / med;
      rows.push({ row, lab, w, dark, T, h: med, score: Math.min(row.length, 8) - dev * 12 - Math.abs(med - dh) / dh * 3 });
    }
  }
  return rows.sort((a, b) => b.score - a.score);
}

/** Dibuja solo los trazos elegidos, en negro sobre blanco, a 44 px de alto. */
function renderRow(img, r) {
  const pad = 14, x0 = Math.min(...r.row.map(c => c.x0)), x1 = Math.max(...r.row.map(c => c.x1));
  const y0 = Math.min(...r.row.map(c => c.y0)), y1 = Math.max(...r.row.map(c => c.y1));
  const W = x1 - x0 + 1, H = y1 - y0 + 1, ids = new Set(r.row.map(c => c.id)), c = canvas(W + 4, H + 4), x = ctx2d(c), d = x.createImageData(c.width, c.height);
  d.data.fill(255);
  const inside = (X, Y) => X >= 0 && Y >= 0 && X < img.w && Y < img.h && ids.has(r.lab[Y * img.w + X]);
  for (let y = -2; y < H + 2; y++) for (let X = -2; X < W + 2; X++) {
    const gx = x0 + X, gy = y0 + y;
    let near = inside(gx, gy), v = 255;
    if (near) v = 0;
    else if (inside(gx + 1, gy) || inside(gx - 1, gy) || inside(gx, gy + 1) || inside(gx, gy - 1)) v = 130; // borde suave
    const i = ((y + 2) * c.width + X + 2) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
  }
  x.putImageData(d, 0, 0);
  const k = 44 / r.h, o = canvas(c.width * k + pad * 2, c.height * k + pad * 2), z = ctx2d(o);
  z.fillStyle = '#fff'; z.fillRect(0, 0, o.width, o.height); z.imageSmoothingQuality = 'high';
  z.drawImage(c, pad, pad, c.width * k, c.height * k);
  return { c: o, box: { x0, y0, x1, y1 } };
}

const PX = 1500;                                   // px por ancho de carta al analizar
const ZONES = { izq: [.02, .9, .52, .985], der: [.55, .9, .985, .985] };

/** Devuelve hasta `max` imágenes limpias candidatas a contener el número. */
export function numberLines(card, side = 'izq', max = 3) {
  const img = grayRegion(card, ZONES[side], PX), out = [];
  for (const dh of [PX * .0235]) for (const r of findRows(img, dh)) {
    const { c, box } = renderRow(img, r);
    if (out.some(o => Math.abs(o.box.x0 - box.x0) < 4 && Math.abs(o.box.x1 - box.x1) < 4 && o.n === r.row.length)) continue;
    out.push({ c, box, n: r.row.length, h: r.h, dark: r.dark, img, side });
    if (out.length >= max) break;
  }
  return out;
}

/** Recorte del recuadro del código de set, a la izquierda del número. */
export function codeBox(line) {
  const { img, box, h } = line, x1 = Math.max(4, box.x0 - Math.round(h * .15)), x0 = Math.max(0, x1 - Math.round(h * 4.2));
  const y0 = Math.max(0, box.y0 - Math.round(h * .55)), y1 = Math.min(img.h, box.y1 + Math.round(h * .35));
  const w = x1 - x0, H = y1 - y0; if (w < h || H < h) return null;
  const s = canvas(w, H), x = ctx2d(s), d = x.createImageData(w, H);
  let mn = 255, mx = 0;
  for (let y = 0; y < H; y++) for (let X = 0; X < w; X++) { const v = img.g[(y0 + y) * img.w + x0 + X]; if (v < mn) mn = v; if (v > mx) mx = v; }
  for (let y = 0; y < H; y++) for (let X = 0; X < w; X++) {
    const v = 255 - (img.g[(y0 + y) * img.w + x0 + X] - mn) * 255 / (mx - mn || 1), i = (y * w + X) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  const k = 60 / h, o = canvas(w * k, H * k), z = ctx2d(o); z.imageSmoothingQuality = 'high'; z.drawImage(s, 0, 0, o.width, o.height);
  return o;
}

/** Huella de color de la ilustración para comparar con la imagen oficial. */
export function fingerprint(src, w, h, dx = 0, dy = 0, zoom = 1) {
  const W = 20, H = 24, c = canvas(W, H), x = ctx2d(c); x.imageSmoothingQuality = 'high';
  const sw = w * .84 * zoom, sh = h * .78 * zoom, sx = w * (.5 + dx) - sw / 2, sy = h * (.47 + dy) - sh / 2;
  // dos pasos: reducir de golpe produce aliasing
  const m = canvas(W * 6, H * 6), y = ctx2d(m); y.imageSmoothingQuality = 'high'; y.drawImage(src, sx, sy, sw, sh, 0, 0, m.width, m.height);
  x.drawImage(m, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, v = new Float32Array(W * H * 3);
  for (let ch = 0; ch < 3; ch++) {
    let s = 0, q = 0; for (let i = 0; i < W * H; i++) s += d[i * 4 + ch]; s /= W * H;
    for (let i = 0; i < W * H; i++) { const a = d[i * 4 + ch] - s; v[i * 3 + ch] = a; q += a * a; }
    q = Math.sqrt(q) || 1; for (let i = 0; i < W * H; i++) v[i * 3 + ch] /= q * Math.sqrt(3);
  }
  return v;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** Parecido (0-1) entre la carta de la cámara y una imagen oficial, tolerando mal encuadre. */
export function similarity(card, img) {
  const ref = fingerprint(img, img.naturalWidth || img.width, img.naturalHeight || img.height); let best = -1;
  for (const z of [.92, 1, 1.08]) for (const dx of [-.04, 0, .04]) for (const dy of [-.03, 0, .03])
    best = Math.max(best, dot(ref, fingerprint(card, card.width, card.height, dx, dy, z)));
  return best;
}
