// Lee la carta fotograma a fotograma y vota hasta estar seguro.
import { numberLines, codeBox, similarity, grayRegion, grayCanvas, level } from './vision.js';
import { parseNumber, candidates } from './match.js';

let worker;
const SIMD = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };
/** Archivos del lector que usa este móvil. */
export const ocrFiles = () => ['tesseract.min.js', 'worker.min.js', `tesseract-core${SIMD() ? '-simd' : ''}-lstm.wasm.js`, 'eng.traineddata.gz'].map(f => new URL('vendor/' + f, document.baseURI).href);
export async function initOCR(onProgress) {
  const base = new URL('vendor', document.baseURI).href;
  worker = await Tesseract.createWorker('eng', 1, { workerPath: base + '/worker.min.js', corePath: ocrFiles()[2], langPath: base, gzip: true, workerBlobURL: false, logger: m => onProgress?.(m) });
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

const W = s => new Set(s.split(' '));
const EN = W('your opponent opponents the this that damage weakness resistance retreat basic stage ability search choose number for if when card cards turn energy attack attacks discard evolves from flip coin heads tails and with each during next may put into hand deck illus prize knocked takes active more all has any'),
  ES = W('rival este esta estos dano debilidad resistencia retirada basico fase habilidad busca elige despues barajalo barajalas barajala coloca numero cuando carta cartas turno energia energias ataque ataques descarta evoluciona lanza moneda cara cruz los las del para una por que con cada durante proximo puedes pon tus mano baraja ilus premio fuera combate activo todos mas hace anade tiene coste'),
  EN2 = W('of to is in it on as'), ES2 = W('de la el tu en su se si');
/** Zonas con texto de reglas: pie (debilidad/retirada), cuerpo (ataques) y cabecera (Básico/Basic). */
export const TEXT_ZONES = [[.04, .6, .96, .93], [.04, .45, .96, .66], [.03, .015, .97, .1]];
/** Puntos de inglés y español en el texto de una zona. El japonés no puntúa en ninguno. */
export async function textLang(card, zone) {
  const t = await ocr(grayCanvas(level(grayRegion(card, zone, 1000), zone[3] < .2 ? 14 : 24)), '6');
  let en = 0, es = 0; const junk = t.replace(/[^\p{L}]/gu, '').length;
  for (const w of t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/)) { if (EN.has(w)) en++; else if (ES.has(w)) es++; else if (EN2.has(w)) en += .4; else if (ES2.has(w)) es += .4; }
  return { en, es, txt: t, junk };
}

const imgs = new Map();
const loadImg = u => { if (!imgs.has(u)) { if (imgs.size > 60) imgs.clear(); imgs.set(u, new Promise(ok => { const i = new Image; i.crossOrigin = 'anonymous'; const t = setTimeout(() => ok(null), 5000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = u; })); } return imgs.get(u); };

/** Decide entre las cartas que comparten número. Devuelve {card} o {choose:[...]}. */
export async function decide(num, den, codes, card) {
  let list = candidates(num, den, codes); if (!list.length) return null;
  const arts = new Map();                                      // EN y ES comparten ilustración
  const url = c => c.img || c.ref;
  await Promise.all([...new Set(list.map(url).filter(Boolean))].map(async u => { const i = await loadImg(u + '/low.webp'); arts.set(u, i ? similarity(card, i) : null); }));
  for (const c of list) { c.art = arts.get(url(c)) ?? null; c.total = c.score + (c.art == null ? 0 : c.art > .55 ? c.art * 1.6 : c.art < .3 ? -1 : 0); }
  list.sort((a, b) => b.total - a.total);
  // ¿Japonesa u occidental? Solo se lee el texto si el código no lo ha dejado claro.
  const ja = list.find(c => c.lang === 'ja'), we = list.find(c => c.lang !== 'ja'); let text = null;
  if (ja && we && Math.max(ja.codeS, we.codeS) < .8 && Math.abs(ja.total - we.total) < 1.2) {
    text = await textLang(card, TEXT_ZONES[0]);
    if (text.en + text.es >= 2) list = list.filter(c => c.lang !== 'ja');
    else if (text.en + text.es < 1 && list.filter(c => c.lang === 'ja').length === 1 && we.codeS < .5 && !(we.art > .7 && !(ja.art > .7))) return { card: ja, text };
  }
  const [a] = list, b = list.find(c => c.set !== a.set);       // rival = otro set; EN/ES lo resuelve la pista o el selector
  const sure = !b ? (a.art == null || a.art > .3 || a.codeS >= .6) : a.total - b.total > .35 && (a.codeS >= .6 || a.art > .55);
  return sure ? { card: a, text, list } : { choose: list.filter((c, i) => c.total > a.total - 1.2 && (c.lang === 'ja' || list.findIndex(x => x.lang !== 'ja' && x.set === c.set) === i)).slice(0, 6), list };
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
