// Escanear: varias cartas a la vez, sin pulsar nada. Lo reconocido espera en una bandeja; se guarda cuando tú dices.
import { el, push, back, leave, sheet, toast, buzz, clamp, calm, EASE, DRAWER, ghost } from './fx.js'; import { icon } from './icons.js';
import { items, cfg, saveCfg, binders, putBinder } from './store.js'; import { card, onlyJa, jaOf, enOf, sameArt, ownPhoto, checkable, gameOf, price, ask, LANGS, COND, westKey, getIndex, normNum, isDon, goldDon, donKin } from './cat.js'; import { jaTwins } from '../../js/data.js';
import { eur, btn, press, chips, field, stepper, money, tile, flag, pic } from './ui.js'; import { addItem, langsFor, defLang } from './card.js'; import { camera, view, wide as span, crop } from './cam.js'; import { japanese } from './idioma.js'; import { donJa, donGold } from './don.js';
const tray = [], BOX = 'vitrina.bandeja'; let eye = null, ready = null, printer = null, onEye = null, onPrint = null, progress = 0;

/** La bandeja sobrevive a salir de la app sin guardar: al escáner de compra, a una llamada o a un cierre. Doce horas. */
let saved = '[]', scanning = false; const pack = () => JSON.stringify(tray.map(({ key, lang, opts, n, paid, cond, sure, two, mine, check }) => ({ key, lang, opts, n, paid, cond, sure, two, mine, check })));
// Se apunta en cuanto cambia, no al salir: Android puede cerrar la app antes de que dé tiempo. Y solo si ha cambiado aquí: una ventana vieja no resucita lo que se quitó en otra ni alarga las doce horas.
let quiet = false; const stash = () => { if (quiet) return; const l = pack(); if (l === saved) return; saved = l; try { if (tray.length) localStorage[BOX] = `{"at":${Date.now()},"l":${l}}`; else delete localStorage[BOX]; } catch { /* sin sitio */ } };
const load = () => { tray.length = 0; try { const s = JSON.parse(localStorage[BOX] || 'null'); if (s && Date.now() - s.at < 432e5) { for (const i of s.l) if (card(i.key)) { tray.push({ ...i, tracks: new Set() }); ask(i.key).catch(() => {}); } } else delete localStorage[BOX]; } catch { delete localStorage[BOX]; } saved = pack(); };
addEventListener('pagehide', stash); document.addEventListener('visibilitychange', () => document.hidden && stash());
load(); addEventListener('storage', e => { if ((e.key === BOX || e.key === null) && !scanning) load(); });
/** Al escáner que dice si lo que piden compensa. Allí hay un botón para volver aquí. */
export const toBuy = () => { stash(); location.href = new URL('./?vitrina', document.baseURI).href; };

/** El reconocedor se carga una vez y se queda para la siguiente. */
const wake = () => ready ??= new Promise((ok, ko) => {
  eye = new Worker('js/eye.js', { type: 'module' }); const fail = e => { eye?.terminate(); eye = ready = null; ko(e); }; eye.onerror = fail;
  eye.onmessage = ({ data: m }) => { if (m.progress) { progress = m.progress; wake.tell?.(progress); } else if (m.ready) ok(); else if (m.failed) fail(Error('índice')); else onEye?.(m); };
  const at = p => new URL(p, document.baseURI).href, imgs = { dorso: at('data/dorso.webp'), dorsoja: at('data/dorso-ja.webp') }; for (const l of ['en', 'es', 'ja']) for (const s of getIndex(l)?.sets || []) if (s.i) imgs[l + '/' + s.id] = s.i; eye.postMessage({ imgs }); eye.postMessage({ bank: at('data/art'), more: [at('data/mas-art'), at('data/op-art')] });
  printer = new Worker('js/print-worker.js', { type: 'module' }); printer.onmessage = ({ data: m }) => onPrint?.(m); printer.onerror = () => onPrint?.({});
});

/** El reconocedor, para la pantalla de revisar: mientras lo usa, lo que no sea suyo sigue llegando a quien lo tenía. */
export const eyes = { wake, tell(f) { wake.tell = f; }, post: (...a) => eye?.postMessage(...a), print: (...a) => printer?.postMessage(...a), take(a, b) { const was = [onEye, onPrint]; onEye = m => a(m) || was[0]?.(m); onPrint = m => b(m) || was[1]?.(m); return () => { [onEye, onPrint] = was; }; } };
/** Qué cartas pueden ser: la vista, las reediciones con el mismo dibujo y la japonesa. La primera es la más probable. */
export function options(ids) {
  const out = new Map(), top = ids[0][3], op = ids[0][0] === 'op', add = (key, s) => { if (!out.has(key) && card(key)) out.set(key, s); };
  for (const [l, set, num, sim, same] of ids) { if (l === 'dorso' || (l === 'op') !== op || (sim ? sim < top - (op ? .05 : .14) : same < (op ? .93 : .85))) continue; const s = sim || top - .1; if (op) add('op|' + num, s); else if (l === 'ja') add(`ja|${set}|${normNum(num)}`, s); else { add(westKey(set, num), s); jaTwins(set, num).forEach(j => add(`ja|${j.set}|${normNum(j.num)}`, s - .01)); } }
  if (op && isDon([...out.keys()][0] || '')) { for (const [k, s] of [...out]) isDon(k) ? donKin(k).forEach(j => add(j, s - .01)) : out.delete(k); const w = k => out.get(k) - (goldDon(k) ? .1 : 0) - Math.min(.04, (price(k)?.v || 0) * .02); return [...out.keys()].sort((a, b) => w(b) - w(a)).slice(0, 8); }   // de fábrica, la corriente; si el marco es dorado, se ve luego
  if (op) for (const [k, s] of [...out]) { const w = onlyJa(k) ? enOf(k) : k; if (w !== k) add(w, s - .2); sameArt(w).forEach(j => add(j, s - .01)); const J = jaOf(w), sure = jaOf(w, true), hit = J.some(j => out.has(j)); J.forEach(j => add(j, s - (!sure.includes(j) ? .08 : hit && ownPhoto(j) ? .2 : .03))); }   // si ya se ha visto una de las japonesas, la que tiene foto propia y no se ha visto es otra tirada: al final
  const w = k => out.get(k) + (op ? onlyJa(k) ? /Asia/.test(card(k).v) ? -.03 : 0 : card(k).v || /RE$|PRE$|ANN|-PR$/.test(card(k).set) ? 0 : .02 : k.startsWith('ja|') === !!cfg.jp ? .06 : 0); return [...out.keys()].sort((a, b) => w(b) - w(a)).slice(0, 8);
}
export const own = (key, l) => { const c = card(key, l), r = c?.ref; return r?.img && r.src === r.lang ? r.img + '/high.webp' : ''; };

/** trade: lo escaneado va a un cambio, no a la colección; la bandeja sin guardar espera aparte. */
export async function openScan({ binder, page, trade } = {}) {
  load(); scanning = true; const hold = trade ? tray.splice(0) : null; quiet = !!trade;
  const video = el('video', { muted: true, playsInline: true, autoplay: true }), ov = el('canvas.ov'), g = ov.getContext('2d'), state = el('div.sn-st', { role: 'status', textContent: 'Abriendo cámara…' }), msg = el('div.sn-msg'), strip = el('div.tray.scroll'), save = press(el('button.go', { type: 'button', disabled: true }), () => keep()), empty = btn('trash', 'Vaciar la bandeja', () => { const was = tray.slice(); if (!was.length) return; tray.length = 0; paint(); buzz(12); toast('Bandeja vacía', () => { if (dead && trade) return; tray.push(...was); if (dead) stash(); else paint(); }); });
  let dead = false, busy = false, seq = 0, last = 0, printing = null, unknownAt = 0, snap = null, best = 0; const T = new Map(), B = binder && binders.get(binder.id), small = new OffscreenCanvas(432, 880), sx = small.getContext('2d', { willReadFrequently: true }), full = new OffscreenCanvas(2, 2), fx = full.getContext('2d', { willReadFrequently: true });
  const say = t => { if (state.textContent !== t) state.textContent = t; }, cam = camera(video, { say, msg }), wide = t => span(t.quad);
  const root = el('div.layer.sn', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escanear' }, video, ov, el('div.sn-top', {}, btn('x', 'Cerrar', () => back()), B || trade ? el('span.sn-buy') : press(el('button.sn-buy', { type: 'button', innerHTML: icon('tag', 20) }, el('span', { textContent: 'Escáner de compra' })), toBuy), cam.bZ, cam.bT), msg, el('div.sn-bot', {}, state, strip, el('div.sn-act', {}, empty, save))); document.body.append(root); if (!calm.matches) root.animate([{ transform: 'translate3d(0,100%,0)' }, { transform: 'none' }], { duration: 360, easing: DRAWER });
  push(() => { dead = true; scanning = false; onEye = onPrint = wake.tell = null; cam.end(); clearInterval(timer); removeEventListener('resize', size); eye?.postMessage({ reset: true }); leave(root, [{ transform: 'none' }, { transform: 'translate3d(0,100%,0)' }], { duration: 280, easing: DRAWER }); if (trade) { tray.length = 0; tray.push(...hold); quiet = false; return; } const n = total(); if (n) toast(`${n} sin guardar`, () => openScan({ binder, page }), 'Volver'); }, root);

  video.onclick = e => { const x = e.clientX, y = e.clientY, hit = [...T.values()].find(t => t.k && !t.miss && inside(t.quad, x, y)); if (hit) { const i = tray.find(z => z.tracks.has(hit.id)); if (i) { i.n++; buzz(12); paint(i); toast(`Otra de ${card(i.key, i.lang).name}: ya van ${i.n}`, () => { i.n--; paint(); }); return; } } cam.focus(x / innerWidth, y / innerHeight); }; ov.style.pointerEvents = 'none';
  const inside = (q, x, y) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const a = [q[i][0] * innerWidth, q[i][1] * innerHeight], b = [q[j][0] * innerWidth, q[j][1] * innerHeight]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

  /* ---------- fotogramas ---------- */
  const covered = () => !!root.nextElementSibling?.classList.contains('layer'); let live = false, held = null;
  function send() {
    if (busy || !live || dead || document.hidden || covered() || video.readyState < 2 || !video.videoWidth || performance.now() - last < 60) return; last = performance.now(); const [x, y, w, h] = view(video), H = Math.round(Math.min(1000, 432 * h / w)); if (small.height !== H) small.height = H; sx.drawImage(video, x, y, w, h, 0, 0, 432, H);
    held = !printing && [...T.values()].filter(t => t.cmp && !t.miss && t.n > 2 && t.cmp.n < 7 && t.part > .8 || t.lg && !t.miss && t.n > 3 && t.part > .8 && (t.lg.n < 12 || last - t.lg.at > 350)).sort((a, b) => ((a.cmp || a.lg).at || 0) - ((b.cmp || b.lg).at || 0))[0] || null; if (held) { const k = Math.min(1, 1440 / w), fw = Math.round(w * k), fh = Math.round(h * k); if (full.width !== fw || full.height !== fh) { full.width = fw; full.height = fh; } fx.imageSmoothingQuality = 'high'; fx.drawImage(video, x, y, w, h, 0, 0, fw, fh); }
    const d = sx.getImageData(0, 0, 432, H); busy = true; eye.postMessage({ seq: ++seq, w: 432, h: H, max: 4, buf: d.data.buffer }, [d.data.buffer]);
  }
  const timer = setInterval(send, 30);
  const receive = m => {
    if (m.seq > 1e6) return; busy = false; if (m.error) console.warn(m.error); const now = performance.now(), keepIds = new Set(); let back = false;
    for (const c of m.cards) { if (c.ids[0][0] === 'dorso') { back = true; continue; } keepIds.add(c.id); let t = T.get(c.id); if (!t) { t = { id: c.id, draw: c.quad.map(p => [...p]), opts: options(c.ids), a: 0 }; T.set(c.id, t); } Object.assign(t, { quad: c.quad, n: c.n, miss: c.miss, part: c.part, sim: c.sim }); if (t.opts.length && !t.k && !t.done && c.n > 3 && !c.miss) take(t); }
    for (const [id, t] of T) if (!keepIds.has(id)) { if (t.lg && !t.lg.check) verdict(t, 2); T.delete(id); const i = tray.find(z => z.tracks.has(id)); if (i) { i.tracks.delete(id); i.seen = now; } }
    if (held && !held.miss && T.has(held.id)) { if (held.cmp) compare(held); else if (held.lg) tongue(held); } const seen = [...T.values()].filter(t => t.k && !t.miss); if (seen.length >= best && seen.length) { best = seen.length; snap = seen.map(t => ({ t: t.k, q: t.quad.map(p => [p[0] * innerWidth, p[1] * innerHeight]) })); }
    const odd = m.unknown.some(q => (q[1][0] - q[0][0]) > .4); unknownAt = odd && !seen.length ? unknownAt || now : 0; say(seen.length ? seen.length === 1 ? seen[0].k.two && !seen[0].k.mine ? seen[0].k.two === 'num' ? 'Salió en varias colecciones: tócala abajo' : 'Hay dos tiradas iguales: tócala abajo' : seen[0].again && seen[0].n > 12 ? 'Ya está. Si es otra copia, tócala' : '' : '' : back ? 'Dale la vuelta' : unknownAt && now - unknownAt > 2500 ? 'No la reconozco: evita reflejos' : B ? `Enfoca la página entera` : '');
  };
  /** Nueva a la vista: a la bandeja. La misma que se fue y vuelve no cuenta dos veces; dos a la vez, sí. */
  const alive = i => [...i.tracks].some(id => T.has(id) && !T.get(id).miss), prints = opts => { const P = []; for (const k of opts.slice(0, 4)) for (const l of k.startsWith('ja|') ? ['ja'] : ['en', 'es']) { const url = own(k, l); if (url && P.length < 6) P.push({ k, l, url }); } return P.length > 1 ? P : null; };
  /** ¿Puede ser japonesa u occidental y de alguna japonesa no hay foto que se pueda leer? Entonces el idioma lo dice el texto. */
  const ja = k => k.startsWith('ja|'), unread = opts => opts.some(ja) && !opts.every(ja) && opts.some(k => ja(k) && !own(k, 'ja'));
  function take(t) {
    const key = t.opts[0], op = key.startsWith('op|'), P = op ? null : prints(t.opts), lg = !op && unread(t.opts) ? { n: 0, s: 0 } : null, like = tray.filter(z => z.key === key || z.opts.includes(key)), old = like.find(z => !alive(z));
    if (old) { t.k = old; t.again = true; old.tracks.add(t.id); if (op) t.lg = { n: 0, s: 0, item: old, check: !!(old.sure || old.mine) }; if ((P || lg) && !old.mine) { if (old.sure) t.cmp = { P, lg, n: 0, sum: new Map(), item: old, opts: t.opts, check: t }; else t.cmp = old.cmp; } return; }
    const twin = !P && !lg && like.find(z => z.opts.length < 2); if (twin) { t.k = twin; twin.tracks.add(t.id); twin.n = Math.max(twin.n, [...twin.tracks].filter(id => T.has(id) && !T.get(id).miss).length); paint(twin); buzz(12); if (op) t.lg = { n: 0, s: 0, item: twin, check: true, extra: true }; return; }
    const i = add(t, key, key.startsWith('ja|') ? 'ja' : defLang(key), !P && !lg && t.opts.length < 2 && !op); if (op) t.lg = { n: 0, s: 0, item: i }; if (P || lg) { i.cmp = t.cmp = { P, lg, n: 0, sum: new Map(), item: i, opts: t.opts }; if (P) printer.postMessage({ urls: P.map(p => p.url) }); }
  }
  function add(t, key, lang, sure) {
    const i = { key, lang, opts: t.opts, n: 1, tracks: new Set([t.id]), paid: null, cond: cfg.cond, sure }; t.k = i; t.again = false; tray.unshift(i); buzz(14); ask(key).then(() => paint(i)); paint(i);
    if (!calm.matches && T.has(t.id)) { const v = strip.querySelector('.pic'), q = t.quad, f = { left: Math.min(q[0][0], q[3][0]) * innerWidth, top: Math.min(q[0][1], q[1][1]) * innerHeight, width: wide(t), height: wide(t) * 88 / 63 }, im = card(key, lang).img; if (v && im) { v.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 200, easing: EASE, fill: 'backwards' }); ghost(im, f, v.getBoundingClientRect(), 380); } } return i;
  }
  /* ---------- One Piece: idioma por la franja del nombre y por el texto (una mirada cada una), y la tirada por el dibujo ---------- */
  function tongue(t) {
    const L = t.lg; if (!t.opts[0]) { t.lg = null; return; } L.at = performance.now(); if (wide(t) * full.width / innerWidth < 170) return; const z = crop(full, fx, t.quad, .03), im = z && { d: new Uint8ClampedArray(z.buf), w: z.w, h: z.h }, don = isDon(t.opts[0]); L.n++; if (!z) return;
    const l = (don ? [donJa(im, z.quad)] : [0, 1].map(w => japanese(im, z.quad, w))).filter(v => v != null); if (!l.length) return; if (don) L.gold = (L.gold || 0) + (donGold(im, z.quad) ? 1 : -1);
    L.k = (L.k || 0) + 1; L.s = (L.k > 5 ? L.s * .85 : L.s) + l.reduce((a, v) => a + clamp(v, -5, 5), 0); if (L.k > 1) verdict(t, 5);   // el nombre y el texto en la misma mirada: la gente retira la carta al segundo. Las primeras, que suelen ir movidas, se van olvidando
  }
  /** Ya se sabe el idioma (y si es dorada). Si la carta se va antes de tiempo, basta con que se incline hacia uno. */
  function verdict(t, min) {
    const L = t.lg; if (Math.abs(L.s) < min || !L.item) return;
    t.lg = null; const ja = L.s > 0, l = ja ? 'ja' : 'en', I = L.item, can = t.opts.filter(k => langsFor(k).includes(l)), same = L.gold && can.filter(k => goldDon(k) === L.gold > 0), pool = same?.length ? same : can, top = pool[0], kin = top && !price(top, l) ? [...sameArt(top), ...jaOf(top, true)] : [], key = pool.find(k => kin.includes(k) && price(k, l)) || top; if (!key || !tray.includes(I)) return;   // entre reimpresiones iguales, la que tiene precio en ese idioma
    if (L.check) { if (I.key === key && I.lang === l || I.mine && I.lang === l) return; I.tracks.delete(t.id); if (L.extra) { I.n = Math.max(1, I.n - 1); paint(I); } const o = tray.find(z => z.lang === l && (z.key === key || z.mine && z.opts.includes(key))); if (o) { o.tracks.add(t.id); t.k = o; } else { const i = add(t, key, l, true); i.two = twice(pool); paint(i); } return; }
    if (I.mine) return; I.sure = true; I.two = twice(pool); become(I, key, l, false);   // con otra que aún no ha dicho su idioma no se junta
  }
  /** Tiradas japonesas con el mismo dibujo y precios distintos: eso no lo dice la foto, lo tiene que elegir quien la tiene. */
  const twice = pool => onlyJa(pool[0]) && pool[1] && onlyJa(pool[1]) && ownPhoto(pool[0]) && ownPhoto(pool[1]) && !!card(pool[1]).v && /Asia/.test(card(pool[1]).v);
  /** La de la bandeja pasa a ser otra edición; si esa ya estaba, se juntan. */
  function become(I, key, l, any = true) { const twin = tray.find(z => z !== I && z.key === key && z.lang === l && (any || z.sure || z.mine)); if (I.key !== key || I.lang !== l) { I.key = key; I.lang = l; ask(key).then(() => paint(I)); } if (twin) { twin.n += I.n; I.tracks.forEach(id => { twin.tracks.add(id); if (T.has(id)) T.get(id).k = twin; }); tray.splice(tray.indexOf(I), 1); } paint(I); }

  /* ---------- idioma y edición por la impresión ---------- */
  function compare(t) {
    const w = wide(t) * full.width / innerWidth; if (w < 210) { t.cmp.at = performance.now(); return; } const z = crop(full, fx, t.quad, .04); if (!z) return; printing = t.cmp; printing.at = performance.now(); if (t.cmp.lg) { printer.postMessage({ tongue: true, id: t.id, w: z.w, h: z.h, quad: z.quad, buf: z.buf }, [z.buf]); return; } printer.postMessage({ id: t.id, key: t.id, urls: t.cmp.P.map(p => p.url), w: z.w, h: z.h, quad: z.quad, buf: z.buf }, [z.buf]);
  }
  const judge = m => {
    if (m.check) return; const C = printing; printing = null; if (!C) return; if (m.tongue) return spoken(C, m.tongue); if (!m.r) return; C.n++; for (const [i, j, n, , , t] of m.r.pairs) { const s = C.sum.get(i + ',' + j) || [n, 0]; s[1] += t; C.sum.set(i + ',' + j, s); } const vs = (i, j) => { const s = C.sum.get(i < j ? i + ',' + j : j + ',' + i); return !s || s[0] < 3 ? null : (i < j ? 1 : -1) * s[1] / C.n; }, I = C.item; if (I.mine || I.sure && !C.check) return;
    const need = (a, b) => a.k.startsWith('ja|') !== b.k.startsWith('ja|') ? 5.5 : C.n < 2 ? 6 : 3.5, W = C.P.findIndex((p, i) => C.P.every((o, j) => i === j || vs(i, j) != null && vs(i, j) >= need(p, o))); if (W < 0) { if (C.n > 6) for (const t of T.values()) if (t.cmp === C) t.cmp = null; return; }
    settle(C, C.P[W].k, C.P[W].l);
  };
  /** Ya se sabe cuál es. */
  function settle(C, key, l) {
    const I = C.item; if (C.check) { const t = C.check; t.cmp = null; if (I.key === key && I.lang === l) return; I.tracks.delete(t.id); const o = tray.find(z => z.key === key && z.lang === l); if (o) { o.tracks.add(t.id); t.k = o; } else add(t, key, l, true); return; } I.sure = true; for (const t of T.values()) if (t.cmp === C) t.cmp = null; cfg.jp = ja(key); become(I, key, l, false);   // con otra que aún no se ha decidido no se junta: puede ser la misma en otro idioma
  }
  /** Lo que dicen las dos redes del texto. Si es japonesa, ya está; si no, queda ver la edición y si es inglesa o española. */
  function spoken(C, l) {
    const L = C.lg, I = C.item; if (!L || I.mine || !tray.includes(I)) return; L.n++; if (L.n > 12) { C.lg = null; C.n = C.P ? 0 : 9; return; } if (l.length) { L.k = (L.k || 0) + 1; L.s = L.s * .85 + l.reduce((a, v) => a + clamp(v, -5, 5), 0); } if (!(Math.abs(L.s) >= (L.k > 1 ? 4 : 6))) return;
    const J = L.s > 0, K = C.opts.filter(k => ja(k) === J); C.lg = null; C.n = 0; if (!K.length) return; cfg.jp = J;
    if (J) { const was = K.includes(I.key) ? I.key : K[0], V = new Set(K.map(k => price(k, 'ja')?.v ?? 0)); settle(C, was, 'ja'); const i = tray.find(z => z.key === was && z.lang === 'ja'); if (i && V.size > 1) { i.two = 'num'; paint(i); } return; }
    const key = K.includes(I.key) ? I.key : K[0], lang = ja(I.key) ? defLang(key) : I.lang; C.P = prints(K); if (!C.P) return settle(C, key, lang); printer.postMessage({ urls: C.P.map(p => p.url) }); if (!C.check && I.key !== key) { I.opts = K.concat(C.opts.filter(ja)); become(I, key, lang, false); }
  }

  /* ---------- marcos ---------- */
  const size = () => { const k = Math.min(3, devicePixelRatio || 1); ov.width = innerWidth * k; ov.height = innerHeight * k; g.setTransform(k, 0, 0, k, 0, 0); }; size(); addEventListener('resize', size);
  const draw = () => { if (dead) return; requestAnimationFrame(draw); g.clearRect(0, 0, innerWidth, innerHeight); for (const t of T.values()) { if (!t.quad) continue; t.draw.forEach((p, i) => { p[0] += (t.quad[i][0] - p[0]) * .38; p[1] += (t.quad[i][1] - p[1]) * .38; }); t.a += ((t.miss ? 0 : 1) - t.a) * .2; if (t.a < .02) continue; const P = t.draw.map(p => [p[0] * innerWidth, p[1] * innerHeight]), on = !!t.k; g.globalAlpha = t.a * (on ? 1 : .45); g.lineWidth = on ? 3 : 2; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], c = P[(i + 3) % 4], f = .1, u = [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], v = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; i ? g.lineTo(...u) : g.moveTo(...u); g.quadraticCurveTo(...a, ...v); } g.closePath(); if (on) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fill(); } g.stroke(); } g.globalAlpha = 1; }; requestAnimationFrame(draw);

  /* ---------- bandeja ---------- */
  const total = () => tray.reduce((a, i) => a + i.n, 0), made = new Map();
  function paint(only) {
    for (const i of tray) { if (only && only !== i && made.has(i)) continue; const c = card(i.key, i.lang), p = price(i.key, i.lang), n = press(el('button.tr' + ((i.two || !i.sure && (i.opts.length > 1 || i.key.startsWith('op|'))) && !i.mine ? '.duda' : ''), { type: 'button', 'aria-label': `${c.name}, ${i.n}. Cambiar` }, pic(c, { eager: true }), el('span.lg', {}, flag(i.lang)), i.n > 1 && el('b.own', { textContent: i.n }), el('span.t1', { textContent: p ? eur(p.v, true) : p === null ? '—' : '…' })), () => edit(i)); made.set(i, n); }
    for (const i of made.keys()) if (!tray.includes(i)) made.delete(i); strip.replaceChildren(...tray.map(i => made.get(i))); const n = total(), v = tray.reduce((a, i) => a + (price(i.key, i.lang)?.v || 0) * i.n, 0); stash(); empty.hidden = !n; save.disabled = !n; save.textContent = n ? (B ? `Colocar ${n} en la página ${page + 1}` : trade ? `Añadir ${n} al cambio` : `Guardar ${n}`) + (v ? ` · ${eur(v, true)}` : '') : B ? 'Enfoca la página de tu binder' : 'Aún no hay cartas';
  }
  function edit(i) {
    sheet((body, sh) => { const put1 = () => { i.mine = true; paint(i); }, main = el('div.stk'), show = () => { const c = card(i.key, i.lang), L = langsFor(i.key); main.replaceChildren(el('div.ed-c', {}, pic(c, { eager: true }), el('div', {}, el('h2', { textContent: c.name }), el('p.sub', { textContent: [c.setName, c.label, c.v].filter(Boolean).join(' · ') }), c.foto ? el('p.sub.ed-f', { textContent: c.foto }) : '')), ...(L.length > 1 ? [field('Idioma', chips(L.map(l => [l, LANGS[l]]), () => i.lang, l => { i.lang = l; cfg.lang[c.g] = l; saveCfg(); put1(); show(); }))] : [])); }; show();
      body.append(main, i.two ? el('p.sub', { textContent: i.two === 'num' ? 'Este dibujo salió en varias colecciones japonesas, con precios distintos. Mira el número de abajo de la carta y elige la que coincida.' : 'Hay dos tiradas con este mismo dibujo y precios distintos. Si la tuya lleva impreso «For Asia», es la edición Asia; si no, es la primera.' }) : '', i.opts.length > 1 ? field('Mismo dibujo, otra edición', el('div.grid.g4', {}, ...i.opts.map(k => { const l = langsFor(k).includes(i.lang) ? i.lang : defLang(k), c = card(k, l) || card(k), t = press(tile(c, { lang: onlyJa(k) ? 'ja' : c.g === 'op' ? l : '', note: c.ja ? c.v : c.num === 'DON!!' ? (goldDon(k) ? 'Dorada' : c.v || c.setName) : c.setName }), () => { i.key = k; i.lang = onlyJa(k) ? 'ja' : langsFor(k).includes(i.lang) ? i.lang : defLang(k); cfg.jp = k.startsWith('ja|'); [...t.parentElement.children].forEach(x => x.classList.toggle('sel', x === t)); ask(k).then(() => paint(i)); put1(); show(); }); t.classList.toggle('sel', k === i.key); return t; }))) : '', field('Copias', stepper(() => i.n, n => { i.n = n; paint(i); }, 1)), field('Pagado por unidad', money(i.paid, v => { i.paid = v; })), field('Estado', chips(Object.entries(COND), () => i.cond, v => { i.cond = v; cfg.cond = v; saveCfg(); })), checkable(card(i.key)) ? press(el('button.panel.rbtn', { type: 'button', innerHTML: icon('scan', 24) }, el('span', {}, el('b', { textContent: 'Revisar estado' }), el('small', { textContent: i.check ? 'Ya revisada. Toca para repetir' : card(i.key).g === 'op' ? 'Desgaste y centrado del dorso' : 'Desgaste, centrado y posibles falsas' })), el('i', { innerHTML: icon('next', 18) })), async () => { await sh.close(); const { openCheck } = await import('./check.js'); openCheck({ key: i.key, lang: i.lang, borrow: () => cam.stream, save: r => { i.cond = r.cond; i.check = r.check; paint(i); toast('Estado apuntado'); } }); }) : '', press(el('button.go', { type: 'button', textContent: 'Listo' }), () => { if (i.two) put1(); document.activeElement?.blur(); sh.close(); }), press(el('button.del', { type: 'button', innerHTML: icon('trash', 18) + '<span>Quitar de la bandeja</span>' }), () => { tray.splice(tray.indexOf(i), 1); paint(); sh.close(); })); }, { label: 'Carta escaneada', onclose: () => stash() });
  }
  async function keep() {
    if (!tray.length) return; if (trade) { const l = tray.slice(); await back(); buzz(18); return trade(l); } const l = tray.slice(), n = total(), undo = [], uid = new Map(), used = new Set(B ? Object.values(B.slots).map(s => s?.u).filter(Boolean) : []);
    for (const i of l.slice().reverse()) { const mine = B && [...items.values()].find(x => x.key === i.key && x.lang === i.lang && !used.has(x.uid)); if (mine) uid.set(i, mine.uid); else { const u = addItem(i.key, { lang: i.lang, cond: i.cond, qty: i.n, paid: i.paid, extra: i.check ? { check: i.check } : {} }); undo.push(u); uid.set(i, u.uid || [...items.values()].find(x => x.key === i.key && x.lang === i.lang)?.uid); } }
    if (B) { const b = binders.get(B.id), was = { ...b.slots }; place(b, l, uid); putBinder(b); undo.push(() => { b.slots = was; putBinder(b); }); }
    tray.length = 0; T.forEach(t => { t.k = t.cmp = t.lg = null; t.done = true; t.opts = []; }); best = 0; snap = null; stash(); paint(); buzz(18); if (B) await back(); toast(B ? `Página ${page + 1} colocada` : `${n} ${n === 1 ? 'guardada' : 'guardadas'}`, () => undo.reverse().forEach(f => f()));
  }
  /** Cada carta al mismo bolsillo en el que está en el binder de verdad. */
  function place(b, l, uid) {
    const S = b.cols * b.rows, base = page * S, spots = (snap || []).filter(s => l.includes(s.t)).map(s => { const x = s.q.map(p => p[0]), y = s.q.map(p => p[1]); return { i: s.t, x: (Math.min(...x) + Math.max(...x)) / 2, y: (Math.min(...y) + Math.max(...y)) / 2, w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; }), left = new Map(l.map(i => [i, i.n])), put1 = (n, i) => { while (b.slots[n]) n++; b.slots[n] = { k: i.key, u: uid.get(i) }; left.set(i, left.get(i) - 1); b.pages = Math.max(b.pages || 2, Math.ceil((n + 1) / S)); };
    if (spots.length) { const m = a => a.sort((x, y) => x - y)[a.length >> 1], w = m(spots.map(s => s.w)) * 1.07, h = m(spots.map(s => s.h)) * 1.06, x0 = Math.min(...spots.map(s => s.x)), y0 = Math.min(...spots.map(s => s.y)); spots.sort((a, c) => a.y - c.y || a.x - c.x).forEach(s => { const c = clamp(Math.round((s.x - x0) / w), 0, b.cols - 1), r = clamp(Math.round((s.y - y0) / h), 0, b.rows - 1), had = b.slots[base + r * b.cols + c]; if (had?.k === s.i.key) { had.u = uid.get(s.i); left.set(s.i, left.get(s.i) - 1); } else put1(base + r * b.cols + c, s.i); }); } for (const [i, n] of left) for (let k = 0; k < n; k++) put1(base, i);
  }
  paint(); onEye = receive; onPrint = judge; cam.start(); wake.tell = p => { if (!live) say(`Preparando el reconocedor… ${Math.round(p * 100)} %`); }; if (!live) say('Preparando el reconocedor…');
  wake().then(() => { live = true; say(B ? 'Enfoca la página entera' : ''); root.dataset.listo = '1'; }).catch(() => { if (dead) return; say('Sin reconocedor'); msg.replaceChildren(el('p', { textContent: 'No se ha podido descargar el reconocedor. La primera vez hace falta conexión.' }), press(el('button.go', { type: 'button', textContent: 'Reintentar' }), () => back().then(() => openScan({ binder, page, trade })))); });
  if (localStorage.debugVitrina) window.scanDbg = { T, tray };
}
