// Lee la carta fotograma a fotograma y vota hasta estar seguro.
import { numberLines, codeBox, similarity } from './vision.js';
import { parseNumber, candidates } from './match.js';

let worker;
export async function initOCR(onProgress) {
  const base = new URL('vendor', document.baseURI).href;
  worker = await Tesseract.createWorker('eng', 1, { workerPath: base + '/worker.min.js', corePath: base, langPath: base, gzip: true, workerBlobURL: false, logger: m => onProgress?.(m) });
}
export const ocrReady = () => !!worker;
export async function ocr(c, psm, whitelist = '') {
  await worker.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: whitelist });
  return (await worker.recognize(c)).data.text.trim();
}

/** Un fotograma → {num, den, w, code} o null. `card` es un canvas recortado al marco. */
export async function readFrame(card) {
  for (const side of ['izq', 'der']) for (const line of numberLines(card, side)) {
    const hit = parseNumber(await ocr(line.c, '7', '0123456789/'))[0]; if (!hit) continue;
    let code = ''; const cb = side === 'izq' && codeBox(line); if (cb) code = await ocr(cb, '7');
    return { ...hit, code };
  }
  return null;
}

const imgs = new Map();
const loadImg = u => { if (!imgs.has(u)) { if (imgs.size > 60) imgs.clear(); imgs.set(u, new Promise(ok => { const i = new Image; i.crossOrigin = 'anonymous'; const t = setTimeout(() => ok(null), 5000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = u; })); } return imgs.get(u); };

/** Decide entre las cartas que comparten número. Devuelve {card} o {choose:[...]}. */
export async function decide(num, den, codes, pref, card) {
  const list = candidates(num, den, codes, pref); if (!list.length) return null;
  const arts = new Map();                                      // EN y ES comparten ilustración
  const url = c => c.img || c.ref;
  await Promise.all([...new Set(list.map(url).filter(Boolean))].map(async u => { const i = await loadImg(u + '/low.webp'); arts.set(u, i ? similarity(card, i) : null); }));
  for (const c of list) { c.art = arts.get(url(c)) ?? null; c.total = c.score + (c.art == null ? 0 : c.art > .55 ? c.art * 1.6 : c.art < .3 ? -1 : 0); }
  list.sort((a, b) => b.total - a.total);
  const [a] = list, b = list.find(c => c.set !== a.set);       // rival = otro set; EN/ES lo resuelve la pista o el selector
  const sure = !b ? (a.art == null || a.art > .3 || a.codeS >= .6) : a.total - b.total > .35 && (a.codeS >= .6 || a.art > .55);
  return sure ? { card: a, list } : { choose: list.filter(c => c.total > a.total - 1.2).slice(0, 6), list };
}

/** Acumula lecturas recientes. */
export class Votes {
  constructor(ttl = 4000) { this.ttl = ttl; this.v = []; }
  clear() { this.v = []; }
  add(r, now = performance.now()) {
    this.v = this.v.filter(x => now - x.t < this.ttl); this.v.push({ ...r, t: now });
    const same = this.v.filter(x => x.num === r.num && x.den === r.den), w = same.reduce((a, x) => a + x.w, 0), rival = Math.max(0, ...this.v.filter(x => x.num !== r.num || x.den !== r.den).map(x => x.w));
    return { ready: same.length >= 2 && w >= 1.2 && w > rival * 1.5, n: same.length, codes: same.map(x => x.code).filter(Boolean) };
  }
}
