import { canvas, CARD_RATIO } from './vision.js';
import { warp, homography, at } from './see.js';
import { Wear, uncover, cellAt, creaseLine, NAMES } from './wear.js';
import { plan, Center } from './center.js';
import { Doubt } from './fake.js';
import { loadIndex, refreshSets, fetchPrice, fetchPsa, fetchPop, testPsa, usdRate, getIndex, cardRef, numLabel, LANGS, LANG_LABEL, normNum, jaTwins, byId, langWords, guard } from './data.js';
import { initOCR, ocrFiles, ocrReady, ocr, readFrame, decide, textLang, TEXT_ZONES, Votes } from './reader.js';
import { search, codeScore, wordHits } from './match.js';
import { colAll, colPut, colDel, colPutAll } from './db.js';
import { sense, agree } from './tag.js';
import { analizadores } from './extras.js';

const $ = id => document.getElementById(id), LS = localStorage;
const num2 = n => n.toLocaleString('es-ES', n >= 1000 ? { maximumFractionDigits: 0, useGrouping: 'always' } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }), eur = n => n == null ? '—' : num2(n) + ' €', corto = n => n >= 100 ? Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' }) + ' €' : eur(n);
const st = { west: 'en', lg: null, pct: Math.min(100, Math.max(1, +LS.pct || 80)), card: null, vars: [], vi: 0, ask: '', shot: '', busy: false, track: null, res: null, skip: null, pinned: false };
const video = $('video'), votes = new Votes();
let track, lastPsa = ''; const VERSION = 43; guard();
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const FOREIGN = 'No la reconozco: acércala. ¿Es de One Piece? Toca aquí', say = t => { if ($('status').textContent !== t) { $('status').textContent = t; $('status').style.pointerEvents = t === FOREIGN ? 'auto' : ''; } };
let tt; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); };
const sheetOpen = () => !!document.querySelector('.sheet:not([hidden])');

/* ---------- cámara ---------- */
const cam = { zoom: 1, torch: false, max: 1, focus: [] };
/** Enfoque, zoom y linterna van siempre juntos: cada llamada sustituye a la anterior. */
const tune = (extra = []) => track?.applyConstraints({ advanced: [...(extra.length ? extra : cam.focus.includes('continuous') ? [{ focusMode: 'continuous' }] : []), ...(cam.max > 1 ? [{ zoom: cam.zoom }] : []), ...(cam.torch || cam.lit ? [{ torch: cam.torch }] : [])] });   // apagar hay que pedirlo: si solo se deja de nombrar, Android la mantiene encendida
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
    const c = track.getCapabilities?.() || {}; cam.focus = c.focusMode || []; cam.max = c.zoom?.max || 1; cam.torch = cam.lit = false; cam.zoom = cam.max >= 2 && LS.zoom !== '1' ? 2 : 1;   // a 2× la carta llena la pantalla con el móvil el doble de lejos: ahí el objetivo sí enfoca y no hace sombra
    if ((c.width?.max || 0) >= 3840 && (c.height?.max || 0) >= 2160 && Math.max(video.videoWidth, video.videoHeight) < 2560) await track.applyConstraints({ width: { ideal: 3840 }, height: { ideal: 2160 } }).catch(() => {});
    $('bTorch').hidden = !c.torch; $('bTorch').classList.remove('on'); $('bZoom').hidden = cam.max < 2; $('zoomX').textContent = cam.zoom + '×'; await tune()?.catch(() => {});
  } catch (e) {
    $('start').hidden = false; say(e.name === 'NotAllowedError' ? 'Da permiso a la cámara para escanear.' : 'No se pudo abrir la cámara.');
  }
  starting = false;
}
const stopCamera = () => { video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
document.addEventListener('visibilitychange', () => document.hidden ? stopCamera() : startCamera());
$('sCam').onchange = () => { LS.cam = $('sCam').value; startCamera(); };
const focusAt = (x, y) => { if (!cam.focus.includes('single-shot')) return; tune([{ pointsOfInterest: [{ x, y }] }, { focusMode: 'single-shot' }])?.catch(() => {}); clearTimeout(cam.t); cam.t = setTimeout(() => tune()?.catch(() => {}), 2500); };
video.onclick = e => focusAt(e.clientX / innerWidth, e.clientY / innerHeight);   // tocar para enfocar

/* ---------- visor en vivo ---------- */
const HINT = 'Apunta a una o varias cartas';
const small = canvas(432, 880), sx = small.getContext('2d', { willReadFrequently: true }), full = canvas(2, 2), fx = full.getContext('2d');
const live = { ready: false, busy: false, seq: 0, tracks: new Map(), unknown: [], sent: 0, prim: null, since: 0, gone: new Map(), memo: new Map(), grid: 0 };
let eye;
const startEye = () => new Promise((ok, ko) => { eye = new Worker('js/eye.js', { type: 'module' }); eye.onerror = ko; eye.onmessage = ({ data: m }) => { if (m.progress) { if (!st.card) say(`Descargando índice… ${Math.round(m.progress * 100)} %`); } else if (m.ready) { live.ready = true; ok(); } else if (m.failed) ko(Error('índice')); else seen(m); }; eye.postMessage({ bank: new URL('data/art', document.baseURI).href, more: [new URL('data/mas-art', document.baseURI).href] }); });
/** Zona del vídeo que se ve en pantalla. */
const view = () => { const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(innerWidth / vw, innerHeight / vh), w = innerWidth / k, h = innerHeight / k; return [(vw - w) / 2, (vh - h) / 2, w, h]; };
/* Entre respuesta y respuesta del reconocedor la imagen sigue moviéndose: aquí se mide cuánto, fotograma a fotograma, y el marco se mueve con ella. */
const flow = { c: canvas(64, 132), x: 0, y: 0, t: -1, prev: null, bx: 0, by: 0, age: 0 }, wx = flow.c.getContext('2d', { willReadFrequently: true });
/** Trozo de la imagen pequeña bajo una carta, sin brillo ni contraste: sirve para saber si lo que hay ahora ahí sigue siendo ella. */
function patch(g, q, dx = 0, dy = 0) {
  const W = 64, H = g.length / W, v = new Float32Array(80); let m = 0, s = 0;
  for (let j = 0; j < 10; j++) for (let i = 0; i < 8; i++) { const a = (i + .5) / 8, b = (j + .5) / 10, k = c => (q[0][c] * (1 - a) + q[1][c] * a) * (1 - b) + (q[3][c] * (1 - a) + q[2][c] * a) * b, x = Math.max(0, Math.min(W - 1.01, k(0) * W - .5 + dx)), y = Math.max(0, Math.min(H - 1.01, k(1) * H - .5 + dy)), X = x | 0, Y = y | 0, u = x - X, t = y - Y, o = Y * W + X; m += v[j * 8 + i] = (g[o] * (1 - u) + g[o + 1] * u) * (1 - t) + (g[o + W] * (1 - u) + g[o + W + 1] * u) * t; }
  m /= 80; for (let i = 0; i < 80; i++) { v[i] -= m; s += v[i] * v[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < 80; i++) v[i] /= s; return v;
}
const alike = (a, b) => { let s = 0; for (let i = 0; i < 80; i++) s += a[i] * b[i]; return s; };
/** Al pasar la página, el reconocedor tarda un poco en enterarse: el precio se va en cuanto debajo ya no está el mismo dibujo, y vuelve si vuelve. */
function stays(g) {
  for (const t of live.tracks.values()) { if (!t.sig || !t.el) continue; const q = here(t.quad, t.at); let b = -1; for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { b = Math.max(b, alike(t.sig, patch(g, q, x, y))); if (b > .7) break; } t.like = b; t.gone = b < .45 ? (t.gone || 0) + 1 : 0; t.el.classList.toggle('ya', t.gone > 1 || !!t.ok && Math.hypot((flow.x - t.ok[0]) * innerWidth, (flow.y - t.ok[1]) * innerHeight) > wide(t) * .6); }   // tampoco si la imagen ha corrido más de media carta sin que nadie haya vuelto a verla
}
function follow() {
  if (video.currentTime === flow.t || video.readyState < 2) return; flow.t = video.currentTime; const Q = [...live.tracks.values()].flatMap(t => t.draw); if (!Q.length) { flow.prev = null; return; }
  const [x, y, w, h] = view(), W = 64, H = Math.min(150, Math.round(W * h / w)); if (flow.c.height !== H) { flow.c.height = H; flow.prev = null; }
  wx.imageSmoothingQuality = 'medium'; wx.drawImage(video, x, y, w, h, 0, 0, W, H); const d = wx.getImageData(0, 0, W, H).data, g = new Int16Array(W * H), p = flow.prev; for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] + 2 * d[i * 4 + 1] + d[i * 4 + 2]) >> 2; flow.now = g; const key = () => { flow.prev = g; flow.bx = flow.x; flow.by = flow.y; flow.age = 0; }; if (p?.length !== g.length) return key();   // se compara con un fotograma de referencia, que se renueva al alejarse: así no se acumula error
  const N = 7, X = Q.map(q => q[0] * W), Y = Q.map(q => q[1] * H), x0 = Math.max(N, Math.min(...X) - 3 | 0), x1 = Math.min(W - N, Math.max(...X) + 3 | 0), y0 = Math.max(N, Math.min(...Y) - 3 | 0), y1 = Math.min(H - N, Math.max(...Y) + 3 | 0); if (x1 - x0 < 12 || y1 - y0 < 12) return key();
  const S = 2 * N + 1, E = new Float32Array(S * S); let b = -1; for (let v = -N; v <= N; v++) for (let u = -N; u <= N; u++) { let e = 0; for (let j = y0; j < y1; j += 2) for (let i = x0 + (j >> 1 & 1); i < x1; i += 2) e += Math.abs(g[j * W + i] - p[(j - v) * W + i - u]); const k = (v + N) * S + u + N; E[k] = e; if (b < 0 || e < E[b]) b = k; }
  const z = N * S + N; if (E[b] > E[z] * .97) b = z; const u = b % S, v = b / S | 0, sub = (a, m, c) => { const q = Math.max(a, c) - m; return q > 0 ? (a - c) / q / 2 : 0; };
  flow.x = flow.bx + (u - N + (u > 0 && u < S - 1 ? sub(E[b - 1], E[b], E[b + 1]) : 0)) / W; flow.y = flow.by + (v - N + (v > 0 && v < S - 1 ? sub(E[b - S], E[b], E[b + S]) : 0)) / H;
  if (Math.max(Math.abs(u - N), Math.abs(v - N)) > 2 || ++flow.age > 12) key(); stays(g);
}
/** Letra clara u oscura según lo que haya detrás: oscura solo si casi todo el fondo es claro, y sin parpadear en el límite. */
const inks = { t: 0 };
function ink(d, W, H, now) {
  if (now - inks.t < 250) return; inks.t = now;
  // media suavizada y espera entre cambios: sobre una mesa de tono medio la letra no parpadea
  const light = (id, a, b) => { const l = []; for (let y = Math.max(0, a / innerHeight * H | 0); y < Math.min(H, b / innerHeight * H); y += 5) for (let x = 4; x < W; x += 9) { const o = (y * W + x) * 4; l.push(d[o] * .3 + d[o + 1] * .6 + d[o + 2] * .1); } if (l.length < 20) return; l.sort((p, q) => p - q); const q = inks[id] ||= { v: 0, t: -9e9 }, v = l[l.length * .2 | 0], e = $(id).dataset; q.v = q.t < 0 ? v : q.v + (v - q.v) * .25; const dark = e.ink ? q.v > 145 : q.v > 180; if (dark !== !!e.ink && now - q.t > 1500) { q.t = now; if (dark) e.ink = 'dark'; else delete e.ink; } };
  light('dock', innerHeight - box.dock, innerHeight); if (!st.card) light('top', 0, 60);
}
const backs = () => [...live.tracks.values()].filter(t => t.back && t.n > 1 && !t.miss).sort((a, b) => wide(b) - wide(a));
/** Qué carta se está mirando de cerca para el desgaste: el dorso si lo hay; si no, el frontal de la ficha. */
const subject = () => { const b = backs()[0]; if (b) return b.wear.n < 40 && b; const t = live.tracks.get(st.track); return t && !t.back && t.n > 2 && !t.miss && (t.wear.n < 40 || t.cen && !t.cen.done) && t; };
const needText = () => ocrReady() && !comparing() && (st.res || st.lg || !live.tracks.size && live.unknown.length || live.psa > 0);
function send() {
  if (live.busy || !live.ready || document.hidden || sheetOpen() || !video.videoWidth || video.readyState < 2) return;
  const now = performance.now(); if (now - live.sent < ($('pad').hidden ? 50 : 350)) return;
  follow(); const was = live.at || [flow.x, flow.y], move = [flow.x - was[0], flow.y - was[1]]; live.at = [flow.x, flow.y];
  const [x, y, w, h] = view(), W = 432, H = Math.round(Math.min(1000, W * h / w)); if (small.width !== W || small.height !== H) { small.width = W; small.height = H; }
  sx.drawImage(video, x, y, w, h, 0, 0, W, H); live.text = !live.ocr && needText(); live.look = !live.wearing && subject(); live.print = !live.printing && toPrint(); live.check = !live.printing && !live.print && toCheck(); live.tag = toTag(now); live.full = live.text || !!live.look || !!live.print || !!live.check || !!live.tag; if (live.full) { const k = Math.min(1, 1440 / w); full.width = w * k; full.height = h * k; fx.imageSmoothingQuality = 'high'; fx.drawImage(video, x, y, w, h, 0, 0, full.width, full.height); }
  const d = sx.getImageData(0, 0, W, H); ink(d.data, W, H, now); live.busy = true; live.gray = flow.now; live.sent = now; eye.postMessage({ seq: ++live.seq, move, w: W, h: H, max: 3, buf: d.data.buffer }, [d.data.buffer]);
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
    if (!t && c.ids[0][0] === 'dorso') { const ja = c.ids[0][1] === 'ja', k = st.keep?.back, mine = k && k.ja === ja && st.card && now - (st.front || -1e9) < 30000; t = { id: c.id, back: true, ja, opts: [], card: null, wear: mine ? k.wear : new Wear(ja), cen: mine ? k.cen : null, draw: here(c.quad), was: [flow.x, flow.y] }; live.tracks.set(c.id, t); }   // el dorso japonés tiene el borde dorado: se mide como un frontal
    if (!t) { const opts = options(c.ids); if (!opts.length) { keep.delete(c.id); continue; } t = { id: c.id, opts, card: opts.length === 1 ? opts[0] : null, wear: new Wear(true), draw: here(c.quad), was: [flow.x, flow.y] }; const k = st.keep?.front; if (k && k.key === opts[0].key) { t.wear = k.wear; t.cen = k.cen; t.res = k.res; } const m = live.memo.get(idOf(opts[0])); if (m && now - m.at < 90000) t.card = m.card; const o = [...live.gone.values(), ...[...live.tracks.values()].filter(o => o.miss)].reverse().find(o => !o.back && o.opts[0] && idOf(o.opts[0]) === idOf(opts[0])); if (o) { t.card ??= o.card; t.text = o.text; t.west = o.west; if (t.west) t.opts = t.opts.filter(x => x.lang !== 'ja'); t.V = o.V; t.ask = o.ask; t.eyes = o.eyes; t.eyed = o.eyed; } live.tracks.set(c.id, t); }
    if (t.fix) c.quad = c.quad.map((p, i) => [p[0] + t.fix[i][0], p[1] + t.fix[i][1]]);
    Object.assign(t, { quad: c.quad, at: live.at, miss: c.miss, n: c.n, part: c.part, crisp: c.crisp, src: c.ids[0] }); if (c.crisp) t.best = Math.max((t.best || 0) * .995, c.crisp); if (!c.miss) t.ok = live.at; if (!c.miss && live.gray) t.sig = patch(live.gray, c.quad); if (t.n > 1) label(t);
  }
  for (const [id, t] of live.tracks) if (!keep.has(id)) { t.el?.remove(); live.tracks.delete(id); t.lost = now; live.gone.set(id, t); } for (const [id, t] of live.gone) if (now - t.lost > 10000) live.gone.delete(id);
  if (live.look) look(now, live.look); if (live.print) comparePrints(live.print); if (live.check) checkFake(live.check); if (live.tag) readTag(live.tag, now); sharp(now); far(); { const n = [...live.tracks.values()].filter(t => !t.miss).length; $('count').textContent = n ? n + (n === 1 ? ' carta' : ' cartas') : ''; } stars(); if (!sheetOpen()) { pick(now); const T = live.tracks.get(st.track); if (st.res && T && !T.miss && now - st.res.t > 12000) return ask(); if (st.lg && now - st.lg.t > 9000) settle(true); const W = !live.text && doubt(now); if (W) { live.ocr = true; readWest(W).catch(e => console.warn(e)).finally(() => { live.ocr = false; W.askAt = performance.now(); }); } else if (live.text && !live.ocr && !comparing()) { live.ocr = true; const t0 = performance.now(); readText().catch(e => console.warn(e)).finally(() => { live.ocr = false; live.took = Math.round(performance.now() - t0); }); } }
}
/** Dónde está ahora una carta vista en el último fotograma analizado. */
const here = (q, a = live.at) => q.map(p => [p[0] + flow.x - a[0], p[1] + flow.y - a[1]]);
const wide = t => { const q = t.quad, a = innerWidth, b = innerHeight; return (Math.hypot((q[1][0] - q[0][0]) * a, (q[1][1] - q[0][1]) * b) + Math.hypot((q[2][0] - q[3][0]) * a, (q[2][1] - q[3][1]) * b)) / 2; };
/** Delante hay una carta que no se reconoce y no es la de la ficha: lo de arriba no puede pasar por suyo. Primero se atenúa y luego se quita. */
function other(now, back) {
  const big = !back && live.unknown.some(q => Math.hypot((q[1][0] - q[0][0]) * innerWidth, (q[1][1] - q[0][1]) * innerHeight) > innerWidth * .45 && q.every(p => p[0] > -.05 && p[0] < 1.05)); if (big) live.oddAt = now;
  if (back || now - (live.oddAt || -1e9) > 1200) { live.odd = 0; return false; } live.odd ||= now; if (live.tracks.has(st.track) && !live.tracks.get(st.track).miss) return false;
  const T = now - live.odd; if (st.card) { if (!st.track) return false; if (T > 700) $('panel').classList.add('old'); if (T > 3000 && $('pad').hidden && !(st.ask && !st.read)) hide(true); return true; }
  if (T < 5000) return false; say(FOREIGN); return true;
}
/** Este visor solo sabe de Pokémon. Las de One Piece se escanean y se revisan en Vitrina. */
if (new URLSearchParams(location.search).has('vitrina')) $('home').hidden = false;
$('status').addEventListener('click', e => { if ($('status').textContent !== FOREIGN) return; e.stopPropagation(); location.href = 'vitrina/?escanear'; });
/** Al sacar una carta de la carpeta para girarla se ven las de al lado y su ficha se cierra: si lo siguiente que se enseña de cerca es un dorso, es el suyo. */
function turned(now) {
  const p = st.past; if (!p || st.card) return; if (now - p.at > 12000) { st.past = null; return; }
  const b = backs()[0]; if (!b || wide(b) < innerWidth * .4 || !$('pad').hidden) return; Object.assign(st, p.S, { front: now }); $('panel').classList.remove('old'); show(p.card, true);
}
/** Qué carta va en la ficha de arriba: la que domina la imagen, o la que se ha tocado. */
function pick(now) {
  turned(now);
  const l = [...live.tracks.values()].filter(t => !t.back && t.n > 1 && !t.miss).map(t => ({ t, w: wide(t) })).sort((a, b) => b.w - a.w); if (!l.length) { const b = backs()[0]; if (other(now, b)) return; if (b?.far) say('Acerca la carta para ver el desgaste'); else if (!st.card) say(b ? '' : HINT); else if (b) { if (wide(b) > innerWidth * .3) $('panel').classList.remove('old'); say(''); } return; }
  live.odd = 0; const seen = l.some(x => x.t.id === st.track), away = !!st.card && !!st.track && !seen && !(backs()[0] && wide(backs()[0]) > innerWidth * .3) ? now - st.front : 0; if (seen) st.front = now; $('panel').classList.toggle('old', away > 700); hint();   // lo de arriba ya no es la carta que se ve
  if (!st.card) say(l.length > 1 ? 'Toca la que te interese' : st.skip && l[0].t.opts[0].key === st.skip.k ? 'Tócala para volver a abrirla' : HINT); else say('');
  if (st.card && l.length > 1 && $('pad').hidden && away > (st.ask && !st.read ? 5000 : 1500)) { hide(true); return; }   // se ha pasado a otras cartas: la que se tocó ya no pinta nada arriba
  if (st.ask && !st.read || st.pinned || !$('pad').hidden) return;
  if (st.card && l.length > 2 && l[0].w < innerWidth * .42) { live.grid ||= now; if (now - live.grid > 1200 && !l.some(x => x.t.id === st.track && now - live.since < 4000)) { hide(true); return; } } else live.grid = 0;   // de vuelta a la vista de varias cartas, la ficha anterior sobra
  const mid = ({ t }) => { const q = t.quad, X = q.map(p => p[0]), Y = q.map(p => p[1]); return Math.min(...X) < .5 && Math.max(...X) > .5 && Math.min(...Y) < .46 && Math.max(...Y) > .46; };
  const a = l.find(x => x.w > innerWidth * .45 && mid(x)) || l.find(x => x.t.part > .6); if (!a) { live.prim = null; return; }   // una que solo asoma por el borde no se abre sola
  if (l.some(x => x !== a && x.w > a.w * .72) && a.w < innerWidth * .45) { live.prim = null; return; }
  if (st.skip && st.skip.k === a.t.opts[0].key) { if (now - st.skip.t < 4000) { st.skip.t = now; return; } st.skip = null; }
  if (live.prim !== a.t.id) { live.prim = a.t.id; live.since = now; } if (st.track === a.t.id && st.card) return;
  if (st.card && a.t.opts.some(o => o.set === st.card.set && normNum(o.num) === normNum(st.card.num))) { st.track = a.t.id; a.t.card ??= st.card; if (st.res) st.res.id = a.t.id; return; }
  if (now - live.since > (st.card && live.tracks.has(st.track) ? 300 : 80)) focus(a.t);
}
/** Lleva una carta a la ficha. Si hay varias ediciones posibles, lee el texto para decidir. */
function focus(t) {
  st.track = t.id; st.shot = snap(t); navigator.vibrate?.(30); live.psa = 2; votes.clear(); show(t.card || t.opts[0]); if (t.ask && st.typed !== st.card.key) { st.tag = [...(t.V || [])]; asked(t.ask); } const m = live.memo.get(idOf(t.opts[0]));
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
    const body = await textLang(card, TEXT_ZONES[0]), n = add(body), all = R.text.en + R.text.es; if (n >= 2 || all >= 3) west(1.6); else if (!named && h < 1 && n < .9 && w > 330 && head.junk + body.junk > 45) for (const o of R.opts) if (o.lang === 'ja') o.pts += .8;
    if (done()) return;
    if (R.n >= 3 && all >= 1.5 && R.opts.filter(o => o.lang !== 'ja').length === 1) { west(3); if (done()) return; }   // letra latina aquí y allá en tres lecturas y ninguna otra edición occidental: no hace falta insistir
    if (R.n >= 6 || performance.now() - R.t > 12000) { R.opts.sort((a, b) => b.pts - a.pts); ask(); }
    return;
  }
  const g = st.lg, N = ['en', 'es'].map(l => byId(l, st.card.set, st.card.num)?.name || ''), two = N[0] !== N[1] && N[1] && byId('es', st.card.set, st.card.num).src === 'es', z = (two ? [2, 0, 1] : [0, 1, 2])[g.n % 3], r = await textLang(card, TEXT_ZONES[z]); if (st.lg !== g) return;
  if (z === 2 && two) { const [a, b] = N.map(n => codeScore(r.txt, n)); if (Math.max(a, b) > .7 && Math.abs(a - b) > .2) g[a > b ? 'en' : 'es'] += 3; }   // «Jirachi Luminoso» o «Shining Jirachi»
  g.en += r.en; g.es += r.es; g.n++; if (g.words) { g.en += 1.3 * wordHits(r.txt, g.words.en); g.es += 1.3 * wordHits(r.txt, g.words.es); } if (!settle() && (g.n >= 5 || performance.now() - g.t > 9000)) settle(true);
}
/* Idioma y edición sin leer: la carta se compara con las imágenes de catálogo donde esas imágenes son distintas. Es mucho más rápido que leer el texto, que queda para cuando falta alguna imagen. */
let printer;
const own = c => c?.img && c.src === c.lang ? c.img + '/high.webp' : '';
function prepare(t) {
  st.pr = null; if (!st.res && !st.lg) return; const P = [];
  for (const o of (st.res ? st.res.opts : [st.card]).slice(0, 5)) for (const l of o.lang === 'ja' ? ['ja'] : ['en', 'es']) { const c = byId(l, o.set, o.num), url = own(c); if (url) P.push({ c, k: o.lang === 'ja' ? 'ja' : o.set + '|' + normNum(o.num), l, url }); }
  const O = st.res?.opts || [], ja = o => o.lang === 'ja', lg = O.some(ja) && !O.every(ja) && O.some(o => ja(o) && !own(byId('ja', o.set, o.num))) ? { n: 0, s: 0 } : null;   // alguna japonesa sin foto que se pueda leer: el idioma lo dice el texto
  if (P.length < 2 && !lg) return; st.pr = { P, lg, n: 0, w: 0, base: 0, sum: new Map(), t: performance.now(), t0: performance.now(), key: t.id + P.map(p => p.url).join() };
  printerOn(); printer.postMessage({ urls: P.map(p => p.url) });
}
function printerOn() {
  if (!printer) { printer = new Worker('js/print-worker.js', { type: 'module' }); printer.onerror = () => { live.printing = false; st.pr = null; }; printer.onmessage = ({ data: m }) => { live.printing = false; if (m.check) { if (st.card && own(st.card) === m.check && !st.res) { (st.doubt ??= new Doubt).add(m.z); if (m.lost) st.doubt.n = 99; paint(); } return; } const R = st.pr; if (!R || m.key !== R.key) return; if (m.tongue) return spoken(R, m.tongue); if (m.lost) { st.pr = null; return; } if (m.r) { R.n++; R.w = m.r.w; R.base += m.r.base; for (const [i, j, n, a, b, t] of m.r.pairs) { const x = R.sum.get(i + ',' + j) || [n, 0, 0, 0]; x[1] += a; x[2] += b; x[3] += t; R.sum.set(i + ',' + j, x); } judge(R); } }; }
}
/** Mientras la comparación tenga posibilidades, el lector de texto espera: los dos a la vez se estorban. */
const comparing = () => !!st.pr && (st.res || st.lg) && performance.now() - st.pr.t < 3500;
/** La carta de la ficha se sigue buscando aunque solo se enseñe un trozo de ella. */
function hint() { const t = live.tracks.get(st.track), c = st.card, k = c && (t?.src || [c.lang, c.set, c.num]), id = c ? k.join('/') + c.key : ''; if (id === live.hint) return; live.hint = id; eye?.postMessage({ hint: k || null, url: c ? refUrl({ card: c }) : '' }); }
/* Señales de falsa: con la edición y el idioma ya claros, la carta se compara con su imagen oficial. */
const toCheck = () => { const t = st.card && !st.res && !st.lg && own(st.card) && live.tracks.get(st.track); return t && !t.back && !t.miss && t.n > 2 && t.part > .98 && !(t.crisp && t.crisp < (t.best || 0) * .8) && (st.doubt?.n || 0) < 10 && (st.looks > 1 || live.tagged === Infinity) && t; };   // antes se mira si hay una pegatina tapando algo
function checkFake(t) {
  if (t.miss || live.tracks.get(st.track) !== t || !st.card) return; const w = wide(t) * full.width / innerWidth, url = own(st.card); if (w < 330 || !url || performance.now() - (live.checked || 0) < 250) return; const c = cut(t, w); if (!c) return;
  live.checked = performance.now(); live.printing = true; printerOn(); printer.postMessage({ check: url, skip: t.cover, ...c }, [c.buf]);
}
/** Si lleva un rato desenfocada, se vuelve a enfocar sola; si sigue igual, casi siempre es por estar demasiado cerca. */
function sharp(now) {
  const t = live.tracks.get(st.track) || backs()[0]; if (!t || t.miss || !t.crisp || t.crisp > .3) { live.blur = 0; if (live.near) { live.near = false; $('near').hidden = true; } return; }
  live.blur ||= now; if (now - live.blur < 900) return;
  if (now - (live.refocus || 0) > 3500 && cam.focus.includes('single-shot')) { live.refocus = now; const q = t.quad, x = q.reduce((a, p) => a + p[0], 0) / 4, y = q.reduce((a, p) => a + p[1], 0) / 4; focusAt(Math.max(.1, Math.min(.9, x)), Math.max(.1, Math.min(.9, y))); }
  if (now - live.blur > 2200 && !live.near) { live.near = true; $('near').hidden = false; }
}
const toPrint = () => { const t = st.pr && (st.res || st.lg) && live.tracks.get(st.track); return t && !t.back && !t.miss && t.n > 1 && t.part > .6 && t; };
function comparePrints(t) {
  if (!st.pr || t.miss || live.tracks.get(st.track) !== t) return; const w = wide(t) * full.width / innerWidth; if (w < 210) { st.pr.t = performance.now(); return; }
  const c = cut(t, w); if (!c) return; live.printing = true; if (st.pr.lg) { printer.postMessage({ tongue: true, key: st.pr.key, ...c }, [c.buf]); return; } printer.postMessage({ id: t.id, key: st.pr.key, urls: st.pr.P.map(p => p.url), ...c }, [c.buf]);
}
/** Recorte de la carta en grande para los analizadores. */
function cut(t, w) {
  const q = px(t.quad, full), X = q.map(p => p[0]), Y = q.map(p => p[1]), m = w * .04, x0 = Math.max(0, Math.floor(Math.min(...X) - m)), y0 = Math.max(0, Math.floor(Math.min(...Y) - m)), W = Math.min(full.width, Math.ceil(Math.max(...X) + m)) - x0, H = Math.min(full.height, Math.ceil(Math.max(...Y) + m)) - y0; if (W < 100 || H < 100) return null;
  return { w: W, h: H, quad: q.map(p => [p[0] - x0, p[1] - y0]), buf: fx.getImageData(x0, y0, W, H).data.buffer };
}
/** Dos redes miran el nombre y el texto: ¿japonesa u occidental? Con eso claro, lo que quede (edición, inglés o español) sigue por lo de siempre. */
function spoken(R, l) {
  const L = R.lg, t = live.tracks.get(st.track), S = st.res; if (!L || !t || !S) return; L.n++; if (l.length) { L.k = (L.k || 0) + 1; L.s = L.s * .85 + l.reduce((a, v) => a + Math.max(-5, Math.min(5, v)), 0); }
  if (!(Math.abs(L.s) >= (L.k > 1 ? 4 : 6))) { if (L.n > 12) { R.lg = null; if (R.P.length < 2) st.pr = null; } return; }
  const J = L.s > 0, O = S.opts.filter(o => (o.lang === 'ja') === J); if (!O.length) { R.lg = null; return; } S.opts = O; st.jp = J; st.pr = null;
  if (O.length > 1) { if (!O.some(o => o.key === st.card?.key)) { show(O[0], true); $('langs').dataset.auto = 'leyendo'; } if (!J) prepare(t); return; }   // entre japonesas del mismo dibujo decide el número, que lo lee readFrame
  decided(t, O[0], S); if (st.lg) prepare(t);   // occidental: falta ver si es inglesa o española
}
/** Ya se sabe qué carta es. */
function decided(t, c, S) { st.res = null; t.card = c; t.text = S.text; if (c.key !== st.card.key) show(c, true); st.jp = c.lang === 'ja'; autoLang(c, S.text); if (st.jp) remember(); label(t); paint(); }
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
    decided(t, S.opts[0], S); if (!st.lg) return;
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
/** La misma carta en inglés y en español: comparten precio, etiqueta leída y todo lo aprendido, aunque se cambie de idioma a media página. */
const idOf = c => (c.lang === 'ja' ? 'ja|' : 'w|') + c.set + '|' + normNum(c.num);
const prices = new Map(); let loading = 0; const queue = [];
function priceOf(c) {
  const p = prices.get(idOf(c)); if (p) return p; const n = { s: 'espera' }; prices.set(idOf(c), n); queue.push([c, n]); pump(); return n;
}
function pump() { while (loading < 4 && queue.length) { const [c, n] = queue.shift(); loading++; fetchPrice(c).then(p => { n.s = 'ok'; n.v = p.variants[0]?.price?.trend ?? p.variants.find(v => v.price?.trend)?.price.trend ?? null; }).catch(() => { n.s = 'mal'; setTimeout(() => prices.delete(idOf(c)), 8000); }).finally(() => { loading--; pump(); for (const t of live.tracks.values()) if (t.n > 1) label(t); stars(); }); } }
function label(t) {
  if (t.back) { if (!t.el) { t.el = el('span', { className: 'tag' }); $('tags').append(t.el); } const r = t.res, txt = r?.ready ? 'Dorso: ' + LEVELS[r.level].toLowerCase() : t.far ? 'Dorso' : 'Mirando el dorso…'; if (t.el.textContent !== txt) t.el.textContent = txt; t.el.classList.toggle('worn', !!r?.ready && r.level > 0); t.el.hidden = !!st.card; t.el.classList.toggle('off', t.miss > 0); return; }
  const c = t.card || t.opts[0], p = priceOf(c), txt = p.s === 'ok' ? (p.v == null ? 'Sin precio' : (t.card || t.opts.length === 1 ? '' : '≈ ') + eur(p.v)) : p.s === 'mal' ? c.name : '…';
  if (!t.el) { t.el = el('button', { className: 'tag', onclick: () => { st.pinned = true; st.skip = null; st.ask = ''; $('pad').hidden = true; dock(); focus(t); } }); $('tags').append(t.el); }
  const a = t.ask && p.v && !(st.card && st.track === t.id) ? t.ask.v : 0, s = a && t.ask.sure ? farSays(t, a) : '', say = a ? (t.ask.sure ? 'piden ' : '¿') + corto(a).replace(',00', '') + (t.ask.sure ? '' : '?') : '';   // leído pero sin seguridad: se enseña con interrogante y sin color
  if (t.txt !== txt + say + s) { t.txt = txt + say + s; t.el.replaceChildren(...(a ? [el('b', { textContent: say })] : []), txt); if (a) t.el.firstChild.dataset.v = s; } t.el.ariaLabel = [c.name, txt, say, s && SAYS[s].toLowerCase()].filter(Boolean).join(', '); t.v = p.v ?? 0; const on = !!st.card && (st.track === t.id || live.tracks.size === 1 && t.opts[0].key === st.card.key); t.el.classList.toggle('sel', on); t.el.dataset.v = on ? $('verdict').dataset.v : ''; t.el.classList.toggle('off', t.miss > 0); t.el.hidden = on && live.tracks.size === 1;   // el precio ya está arriba: no se repite encima de la carta
}
/** Con varias a la vista, destaca la de más valor. */
function stars() { const l = [...live.tracks.values()], m = Math.max(0, ...l.map(t => t.v || 0)); for (const t of l) t.el?.classList.toggle('best', l.length > 1 && m > 0 && t.v === m); }
/* desgaste, por detrás y por delante: se acumulan miradas de cerca y de lejos y se marca lo que se repite */
const LEVELS = ['Sin marcas grandes', 'Desgaste leve', 'Desgaste claro', 'Desgaste fuerte'];
let wearer;
const refUrl = t => t.back ? new URL(t.ja ? 'data/dorso-ja.webp' : 'data/dorso.webp', document.baseURI).href : (c => (c.img || c.ref) ? (c.img || c.ref) + '/low.webp' : '')(t.card || t.opts[0]);
const far = () => { if (st.card) wearLine(); for (const t of backs()) { t.far = wide(t) * full.width / innerWidth < 460; label(t); } };
function look(now, t) {
  if (sheetOpen() || t.miss || live.tracks.get(t.id) !== t || now - (t.looked || 0) < 60 || t.crisp && t.crisp < (t.best || 0) * .75) return; const w = wide(t) * full.width / innerWidth, url = refUrl(t); if (w < 460 || !url) return;
  const q = px(t.quad, full), X = q.map(p => p[0]), Y = q.map(p => p[1]), m = w * .05, x0 = Math.max(0, Math.floor(Math.min(...X) - m)), y0 = Math.max(0, Math.floor(Math.min(...Y) - m)), W = Math.min(full.width, Math.ceil(Math.max(...X) + m)) - x0, H = Math.min(full.height, Math.ceil(Math.max(...Y) + m)) - y0; if (W < 100 || H < 100) return;
  if (!wearer) { wearer = new Worker('js/wear-worker.js', { type: 'module' }); wearer.onerror = () => { live.wearing = false; }; wearer.onmessage = ({ data: { id, r, c, url } }) => { live.wearing = false; const t = live.tracks.get(id) || live.gone.get(id); if (!t) return; if (c !== undefined && t.cen?.url === url) t.cen.add(c); looked(t, r); centered(t); }; }
  const P = t.part >= .98 && w >= 500 && !t.ja && !(t.cen?.url === url && t.cen.done) && !(!t.back && (t.card || t.opts[0]).lang === 'ja' && !(t.card || t.opts[0]).img) ? plan(url) : null;
  if (P && t.cen?.url !== url) { t.cen = new Center(P.f); t.cen.url = url; }
  const d = fx.getImageData(x0, y0, W, H); t.looked = now; t.look = [t.quad, x0, y0, full.width, full.height]; live.wearing = true; wearer.postMessage({ id: t.id, w: W, h: H, front: !t.back || t.ja, back: !!t.back, part: t.part < .98, ref: url, plan: P, quad: q.map(p => [p[0] - x0, p[1] - y0]), buf: d.data.buffer }, [d.data.buffer]);
}
/** Llega una mirada: se suma a las anteriores y se cuenta en la ficha. */
function looked(t, r) {
  if (r) { tighten(t, r.quad, r.found); t.res = t.wear.add(uncover(r, t.cover)).result(); }
  if (!t.back) { if (st.track === t.id && st.card && t.res) { st.wear = { ...st.wear, front: t.res }; st.keep = { ...st.keep, front: { key: t.opts[0].key, wear: t.wear, cen: t.cen, res: t.res } }; paint(); } return; }
  if (!r) return; label(t); if (t.res.ready && st.card && performance.now() - (st.front || -1e9) < 30000 || t.mine && t.mine === st.card?.key) { t.mine = st.card.key; st.wear = { ...st.wear, back: t.res }; st.keep = { ...st.keep, back: { wear: t.wear, cen: t.cen, ja: t.ja } }; paint(); }
}
const seenFront = () => !!st.wear?.front?.ready, wearLevel = () => Math.max(st.wear?.back?.level || 0, seenFront() ? st.wear.front.level : 0);
/** Avisos de carta falsa ya confirmados. Que no haya ninguno no quiere decir que sea auténtica. */
const doubts = () => { const r = st.doubt?.result(); return r ? [r.hp && 'los PS no son los de la carta oficial', r.metal && 'colores de carta metálica o dorada: en los sobres no salen'].filter(Boolean) : []; };
/** Casilla de estado: título, valor y color. */
const cell = (id, small, big, s) => { const [a, b] = $(id).children; if (a.textContent !== small) a.textContent = small; if (b.textContent !== big) { b.textContent = big; pop(b); } $(id).dataset.s = s; };
/** Centrado de cada cara, a la ficha: el dorso, solo si se ha girado la misma carta. */
function centered(t) {
  const c = t.cen?.result(); if (!c || !st.card || (t.back ? t.mine !== st.card.key && !(performance.now() - (st.front || -1e9) < 30000) : st.track !== t.id)) return;
  const k = t.back ? 'back' : 'front', o = st.cen?.[k]; if (o?.url === t.cen.url) { c.h ||= o.h; c.v ||= o.v; c.worst = Math.max(...[c.h, c.v].filter(Boolean).flat()); }   // al volver a encuadrar no se pierde lo ya medido
  c.url = t.cen.url; if (t.back) t.mine = st.card.key; st.cen = { ...st.cen, [k]: c }; centerLine();
}
const pct = c => [c.h && c.h.map(Math.round).join('/') + ' izq./dcha.', c.v && c.v.map(Math.round).join('/') + ' arriba/abajo'].filter(Boolean).join(' y ');
/** Tolerancia de PSA para un 10: 55/45 delante y 75/25 detrás. La medida baila cerca de un punto: a menos de eso, «justo». */
function centerLine() {
  const { front: f, back: b } = st.cen || {}, P = $('pCenter'); P.className = ''; if (!st.card || st.res || !f && !b) { P.textContent = 'Centrado: pon la carta entera, plana y de cerca.'; cell('cCenter', 'CENTRADO', '—', 'nada'); return; }
  const over = Math.max(f ? f.worst - 55 : -99, b ? b.worst - 75 : -99), whole = f?.h && f.v, s = over > 1.5 ? 'mal' : over > -1.5 ? 'ojo' : whole ? 'ok' : '';
  P.textContent = 'Centrado: ' + [f && 'delante ' + pct(f), b && 'detrás ' + pct(b), over > 1.5 ? 'fuera del margen de PSA 10' : over > -1.5 ? 'justo para PSA 10' : whole ? 'dentro del margen de PSA 10' : ''].filter(Boolean).join(' · ') + '.'; P.dataset.s = s;
  const side = f && !(b && b.worst - 75 > f.worst - 55) ? f : b, w = [side.h, side.v].filter(Boolean).sort((x, y) => Math.max(...y) - Math.max(...x))[0], n = Math.round(Math.max(...w)); cell('cCenter', 'CENTRADO', `${n}/${100 - n}`, s);
}
/** Precio escrito en una etiqueta o un post-it de la carta. Hace falta leer lo mismo varias veces para darlo por bueno; se puede corregir tocándolo. */
let tagger;
/** Ancho de la carta en px de la cámara, que es lo que decide si se lee una etiqueta; el de la pantalla no dice nada. */
const grain = t => wide(t) / innerWidth * Math.min(1440, view()[2]);
const toTag = now => { if (live.tagging) return null; const t = st.card && live.tracks.get(st.track); return t && !st.load && !t.back && !t.miss && t.n > 2 && (!(st.looks > 2) || st.typed !== st.card.key && $('pad').hidden && !(st.ask && !st.read)) && now - (live.tagged || 0) > (st.read && st.sure ? 1500 : 200) && grain(t) > 130 ? t : null; };
/** Con varias cartas a la vista se miran todas las que quepan en cada pasada, también con una abierta: antes las que ya han enseñado un precio. */
const toFar = now => { if (live.tagging || now - (live.farAt || 0) < 150) return null; const l = [...live.tracks.values()].filter(t => !t.back && !t.miss && t.n > 1 && t.part > .9 && !t.ask?.sure && !(st.card && t.id === st.track) && grain(t) > 130 && now - (t.eyed || 0) > 250 && ((t.eyes || 0) < (t.V?.some(Boolean) ? 9 : 3) || now - t.eyed > 5000)).sort((a, b) => turn(a) - turn(b)); return l.length ? l.slice(0, Math.max(1, Math.min(6, Math.round(220 / (live.each || 110))))) : null; };
const turn = t => (t.eyes || 0) - (t.V?.some(Boolean) ? 1.5 : 0);
function farSeen(m) {
  const t = live.tracks.get(m.id) || live.gone.get(m.id); if (!t || st.card && t.id === st.track) return; const V = t.V ||= [], worth = priceOf(t.card || t.opts[0]).v; V.push(sense(m.r, worth)); if (V.length > 7) V.shift();
  const o = agree(V, worth); if (o) { t.ask = o; if (live.tracks.has(m.id)) label(t); }
}
/** Etiqueta leída pero sin color porque la japonesa del mismo dibujo daría otro veredicto: se lee el texto de la carta para descartarla. */
const doubt = now => !st.card && !live.ocr && ocrReady() && !comparing() && [...live.tracks.values()].find(t => !t.back && !t.miss && t.n > 3 && t.ask?.sure && !t.card && !t.west && (t.asks || 0) < 3 && now - (t.askAt || 0) > 1200 && t.opts.some(o => o.lang === 'ja') && t.opts.some(o => o.lang !== 'ja') && t.opts.slice(0, 4).every(o => priceOf(o).s === 'ok') && !farSays(t, t.ask.v));
async function readWest(t) {
  t.asks = (t.asks || 0) + 1; follow(); const [x, y, w, h] = view(), q = here(t.quad, t.at).map(p => [x + p[0] * w, y + p[1] * h]), X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.max(0, Math.min(...X) - 4 | 0), y0 = Math.max(0, Math.min(...Y) - 4 | 0), c = canvas(Math.max(...X) + 4 - x0 | 0, Math.max(...Y) + 4 - y0 | 0), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(video, -x0, -y0);   // directo de la cámara, a su resolución
  const card = straight(c, g, q.map(p => [(p[0] - x0) / c.width, (p[1] - y0) / c.height]), 700), o = t.opts.find(o => o.lang !== 'ja'), name = o.name.replace(/ (ex|gx|v|vmax|vstar)$/i, ''), words = await langWords(o.set, o.num).catch(() => null); let n = 0; if (!card) return;
  // el nombre entero en letra latina, o 4 puntos de palabras en una sola vuelta: de 31 japonesas de prueba la que más saca es 3
  for (const z of [1, 0, 2]) { if (n >= 4 || t.miss) break; const r = await textLang(card, TEXT_ZONES[z]), named = z === 2 && name.length > 4 && /^[a-z .'-]+$/i.test(name) && codeScore(r.txt, name) >= .78; n += r.en + r.es + (named ? 4 : 0) + 1.3 * (words ? Math.max(wordHits(r.txt, words.en || []), wordHits(r.txt, words.es || [])) : 0); }
  if (n < 4) return; t.west = true; t.opts = t.opts.filter(o => o.lang !== 'ja'); if (live.tracks.get(t.id) === t) label(t);
}
/** Veredicto de lejos: si dos ediciones posibles lo tienen distinto, no se pinta ninguno. */
const farSays = (t, a) => { const P = (t.card ? [t.card] : t.opts.slice(0, 4)).map(priceOf); if (P.some(p => p.s === 'espera')) return ''; const l = P.filter(p => p.v).map(p => compensa(a, p.v, st.pct)); return !l.length || l.some(x => x !== l[0]) ? '' : l[0] ? 'si' : 'no'; };
/** Qué trozo de una imagen de W × H hace falta para leer lo que lleve pegado una carta con las esquinas en `q`. */
function spot(q, W, H) {
  const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4, w = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2, a = Math.atan2(q[1][1] + q[2][1] - q[0][1] - q[3][1], q[1][0] + q[2][0] - q[0][0] - q[3][0]), r = w * 1.45, x0 = Math.max(0, Math.floor(cx - r)), y0 = Math.max(0, Math.floor(cy - r));
  return { box: [x0, y0, Math.min(W, Math.ceil(cx + r)) - x0, Math.min(H, Math.ceil(cy + r)) - y0], at: { cx: cx - x0, cy: cy - y0, w, a } };
}
function sendTags(from, l, S, key, lim) {
  live.tagging = true; if (!tagger) { tagger = new Worker('js/tag-worker.js', { type: 'module' }); tagger.onerror = () => { live.tagging = false; live.tagged = live.farAt = Infinity; }; tagger.onmessage = tagSeen; }
  Promise.all(S.map(o => createImageBitmap(from, ...o.box))).then(B => tagger.postMessage({ key, lim, l: l.map((t, i) => ({ id: t.id, bmp: B[i], at: S[i].at })) }, B)).catch(() => { live.tagging = false; });
}
function readTag(t, now) {
  if (live.tagging || live.tracks.get(t.id) !== t || !st.card || t.id !== st.track) return;   // se ha abierto otra carta entre medias
  live.tagged = now; sendTags(full, [t], [spot(px(t.quad, full), full.width, full.height)], st.card.key, live.tracks.size > 1 ? .1 : null);
}
/** De lejos no se espera al reconocedor: los recortes salen directamente de la cámara, donde está ahora cada carta. */
function readFar(now) {
  if (sheetOpen() || document.hidden || !video.videoWidth || video.readyState < 2) return; const l = toFar(now); if (!l) return; follow(); const [x, y, w, h] = view();
  live.farAt = now; for (const t of l) { t.eyes = (t.eyes || 0) + 1; t.eyed = now; } sendTags(video, l, l.map(t => spot(here(t.quad, t.at).map(p => [x + p[0] * w, y + p[1] * h]), video.videoWidth, video.videoHeight)), 'lejos', live.tracks.size > 1 ? .1 : null);
}
/** Una pegatina sobre la carta: lo ya mirado debajo de ella se descarta; el resto vale. */
function covered(t, z) {
  st.looks = (st.looks || 0) + 1; if (!t) return; if (!z || z[2] < 0 || z[0] > 1 || z[3] < 0 || z[1] > 1) { if (t.cover && ++t.bare > 5) t.cover = null; return; }
  t.bare = 0; if (!t.cover) { st.doubt = null; t.res = t.wear.n ? t.wear.forget(z).result() : null; if (st.wear?.front) st.wear.front = t.res; } t.cover = z;
}
function tagSeen({ data: m }) {
  live.tagging = false; if (m.error) { console.warn(m.error); live.tagged = live.farAt = Infinity; return; } live.each = m.ms / m.l.length; if (m.key === 'lejos') return m.l.forEach(farSeen); Object.assign(m, m.l[0]); if (!st.card || m.key !== st.card.key || m.id !== st.track) return; covered(live.tracks.get(m.id), m.r?.boxes?.[0]); if (st.typed === m.key || st.ask && !st.read || !$('pad').hidden) return;
  const V = st.tag ||= []; V.push(sense(m.r, price()?.trend)); if (V.length > 9) V.shift(); live.tagMs = Math.round(m.ms); const o = agree(V, price()?.trend); if (!o) return; const v = o.v, was = st.read === v && st.sure, same = st.sure === (o.sure || was); st.sure = o.sure || was; const T = live.tracks.get(m.id); if (T) T.ask = { v, sure: st.sure };
  if (st.read === v && same) return; asked({ v, sure: st.sure });
}
const asked = ({ v, sure }) => { st.read = v; st.sure = sure; st.ask = Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ','); paint(); };
/** Resumen corto: dónde está cada marca se ve dibujado sobre la carta. */
const zones = r => [r.folds.length && (r.folds.length > 1 ? r.folds.length + ' dobleces' : 'doblez en ' + NAMES[r.folds[0].part]), r.marks.length && (r.marks.length > 2 || r.folds.length && r.marks.length > 1 ? r.marks.length + ' zonas blancas' : r.marks.map(m => NAMES[m.part]).sort().join(' y '))].filter(Boolean).join(' y ');
const SHORT = ['Bien', 'Leve', 'Claro', 'Fuerte'], TONE = ['ok', 'ojo', 'mal', 'mal'];
function wearLine() {
  const { back: b, front: f } = st.wear || {}, P = $('pWear'), T = live.tracks.get(st.track), B = backs()[0], busy = t => wide(t) * (full.width / innerWidth) < 460 ? 'Acércala' : 'Mirando'; if (!st.card) return;
  const front = seenFront(); cell('cFront', 'DELANTE', front ? SHORT[f.level] : T ? busy(T) : st.track ? 'Mirando' : '—', front ? TONE[f.level] : 'nada'); cell('cBack', 'DETRÁS', b ? SHORT[b.level] : B ? busy(B) : st.track ? 'Gírala' : '—', b ? TONE[b.level] : 'nada');
  const side = (n, r) => `${n}: ${r.level ? `${LEVELS[r.level].toLowerCase()} (${zones(r)})` : 'sin marcas a la vista'}${r.view < .8 ? ', falta parte por ver' : r.veil ? ', pero la funda brilla y tapa parte del filo: inclínala' : ''}.`;
  P.textContent = [front && side('Delante', f), b && side('Detrás', b), wearLevel() > 1 && 'Compara con DESDE, no con VALE.', front && !f.level && 'Una esquina levantada no se nota con la cámara: pásale el dedo.', b && !b.level && b.light && 'Sobre fondo oscuro se ve mejor.', !front && !b && 'Desgaste: acerca la carta y luego gírala.'].filter(Boolean).join(' '); P.dataset.s = wearLevel() ? TONE[wearLevel()] : '';
  const d = doubts(), r = st.doubt?.result(), no = !own(st.card) || st.doubt?.n >= 99, F = $('pFake'); F.dataset.s = d.length ? 'mal' : '';
  cell('cFake', 'FALSA', d.length ? 'Sospecha' : no ? 'A mano' : r?.ready ? 'Sin avisos' : st.track ? 'Mirando' : '—', d.length ? 'mal' : r?.ready && !no ? '' : 'nada');
  const seen = [front && f.level, b && b.level].filter(l => l != null && l !== false), top = Math.max(0, ...seen), half = seen.length === 1 && !top && !b, C = $('pCond'), say = d.length ? '¿Falsa?' : half ? 'Gírala' : seen.length ? SHORT[top] : T ? busy(T) : st.track ? 'Mirando' : '—';
  if (C.textContent !== say) { C.textContent = say; pop(C); } queueMicrotask(fit); C.classList.toggle('long', say.length > 6); $('kState').textContent = seen.length === 1 ? 'ESTADO 1/2' : 'ESTADO'; $('pState').dataset.s = d.length ? 'mal' : seen.length && !half ? TONE[top] : 'nada';   // un frente limpio no basta para decir «Bien»: casi todo el desgaste se ve por detrás
  F.textContent = (d.length ? 'Posible falsa: ' + d.join('; ') + '. ' : no ? `Falsa: no hay imagen oficial${st.card.lang === 'es' ? ' en español' : ''} para compararla. ` : r?.ready ? r.seen[0] ? 'Falsa: los PS y los colores cuadran con la oficial, pero eso no la garantiza. ' : 'Falsa: algo tapa los PS y no los he podido comparar; los colores cuadran. ' : '') + 'Compruébalo a mano: relieve al pasar la uña en las especiales, brillo que cambia de color al inclinarla y texto nítido.';
}
/** El análisis encaja el borde mejor que el reconocedor: la diferencia se aplica al marco, sin saltos. */
function tighten(t, quad, found) {
  const [was, x0, y0, W, H] = t.look; t.fix = quad.map((p, i) => [(p[0] + x0) / W - was[i][0], (p[1] + y0) / H - was[i][1]].map((d, k) => { const f = t.fix?.[i][k] || 0, sure = !found || found[k ? (i < 2 ? 0 : 2) : i === 1 || i === 2 ? 1 : 3]; return sure ? Math.max(-.045, Math.min(.045, f + d * .6)) : f * .6; }));   // un lado que no se ha visto no corrige nada: su corrección se va olvidando
}
/** Marcas sobre la carta. Los letreros, solo de lo más importante: el resto ya se ve dibujado. */
function drawWear(t, q, W, H, a) {
  const M = homography(q), mid = at(M, .5, .5), used = [], top = box.top, low = H - box.dock - 14; lx.font = '700 12px system-ui,sans-serif'; lx.textBaseline = 'middle';
  const line = (pts, w, c) => { lx.strokeStyle = c; lx.lineWidth = w; lx.beginPath(); pts.forEach((p, i) => i ? lx.lineTo(...p) : lx.moveTo(...p)); lx.stroke(); }, col = t.res.level > 1 ? '#ff8a3d' : '#ffd54a';
  const runs = []; for (const m of t.res.marks) { const c = m.cells.slice().sort((x, y) => x - y); let r = null; for (const k of c) { if (r && k - r[1] < 2) r[1] = k; else runs.push(r = [k, k]); } }
  for (const [x, y] of runs) { const pts = []; for (let k = x; k <= y; k++) for (const h of k === x ? [-.5, 0, .5] : [0, .5]) { const p = cellAt(k, h); pts.push(at(M, p.x, p.y)); } lx.globalAlpha = .3 * a; line(pts, 13, col); lx.globalAlpha = a; line(pts, 2.5, col); }
  for (const f of t.res.folds) { const pts = creaseLine(f.at).map(p => at(M, ...p)); lx.globalAlpha = .35 * a; line(pts, 10, '#ff4d4f'); lx.globalAlpha = a; line(pts, 3, '#ff4d4f'); }
  const F = t.res.folds, tags = [...F.slice(0, 1).map(f => ({ txt: F.length > 1 ? F.length + ' dobleces' : 'Doblez', c: cellAt(f.cell) })), ...t.res.marks.slice(0, 2).map(m => ({ txt: NAMES[m.part][0].toUpperCase() + NAMES[m.part].slice(1), c: cellAt(m.cells[m.cells.length >> 1]) }))];
  for (const { txt, c } of tags) {
    const p = at(M, c.x, c.y); if (p[0] < -4 || p[0] > W + 4 || p[1] < top || p[1] > low) continue; const w = lx.measureText(txt).width + 8, x = Math.max(6, Math.min(W - w - 6, p[0] + (mid[0] - p[0]) * .35 - w / 2)); let y = p[1] + (mid[1] - p[1]) * .16; while (used.some(u => Math.abs(u[1] - y) < 28 && x < u[0] + u[2] && u[0] < x + w)) y += 28; if (y > Math.min(low, Math.max(...q.map(p => p[1])) - 8)) continue; used.push([x, y, w]);
    line([p, [x + w / 2, y]], 1.2, col); lx.fillStyle = '#fff'; lx.shadowColor = 'rgba(0,0,0,.75)'; for (const b of [10, 5]) { lx.shadowBlur = b; lx.fillText(txt, x + 4, y + .5); } lx.shadowBlur = 0; lx.shadowColor = 'transparent';
  }
  lx.globalAlpha = 1;
}
const L = $('lines'), lx = L.getContext('2d'), box = { top: 60, dock: 60, t: 0 };
const measure = () => { const P = $('panel'); box.top = P.hidden ? 60 : P.offsetTop + P.offsetHeight; box.dock = $('dock').offsetHeight; }; new ResizeObserver(measure).observe($('panel')); new ResizeObserver(measure).observe($('dock'));
function draw() {
  const r = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (L.width !== Math.round(W * r) || L.height !== Math.round(H * r)) { L.width = Math.round(W * r); L.height = Math.round(H * r); }
  lx.setTransform(r, 0, 0, r, 0, 0); lx.clearRect(0, 0, W, H); lx.lineCap = 'round'; lx.lineJoin = 'round';
  follow(); const now = performance.now(), dt = Math.min(100, now - box.t); box.t = now;
  for (const t of live.tracks.values()) {
    if (t.n < 2 || !t.quad) continue; const to = here(t.quad, t.at), mx = flow.x - t.was[0], my = flow.y - t.was[1]; t.was = [flow.x, flow.y]; const gap = Math.max(...to.map((p, i) => Math.hypot((p[0] - t.draw[i][0] - mx) * W, (p[1] - t.draw[i][1] - my) * H))), ease = 1 - Math.exp(-dt / (gap > 14 ? 22 : gap > 4 ? 45 : 110)); t.draw.forEach((p, i) => { p[0] += mx; p[1] += my; p[0] += (to[i][0] - p[0]) * ease; p[1] += (to[i][1] - p[1]) * ease; });   // quieta, muy suave; si se mueve, rápida
    const q = t.draw.map(p => [p[0] * W, p[1] * H]); const calm = !t.miss && Math.hypot(mx * W, my * H) < 7; t.fade = Math.max(0, Math.min(1, (t.fade || 0) + (calm ? dt / 140 : -dt / 70))); if (t.res?.level && t.res.ready && t.fade > .05) drawWear(t, q, W, H, t.fade);
    if (t.el) { if (t.said !== t.el.textContent) { t.said = t.el.textContent; t.w = t.el.offsetWidth; } const w = t.w || (t.w = t.el.offsetWidth), cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, by = Math.max(...q.map(p => p[1])); t.el.style.visibility = !t.back && (cx < 0 || cx > W) ? 'hidden' : ''; t.el.style.transform = `translate3d(${Math.max(4, Math.min(W - w - 4, cx - w / 2)).toFixed(1)}px,${Math.max(70, Math.min(H - box.dock - 40, t.back ? by + 10 : by - (t.ask && !t.el.classList.contains('sel') ? 28 : 40))).toFixed(1)}px,0)`; }
  }
  requestAnimationFrame(draw);
}
/* Inglés o español: la ficha y el precio son los mismos, así que el panel sale ya y el idioma se afina leyendo el texto. */
function autoLang(c, text) {
  st.lg = null; $('langs').dataset.auto = 'ok'; if (c.lang === 'ja') return;
  st.lg = { en: text?.en || 0, es: text?.es || 0, n: 0, t: performance.now() }; const g = st.lg; $('langs').dataset.auto = 'leyendo'; if (!settle()) langWords(c.set, c.num).then(w => { g.words = w; }).catch(() => {});
}
const remember = () => { const t = live.tracks.get(st.track); if (t?.opts.length && st.card) live.memo.set(idOf(t.opts[0]), { card: st.card, at: performance.now() }); };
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
const noteUI = () => { const c = st.card; $('pNote').textContent = [st.read && !st.sure && 'comprueba el precio leído', st.sub, $('langs').dataset.auto === 'duda' ? 'idioma sin confirmar: el precio es el mismo en EN y ES' : [c.lang === 'es' && !st.read && 'precio general, no específico del español', st.old && `sin conexión, precio del ${new Date(st.old).toLocaleDateString('es-ES')}`, !st.load && !st.fail && st.vars?.length && !price() && 'no hay un precio fiable de esta carta', price()?.fijo && `dato del ${price().fijo.split('-').reverse().slice(0, 2).join('/')}`].filter(Boolean).join(' · ')].filter(Boolean).join(' · '); };
async function show(c, keep) {
  st.past = null;
  const my = st.card = c; st.vars = []; st.vi = 0; st.fail = false; if (!keep) { st.ask = ''; st.read = st.tag = null; st.looks = 0; } say('');
  st.lg = null; if (!keep) { st.res = null; st.wear = st.cen = st.keep = st.doubt = null; st.front = st.track ? performance.now() : 0; } $('langs').dataset.auto = ''; header();
  $('pImg').onerror = null; $('panel').classList.toggle('man', !st.track); $('langs').classList.remove('open');
  $('pImg').src = !c.img && c.otra ? c.otra[0] : c.img || !st.shot && c.ref ? (c.img || c.ref) + '/low.webp' : st.shot || 'icons/icon-192.png'; $('pImg').onerror = () => { $('pImg').onerror = null; $('pImg').src = st.shot || 'icons/icon-192.png'; };
  $('panel').hidden = false; st.load = true; paint();
  try { const p = await fetchPrice(c); if (st.card?.set + st.card?.num !== my.set + my.num) return; st.vars = p.variants; st.old = p.viejo && p.t; } catch { if (st.card?.set + st.card?.num !== my.set + my.num) return; st.fail = true; }
  st.load = false; paint();
}
const price = () => st.vars[st.vi]?.price || null;
const askN = () => st.ask ? parseFloat(st.ask.replace(',', '.')) : NaN;
export const compensa = (piden, tendencia, pct) => Math.round(piden * 100) <= Math.floor(tendencia * pct + 1e-6);
/** 'si', 'no' u 'ojo'. Con el dorso claramente gastado nunca sale verde: VALE es sobre todo de cartas en buen estado, así que por encima de DESDE no compensa y por debajo hay que mirarla. */
export const veredicto = (piden, p, pct, nivel = 0) => !compensa(piden, p.trend, pct) ? 'no' : nivel < 2 ? 'si' : p.low && piden > p.low ? 'no' : 'ojo';
/** Lo máximo que compensa pagar: tu límite sobre lo que se vende y, si la carta está gastada, nunca más que DESDE. */
const tope = p => { const m = Math.floor(p.trend * st.pct + 1e-6) / 100; return wearLevel() > 1 && p.low ? Math.min(m, p.low) : m; };
const SAYS = { si: 'COMPRAR', no: 'NO COMPRAR', ojo: 'MÍRALA BIEN' };
/** Cuentakilómetros: cada cifra es un rodillo que gira y encaja. Lo mueve la tarjeta gráfica (solo `transform`), así que no se traba aunque la app esté analizando la carta. Al parar queda texto normal. */
const still = matchMedia('(prefers-reduced-motion: reduce)'), rolls = new Map();
const euro = t => t.endsWith(' €') ? [t.slice(0, -1), el('i', { textContent: '€' })] : [t];
const LINE = 24;                                                 // alto de una cifra en px, el mismo que `.odo` en el CSS
/** Recorrido de un rodillo, de 0 a 1: sale con ganas, frena, se pasa un poco y asienta. */
const spin = (n, over) => Array.from({ length: 31 }, (_, i) => { const k = i / 30, e = k < .82 ? 1 - (1 - k / .82) ** 3.2 : 1, b = k > .6 ? Math.sin((k - .6) / .4 * Math.PI) * (1 - k) * 2.4 * over : 0; return { transform: `translate3d(0,${(-(n * e + b) * LINE).toFixed(2)}px,0)` }; });
function roll(id, to, show = eur, wait = '—', delay = 0) {
  const n = $(id), r = rolls.get(id) || { was: '' }; rolls.set(id, r); const goal = to == null ? wait : show(to); if (r.goal === goal) return; const was = r.was; r.goal = goal; r.was = to == null ? '' : goal; clearTimeout(r.t); n.classList.toggle('long', goal.length > 7);
  const done = () => { n.replaceChildren(...euro(goal)); n.removeAttribute('aria-label'); };
  if (to == null || still.matches || document.hidden || !n.animate) return done();
  const old = was.replace(/\D/g, ''), all = goal.replace(/\D/g, '').length, odo = el('span', { className: 'odo', ariaHidden: 'true' }); let k = 0, end = 0; const run = [];
  for (const c of goal) {
    if (!/\d/.test(c)) { odo.append(c === '€' ? el('i', { textContent: c }) : el('span', { textContent: c })); continue; }
    const at = all - k++, d = +c, a = +(old.at(-at) || 0), turns = was ? 0 : Math.min(2, k - 1), up = (d - a + 10) % 10, steps = up + turns * 10 || (was ? 0 : 10), strip = el('span', { textContent: Array.from({ length: steps + 2 }, (_, i) => (a + i) % 10).join('\n') });
    odo.append(el('span', { className: 'd' }, strip)); const time = 620 + k * 110; if (steps) { run.push([strip, steps, time]); end = Math.max(end, time); }
  }
  n.ariaLabel = goal; n.replaceChildren(odo); for (const [s, steps, time] of run) s.animate(spin(steps, .16), { duration: time, delay, fill: 'both' });
  if (!was) odo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay, fill: 'backwards' }); r.t = setTimeout(done, end + delay + 60);
}
/** Entrada corta de algo que acaba de aparecer o de cambiar. */
const pop = (n, delay = 0, big) => { if (!still.matches) n.animate?.(big ? [{ opacity: 0, scale: .82 }, { opacity: 1, scale: 1.05, offset: .6 }, { opacity: 1, scale: 1 }] : [{ opacity: 0, translate: '0 5px' }, { opacity: 1, translate: '0 0' }], { duration: big ? 320 : 240, delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }); };
const askUI = () => {
  const g = st.ask ? st.ask + ' €' : ''; $('kAsk').textContent = st.read ? st.sure ? 'ETIQUETA' : '¿ETIQUETA?' : 'PIDEN'; if (st.read) return roll('pAsk', askN(), () => g);
  clearTimeout(rolls.get('pAsk')?.t); rolls.delete('pAsk'); $('pAsk').removeAttribute('aria-label'); if ($('pAsk').textContent !== g) $('pAsk').replaceChildren(...(g ? euro(g) : []));
};
/** La fila nunca se corta ni se amontona: si no cabe, toda la letra baja un punto a la vez. Se mide en una copia con las cifras finales, no con los rodillos a medio girar, y las columnas se deslizan a su sitio nuevo. */
const fit = () => {
  const R = $('row'), B = ['pAsk', 'pTrend', 'pTen'], end = B.map(id => rolls.get(id)?.goal ?? $(id).textContent), k = [...end, $('kAsk').textContent, $('kState').textContent, $('pCond').textContent, $('verdict').textContent, $('vSub').textContent, $('vBar').hidden, innerWidth].join('|'); if (R.said === k) return;
  if (!R.clientWidth) return; R.said = k; $('pAsk').classList.toggle('long', end[0].length > 7); const at = R.at || [], C = R.cloneNode(true); C.style.cssText = `position:absolute;visibility:hidden;width:${R.clientWidth}px`; C.ariaHidden = 'true'; C.querySelector('#verdict').removeAttribute('role');
  B.forEach((id, i) => C.querySelector('#' + id).replaceChildren(...euro(end[i]))); R.after(C); let f = 18; for (; f > 12; f--) { C.style.setProperty('--f', f + 'px'); if (C.scrollWidth <= C.clientWidth) break; }
  R.at = [...C.children].map(e => e.offsetLeft); C.remove(); R.style.setProperty('--f', Math.max(13, f) + 'px');
  if (!still.matches) [...R.children].forEach((e, i) => { const d = at[i] - R.at[i]; if (Math.abs(d) > 1 && !e.hidden) e.animate?.([{ transform: `translate3d(${d}px,0,0)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' }); });
};
/** Lo de abajo va en una sola columna: veredicto, teclado y botones. */
function dock() { const pad = !$('pad').hidden; $('vBar').hidden = !st.card || !$('verdict').textContent; $('nav').hidden = pad; $('top').hidden = !!st.card; }
function paint() {
  const p = price(), a = askN(), has = a > 0, t = p?.trend, V = $('verdict');
  $('pLow').replaceChildren(...euro(st.load ? '…' : eur(p?.low))); roll('pTrend', st.load ? null : t, corto, st.load ? '…' : '—');
  askUI();
  $('pAvg').textContent = st.load || !p ? '' : (p.tend ? `VALE sale de lo vendido en Cardmarket. Tendencia ${eur(p.tend)}${p.raro ? ', que no cuadra con sus ventas' : ''}. Media vendida: ` : `Tendencia ${eur(p.trend)}. Media vendida: `) + [[30, p.avg30], [7, p.avg7], [1, p.avg1]].map(([d, v]) => `${d} d ${v == null ? '—' : num2(v)}`).join(' · ') + '\u00a0€';
  const fake = doubts().length > 0; let v = '', big = '', sub = '', tag = ''; $('pWhy').textContent = '';
  if (!st.load) {
    if (fake) { v = 'no'; big = 'POSIBLE FALSA'; sub = 'toca ESTADO para ver por qué'; } else if (st.fail) big = 'Sin conexión'; else if (!t) big = 'Sin precio'; else if (st.res) { big = has ? '…' : ''; tag = has ? 'EDICIÓN' : ''; }
    else if (has) { v = veredicto(a, p, st.pct, wearLevel()); big = SAYS[v]; const k = Math.round(a / t * 100) + ' %'; tag = k; sub = v === 'no' && compensa(a, t, st.pct) ? `gastada y más cara que DESDE (${eur(p.low)})` : v === 'ojo' ? 'buen precio, pero tiene desgaste' : ''; $('pWhy').textContent = `Piden el ${k} de lo que se vende. Tu límite es el ${st.pct} %, en Ajustes.`; }
  }
  if (!big && !has && !st.fail) { tag = 'PAGA HASTA'; big = t && !st.load && !st.res ? corto(tope(p)) : '…'; } else if (!sub && t && !st.res && !fake) sub = `Compensa hasta ${eur(tope(p))}`; else if (v === 'no' && !fake && sub) sub = `Gastada: compensa hasta ${eur(tope(p))}`;
  if (V.textContent !== big) { V.textContent = big; if (v) pop(V, 0, true); } $('vSub').textContent = tag; st.sub = sub; V.className = big.length > 10 ? 'xs' : big.length > 7 ? 's' : ''; V.dataset.v = $('vBar').dataset.v = v; $('bAsk').dataset.v = has ? v : ''; dock();
  const many = st.vars.length > 1; $('bVar').hidden = !many; if (many) $('bVar').textContent = st.vars[st.vi].label; else $('pVars').hidden = true;
  $('pVars').replaceChildren(...(many ? st.vars.map((v, i) => el('button', { textContent: v.label, className: i === st.vi ? 'on' : '', onclick: () => { st.vi = i; $('pVars').hidden = true; paint(); } })) : []));
  noteUI(); wearLine(); centerLine(); psa10(); fit(); for (const t of live.tracks.values()) if (t.n > 1 && !t.back) label(t);
}
/** Casilla PSA 10. Con clave: mediana de ventas cerradas. Sin clave o si falla: enlace a las ventas terminadas de eBay. Nunca se estima. */
const ebay = c => {
  const en = c.lang === 'ja' ? c.ref && byId('en', ...c.ref.split('/').slice(-2)) : byId('en', c.set, c.num), v = st.vars[st.vi]?.label || '';
  return 'https://www.ebay.com/sch/i.html?' + new URLSearchParams({ _nkw: [(en || c).name, c.num, c.lang === 'ja' ? 'Japanese' : (en || c).setName, /^(Normal|Holo)?$/.test(v) ? '' : v, '"PSA 10"'].filter(Boolean).join(' '), LH_Sold: 1, LH_Complete: 1 });
};
function psa10() {
  const c = st.card, v = st.vars[st.vi], B = $('pTen'), N = $('pTenNote'), k = `${idOf(c)}|${st.vi}|${LS.pokeinvest || ''}`, I = $('pTenInfo'), link = (t = '', b = '—') => { st.sold = null; grades(); I.textContent = ''; B.className = b === '—' ? '' : 'link'; roll('pTen', null, eur, b); N.textContent = t; $('pPsa').href = ebay(c); };
  if (st.load || st.res) { st.ten = ''; clearTimeout(st.tenT); B.className = ''; roll('pTen', null, eur, '…'); st.sold = null; grades(); N.textContent = I.textContent = ''; $('pPsa').href = ebay(c); return; }
  if (st.ten === k) return; st.ten = k; clearTimeout(st.tenT); if (!LS.pokeinvest) return link('', 'Activar'); link(); if (!v?.tcg) return;
  B.className = ''; roll('pTen', null, eur, '…');
  st.tenT = setTimeout(async () => {                             // espera a que la carta se quede quieta: cada consulta cuenta
    let r, bad; const get = () => fetchPsa(v, LS.pokeinvest); try { r = await get().catch(e => { if (e.status === 401 || e.status === 429 || st.ten !== k) throw e; return new Promise(z => setTimeout(z, 1500)).then(get); }); } catch (e) { bad = e.status === 401 ? 'PSA 10: clave no válida, revísala en Ajustes' : e.status === 429 ? 'PSA 10: consultas del mes agotadas' : 'PSA 10: fuente no disponible ahora'; }
    if (st.ten !== k) return; if (bad) return link(bad);
    $('pPsa').href = r.url || ebay(c); const e = usdRate(); r.usd ? e ? roll('pTen', r.usd * e, corto) : roll('pTen', r.usd, v => num2(v) + ' $') : roll('pTen', null);
    fit(); I.textContent = r.usd ? `PSA 10${c.lang === 'es' ? ' en inglés' : ''}: ${r.last ? 'última venta' + (r.date ? ' ' + new Date(r.date).toLocaleDateString('es-ES') : '') : `mediana de ${r.n} ventas en ${r.days} días`}.` : 'PSA 10: sin ventas registradas.'; st.sold = r; grades(); N.replaceChildren(el('a', { href: 'https://www.pokeinvest.io', target: '_blank', rel: 'noopener', textContent: 'Prices by PokeInvest' }));
  }, 700);
}
/** Detalle de la ficha: en cuánto se vende un PSA 9 y cuántas de las enviadas sacan el 10. Un PSA 10 caro no sirve de nada si casi ninguna lo consigue. */
function grades() {
  const r = st.sold, P = $('pNine'), G = $('pGem'), g = r?.nine; if (!r) { P.textContent = G.textContent = ''; return; }
  const e = usdRate(); P.textContent = g?.usd ? `PSA 9: ${e ? eur(g.usd * e) : num2(g.usd) + ' $'}, ${g.last ? 'última venta' + (g.date ? ' ' + new Date(g.date).toLocaleDateString('es-ES') : '') : `mediana de ${g.n} ventas`}.` : 'PSA 9: sin ventas registradas.';
  G.textContent = ''; if ($('pMore').hidden || !r.id && !r.pop) return;
  const pc = (n, all) => { const x = n / all * 100; return x > 0 && x < 1 ? 'menos del 1 %' : `el ${Math.round(x)} %`; };
  const say = p => p.all ? p.all < 20 ? `PSA solo ha puntuado ${p.all}, y ${p.ten} ${p.ten === 1 ? 'sacó' : 'sacaron'} un 10: muy pocas para fiarse.` : `De ${p.all.toLocaleString('es-ES')} enviadas a PSA, ${pc(p.ten, p.all)} sacó un 10${p.nine == null ? '' : ` y ${pc(p.nine, p.all)}, un 9`}.` : 'PSA aún no ha puntuado ninguna.';
  G.textContent = r.pop ? say(r.pop) : 'Mirando cuántas sacan un 10…'; if (!r.id || r.pop && (r.pop.nine != null || r.pop.all < 20)) return;   // el 10 viene con el precio; la otra consulta solo añade el 9
  fetchPop(r.id, LS.pokeinvest).then(p => p.all || !r.pop ? say(p) : say(r.pop), x => r.pop ? say(r.pop) : x.status === 429 ? 'Porcentaje de dieces: consultas del mes agotadas.' : 'Porcentaje de dieces: no disponible ahora.').then(t => { if (st.sold === r) G.textContent = t; });
}
function hide(auto) {
  const t = live.tracks.get(st.track); if (auto !== true && t?.opts.length) st.skip = { k: t.opts[0].key, t: performance.now() }; else if (st.skip) st.skip.t = performance.now();
  if (auto === true && st.card && st.track) { const { card, track, wear, cen, keep, doubt, shot, ask, read, tag, typed } = st; st.past = { at: performance.now(), card, S: { track, wear, cen, keep, doubt, shot, ask, read, tag, typed } }; }
  st.card = null; st.lg = st.res = st.track = null; st.pinned = false; st.ask = ''; st.read = st.tag = null; votes.clear(); $('panel').hidden = $('pad').hidden = true; $('verdict').textContent = ''; dock(); $('psa').hidden = true; hint(); say(HINT);
}
for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ',', '⌫']) $('keys').append(el('button', { textContent: k, ariaLabel: k === '⌫' ? 'Borrar' : k, onclick: () => {
  if (st.read) { st.ask = ''; st.read = null; } st.typed = st.card?.key; const T = live.tracks.get(st.track); if (T) { T.ask = null; T.V = []; }   // lo escrito a mano manda sobre lo leído en la etiqueta
  if (k === '⌫') st.ask = st.ask.slice(0, -1); else if (k === ',') { if (!st.ask.includes(',')) st.ask = (st.ask || '0') + ','; } else if (/,\d\d$/.test(st.ask) || st.ask.replace(/,.*/, '').length >= 6 && !st.ask.includes(',')) return; else st.ask = st.ask === '0' ? k : st.ask + k;
  paint();
} }));
$('bVar').onclick = () => { $('pVars').hidden = !$('pVars').hidden; };
$('pState').onclick = () => { const o = $('pMore').hidden; $('pMore').hidden = !o; $('panel').classList.toggle('more', o); $('pState').ariaExpanded = o; if (o) grades(); };
$('bTry').onclick = () => { $('near').hidden = true; if (live.near && cam.max >= 2 && cam.zoom === 1) $('bZoom').click(); live.blur = performance.now() + 4000; };
$('pClose').onclick = $('bNext').onclick = () => hide();
$('bAsk').onclick = $('vBar').onclick = () => { $('pad').hidden = !$('pad').hidden; dock(); };
$('bSave').onclick = async () => {
  const c = st.card, p = price(), a = askN();
  try {
    await colPut({ uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), lang: c.lang, set: c.set, setName: c.setName, num: c.num, official: c.official, name: c.name, version: st.vars[st.vi]?.label || '', pagado: a > 0 ? a : null, mercado: p?.trend ?? null, falsa: doubts().join('; '), desgaste: st.wear?.back || seenFront() ? wearLevel() : null, centrado: st.cen?.front ? pct(st.cen.front) : '', fecha: new Date().toISOString(), img: c.img || (st.shot ? '' : c.ref), foto: st.shot });
    navigator.storage?.persist?.(); toast('Guardada en Mi colección'); hide();
  } catch { toast('No se pudo guardar'); }
};

/* ---------- idioma ---------- */
const langUI = l => document.querySelectorAll('#langs button').forEach(b => { b.classList.toggle('on', b.dataset.l === l); b.setAttribute('aria-pressed', b.dataset.l === l); });
let langT;
$('langs').onclick = async e => {                              // corrección a mano: se ve solo el idioma puesto y al tocarlo salen los tres
  const l = e.target.dataset.l, c = st.card, G = $('langs'), open = G.classList.contains('open'); if (!l || !c) return; clearTimeout(langT); G.classList.toggle('open', !open); if (!open) { langT = setTimeout(() => G.classList.remove('open'), 5000); return; } st.lg = st.res = null; $('langs').dataset.auto = 'ok'; header(); paint(); if (l === c.lang) return;
  if (l !== 'ja' && c.lang !== 'ja') { if (!swapLang(l)) toast(`No hay ${numLabel(c)} en ${LANG_LABEL[l]}`); return; }
  const list = (getIndex(l)?.by.get(c.official) || []).filter(s => s.m.has(normNum(c.num))).map(s => cardRef(l, s, s.m.get(normNum(c.num))));
  list.length ? choose(list) : toast(`No hay ${numLabel(c)} en ${LANG_LABEL[l]}`);
};

/* ---------- hojas ---------- */
document.querySelectorAll('.sheet .close').forEach(b => b.onclick = () => { b.closest('.sheet').hidden = true; });
function results(box, list) {
  box.replaceChildren(...list.map(c => {
    const im = c.img || c.otra || c.ref ? el('img', { loading: 'lazy', alt: '', src: !c.img && c.otra ? c.otra[0] : (c.img || c.ref) + '/low.webp' }) : el('span', { className: 'ph' });
    return el('button', { onclick: () => { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); const f = box.id === 'chooseList' && st.pick; st.pick = null; if (!f) st.track = null; st.pinned = true; show(c, !!f); $('langs').dataset.auto = 'ok'; if (f) { f.card = c; label(f); autoLang(c, f.text); } else openPad(); } }, im, el('span', {}, c.name, el('small', { textContent: [c.setName, c.code, numLabel(c), c.lang === 'ja' ? 'JP' : 'EN/ES'].filter(Boolean).join(' · ') })));
  }));
}
const openPad = () => { $('pad').hidden = false; dock(); };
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
$('bSet').onclick = () => { $('sEbay').hidden = true; $('sKeyOk').textContent = ''; $('sVer').textContent = 'versión ' + VERSION; $('sPct').value = st.pct; $('sKey').value = LS.pokeinvest || ''; $('sInfo').textContent = LANGS.map(l => getIndex(l) ? `${LANG_LABEL[l]}: ${getIndex(l).sets.length} sets` : '').filter(Boolean).join(' · ') + (video.videoWidth ? ` · cámara ${Math.max(video.videoWidth, video.videoHeight)}×${Math.min(video.videoWidth, video.videoHeight)} a ${cam.zoom}×` : '') + (st.told ? ` · idioma en ${num2(st.told / 1000)} s` : '') + (live.took ? ` · lectura en ${num2(live.took / 1000)} s` : ''); $('set').hidden = false; };
$('sPct').oninput = () => { const v = Math.round(+$('sPct').value); if (v >= 1 && v <= 100) { st.pct = LS.pct = v; if (st.card) paint(); } };
$('start').onclick = startCamera;
$('bTorch').onclick = async () => {
  if (cam.turning) return; cam.turning = true; const on = cam.torch = !cam.torch, T = track; cam.lit = true; $('bTorch').classList.toggle('on', on); let ok = true;
  try { await tune(); } catch { ok = false; }
  if (on && !ok) { cam.torch = false; $('bTorch').classList.remove('on'); toast('Linterna no disponible'); }
  if (!on) { await new Promise(r => setTimeout(r, 350)); if (T === track && !cam.torch && (!ok || T?.getSettings?.().torch)) await startCamera(); }   // hay móviles que no obedecen: al reabrir la cámara se apaga seguro
  cam.turning = false;
};
$('bZoom').onclick = async () => { cam.zoom = cam.zoom === 1 ? 2 : 1; try { await tune(); LS.zoom = cam.zoom; $('zoomX').textContent = cam.zoom + '×'; } catch { toast('Zoom no disponible'); } };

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
  const imgs = { dorso: new URL('data/dorso.webp', document.baseURI).href, dorsoja: new URL('data/dorso-ja.webp', document.baseURI).href }; for (const l of LANGS) for (const s of getIndex(l)?.sets || []) if (s.i) imgs[l + '/' + s.id] = s.i; eye?.postMessage({ imgs });
  setInterval(() => { send(); readFar(performance.now()); }, 25); await text; setTimeout(offline, 1500);
  LANGS.reduce((p, l) => p.then(() => refreshSets(l)).catch(() => {}), Promise.resolve());
})();
/** Versión nueva: se descarga sola y se estrena en cuanto no hay nada a medias. Antes hacía falta cerrar y abrir la app otra vez. */
function renew() {
  let had = !!navigator.serviceWorker.controller, last = performance.now(), wait = 0; const idle = () => !st.card && !live.tracks.size && !sheetOpen() && $('pad').hidden && $('find').hidden;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && performance.now() - last > 6e5) { last = performance.now(); navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); } });
  const go = () => { if (!had) { had = true; return; } if (wait) return; wait = setInterval(() => { if (!idle() || Date.now() - (+sessionStorage.renewed || 0) < 60000) return; clearInterval(wait); sessionStorage.renewed = Date.now(); location.reload(); }, 700); };
  navigator.serviceWorker.addEventListener('controllerchange', go);
}
if ('serviceWorker' in navigator) renew();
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
