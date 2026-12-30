// Escanear: varias cartas a la vez, sin pulsar nada. Lo reconocido espera en una bandeja; se guarda cuando tú dices.
import { el, push, back, leave, sheet, toast, buzz, clamp, calm, EASE, DRAWER, ghost } from './fx.js'; import { icon } from './icons.js';
import { items, cfg, saveCfg, binders, putBinder } from './store.js'; import { card, gameOf, price, ask, LANGS, COND, westKey, getIndex, normNum } from './cat.js'; import { jaTwins } from '../../js/data.js';
import { eur, btn, press, chips, field, stepper, money, tile, tag, pic } from './ui.js'; import { addItem, langsFor, defLang } from './card.js';
const tray = [], LS = localStorage; let eye = null, ready = null, printer = null, onEye = null, onPrint = null, progress = 0;

/** El reconocedor se carga una vez y se queda para la siguiente. */
const wake = () => ready ??= new Promise((ok, ko) => {
  eye = new Worker('js/eye.js', { type: 'module' }); const fail = e => { eye?.terminate(); eye = ready = null; ko(e); }; eye.onerror = fail;
  eye.onmessage = ({ data: m }) => { if (m.progress) { progress = m.progress; wake.tell?.(progress); } else if (m.ready) ok(); else if (m.failed) fail(Error('índice')); else onEye?.(m); };
  const at = p => new URL(p, document.baseURI).href, imgs = { dorso: at('data/dorso.webp'), dorsoja: at('data/dorso-ja.webp') }; for (const l of ['en', 'es', 'ja']) for (const s of getIndex(l)?.sets || []) if (s.i) imgs[l + '/' + s.id] = s.i; eye.postMessage({ imgs }); eye.postMessage({ bank: at('data/art'), more: [at('data/op-art')] });
  printer = new Worker('js/print-worker.js', { type: 'module' }); printer.onmessage = ({ data: m }) => onPrint?.(m); printer.onerror = () => onPrint?.({});
});

/** Qué cartas pueden ser: la vista, las reediciones con el mismo dibujo y la japonesa. La primera es la más probable. */
function options(ids) {
  const out = new Map(), top = ids[0][3], op = ids[0][0] === 'op', add = (key, s) => { if (!out.has(key) && card(key)) out.set(key, s); };
  for (const [l, set, num, sim, same] of ids) { if (l === 'dorso' || (l === 'op') !== op || (sim ? sim < top - (op ? .05 : .14) : same < (op ? .93 : .85))) continue; const s = sim || top - .1; if (op) add('op|' + num, s); else if (l === 'ja') add(`ja|${set}|${normNum(num)}`, s); else { add(westKey(set, num), s); jaTwins(set, num).forEach(j => add(`ja|${j.set}|${normNum(j.num)}`, s - .01)); } }
  const w = k => out.get(k) + (op ? card(k).v || /RE$|PRE$|ANN|-PR$/.test(card(k).set) ? 0 : .02 : k.startsWith('ja|') === !!cfg.jp ? .06 : 0); return [...out.keys()].sort((a, b) => w(b) - w(a)).slice(0, 8);
}
const own = (key, l) => { const c = card(key, l), r = c?.ref; return r?.img && r.src === r.lang ? r.img + '/high.webp' : ''; };

export async function openScan({ binder, page } = {}) {
  const video = el('video', { muted: true, playsInline: true, autoplay: true }), ov = el('canvas.ov'), g = ov.getContext('2d'), state = el('div.sn-st', { role: 'status', textContent: 'Abriendo cámara…' }), msg = el('div.sn-msg'), strip = el('div.tray.scroll'), save = press(el('button.go', { type: 'button', disabled: true }), () => keep());
  let stream, track, torch = false, zoom = 1, maxZ = 1, dead = false, busy = false, seq = 0, last = 0, printing = null, unknownAt = 0, snap = null, best = 0; const T = new Map(), B = binder && binders.get(binder.id), small = new OffscreenCanvas(432, 880), sx = small.getContext('2d', { willReadFrequently: true }), full = new OffscreenCanvas(2, 2), fx = full.getContext('2d', { willReadFrequently: true });
  const bT = btn('torch', 'Linterna', async () => { torch = !torch; bT.classList.toggle('on', torch); await tune(); }), bZ = press(el('button.ib', { type: 'button', 'aria-label': 'Zoom' }, el('b', { textContent: '1×' })), async () => { zoom = zoom > 1 ? 1 : Math.min(2, maxZ); LS.vzoom = zoom; bZ.firstChild.textContent = zoom + '×'; await tune(); }); bT.hidden = bZ.hidden = true;
  const root = el('div.layer.sn', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escanear' }, video, ov, el('div.sn-top', {}, btn('x', 'Cerrar', () => back()), state, bZ, bT), msg, el('div.sn-bot', {}, strip, el('div.sn-act', {}, save))); document.body.append(root); if (!calm.matches) root.animate([{ transform: 'translate3d(0,100%,0)' }, { transform: 'none' }], { duration: 360, easing: DRAWER });
  const say = t => { if (state.textContent !== t) state.textContent = t; };
  push(() => { dead = true; onEye = onPrint = wake.tell = null; stop(); clearInterval(timer); removeEventListener('resize', size); document.removeEventListener('visibilitychange', vis); eye?.postMessage({ reset: true }); leave(root, [{ transform: 'none' }, { transform: 'translate3d(0,100%,0)' }], { duration: 280, easing: DRAWER }); const n = total(); if (n) toast(`${n} sin guardar`, () => openScan({ binder, page }), 'Volver'); }, root);

  /* ---------- cámara ---------- */
  const tune = () => track?.applyConstraints({ advanced: [...((track.getCapabilities?.().focusMode || []).includes('continuous') ? [{ focusMode: 'continuous' }] : []), ...(maxZ > 1 ? [{ zoom }] : []), ...(bT.hidden ? [] : [{ torch }])] }).catch(() => {}), stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = track = null; };
  const ask1 = id => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 2560 }, height: { ideal: 1440 } } });
  async function start() {
    msg.replaceChildren(); if (!navigator.mediaDevices?.getUserMedia) return trouble('Este navegador no da acceso a la cámara.'); stop();
    try {
      let s; try { s = await ask1(LS.cam); } catch (e) { if (!LS.cam || e.name === 'NotAllowedError') throw e; s = await ask1(); }
      const n = d => +(d.label.match(/camera2? (\d+)/i)?.[1] ?? 99), cams = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput' && !/front|frontal|user/i.test(d.label)).sort((a, b) => n(a) - n(b)), t = s.getVideoTracks()[0];
      if (!LS.cam && cams.length > 1 && n(cams[0]) < 99 && t.label !== cams[0].label) { s.getTracks().forEach(x => x.stop()); try { s = await ask1(cams[0].deviceId); } catch { s = await ask1(); } }   // en Android a veces toca el gran angular, que no enfoca de cerca
      if (dead) return s.getTracks().forEach(x => x.stop()); stream = s; video.srcObject = s; track = s.getVideoTracks()[0]; await video.play().catch(() => {}); const c = track.getCapabilities?.() || {}; maxZ = c.zoom?.max || 1; zoom = maxZ >= 2 && LS.vzoom === '2' ? 2 : 1; bT.hidden = !c.torch; bZ.hidden = maxZ < 2; bZ.firstChild.textContent = zoom + '×'; torch = false; bT.classList.remove('on'); tune();
    } catch (e) { trouble(e.name === 'NotAllowedError' ? 'Falta el permiso de la cámara. Actívalo en el candado de la barra de direcciones o en los ajustes del móvil.' : 'No se ha podido abrir la cámara.'); }
  }
  const trouble = t => { say('Sin cámara'); msg.replaceChildren(el('p', { textContent: t }), press(el('button.go', { type: 'button', textContent: 'Reintentar' }), start)); }, vis = () => document.hidden ? stop() : start(); document.addEventListener('visibilitychange', vis);
  video.onclick = e => { const x = e.clientX, y = e.clientY, hit = [...T.values()].find(t => t.k && !t.miss && inside(t.quad, x, y)); if (hit) { const i = tray.find(z => z.tracks.has(hit.id)); if (i) { i.n++; buzz(12); paint(i); toast(`Otra de ${card(i.key, i.lang).name}: ya van ${i.n}`, () => { i.n--; paint(); }); return; } } if ((track?.getCapabilities?.().focusMode || []).includes('single-shot')) { track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x: x / innerWidth, y: y / innerHeight }] }, { focusMode: 'single-shot' }] }).catch(() => {}); setTimeout(tune, 2500); } }; ov.style.pointerEvents = 'none';
  const inside = (q, x, y) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const a = [q[i][0] * innerWidth, q[i][1] * innerHeight], b = [q[j][0] * innerWidth, q[j][1] * innerHeight]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

  /* ---------- fotogramas ---------- */
  const view = () => { const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(innerWidth / vw, innerHeight / vh), w = innerWidth / k, h = innerHeight / k; return [(vw - w) / 2, (vh - h) / 2, w, h]; }, wide = t => { const q = t.quad; return (Math.hypot((q[1][0] - q[0][0]) * innerWidth, (q[1][1] - q[0][1]) * innerHeight) + Math.hypot((q[2][0] - q[3][0]) * innerWidth, (q[2][1] - q[3][1]) * innerHeight)) / 2; };
  const covered = () => !!root.nextElementSibling?.classList.contains('layer'); let live = false, held = null;
  function send() {
    if (busy || !live || dead || document.hidden || covered() || video.readyState < 2 || !video.videoWidth || performance.now() - last < 60) return; last = performance.now(); const [x, y, w, h] = view(), H = Math.round(Math.min(1000, 432 * h / w)); if (small.height !== H) small.height = H; sx.drawImage(video, x, y, w, h, 0, 0, 432, H);
    held = !printing && [...T.values()].filter(t => t.cmp && !t.miss && t.n > 2 && t.cmp.n < 7 && t.part > .8).sort((a, b) => (a.cmp.at || 0) - (b.cmp.at || 0))[0] || null; if (held) { const k = Math.min(1, 1440 / w), fw = Math.round(w * k), fh = Math.round(h * k); if (full.width !== fw || full.height !== fh) { full.width = fw; full.height = fh; } fx.imageSmoothingQuality = 'high'; fx.drawImage(video, x, y, w, h, 0, 0, fw, fh); }
    const d = sx.getImageData(0, 0, 432, H); busy = true; eye.postMessage({ seq: ++seq, w: 432, h: H, max: 4, buf: d.data.buffer }, [d.data.buffer]);
  }
  const timer = setInterval(send, 30);
  const receive = m => {
    busy = false; if (m.error) console.warn(m.error); const now = performance.now(), keepIds = new Set(); let back = false;
    for (const c of m.cards) { if (c.ids[0][0] === 'dorso') { back = true; continue; } keepIds.add(c.id); let t = T.get(c.id); if (!t) { t = { id: c.id, draw: c.quad.map(p => [...p]), opts: options(c.ids), a: 0 }; T.set(c.id, t); } Object.assign(t, { quad: c.quad, n: c.n, miss: c.miss, part: c.part, sim: c.sim }); if (t.opts.length && !t.k && !t.done && c.n > 3 && !c.miss) take(t); }
    for (const [id, t] of T) if (!keepIds.has(id)) { T.delete(id); const i = tray.find(z => z.tracks.has(id)); if (i) { i.tracks.delete(id); i.seen = now; } }
    if (held && !held.miss && T.has(held.id)) compare(held); const seen = [...T.values()].filter(t => t.k && !t.miss); if (seen.length >= best && seen.length) { best = seen.length; snap = seen.map(t => ({ t: t.k, q: t.quad.map(p => [p[0] * innerWidth, p[1] * innerHeight]) })); }
    const odd = m.unknown.some(q => (q[1][0] - q[0][0]) > .4); unknownAt = odd && !seen.length ? unknownAt || now : 0; say(seen.length ? seen.length === 1 ? seen[0].again && seen[0].n > 12 ? 'Ya está. Si es otra copia, tócala' : card(seen[0].k.key, seen[0].k.lang).name : seen.length + ' cartas' : back ? 'Dale la vuelta' : unknownAt && now - unknownAt > 2500 ? 'No la reconozco: evita reflejos' : B ? `Enfoca la página entera` : 'Apunta a una o varias cartas');
  };
  /** Nueva a la vista: a la bandeja. La misma que se fue y vuelve no cuenta dos veces; dos a la vez, sí. */
  const alive = i => [...i.tracks].some(id => T.has(id) && !T.get(id).miss), prints = opts => { const P = []; for (const k of opts.slice(0, 4)) for (const l of k.startsWith('ja|') ? ['ja'] : ['en', 'es']) { const url = own(k, l); if (url && P.length < 6) P.push({ k, l, url }); } return P.length > 1 ? P : null; };
  function take(t) {
    const key = t.opts[0], P = key.startsWith('op|') ? null : prints(t.opts), like = tray.filter(z => z.key === key || z.opts.includes(key)), old = like.find(z => !alive(z));
    if (old) { t.k = old; t.again = true; old.tracks.add(t.id); if (P && !old.mine) { if (old.sure) t.cmp = { P, n: 0, sum: new Map(), item: old, check: t }; else t.cmp = old.cmp; } return; }
    const twin = !P && like.find(z => z.opts.length < 2); if (twin) { t.k = twin; twin.tracks.add(t.id); twin.n = Math.max(twin.n, [...twin.tracks].filter(id => T.has(id) && !T.get(id).miss).length); paint(twin); buzz(12); return; }
    const i = add(t, key, key.startsWith('ja|') ? 'ja' : defLang(key), !P && t.opts.length < 2); if (P) { i.cmp = t.cmp = { P, n: 0, sum: new Map(), item: i }; printer.postMessage({ urls: P.map(p => p.url) }); }
  }
  function add(t, key, lang, sure) {
    const i = { key, lang, opts: t.opts, n: 1, tracks: new Set([t.id]), paid: null, cond: cfg.cond, sure }; t.k = i; t.again = false; tray.unshift(i); buzz(14); ask(key).then(() => paint(i)); paint(i);
    if (!calm.matches && T.has(t.id)) { const v = strip.querySelector('.pic'), q = t.quad, f = { left: Math.min(q[0][0], q[3][0]) * innerWidth, top: Math.min(q[0][1], q[1][1]) * innerHeight, width: wide(t), height: wide(t) * 88 / 63 }, im = card(key, lang).img; if (v && im) { v.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 200, easing: EASE, fill: 'backwards' }); ghost(im, f, v.getBoundingClientRect(), 380); } } return i;
  }
  /* ---------- idioma y edición por la impresión ---------- */
  function compare(t) {
    const w = wide(t) * full.width / innerWidth; if (w < 210) { t.cmp.at = performance.now(); return; } const q = t.quad.map(p => [p[0] * full.width, p[1] * full.height]), X = q.map(p => p[0]), Y = q.map(p => p[1]), m = w * .04, x0 = Math.max(0, Math.min(...X) - m | 0), y0 = Math.max(0, Math.min(...Y) - m | 0), W = Math.min(full.width, Math.ceil(Math.max(...X) + m)) - x0, H = Math.min(full.height, Math.ceil(Math.max(...Y) + m)) - y0; if (W < 100 || H < 100) return;
    const buf = fx.getImageData(x0, y0, W, H).data.buffer; printing = t.cmp; printing.at = performance.now(); printer.postMessage({ id: t.id, key: t.id, urls: t.cmp.P.map(p => p.url), w: W, h: H, quad: q.map(p => [p[0] - x0, p[1] - y0]), buf }, [buf]);
  }
  const judge = m => {
    const C = printing; printing = null; if (!C || !m.r) return; C.n++; for (const [i, j, n, , , t] of m.r.pairs) { const s = C.sum.get(i + ',' + j) || [n, 0]; s[1] += t; C.sum.set(i + ',' + j, s); } const vs = (i, j) => { const s = C.sum.get(i < j ? i + ',' + j : j + ',' + i); return !s || s[0] < 3 ? null : (i < j ? 1 : -1) * s[1] / C.n; }, I = C.item; if (I.mine || I.sure && !C.check) return;
    const need = (a, b) => a.k.startsWith('ja|') !== b.k.startsWith('ja|') ? 5.5 : C.n < 2 ? 6 : 3.5, W = C.P.findIndex((p, i) => C.P.every((o, j) => i === j || vs(i, j) != null && vs(i, j) >= need(p, o))); if (W < 0) { if (C.n > 6) for (const t of T.values()) if (t.cmp === C) t.cmp = null; return; }
    const p = C.P[W], key = p.k; if (C.check) { const t = C.check; t.cmp = null; if (I.key === key && I.lang === p.l) return; I.tracks.delete(t.id); const o = tray.find(z => z.key === key && z.lang === p.l); if (o) { o.tracks.add(t.id); t.k = o; } else add(t, key, p.l, true); return; } I.sure = true; for (const t of T.values()) if (t.cmp === C) t.cmp = null; const twin = tray.find(z => z !== I && z.key === key && z.lang === p.l); if (I.key !== key || I.lang !== p.l) { I.key = key; I.lang = p.l; ask(key).then(() => paint(I)); } if (twin) { twin.n += I.n; I.tracks.forEach(id => { twin.tracks.add(id); if (T.has(id)) T.get(id).k = twin; }); tray.splice(tray.indexOf(I), 1); } cfg.jp = key.startsWith('ja|'); paint(I);
  };

  /* ---------- marcos ---------- */
  const size = () => { const k = Math.min(3, devicePixelRatio || 1); ov.width = innerWidth * k; ov.height = innerHeight * k; g.setTransform(k, 0, 0, k, 0, 0); }; size(); addEventListener('resize', size);
  const draw = () => { if (dead) return; requestAnimationFrame(draw); g.clearRect(0, 0, innerWidth, innerHeight); for (const t of T.values()) { if (!t.quad) continue; t.draw.forEach((p, i) => { p[0] += (t.quad[i][0] - p[0]) * .38; p[1] += (t.quad[i][1] - p[1]) * .38; }); t.a += ((t.miss ? 0 : 1) - t.a) * .2; if (t.a < .02) continue; const P = t.draw.map(p => [p[0] * innerWidth, p[1] * innerHeight]), on = !!t.k; g.globalAlpha = t.a * (on ? 1 : .45); g.lineWidth = on ? 3 : 2; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], c = P[(i + 3) % 4], f = .1, u = [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], v = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; i ? g.lineTo(...u) : g.moveTo(...u); g.quadraticCurveTo(...a, ...v); } g.closePath(); if (on) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fill(); } g.stroke(); } g.globalAlpha = 1; }; requestAnimationFrame(draw);

  /* ---------- bandeja ---------- */
  const total = () => tray.reduce((a, i) => a + i.n, 0), made = new Map();
  function paint(only) {
    for (const i of tray) { if (only && only !== i && made.has(i)) continue; const c = card(i.key, i.lang), p = price(i.key, i.lang), n = press(el('button.tr' + (i.opts.length > 1 && !i.sure && !i.mine ? '.duda' : ''), { type: 'button', 'aria-label': `${c.name}, ${i.n}. Cambiar` }, pic(c, { eager: true }), el('span.lg', { textContent: tag(i.lang) }), i.n > 1 && el('b.own', { textContent: i.n }), el('span.t1', { textContent: p ? eur(p.v, true) : p === null ? '—' : '…' })), () => edit(i)); made.set(i, n); }
    for (const i of made.keys()) if (!tray.includes(i)) made.delete(i); strip.replaceChildren(...tray.map(i => made.get(i))); const n = total(), v = tray.reduce((a, i) => a + (price(i.key, i.lang)?.v || 0) * i.n, 0); save.disabled = !n; save.textContent = n ? (B ? `Colocar ${n} en la página ${page + 1}` : `Guardar ${n}`) + (v ? ` · ${eur(v, true)}` : '') : B ? 'Enfoca la página de tu binder' : 'Aún no hay cartas';
  }
  function edit(i) {
    sheet((body, sh) => { const put1 = () => { i.mine = true; paint(i); }, main = el('div.stk'), show = () => { const c = card(i.key, i.lang), L = langsFor(i.key); main.replaceChildren(el('h2', { textContent: c.name }), el('p.sub', { textContent: [c.setName, c.label, c.v].filter(Boolean).join(' · ') }), ...(L.length > 1 ? [field('Idioma', chips(L.map(l => [l, LANGS[l]]), () => i.lang, l => { i.lang = l; cfg.lang[c.g] = l; saveCfg(); put1(); show(); }))] : [])); }; show();
      body.append(main, i.opts.length > 1 ? field('Mismo dibujo, otra edición', el('div.grid.g4', {}, ...i.opts.map(k => { const c = card(k, i.lang) || card(k), t = press(tile(c, { sub: c.label, note: c.setName, lang: k.startsWith('ja|') ? 'JP' : '' }), () => { i.key = k; i.lang = k.startsWith('ja|') ? 'ja' : langsFor(k).includes(i.lang) ? i.lang : defLang(k); cfg.jp = k.startsWith('ja|'); [...t.parentElement.children].forEach(x => x.classList.toggle('sel', x === t)); ask(k).then(() => paint(i)); put1(); show(); }); t.classList.toggle('sel', k === i.key); return t; }))) : '', field('Copias', stepper(() => i.n, n => { i.n = n; paint(i); }, 1)), field('Pagado por unidad', money(i.paid, v => { i.paid = v; })), field('Estado', chips(Object.entries(COND), () => i.cond, v => { i.cond = v; cfg.cond = v; saveCfg(); })), press(el('button.go', { type: 'button', textContent: 'Listo' }), () => { document.activeElement?.blur(); sh.close(); }), press(el('button.del', { type: 'button', innerHTML: icon('trash', 18) + '<span>Quitar de la bandeja</span>' }), () => { tray.splice(tray.indexOf(i), 1); paint(); sh.close(); })); }, { label: 'Carta escaneada' });
  }
  async function keep() {
    if (!tray.length) return; const l = tray.slice(), n = total(), undo = [], uid = new Map(), used = new Set(B ? Object.values(B.slots).map(s => s?.u).filter(Boolean) : []);
    for (const i of l.slice().reverse()) { const mine = B && [...items.values()].find(x => x.key === i.key && x.lang === i.lang && !used.has(x.uid)); if (mine) uid.set(i, mine.uid); else { const u = addItem(i.key, { lang: i.lang, cond: i.cond, qty: i.n, paid: i.paid }); undo.push(u); uid.set(i, u.uid || [...items.values()].find(x => x.key === i.key && x.lang === i.lang)?.uid); } }
    if (B) { const b = binders.get(B.id), was = { ...b.slots }; place(b, l, uid); putBinder(b); undo.push(() => { b.slots = was; putBinder(b); }); }
    tray.length = 0; T.forEach(t => { t.k = null; t.cmp = null; t.done = true; t.opts = []; }); best = 0; snap = null; paint(); buzz(18); if (B) await back(); toast(B ? `Página ${page + 1} colocada` : `${n} ${n === 1 ? 'guardada' : 'guardadas'}`, () => undo.reverse().forEach(f => f()));
  }
  /** Cada carta al mismo bolsillo en el que está en el binder de verdad. */
  function place(b, l, uid) {
    const S = b.cols * b.rows, base = page * S, spots = (snap || []).filter(s => l.includes(s.t)).map(s => { const x = s.q.map(p => p[0]), y = s.q.map(p => p[1]); return { i: s.t, x: (Math.min(...x) + Math.max(...x)) / 2, y: (Math.min(...y) + Math.max(...y)) / 2, w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; }), left = new Map(l.map(i => [i, i.n])), put1 = (n, i) => { while (b.slots[n]) n++; b.slots[n] = { k: i.key, u: uid.get(i) }; left.set(i, left.get(i) - 1); b.pages = Math.max(b.pages || 2, Math.ceil((n + 1) / S)); };
    if (spots.length) { const m = a => a.sort((x, y) => x - y)[a.length >> 1], w = m(spots.map(s => s.w)) * 1.07, h = m(spots.map(s => s.h)) * 1.06, x0 = Math.min(...spots.map(s => s.x)), y0 = Math.min(...spots.map(s => s.y)); spots.sort((a, c) => a.y - c.y || a.x - c.x).forEach(s => { const c = clamp(Math.round((s.x - x0) / w), 0, b.cols - 1), r = clamp(Math.round((s.y - y0) / h), 0, b.rows - 1), had = b.slots[base + r * b.cols + c]; if (had?.k === s.i.key) { had.u = uid.get(s.i); left.set(s.i, left.get(s.i) - 1); } else put1(base + r * b.cols + c, s.i); }); } for (const [i, n] of left) for (let k = 0; k < n; k++) put1(base, i);
  }
  paint(); onEye = receive; onPrint = judge; start(); wake.tell = p => { if (!live) say(`Preparando el reconocedor… ${Math.round(p * 100)} %`); }; if (!live) say('Preparando el reconocedor…');
  wake().then(() => { live = true; say(B ? 'Enfoca la página entera' : 'Apunta a una o varias cartas'); root.dataset.listo = '1'; }).catch(() => { if (dead) return; say('Sin reconocedor'); msg.replaceChildren(el('p', { textContent: 'No se ha podido descargar el reconocedor. La primera vez hace falta conexión.' }), press(el('button.go', { type: 'button', textContent: 'Reintentar' }), () => back().then(() => openScan({ binder, page })))); });
  if (LS.debugVitrina) window.scanDbg = { T, tray };
}
