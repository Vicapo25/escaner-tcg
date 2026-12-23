import { canvas, CARD_RATIO } from './vision.js';
import { warp, homography, at } from './see.js';
import { Wear, cellAt, creaseLine, NAMES } from './wear.js';
import { plan, Center } from './center.js';
import { loadIndex, refreshSets, fetchPrice, fetchPsa, testPsa, usdRate, getIndex, cardRef, numLabel, LANGS, LANG_LABEL, normNum, jaTwins, byId, langWords } from './data.js';
import { initOCR, ocrFiles, ocrReady, ocr, readFrame, decide, textLang, TEXT_ZONES, Votes } from './reader.js';
import { search, codeScore, wordHits } from './match.js';
import { colAll, colPut, colDel, colPutAll } from './db.js';
import { analizadores } from './extras.js';

const $ = id => document.getElementById(id), LS = localStorage;
const num2 = n => n.toLocaleString('es-ES', n >= 1000 ? { maximumFractionDigits: 0, useGrouping: 'always' } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }), eur = n => n == null ? '—' : num2(n) + ' €';
const st = { west: 'en', lg: null, pct: Math.min(100, Math.max(1, +LS.pct || 80)), card: null, vars: [], vi: 0, ask: '', shot: '', busy: false, track: null, res: null, skip: null, pinned: false };
const video = $('video'), votes = new Votes();
let track, lastPsa = ''; const VERSION = 17;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const say = t => { if ($('status').textContent !== t) $('status').textContent = t; };
let tt; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); };
const sheetOpen = () => !!document.querySelector('.sheet:not([hidden])');

/* ---------- cámara ---------- */
const cam = { zoom: 1, torch: false, max: 1, focus: [] };
/** Enfoque, zoom y linterna van siempre juntos: cada llamada sustituye a la anterior. */
const tune = (extra = []) => track?.applyConstraints({ advanced: [...(extra.length ? extra : cam.focus.includes('continuous') ? [{ focusMode: 'continuous' }] : []), ...(cam.max > 1 ? [{ zoom: cam.zoom }] : []), ...(cam.torch ? [{ torch: true }] : [])] });
const open = id => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 2560 }, height: { ideal: 1440 } } });
let starting = false;
async function startCamera() {
  if (starting) return; $('start').hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) return say('Este navegador no da acceso a la cámara. Usa «Buscar a mano».');
  starting = true;
  try {
    stopCamera(); let s; try { s = await open(LS.cam); } catch (e) { if (!LS.cam || e.name === 'NotAllowedError') throw e; delete LS.cam; s = await open(); }
    const back = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput' && !/front|frontal|user/i.test(d.label));
    if (!LS.cam && back.length > 1) {                           // en Android a veces toca el gran angular, que no enfoca de cerca: la principal es la 0
      const t = s.getVideoTracks()[0], n = d => +(d.label.match(/camera2? (\d+)/i)?.[1] ?? 99), main = back.slice().sort((x, y) => n(x) - n(y))[0];
      if (n(main) < 99 && t.label !== main.label) { s.getTracks().forEach(x => x.stop()); try { s = await open(main.deviceId); } catch { s = await open(); } }
    }
    $('camRow').hidden = back.length < 2; $('sCam').replaceChildren(...back.map((d, i) => el('option', { value: d.deviceId, textContent: d.label || 'Cámara ' + (i + 1) })));
    video.srcObject = s; track = s.getVideoTracks()[0]; track.onended = () => { $('start').hidden = document.hidden; }; await video.play(); $('sCam').value = track.getSettings?.().deviceId || '';
    const c = track.getCapabilities?.() || {}; cam.focus = c.focusMode || []; cam.max = c.zoom?.max || 1; cam.torch = false; cam.zoom = cam.max >= 2 && LS.zoom === '2' ? 2 : 1;
    $('bTorch').hidden = !c.torch; $('bTorch').classList.remove('on'); $('bZoom').hidden = cam.max < 2; $('bZoom').textContent = cam.zoom + '×'; await tune()?.catch(() => {});
  } catch (e) {
    $('start').hidden = false; say(e.name === 'NotAllowedError' ? 'Da permiso a la cámara para escanear.' : 'No se pudo abrir la cámara.');
  }
  starting = false;
}
const stopCamera = () => { video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
document.addEventListener('visibilitychange', () => document.hidden ? stopCamera() : startCamera());
$('sCam').onchange = () => { LS.cam = $('sCam').value; startCamera(); };
video.onclick = e => {                                         // tocar para enfocar
  if (cam.focus.includes('single-shot')) { tune([{ pointsOfInterest: [{ x: e.clientX / innerWidth, y: e.clientY / innerHeight }] }, { focusMode: 'single-shot' }])?.catch(() => {}); clearTimeout(cam.t); cam.t = setTimeout(() => tune()?.catch(() => {}), 2500); }
};

/* ---------- visor en vivo ---------- */
const HINT = 'Apunta a una o varias cartas';
const small = canvas(432, 880), sx = small.getContext('2d', { willReadFrequently: true }), full = canvas(2, 2), fx = full.getContext('2d');
const live = { ready: false, busy: false, seq: 0, tracks: new Map(), unknown: [], sent: 0, prim: null, since: 0, gone: new Map(), memo: new Map(), grid: 0 };
let eye;
const startEye = () => new Promise((ok, ko) => { eye = new Worker('js/eye.js', { type: 'module' }); eye.onerror = ko; eye.onmessage = ({ data: m }) => { if (m.progress) { if (!st.card) say(`Descargando índice… ${Math.round(m.progress * 100)} %`); } else if (m.ready) { live.ready = true; ok(); } else if (m.failed) ko(Error('índice')); else seen(m); }; eye.postMessage({ bank: new URL('data/art', document.baseURI).href }); });
/** Zona del vídeo que se ve en pantalla. */
const view = () => { const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(innerWidth / vw, innerHeight / vh), w = innerWidth / k, h = innerHeight / k; return [(vw - w) / 2, (vh - h) / 2, w, h]; };
/* Entre respuesta y respuesta del reconocedor la imagen sigue moviéndose: aquí se mide cuánto, fotograma a fotograma, y el marco se mueve con ella. */
const flow = { c: canvas(64, 132), x: 0, y: 0, t: -1, prev: null, bx: 0, by: 0, age: 0 }, wx = flow.c.getContext('2d', { willReadFrequently: true });
function follow() {
  if (video.currentTime === flow.t || video.readyState < 2) return; flow.t = video.currentTime; const Q = [...live.tracks.values()].flatMap(t => t.draw); if (!Q.length) { flow.prev = null; return; }
  const [x, y, w, h] = view(), W = 64, H = Math.min(150, Math.round(W * h / w)); if (flow.c.height !== H) { flow.c.height = H; flow.prev = null; }
  wx.imageSmoothingQuality = 'medium'; wx.drawImage(video, x, y, w, h, 0, 0, W, H); const d = wx.getImageData(0, 0, W, H).data, g = new Int16Array(W * H), p = flow.prev; for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] + 2 * d[i * 4 + 1] + d[i * 4 + 2]) >> 2; const key = () => { flow.prev = g; flow.bx = flow.x; flow.by = flow.y; flow.age = 0; }; if (p?.length !== g.length) return key();   // se compara con un fotograma de referencia, que se renueva al alejarse: así no se acumula error
  const N = 7, X = Q.map(q => q[0] * W), Y = Q.map(q => q[1] * H), x0 = Math.max(N, Math.min(...X) - 3 | 0), x1 = Math.min(W - N, Math.max(...X) + 3 | 0), y0 = Math.max(N, Math.min(...Y) - 3 | 0), y1 = Math.min(H - N, Math.max(...Y) + 3 | 0); if (x1 - x0 < 12 || y1 - y0 < 12) return key();
  const S = 2 * N + 1, E = new Float32Array(S * S); let b = -1; for (let v = -N; v <= N; v++) for (let u = -N; u <= N; u++) { let e = 0; for (let j = y0; j < y1; j += 2) for (let i = x0 + (j >> 1 & 1); i < x1; i += 2) e += Math.abs(g[j * W + i] - p[(j - v) * W + i - u]); const k = (v + N) * S + u + N; E[k] = e; if (b < 0 || e < E[b]) b = k; }
  const z = N * S + N; if (E[b] > E[z] * .97) b = z; const u = b % S, v = b / S | 0, sub = (a, m, c) => { const q = Math.max(a, c) - m; return q > 0 ? (a - c) / q / 2 : 0; };
  flow.x = flow.bx + (u - N + (u > 0 && u < S - 1 ? sub(E[b - 1], E[b], E[b + 1]) : 0)) / W; flow.y = flow.by + (v - N + (v > 0 && v < S - 1 ? sub(E[b - S], E[b], E[b + S]) : 0)) / H;
  if (Math.max(Math.abs(u - N), Math.abs(v - N)) > 2 || ++flow.age > 12) key();
}
const backs = () => [...live.tracks.values()].filter(t => t.back && t.n > 1 && !t.miss).sort((a, b) => wide(b) - wide(a));
/** Qué carta se está mirando de cerca para el desgaste: el dorso si lo hay; si no, el frontal de la ficha. */
const subject = () => { const b = backs()[0]; if (b) return b.wear.n < 40 && b; const t = live.tracks.get(st.track); return t && !t.back && t.n > 2 && !t.miss && (!t.flat && t.wear.n < 14 || t.cen && !t.cen.done) && t; };
const needText = () => ocrReady() && !comparing() && (st.res || st.lg || !live.tracks.size && live.unknown.length || live.psa > 0);
function send() {
  if (live.busy || !live.ready || document.hidden || sheetOpen() || !video.videoWidth || video.readyState < 2) return;
  const now = performance.now(); if (now - live.sent < ($('pad').hidden ? 50 : 350)) return;
  follow(); const was = live.at || [flow.x, flow.y], move = [flow.x - was[0], flow.y - was[1]]; live.at = [flow.x, flow.y];
  const [x, y, w, h] = view(), W = 432, H = Math.round(Math.min(1000, W * h / w)); if (small.width !== W || small.height !== H) { small.width = W; small.height = H; }
  sx.drawImage(video, x, y, w, h, 0, 0, W, H); live.text = !live.ocr && needText(); live.look = !live.wearing && subject(); live.print = !live.printing && toPrint(); live.full = live.text || !!live.look || !!live.print; if (live.full) { full.width = w; full.height = h; fx.drawImage(video, x, y, w, h, 0, 0, full.width, full.height); }
  const d = sx.getImageData(0, 0, W, H); live.busy = true; live.sent = now; eye.postMessage({ seq: ++live.seq, move, w: W, h: H, max: 3, buf: d.data.buffer }, [d.data.buffer]);
}
/** Posibles cartas de una ilustración: la occidental (EN/ES) y las japonesas, con reediciones. */
function options(ids) {
  const out = new Map(), top = ids[0][3], put = (c, s) => { if (!c) return; const k = (c.lang === 'ja' ? 'ja|' : 'w|') + c.set + '|' + normNum(c.num); if (!out.has(k)) out.set(k, { ...c, sim: s, pts: 0 }); };
  for (const [lang, set, num, sim, same] of ids) {
    if (sim ? sim < top - .14 : same < .85) continue; const s = sim || top - .1;
    if (lang === 'ja') put(byId('ja', set, num), s); else { put((st.west === 'es' && byId('es', set, num)) || byId('en', set, num), s); jaTwins(set, num).forEach(c => put(c, s - .01)); }
  }
  const say = o => o.sim + ((o.lang === 'ja') === !!st.jp ? .06 : 0); return [...out.values()].sort((a, b) => say(b) - say(a));   // mientras no se sepa, primero la occidental (o la japonesa, si la última lo era)
}
function seen(m) {
  live.busy = false; if (m.error) console.warn(m.error); live.unknown = m.unknown; const now = performance.now(), keep = new Set();
  for (const c of m.cards) {
    keep.add(c.id); let t = live.tracks.get(c.id), g = !t && live.gone.get(c.id);
    if (g) { t = g; live.gone.delete(c.id); Object.assign(t, { el: null, fix: null, draw: here(c.quad), was: [flow.x, flow.y] }); live.tracks.set(c.id, t); }   // se había perdido un momento: conserva todo lo visto
    if (!t && c.ids[0][0] === 'dorso') { t = { id: c.id, back: true, opts: [], card: null, wear: new Wear, draw: here(c.quad), was: [flow.x, flow.y] }; live.tracks.set(c.id, t); }
    if (!t) { const opts = options(c.ids); if (!opts.length) { keep.delete(c.id); continue; } t = { id: c.id, opts, card: opts.length === 1 ? opts[0] : null, wear: new Wear(true), draw: here(c.quad), was: [flow.x, flow.y] }; const m = live.memo.get(opts[0].key); if (m && now - m.at < 90000) t.card = m.card; live.tracks.set(c.id, t); }
    if (t.fix) c.quad = c.quad.map((p, i) => [p[0] + t.fix[i][0], p[1] + t.fix[i][1]]);
    Object.assign(t, { quad: c.quad, at: live.at, miss: c.miss, n: c.n, part: c.part }); if (t.n > 1) label(t);
  }
  for (const [id, t] of live.tracks) if (!keep.has(id)) { t.el?.remove(); live.tracks.delete(id); t.lost = now; live.gone.set(id, t); } for (const [id, t] of live.gone) if (now - t.lost > 6000) live.gone.delete(id);
  if (live.look) look(now, live.look); if (live.print) comparePrints(live.print); far(); $('count').textContent = live.tracks.size ? live.tracks.size + (live.tracks.size === 1 ? ' carta' : ' cartas') : ''; stars(); if (!sheetOpen()) { pick(now); const T = live.tracks.get(st.track); if (st.res && T && !T.miss && now - st.res.t > 12000) return ask(); if (st.lg && now - st.lg.t > 9000) settle(true); if (live.text && !live.ocr && !comparing()) { live.ocr = true; const t0 = performance.now(); readText().catch(e => console.warn(e)).finally(() => { live.ocr = false; live.took = Math.round(performance.now() - t0); }); } }
}
/** Dónde está ahora una carta vista en el último fotograma analizado. */
const here = (q, a = live.at) => q.map(p => [p[0] + flow.x - a[0], p[1] + flow.y - a[1]]);
const wide = t => { const q = t.quad, a = innerWidth, b = innerHeight; return (Math.hypot((q[1][0] - q[0][0]) * a, (q[1][1] - q[0][1]) * b) + Math.hypot((q[2][0] - q[3][0]) * a, (q[2][1] - q[3][1]) * b)) / 2; };
/** Qué carta va en la ficha de arriba: la que domina la imagen, o la que se ha tocado. */
function pick(now) {
  const l = [...live.tracks.values()].filter(t => !t.back && t.n > 1 && !t.miss).map(t => ({ t, w: wide(t) })).sort((a, b) => b.w - a.w); if (!l.length) { const b = backs()[0]; if (b?.far) say('Acerca la carta para ver el desgaste'); else if (!st.card) say(b ? '' : HINT); else if (b) say(''); return; }
  if (l.some(x => x.t.id === st.track)) st.front = now;
  if (!st.card) say(l.length > 1 ? 'Toca la que te interese' : HINT); else say('');
  if (st.ask || st.pinned || !$('pad').hidden) return;
  if (st.card && l.length > 2 && l[0].w < innerWidth * .42) { live.grid ||= now; if (now - live.grid > 1200 && !l.some(x => x.t.id === st.track && now - live.since < 4000)) { hide(true); return; } } else live.grid = 0;   // de vuelta a la vista de varias cartas, la ficha anterior sobra
  const mid = ({ t }) => { const q = t.quad, X = q.map(p => p[0]), Y = q.map(p => p[1]); return Math.min(...X) < .5 && Math.max(...X) > .5 && Math.min(...Y) < .46 && Math.max(...Y) > .46; };
  const a = l.find(x => x.w > innerWidth * .45 && mid(x)) || l[0]; if (l.some(x => x !== a && x.w > a.w * .72) && a.w < innerWidth * .45) { live.prim = null; return; }
  if (st.skip && st.skip.k === a.t.opts[0].key) { if (now - st.skip.t < 4000) { st.skip.t = now; return; } st.skip = null; }
  if (live.prim !== a.t.id) { live.prim = a.t.id; live.since = now; } if (st.track === a.t.id && st.card) return;
  if (st.card && a.t.opts.some(o => o.set === st.card.set && normNum(o.num) === normNum(st.card.num))) { st.track = a.t.id; a.t.card ??= st.card; if (st.res) st.res.id = a.t.id; return; }
  if (now - live.since > (st.card && live.tracks.has(st.track) ? 300 : 80)) focus(a.t);
}
/** Lleva una carta a la ficha. Si hay varias ediciones posibles, lee el texto para decidir. */
function focus(t) {
  st.track = t.id; st.shot = snap(t); navigator.vibrate?.(30); live.psa = 2; votes.clear(); show(t.card || t.opts[0]); const m = live.memo.get(t.opts[0].key);
  // recién vista: no hace falta volver a leerla
  if (m && t.card === m.card) { $('langs').dataset.auto = 'ok'; noteUI(); } else if (t.card) autoLang(t.card, t.text); else { st.res = { id: t.id, opts: t.opts.map(o => ({ ...o })), n: 0, text: { en: 0, es: 0 }, t: performance.now() }; $('langs').dataset.auto = 'leyendo'; paint(); }
  prepare(t);
}
const px = (q, c) => q.map(p => [p[0] * c.width, p[1] * c.height]);
function straight(c, ctx, quad, w) {
  const q = px(quad, c), X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.max(0, Math.floor(Math.min(...X)) - 2), y0 = Math.max(0, Math.floor(Math.min(...Y)) - 2), W = Math.min(c.width, Math.ceil(Math.max(...X)) + 2) - x0, H = Math.min(c.height, Math.ceil(Math.max(...Y)) + 2) - y0; if (W < 20 || H < 20) return null;
  const o = canvas(w, w * CARD_RATIO), d = ctx.getImageData(x0, y0, W, H), out = new ImageData(o.width, o.height); warp(d.data, W, H, q.map(p => [p[0] - x0, p[1] - y0]), o.width, o.height, out.data); o.getContext('2d', { willReadFrequently: true }).putImageData(out, 0, 0); return o;
}
const snap = t => straight(small, sx, t.quad, 180)?.toDataURL('image/jpeg', .72) || '';

/** Lee el texto de la carta en grande: número, set e idioma. Solo cuando hace falta. */
async function readText() {
  const t = live.tracks.get(st.track);
  if (!live.tracks.size && live.unknown.length && !st.card) return readUnknown();
  if (!t || t.miss) return;
  if (!st.res && !st.lg) {                                      // etiqueta de un slab PSA, encima de la carta: lo último, no corre prisa
    if (live.psa-- > 0) { const q = t.quad, up = [q[0][0] - q[3][0], q[0][1] - q[3][1]], r = [(q[1][0] - q[0][0]) * .1, (q[1][1] - q[0][1]) * .1], p = (c, k, u) => [c[0] + r[0] * k + up[0] * u, c[1] + r[1] * k + up[1] * u], s = straight(full, fx, [p(q[0], -1, .32), p(q[1], 1, .32), p(q[1], 1, 0), p(q[0], -1, 0)], 1000); if (s) await readPsa(s); }
    return;
  }
  const w = wide(t) * full.width / innerWidth, card = straight(full, fx, t.quad, Math.max(700, Math.min(1100, w * 1.2))); if (!card) return;
  if (st.res) {
    const R = st.res, first = R.opts.find(o => o.lang !== 'ja')?.name.split(/[ -]/)[0], add = r => { R.text.en += r.en; R.text.es += r.es; return r.en + r.es; };
    const done = () => {
      if (st.res !== R) return true; const l = R.opts.slice().sort((a, b) => b.pts - a.pts); if (l[0].pts - (l[1]?.pts ?? -9) < 1.5) return false;
      st.res = null; st.jp = l[0].lang === 'ja'; t.card = l[0]; t.text = R.text; if (l[0].key !== st.card.key) show(l[0], true); autoLang(l[0], R.text); if (l[0].lang === 'ja') remember(); label(t); paint(); return true;
    };
    const west = p => { for (const o of R.opts) o.pts += o.lang === 'ja' ? -p : 0; };
    R.n++;
    const head = await textLang(card, TEXT_ZONES[2]), h = add(head), named = first?.length > 3 && /^[a-z]+$/i.test(first) && codeScore(head.txt, first) >= .8; if (named) west(1.6); else if (h >= 1) west(.8);
    if (done()) return;                                         // el nombre en letra latina descarta la japonesa
    const r = await readFrame(card);
    for (const o of R.opts) { if (r && normNum(o.num) === r.num && o.official === r.den) o.pts += 1.6 * r.w; else if (r && r.w > .7) o.pts -= .8; if (r?.code && codeScore(r.code, o.code) >= .75) o.pts += 1.2; }
    if (done()) return;
    const body = await textLang(card, TEXT_ZONES[0]), n = add(body); if (n >= 2) west(1.6); else if (!named && h < 1 && n < .9 && w > 330 && head.junk + body.junk > 45) for (const o of R.opts) if (o.lang === 'ja') o.pts += .8;
    if (done()) return; if (R.n >= 6 || performance.now() - R.t > 12000) { R.opts.sort((a, b) => b.pts - a.pts); ask(); }
    return;
  }
  const g = st.lg, r = await textLang(card, TEXT_ZONES[[1, 0, 2][g.n % 3]]); if (st.lg !== g) return; g.en += r.en; g.es += r.es; g.n++; if (g.words) { g.en += 1.3 * wordHits(r.txt, g.words.en); g.es += 1.3 * wordHits(r.txt, g.words.es); } if (!settle() && (g.n >= 5 || performance.now() - g.t > 9000)) settle(true);
}
/* Idioma y edición sin leer: la carta se compara con las imágenes de catálogo donde esas imágenes son distintas. Es mucho más rápido que leer el texto, que queda para cuando falta alguna imagen. */
let printer;
const own = c => c?.img && c.src === c.lang ? c.img + '/high.webp' : '';
function prepare(t) {
  st.pr = null; if (!st.res && !st.lg) return; const P = [];
  for (const o of (st.res ? st.res.opts : [st.card]).slice(0, 5)) for (const l of o.lang === 'ja' ? ['ja'] : ['en', 'es']) { const c = byId(l, o.set, o.num), url = own(c); if (url) P.push({ c, k: o.lang === 'ja' ? 'ja' : o.set + '|' + normNum(o.num), l, url }); }
  if (P.length < 2) return; st.pr = { P, n: 0, w: 0, base: 0, sum: new Map(), t: performance.now(), t0: performance.now(), key: P.map(p => p.url).join() };
  if (!printer) { printer = new Worker('js/print-worker.js', { type: 'module' }); printer.onerror = () => { live.printing = false; st.pr = null; }; printer.onmessage = ({ data: m }) => { live.printing = false; const R = st.pr; if (!R || m.key !== R.key) return; if (m.lost) { st.pr = null; return; } if (m.r) { R.n++; R.w = m.r.w; R.base += m.r.base; for (const [i, j, n, a, b, t] of m.r.pairs) { const x = R.sum.get(i + ',' + j) || [n, 0, 0, 0]; x[1] += a; x[2] += b; x[3] += t; R.sum.set(i + ',' + j, x); } judge(R); } }; }
  printer.postMessage({ urls: P.map(p => p.url) });
}
/** Mientras la comparación tenga posibilidades, el lector de texto espera: los dos a la vez se estorban. */
const comparing = () => !!st.pr && (st.res || st.lg) && performance.now() - st.pr.t < 3500;
const toPrint = () => { const t = st.pr && (st.res || st.lg) && live.tracks.get(st.track); return t && !t.back && !t.miss && t.n > 1 && t.part > .6 && t; };
function comparePrints(t) {
  if (!st.pr || t.miss || live.tracks.get(st.track) !== t) return; const w = wide(t) * full.width / innerWidth; if (w < 210) { st.pr.t = performance.now(); return; }
  const q = px(t.quad, full), X = q.map(p => p[0]), Y = q.map(p => p[1]), m = w * .04, x0 = Math.max(0, Math.floor(Math.min(...X) - m)), y0 = Math.max(0, Math.floor(Math.min(...Y) - m)), W = Math.min(full.width, Math.ceil(Math.max(...X) + m)) - x0, H = Math.min(full.height, Math.ceil(Math.max(...Y) + m)) - y0; if (W < 100 || H < 100) return;
  const d = fx.getImageData(x0, y0, W, H); live.printing = true; printer.postMessage({ id: t.id, key: st.pr.key, urls: st.pr.P.map(p => p.url), w: W, h: H, quad: q.map(p => [p[0] - x0, p[1] - y0]), buf: d.data.buffer }, [d.data.buffer]);
}
/** Con lo acumulado, ¿se puede decidir ya? Primero occidental o japonesa, luego la edición y al final inglés o español. */
function judge(R) {
  const t = live.tracks.get(st.track); if (!t || !st.res && !st.lg) return; const { P, n } = R, base = R.base / n;
  const vs = (i, j) => { const f = i > j, x = R.sum.get(f ? j + ',' + i : i + ',' + j); return x && { n: x[0], a: x[f ? 2 : 1] / n, b: x[f ? 1 : 2] / n, t: (f ? -1 : 1) * x[3] / n }; };
  const find = (k, l) => P.findIndex(p => p.k === k && p.l === l), tongue = k => { const a = find(k, 'en'), b = find(k, 'es'); return a < 0 || b < 0 ? null : vs(a, b); }, S = st.res;
  if (S) {
    if (S.opts.some(o => o.lang === 'ja') && S.opts.some(o => o.lang !== 'ja')) {   // una japonesa no se parece ni a la inglesa ni a la española donde esas dos son distintas
      let w = 0; for (const k of new Set(P.map(p => p.k))) { const v = k !== 'ja' && tongue(k); if (!v || v.n < 15) continue; const like = Math.max(v.a, v.b) / (base || 1), d = Math.abs(v.t); if (d >= 5.5 || like >= .6) w = 1; else if (!w && base > .55 && like < .46 && d < 3.5 && R.w >= 280 && n >= 2) w = -1; }
      const W = P.map((p, i) => i).filter(i => P[i].l !== 'ja'), J = P.map((p, i) => i).filter(i => P[i].l === 'ja'); for (const j of J) { const m = Math.min(...W.map(i => vs(j, i)?.t ?? 0)); if (m >= 5.5) w = -1; else if (W.some(i => J.every(z => (vs(i, z)?.t ?? 0) >= 5.5))) w = 1; }
      if (!w) return; S.opts = S.opts.filter(o => (o.lang === 'ja') === (w < 0));
    }
    if (S.opts.length > 1) {                                   // reediciones: cambia el número, el símbolo o poco más
      const K = S.opts.map(o => o.set + '|' + normNum(o.num)); if (S.opts[0].lang === 'ja' || n < 2) return;
      const beats = (a, b) => { const T = ['en', 'es'].map(l => { const i = find(a, l), j = find(b, l); return i < 0 || j < 0 ? null : vs(i, j)?.t; }).filter(x => x != null); return T.length && Math.max(...T.map(Math.abs)) === Math.abs(Math.max(...T)) ? Math.max(...T) : -9; };
      const k = K.find(a => K.every(b => a === b || beats(a, b) >= 4)); if (!k) return; S.opts = S.opts.filter((o, i) => K[i] === k);
    }
    const c = S.opts[0]; st.res = null; t.card = c; t.text = S.text; if (c.key !== st.card.key) show(c, true); st.jp = c.lang === 'ja'; autoLang(c, S.text); if (st.jp) remember(); label(t); paint(); if (!st.lg) return;
  }
  const v = tongue(st.card.set + '|' + normNum(st.card.num)); if (!v || v.n < 3 || Math.abs(v.t) < (n > 1 ? 3.5 : 6)) return;
  const l = v.t > 0 ? 'en' : 'es'; st.lg = null; st.told = performance.now() - R.t0; $('langs').dataset.auto = 'ok'; if (l !== st.card.lang) swapLang(l); else header(); remember();
}
function ask() { const l = st.res.opts, t = live.tracks.get(st.track); st.res = null; $('langs').dataset.auto = 'ok'; choose(l.filter(o => o.pts > l[0].pts - 1.5).slice(0, 8), t); }
/** Forma de carta que no está en el índice de imágenes (sets muy nuevos): se intenta por el número. */
async function readUnknown() {
  const q = live.unknown[0], w = Math.hypot((q[1][0] - q[0][0]) * full.width, (q[1][1] - q[0][1]) * full.height); if (w < 330) return;
  const card = straight(full, fx, q, Math.max(700, Math.min(1100, w * 1.2))), r = card && await readFrame(card); if (!r || st.card || live.tracks.size) return;
  const v = votes.add(r); if (!v.ready) return; const d = await decide(r.num, r.den, v.codes, card); if (!d || d.choose && v.n < 5 || st.card || sheetOpen()) return;
  votes.clear(); st.shot = canvasShot(card); st.track = null; if (d.card) { show(d.card); $('langs').dataset.auto = 'ok'; } else choose(d.choose);
}

/* etiquetas sobre el vídeo */
const prices = new Map(); let loading = 0; const queue = [];
function priceOf(c) {
  const p = prices.get(c.key); if (p) return p; const n = { s: 'espera' }; prices.set(c.key, n); queue.push([c, n]); pump(); return n;
}
function pump() { while (loading < 4 && queue.length) { const [c, n] = queue.shift(); loading++; fetchPrice(c).then(p => { n.s = 'ok'; n.v = p.variants[0]?.price?.trend ?? p.variants.find(v => v.price?.trend)?.price.trend ?? null; }).catch(() => { n.s = 'mal'; setTimeout(() => prices.delete(c.key), 8000); }).finally(() => { loading--; pump(); for (const t of live.tracks.values()) if (t.n > 1) label(t); stars(); }); } }
function label(t) {
  if (t.back) { if (!t.el) { t.el = el('span', { className: 'tag' }); $('tags').append(t.el); } const r = t.res, txt = r?.ready ? 'Dorso: ' + LEVELS[r.level].toLowerCase() : t.far ? 'Dorso' : 'Mirando el dorso…'; if (t.el.textContent !== txt) t.el.textContent = txt; t.el.classList.toggle('worn', !!r?.ready && r.level > 0); t.el.hidden = !!r?.ready && !r.level && !!st.card && t.mine === st.card.key; t.el.classList.toggle('off', t.miss > 0); return; }
  const c = t.card || t.opts[0], p = priceOf(c), txt = p.s === 'ok' ? (p.v == null ? 'Sin precio' : (t.card || t.opts.length === 1 ? '' : '≈ ') + eur(p.v)) : p.s === 'mal' ? c.name : '…';
  if (!t.el) { t.el = el('button', { className: 'tag', onclick: () => { st.pinned = true; st.skip = null; st.ask = ''; $('pad').hidden = true; $('nav').hidden = false; focus(t); } }); $('tags').append(t.el); }
  if (t.el.textContent !== txt) t.el.textContent = txt; t.el.ariaLabel = `${c.name}, ${txt}`; t.v = p.v ?? 0; const on = st.track === t.id && !!st.card; t.el.classList.toggle('sel', on); t.el.dataset.v = on ? $('verdict').dataset.v : ''; t.el.classList.toggle('off', t.miss > 0); t.el.hidden = on && live.tracks.size === 1 && wide(t) > innerWidth * .62;   // de cerca taparía la carta y el precio ya está arriba
}
/** Con varias a la vista, destaca la de más valor. */
function stars() { const l = [...live.tracks.values()], m = Math.max(0, ...l.map(t => t.v || 0)); for (const t of l) t.el?.classList.toggle('best', l.length > 1 && m > 0 && t.v === m); }
/* desgaste, por detrás y por delante: se acumulan miradas de cerca y de lejos y se marca lo que se repite */
const LEVELS = ['Sin marcas grandes', 'Desgaste leve', 'Desgaste claro', 'Desgaste fuerte'];
let wearer;
const refUrl = t => t.back ? new URL('data/dorso.webp', document.baseURI).href : (c => (c.img || c.ref) ? (c.img || c.ref) + '/low.webp' : '')(t.card || t.opts[0]);
const far = () => { for (const t of backs()) { t.far = wide(t) * full.width / innerWidth < 460; label(t); } };
function look(now, t) {
  if (sheetOpen() || t.miss || live.tracks.get(t.id) !== t || now - (t.looked || 0) < 60) return; const w = wide(t) * full.width / innerWidth, url = refUrl(t); if (w < 460 || !url) return;
  const q = px(t.quad, full), X = q.map(p => p[0]), Y = q.map(p => p[1]), m = w * .05, x0 = Math.max(0, Math.floor(Math.min(...X) - m)), y0 = Math.max(0, Math.floor(Math.min(...Y) - m)), W = Math.min(full.width, Math.ceil(Math.max(...X) + m)) - x0, H = Math.min(full.height, Math.ceil(Math.max(...Y) + m)) - y0; if (W < 100 || H < 100) return;
  if (!wearer) { wearer = new Worker('js/wear-worker.js', { type: 'module' }); wearer.onerror = () => { live.wearing = false; }; wearer.onmessage = ({ data: { id, r, c, url } }) => { live.wearing = false; const t = live.tracks.get(id) || live.gone.get(id); if (!t) return; if (c !== undefined && t.cen?.url === url) t.cen.add(c); looked(t, r); centered(t); }; }
  const P = t.part >= .98 && w >= 500 && !(t.cen?.url === url && t.cen.done) && !(!t.back && (t.card || t.opts[0]).lang === 'ja' && !(t.card || t.opts[0]).img) ? plan(url) : null;
  if (P && t.cen?.url !== url) { t.cen = new Center(P.f); t.cen.url = url; }
  const d = fx.getImageData(x0, y0, W, H); t.looked = now; t.look = [t.quad, x0, y0, full.width, full.height]; live.wearing = true; wearer.postMessage({ id: t.id, w: W, h: H, front: !t.back, part: t.part < .98, ref: url, plan: P, quad: q.map(p => [p[0] - x0, p[1] - y0]), buf: d.data.buffer }, [d.data.buffer]);
}
/** Llega una mirada: se suma a las anteriores y se cuenta en la ficha. */
function looked(t, r) {
  if (t.part > .97) t.tries = (t.tries || 0) + 1; if (r) { tighten(t, r.quad); t.res = t.wear.add(r).result(); }
  if (!t.back) { if (t.tries >= 8 && !t.res?.ready) t.flat = true; if (st.track === t.id && st.card && (t.flat || t.res)) { const f = st.wear?.front; st.wear = { ...st.wear, front: f && f.key !== t.id && t.res && t.res.n < 5 ? f : t.res && { ...t.res, key: t.id }, flat: t.flat }; paint(); } return; }
  if (!r) return; label(t); if (t.res.ready && st.card && performance.now() - (st.front || -1e9) < 30000 || t.mine && t.mine === st.card?.key) { t.mine = st.card.key; st.wear = { ...st.wear, back: t.res }; paint(); }
}
const wearLevel = () => Math.max(st.wear?.back?.level || 0, seenFront() ? st.wear.front.level : 0), seenFront = () => { const f = st.wear?.front; return !!f?.ready; };
const brief = r => { const f = r.folds.length, m = r.marks.length, w = m === 1 && !f ? NAMES[r.marks[0].part] : m ? m + (m > 1 ? ' zonas' : ' zona') + (f ? '' : ' blancas') : '', t = [f && (f > 1 ? f + ' dobleces' : '1 doblez'), w].filter(Boolean).join(' + '); return t[0].toUpperCase() + t.slice(1); };
/** Casilla de estado: título, valor y color. */
const cell = (id, small, big, s) => { const [a, b] = $(id).children; if (a.textContent !== small) a.textContent = small; if (b.textContent !== big) b.textContent = big; $(id).dataset.s = s; };
/** Centrado de cada cara, a la ficha: el dorso, solo si se ha girado la misma carta. */
function centered(t) {
  const c = t.cen?.result(); if (!c || !st.card || (t.back ? t.mine !== st.card.key && !(performance.now() - (st.front || -1e9) < 30000) : st.track !== t.id)) return;
  const k = t.back ? 'back' : 'front', o = st.cen?.[k]; if (o?.url === t.cen.url) { c.h ||= o.h; c.v ||= o.v; c.worst = Math.max(...[c.h, c.v].filter(Boolean).flat()); }   // al volver a encuadrar no se pierde lo ya medido
  c.url = t.cen.url; if (t.back) t.mine = st.card.key; st.cen = { ...st.cen, [k]: c }; centerLine();
}
const pct = c => [c.h && 'H ' + c.h.map(Math.round).join('/'), c.v && 'V ' + c.v.map(Math.round).join('/')].filter(Boolean).join(' ');
/** Tolerancia de PSA para un 10: 55/45 delante y 75/25 detrás. La medida baila cerca de un punto: a menos de eso, «justo». */
function centerLine() {
  const { front: f, back: b } = st.cen || {}, P = $('pCenter'); P.className = 'info'; P.textContent = ''; if (!st.card || st.res || !f && !b) { cell('cCenter', 'CENTRADO', st.card && !st.res && st.track ? 'Acércala entera' : '—', 'nada'); return; }
  const over = Math.max(f ? f.worst - 55 : -99, b ? b.worst - 75 : -99), whole = f?.h && f.v;
  P.textContent = 'Centrado: ' + [f && 'delante ' + pct(f), b && 'detrás ' + pct(b), over > 1.5 ? 'fuera del margen de PSA 10' : over > -1.5 ? 'justo para PSA 10' : whole ? 'dentro del margen de PSA 10' : ''].filter(Boolean).join(' · '); P.classList.toggle('worn', over > 1.5);
  const side = f && !(b && b.worst - 75 > f.worst - 55) ? f : b, both = side.h && side.v; cell('cCenter', 'CENTRADO' + (over > 1.5 ? ' · NO DA PSA 10' : over > -1.5 ? ' · JUSTO PSA 10' : whole ? ' · VALE PSA 10' : side === b ? ' · DETRÁS' : ''), [side.h && 'H ' + side.h.map(Math.round).join('/'), side.v && 'V ' + side.v.map(Math.round).join('/')].filter(Boolean).join('  '), over > 1.5 ? 'mal' : whole ? 'ok' : '');
}
/** Resumen corto: dónde está cada marca se ve dibujado sobre la carta. */
const zones = r => [r.folds.length && (r.folds.length > 1 ? r.folds.length + ' dobleces' : 'doblez en ' + NAMES[r.folds[0].part]), r.marks.length && (r.marks.length > 2 || r.folds.length && r.marks.length > 1 ? r.marks.length + ' zonas blancas' : r.marks.map(m => NAMES[m.part]).sort().join(' y '))].filter(Boolean).join(' y ');
function wearLine() {
  const { back: b, front: f, flat } = st.wear || {}, n = wearLevel(), ja = st.card?.lang === 'ja', P = $('pWear'); P.className = 'info' + (n ? ' worn' : ''); if (!st.card || st.res) { P.textContent = ''; cell('cWear', 'DESGASTE', '…', 'nada'); return; }
  const worst = seenFront() && f.level > (b?.level || 0) ? f : b, both = seenFront() && b;
  if (n) cell('cWear', `DESGASTE ${LEVELS[n].split(' ')[1].toUpperCase()} · ${worst === f ? 'DELANTE' : 'DETRÁS'}`, brief(worst), 'mal');
  else if (b) cell('cWear', both ? 'DESGASTE · DOS CARAS' : 'DESGASTE · DETRÁS', 'Sin marcas grandes', 'ok');
  else cell('cWear', seenFront() ? 'DESGASTE · DELANTE BIEN' : 'DESGASTE', ja ? seenFront() ? 'Sin marcas grandes' : flat ? 'No se puede medir' : 'Acércala' : st.track ? 'Gira la carta' : '—', ja && seenFront() ? 'ok' : 'nada');
  const F = seenFront() ? (f.level ? 'delante: ' + zones(f) : 'delante: sin marcas grandes') : flat ? 'delante: este borde no se puede medir' : '', B = b ? (b.level ? 'detrás: ' + zones(b) : `detrás: sin marcas grandes${b.view < .8 ? ' en lo que se ve' : ''}`) : '';
  const l = [n ? LEVELS[n] : '', F, B, n > 1 ? 'compara con DESDE' : b && !b.level && b.light ? 'sobre fondo oscuro se ve mejor' : !b && st.track && !ja ? 'gira la carta para ver el dorso' : ''].filter(Boolean).join(' · '); P.textContent = l && l[0].toUpperCase() + l.slice(1);
}
/** El análisis encaja el borde mejor que el reconocedor: la diferencia se aplica al marco, sin saltos. */
function tighten(t, quad) {
  const [was, x0, y0, W, H] = t.look; t.fix = quad.map((p, i) => [(p[0] + x0) / W - was[i][0], (p[1] + y0) / H - was[i][1]].map((d, k) => { const f = t.fix?.[i][k] || 0; return Math.max(-.08, Math.min(.08, f + d * .6)); }));
}
/** Marcas sobre el dorso, con su letrero al lado. */
function drawWear(t, q, W, H) {
  const M = homography(q), mid = at(M, .5, .5), used = [], top = $('panel').hidden ? 60 : $('panel').getBoundingClientRect().bottom; lx.font = '600 12px system-ui,sans-serif'; lx.textBaseline = 'middle';
  const col = t.res.level > 1 ? '#ff8a3d' : '#ffd54a'; lx.strokeStyle = col;
  for (const m of t.res.marks) for (const c of m.cells) { const [a, b] = [-.5, .5].map(k => { const { x, y } = cellAt(c, k); return at(M, x, y); }); lx.globalAlpha = .45; lx.lineWidth = 12; lx.beginPath(); lx.moveTo(...a); lx.lineTo(...b); lx.stroke(); lx.globalAlpha = 1; }
  lx.strokeStyle = '#ff4d4f'; lx.lineWidth = 4; for (const f of t.res.folds) { const [a, b] = creaseLine(f.at).map(p => at(M, ...p)); lx.beginPath(); lx.moveTo(...a); lx.lineTo(...b); lx.stroke(); } lx.strokeStyle = col;
  const tags = [...t.res.folds.map(f => ({ txt: 'doblez', c: cellAt(f.cell) })), ...t.res.marks.map(m => ({ txt: NAMES[m.part], c: cellAt(m.cells[m.cells.length >> 1]) }))].slice(0, 5);
  for (const { txt, c } of tags) {
    const p = at(M, c.x, c.y); if (p[0] < -4 || p[0] > W + 4 || p[1] < top || p[1] > H - 130) continue; const w = lx.measureText(txt).width + 16, x = Math.max(6, Math.min(W - w - 6, p[0] + (mid[0] - p[0]) * .35 - w / 2)); let y = p[1] + (mid[1] - p[1]) * .16; while (used.some(u => Math.abs(u[1] - y) < 26 && x < u[0] + u[2] && u[0] < x + w)) y += 26; if (y > Math.max(...q.map(p => p[1])) - 8) continue; used.push([x, y, w]);
    lx.lineWidth = 1.2; lx.beginPath(); lx.moveTo(p[0], p[1]); lx.lineTo(x + w / 2, y); lx.stroke(); lx.fillStyle = 'rgba(9,20,28,.9)'; lx.beginPath(); lx.roundRect ? lx.roundRect(x, y - 11, w, 22, 11) : lx.rect(x, y - 11, w, 22); lx.fill(); lx.stroke(); lx.fillStyle = '#fff'; lx.fillText(txt, x + 8, y + .5);
  }
}
const L = $('lines'), lx = L.getContext('2d');
function draw() {
  const r = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (L.width !== Math.round(W * r) || L.height !== Math.round(H * r)) { L.width = Math.round(W * r); L.height = Math.round(H * r); }
  lx.setTransform(r, 0, 0, r, 0, 0); lx.clearRect(0, 0, W, H); lx.lineCap = 'round'; lx.lineJoin = 'round';
  follow();
  for (const t of live.tracks.values()) {
    if (t.n < 2 || !t.quad) continue; const to = here(t.quad, t.at), mx = flow.x - t.was[0], my = flow.y - t.was[1]; t.was = [flow.x, flow.y]; t.draw.forEach((p, i) => { p[0] += mx; p[1] += my; p[0] += (to[i][0] - p[0]) * .5; p[1] += (to[i][1] - p[1]) * .5; });
    const q = t.draw.map(p => [p[0] * W, p[1] * H]); if (t.res?.level && t.res.ready) drawWear(t, q, W, H);
    if (t.el) { const w = t.el.offsetWidth, cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, by = Math.max(...q.map(p => p[1])); t.el.style.transform = `translate(${Math.round(Math.max(4, Math.min(W - w - 4, cx - w / 2)))}px,${Math.round(Math.max(70, Math.min(H - 170, t.back ? by + 10 : by - 40)))}px)`; }
  }
  requestAnimationFrame(draw);
}
/* Inglés o español: la ficha y el precio son los mismos, así que el panel sale ya y el idioma se afina leyendo el texto. */
function autoLang(c, text) {
  st.lg = null; $('langs').dataset.auto = 'ok'; if (c.lang === 'ja') return;
  st.lg = { en: text?.en || 0, es: text?.es || 0, n: 0, t: performance.now() }; const g = st.lg; $('langs').dataset.auto = 'leyendo'; if (!settle()) langWords(c.set, c.num).then(w => { g.words = w; }).catch(() => {});
}
const remember = () => { const t = live.tracks.get(st.track); if (t?.opts.length && st.card) live.memo.set(t.opts[0].key, { card: st.card, at: performance.now() }); };
function settle(force) {
  const g = st.lg, d = g.es - g.en; if (Math.abs(d) < 2.5 && !force) return false;
  st.lg = null; const sure = Math.abs(d) >= 1.2; $('langs').dataset.auto = sure ? 'ok' : 'duda'; const l = !sure ? st.card.lang : d > 0 ? 'es' : 'en'; if (l !== st.card.lang) swapLang(l); else header(); if (sure) remember(); return true;
}
/** Cambia EN↔ES sin tocar el precio ni lo que ya has escrito. */
function swapLang(l) {
  const k = byId(l, st.card.set, st.card.num); if (!k) return false;
  st.card = k; st.west = l; const t = live.tracks.get(st.track); if (t?.card) t.card = st.card; header(); psa10(); return true;
}
const canvasShot = c => { const s = canvas(180, 180 * CARD_RATIO); const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', .72); };

/** Etiqueta de un slab PSA: banda alta de la imagen, 8-9 cifras repetidas dos veces. */
async function readPsa(s) {
  const c = canvas(s.width, s.width * .3); c.getContext('2d', { willReadFrequently: true }).drawImage(s, 0, 0, s.width, s.height, 0, 0, c.width, c.height);
  const m = (await ocr(c, '11')).match(/\d+/g)?.filter(n => /^\d{8,9}$/.test(n)); if (!m?.length) return;
  if (m[0] === lastPsa) setPsa($('psa'), m[0]); else live.psa = 3; lastPsa = m[0]; return true;
}
const setPsa = (a, n) => { a.href = 'https://www.psacard.com/cert/' + n; a.textContent = `Ver certificado PSA ${n}`; a.hidden = false; };

/* ---------- panel ---------- */
function header() {
  const c = st.card; $('pName').textContent = c.name; $('pMeta').textContent = [numLabel(c), c.setName].join(' · ');
  noteUI(); langUI(c.lang);
}
const noteUI = () => { const c = st.card; $('pNote').textContent = $('langs').dataset.auto === 'duda' ? 'idioma sin confirmar: el precio es el mismo en EN y ES' : [c.lang === 'es' && 'precio general, no específico del español', price()?.fijo && `dato del ${price().fijo.split('-').reverse().slice(0, 2).join('/')}`].filter(Boolean).join(' · '); };
async function show(c, keep) {
  const my = st.card = c; st.vars = []; st.vi = 0; st.fail = false; if (!keep) st.ask = ''; say('');
  st.lg = null; if (!keep) { st.res = null; st.wear = st.cen = null; st.front = st.track ? performance.now() : 0; } $('langs').dataset.auto = ''; header();
  $('pImg').onerror = null;
  $('pImg').src = c.img || !st.shot && c.ref ? (c.img || c.ref) + '/low.webp' : st.shot || 'icons/icon-192.png'; $('pImg').onerror = () => { $('pImg').onerror = null; $('pImg').src = st.shot || 'icons/icon-192.png'; };
  $('panel').hidden = false; st.load = true; paint();
  try { const p = await fetchPrice(c); if (st.card?.set + st.card?.num !== my.set + my.num) return; st.vars = p.variants; st.old = p.viejo && p.t; } catch { if (st.card?.set + st.card?.num !== my.set + my.num) return; st.fail = true; }
  st.load = false; paint();
}
const price = () => st.vars[st.vi]?.price || null;
const askN = () => st.ask ? parseFloat(st.ask.replace(',', '.')) : NaN;
export const compensa = (piden, tendencia, pct) => Math.round(piden * 100) <= Math.floor(tendencia * pct + 1e-6);
/** 'si', 'no' u 'ojo'. Con el dorso claramente gastado nunca sale verde: la tendencia es de cartas en buen estado, así que por encima de DESDE no compensa y por debajo hay que mirarla. */
export const veredicto = (piden, p, pct, nivel = 0) => !compensa(piden, p.trend, pct) ? 'no' : nivel < 2 ? 'si' : p.low && piden > p.low ? 'no' : 'ojo';
const SAYS = { si: 'COMPRAR', no: 'NO COMPRAR', ojo: 'MÍRALA BIEN' };
function paint() {
  const p = price(), a = askN(), has = a > 0, t = p?.trend, V = $('verdict');
  $('pLow').textContent = st.load ? '…' : eur(p?.low); $('pTrend').textContent = st.load ? '…' : eur(t);
  $('pTrend').className = has && t ? (t > a ? 'up' : t < a ? 'down' : '') : '';
  $('pAsk').textContent = st.ask ? st.ask + ' €' : '';
  $('pAvg').textContent = st.load ? '' : p ? 'Media ' + [[30, p.avg30], [7, p.avg7], [1, p.avg1]].map(([d, v]) => `${d} d ${v == null ? '—' : num2(v)}`).join(' · ') + '\u00a0€' + (st.old ? ` · sin conexión, precio del ${new Date(st.old).toLocaleDateString('es-ES')}` : '') : st.fail || !st.vars?.length ? '' : 'No hay un precio fiable de esta carta';
  $('pAvg').className = p && !st.old ? 'std' : '';
  V.dataset.v = ''; V.textContent = '';
  if (!st.load) { if (st.fail) V.textContent = 'Sin conexión'; else if (!t) V.textContent = 'Sin precio'; else if (st.res) V.textContent = has ? 'Confirmando edición…' : ''; else if (has) { V.dataset.v = veredicto(a, p, st.pct, wearLevel()); V.textContent = SAYS[V.dataset.v]; } }
  $('pVars').replaceChildren(...(st.vars.length > 1 ? st.vars.map((v, i) => el('button', { textContent: v.label, className: i === st.vi ? 'on' : '', onclick: () => { st.vi = i; paint(); } })) : []));
  noteUI(); wearLine(); centerLine(); psa10(); for (const t of live.tracks.values()) if (t.n > 1 && !t.back) label(t);
}
/** Casilla PSA 10. Con clave: mediana de ventas cerradas. Sin clave o si falla: enlace a las ventas terminadas de eBay. Nunca se estima. */
const ebay = c => {
  const en = c.lang === 'ja' ? c.ref && byId('en', ...c.ref.split('/').slice(-2)) : byId('en', c.set, c.num), v = st.vars[st.vi]?.label || '';
  return 'https://www.ebay.com/sch/i.html?' + new URLSearchParams({ _nkw: [(en || c).name, c.num, c.lang === 'ja' ? 'Japanese' : (en || c).setName, /^(Normal|Holo)?$/.test(v) ? '' : v, '"PSA 10"'].filter(Boolean).join(' '), LH_Sold: 1, LH_Complete: 1 });
};
function psa10() {
  const c = st.card, v = st.vars[st.vi], B = $('pTen'), N = $('pTenNote'), k = `${c.key}|${st.vi}|${LS.pokeinvest || ''}`, link = (t = '', b = '—') => { B.textContent = b; B.className = b === '—' ? '' : 'link'; N.textContent = t; $('pPsa').href = ebay(c); };
  if (st.load || st.res) { st.ten = ''; clearTimeout(st.tenT); B.className = ''; B.textContent = '…'; N.textContent = ''; $('pPsa').href = ebay(c); return; }
  if (st.ten === k) return; st.ten = k; clearTimeout(st.tenT); if (!LS.pokeinvest) return link('', 'Activar'); link(); if (!v?.tcg) return;
  B.className = ''; B.textContent = '…';
  st.tenT = setTimeout(async () => {                             // espera a que la carta se quede quieta: cada consulta cuenta
    let r, bad; try { r = await fetchPsa(v, LS.pokeinvest); } catch (e) { bad = e.status === 401 ? 'PSA 10: clave no válida, revísala en Ajustes' : e.status === 429 ? 'PSA 10: consultas del mes agotadas' : 'PSA 10: fuente no disponible ahora'; }
    if (st.ten !== k) return; if (bad) return link(bad);
    $('pPsa').href = r.url || ebay(c); const e = usdRate(); B.textContent = r.usd ? e ? eur(r.usd * e) : num2(r.usd) + ' $' : 'Sin ventas';
    N.replaceChildren(r.usd ? `PSA 10 vendida: ${r.last ? 'última venta' + (r.date ? ' ' + new Date(r.date).toLocaleDateString('es-ES') : '') : `mediana de ${r.n} ventas en ${r.days} d`}${e ? ` (${num2(r.usd)} $)` : ''}${c.lang === 'es' ? ', copia en inglés' : ''} · ` : '', el('a', { href: 'https://www.pokeinvest.io', target: '_blank', rel: 'noopener', textContent: 'Prices by PokeInvest' }));
  }, 700);
}
function hide(auto) {
  const t = live.tracks.get(st.track); if (auto !== true && t?.opts.length) st.skip = { k: t.opts[0].key, t: performance.now() };
  st.card = null; st.lg = st.res = st.track = null; st.pinned = false; st.ask = ''; votes.clear(); $('panel').hidden = $('pad').hidden = true; $('nav').hidden = false; $('psa').hidden = true; say(HINT);
}
for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫']) $('keys').append(el('button', { textContent: k, ariaLabel: k === '⌫' ? 'Borrar' : k, onclick: () => {
  if (k === '⌫') st.ask = st.ask.slice(0, -1); else if (k === ',') { if (!st.ask.includes(',')) st.ask = (st.ask || '0') + ','; } else if (/,\d\d$/.test(st.ask) || st.ask.replace(/,.*/, '').length >= 6 && !st.ask.includes(',')) return; else st.ask = st.ask === '0' ? k : st.ask + k;
  paint();
} }));
$('pState').onclick = () => { const o = $('pMore').hidden; $('pMore').hidden = !o; $('panel').classList.toggle('more', o); $('pState').ariaExpanded = o; };
$('pClose').onclick = $('bNext').onclick = () => hide();
$('bAsk').onclick = () => { $('pad').hidden = !$('pad').hidden; $('nav').hidden = !$('pad').hidden; };
$('bSave').onclick = async () => {
  const c = st.card, p = price(), a = askN();
  try {
    await colPut({ uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), lang: c.lang, set: c.set, setName: c.setName, num: c.num, official: c.official, name: c.name, version: st.vars[st.vi]?.label || '', pagado: a > 0 ? a : null, mercado: p?.trend ?? null, desgaste: st.wear?.back || seenFront() ? wearLevel() : null, centrado: st.cen?.front ? pct(st.cen.front) : '', fecha: new Date().toISOString(), img: c.img || (st.shot ? '' : c.ref), foto: st.shot });
    navigator.storage?.persist?.(); toast('Guardada en Mi colección'); hide();
  } catch { toast('No se pudo guardar'); }
};

/* ---------- idioma ---------- */
const langUI = l => document.querySelectorAll('#langs button').forEach(b => { b.classList.toggle('on', b.dataset.l === l); b.setAttribute('aria-pressed', b.dataset.l === l); });
$('langs').onclick = async e => {                              // corrección a mano
  const l = e.target.dataset.l, c = st.card; if (!l || !c) return; st.lg = st.res = null; $('langs').dataset.auto = 'ok'; header(); paint(); if (l === c.lang) return;
  if (l !== 'ja' && c.lang !== 'ja') { if (!swapLang(l)) toast(`No hay ${numLabel(c)} en ${LANG_LABEL[l]}`); return; }
  const list = (getIndex(l)?.by.get(c.official) || []).filter(s => s.m.has(normNum(c.num))).map(s => cardRef(l, s, s.m.get(normNum(c.num))));
  list.length ? choose(list) : toast(`No hay ${numLabel(c)} en ${LANG_LABEL[l]}`);
};

/* ---------- hojas ---------- */
document.querySelectorAll('.sheet .close').forEach(b => b.onclick = () => { b.closest('.sheet').hidden = true; });
function results(box, list) {
  box.replaceChildren(...list.map(c => {
    const im = c.img || c.ref ? el('img', { loading: 'lazy', alt: '', src: (c.img || c.ref) + '/low.webp' }) : el('span', { className: 'ph' });
    return el('button', { onclick: () => { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); const f = box.id === 'chooseList' && st.pick; st.pick = null; if (!f) st.track = null; st.pinned = true; show(c, !!f); $('langs').dataset.auto = 'ok'; if (f) { f.card = c; label(f); autoLang(c, f.text); } else openPad(); } }, im, el('span', {}, c.name, el('small', { textContent: [c.setName, c.code, numLabel(c), c.lang === 'ja' ? 'JP' : 'EN/ES'].filter(Boolean).join(' · ') })));
  }));
}
const openPad = () => { $('pad').hidden = false; $('nav').hidden = true; };
function choose(list, t = null) { st.pick = t; results($('chooseList'), list); $('choose').hidden = false; }
$('bFind').onclick = () => { $('find').hidden = false; st.shot = ''; st.res = st.lg = null; $('q').focus(); find(); };
const find = () => {
  const q = $('q').value.trim(), cert = /^\d{7,10}$/.test(q); $('qPsa').hidden = true; if (cert) setPsa($('qPsa'), q);
  const l = cert ? [] : search(q, st.west); results($('found'), l);
  if (q && !l.length && !cert) $('found').append(el('p', { className: 'empty', textContent: 'Nada encontrado. Prueba con el número y el total, por ejemplo 099/086.' }));
};
$('q').oninput = find;
$('sKey').onchange = async () => {
  const k = $('sKey').value.trim(), M = $('sKeyOk'); if (k) LS.pokeinvest = k; else delete LS.pokeinvest; st.ten = ''; if (st.card) paint(); if (!k) { M.textContent = ''; return; }
  M.textContent = 'Comprobando…'; try { await testPsa(k); M.textContent = '✓ Clave correcta. Al escanear verás el precio de venta en PSA 10.'; } catch (e) { M.textContent = e.status === 401 || e.status === 403 ? 'Esa clave no vale. Cópiala entera, empieza por pk_live_.' : 'Guardada, pero ahora no se ha podido comprobar.'; }
};
/** Sin clave, la casilla PSA 10 explica cómo activarla en vez de llevar a otra web. */
$('pPsa').onclick = e => { if (LS.pokeinvest) return; e.preventDefault(); $('bSet').click(); $('sEbay').href = ebay(st.card); $('sEbay').hidden = false; $('sPsa').scrollIntoView(); };
$('bSet').onclick = () => { $('sEbay').hidden = true; $('sKeyOk').textContent = ''; $('sPct').value = st.pct; $('sKey').value = LS.pokeinvest || ''; $('sInfo').textContent = LANGS.map(l => getIndex(l) ? `${LANG_LABEL[l]}: ${getIndex(l).sets.length} sets` : '').filter(Boolean).join(' · ') + ` · versión ${VERSION}` + (st.told ? ` · idioma en ${num2(st.told / 1000)} s` : '') + (live.took ? ` · lectura en ${num2(live.took / 1000)} s` : ''); $('set').hidden = false; };
$('sPct').oninput = () => { const v = Math.round(+$('sPct').value); if (v >= 1 && v <= 100) { st.pct = LS.pct = v; if (st.card) paint(); } };
$('start').onclick = startCamera;
$('bTorch').onclick = async () => { cam.torch = !cam.torch; try { await tune(); $('bTorch').classList.toggle('on', cam.torch); } catch { cam.torch = false; toast('Linterna no disponible'); } };
$('bZoom').onclick = async () => { cam.zoom = cam.zoom === 1 ? 2 : 1; try { await tune(); LS.zoom = cam.zoom; $('bZoom').textContent = cam.zoom + '×'; } catch { toast('Zoom no disponible'); } };

/* ---------- colección ---------- */
let colFil = '';
async function drawCol() {
  const all = (await colAll()).sort((a, b) => b.fecha.localeCompare(a.fecha)), l = all.filter(c => !colFil || c.lang === colFil), sum = k => l.reduce((a, c) => a + (c[k] || 0), 0);
  document.querySelectorAll('#colF button').forEach(b => b.classList.toggle('on', b.dataset.f === colFil));
  $('colSum').textContent = l.length ? `${l.length} · pagado ${eur(sum('pagado'))} · mercado ${eur(sum('mercado'))}` : '';
  $('grid').replaceChildren(...(l.length ? l.map(c => {
    const im = el('img', { alt: '', loading: 'lazy', src: c.foto || (c.img ? c.img + '/low.webp' : 'icons/icon-192.png') }); if (c.img && c.foto) { const o = new Image; o.onload = () => { im.src = o.src; }; o.src = c.img + '/low.webp'; }
    let sure = 0; const del = el('button', { textContent: '✕', ariaLabel: 'Borrar ' + c.name, onclick: async () => { if (!sure) { sure = 1; del.textContent = '¿?'; setTimeout(() => { sure = 0; del.textContent = '✕'; }, 2500); return; } await colDel(c.uid); drawCol(); } });
    return el('div', { className: 'it' }, im, del, el('b', { textContent: c.name }), el('small', { textContent: [numLabel(c), LANG_LABEL[c.lang], c.version].filter(Boolean).join(' · ') }), el('small', { textContent: `Pagado ${eur(c.pagado)}` }), el('small', { textContent: `Mercado ${eur(c.mercado)}` }), ...(c.desgaste == null ? [] : [el('small', { textContent: LEVELS[c.desgaste] })]), ...(c.centrado ? [el('small', { textContent: 'Centrado ' + c.centrado })] : []), el('small', { textContent: new Date(c.fecha).toLocaleDateString('es-ES') }));
  }) : [el('p', { className: 'empty', textContent: 'Aún no has guardado cartas.' })]));
}
$('bCol').onclick = () => { $('col').hidden = false; drawCol(); };
$('colF').onclick = e => { if (e.target.dataset.f != null) { colFil = e.target.dataset.f; drawCol(); } };
$('bExp').onclick = async () => {
  const name = `coleccion-tcg-${new Date().toISOString().slice(0, 10)}.json`, f = new File([JSON.stringify({ app: 'escaner-tcg', v: 1, cartas: await colAll() }, null, 1)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(f); el('a', { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 9000);
};
$('bImp').onclick = () => $('fImp').click();
$('fImp').onchange = async () => {
  try {
    const d = JSON.parse(await $('fImp').files[0].text()), s = (v, n = 120) => typeof v === 'string' ? v.slice(0, n) : '', num = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null;
    const l = d.cartas.filter(c => c && LANGS.includes(c.lang) && s(c.name) && s(c.uid) && !isNaN(Date.parse(c.fecha))).map(c => ({ uid: s(c.uid, 40), lang: c.lang, set: s(c.set), setName: s(c.setName), num: s(c.num), official: num(c.official) || 0, name: s(c.name), version: s(c.version), pagado: num(c.pagado), mercado: num(c.mercado), desgaste: [0, 1, 2, 3].includes(c.desgaste) ? c.desgaste : null, centrado: /^[↔↕ \d/]{5,20}$/.test(c.centrado) ? c.centrado : '', fecha: new Date(c.fecha).toISOString(), img: /^https:\/\/assets\.tcgdex\.net\//.test(c.img) ? s(c.img, 200) : '', foto: /^data:image\/jpeg;base64,/.test(c.foto) ? s(c.foto, 200000) : '' }));
    await colPutAll(l); toast(`${l.length} cartas importadas`); drawCol();
  } catch { toast('Ese archivo no es una copia válida'); }
  $('fImp').value = '';
};

/* ---------- arranque ---------- */
say('Preparando…'); startCamera(); draw();
(async () => {
  const text = initOCR().catch(() => {});                      // el texto solo afina: el visor no espera por él
  try { await Promise.all([...LANGS.map(loadIndex), startEye()]); if (!st.card) say(HINT); document.documentElement.dataset.visor = 'listo'; }
  catch (e) { console.warn(e); say('El visor no ha podido cargarse. Usa «Buscar a mano».'); }
  const imgs = { dorso: new URL('data/dorso.webp', document.baseURI).href }; for (const l of LANGS) for (const s of getIndex(l)?.sets || []) if (s.i) imgs[l + '/' + s.id] = s.i; eye?.postMessage({ imgs });
  setInterval(send, 25); await text; setTimeout(offline, 1500);
  LANGS.reduce((p, l) => p.then(() => refreshSets(l)).catch(() => {}), Promise.resolve());
})();
/** Copia para usar sin conexión: se hace cuando ya se puede escanear, para no frenar el arranque. */
async function offline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 4000); });
    for (const u of [...ocrFiles(), ...Array.from({ length: (await (await fetch('data/art.json')).json()).parts }, (_, i) => `data/art-${i}.bin`)]) await fetch(u);
    document.documentElement.dataset.offline = 'listo';
  } catch { /* sin copia: la app sigue funcionando con red */ }
}
void analizadores;                                             // reservado para los módulos futuros
