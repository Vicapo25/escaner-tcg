// Piezas comunes: dinero, foto de carta, fichas de rejilla, interruptores y la gráfica.
import { el, svg, clamp, buzz, push, back, leave, calm, DRAWER } from './fx.js'; import { icon } from './icons.js'; import { cfg, items, onChange, extra } from './store.js'; import { worth, price, LANGS, COND } from './cat.js';
const nf = (n, d) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
export const eur = (n, short) => n == null ? 'Sin precio' : nf(n, short && Math.abs(n) >= 100 || Math.abs(n) >= 10000 ? 0 : 2) + ' €';
export const signed = n => (n < 0 ? '−' : '+') + eur(Math.abs(n), true), pct = n => (n < 0 ? '−' : '+') + nf(Math.abs(n), Math.abs(n) < 10 ? 1 : 0) + ' %';
/** Siempre con céntimos: para la cifra grande. */
export const full = n => nf(n, 2) + ' €';
export const secret = t => cfg.hide ? '••••' : t;
/** «12,50», «12.5» o «1.250,00» → número; vacío o raro → null. */
export function num(t) { t = String(t ?? '').replace(/[^\d.,-]/g, ''); if (!/\d/.test(t)) return null; const c = t.lastIndexOf(','), d = t.lastIndexOf('.'); if (c > d) t = t.replace(/\./g, '').replace(',', '.'); else if (d > c && c >= 0) t = t.replace(/,/g, ''); else if (d >= 0 && t.split('.').length > 2) t = t.replace(/\./g, ''); const n = parseFloat(t); return isFinite(n) ? n : null; }
/** Lo que salió de una caja o de un sobre cuenta junto: lo que costó abrirlo contra todas sus cartas, y solo si están todas en la lista. Los regalos no entran en la ganancia.
    v: lo que vale todo · paid: todo lo pagado. La ganancia compara solo las copias con las dos cosas: base (pagado) → now (valen hoy). free: copias sin lo pagado apuntado. */
export const sum = l => { const s = { v: 0, paid: 0, base: 0, now: 0, gain: 0, n: 0, none: 0, free: 0, both: 0, gift: 0 }, O = new Map(); for (const i of l) { const w = worth(i), q = i.qty; s.n += q; if (w == null) s.none += q; else s.v += w * q; const o = i.op && extra.opens.find(x => x.id === i.op); if (o) { const z = O.get(o) || { n: 0, q: 0, v: 0 }; z.n++; z.q += q; z.v += (w || 0) * q; O.set(o, z); continue; } if (i.gift) { s.gift += q; continue; } if (i.paid == null) { s.free += q; continue; } s.paid += i.paid * q; if (w != null) { s.base += i.paid * q; s.now += w * q; s.both += q; } }
  for (const [o, z] of O) { if (o.paid == null || z.n < [...items.values()].filter(i => i.op === o.id).length) continue; s.paid += o.paid; s.base += o.paid; s.now += z.v; s.both += z.q; } s.gain = s.now - s.base; s.has = s.both > 0; s.pct = s.base > 0 ? s.gain / s.base * 100 : null; return s; };
let boxes = null, some = false; onChange(() => { boxes = null; }); const boxSum = () => { if (!boxes) { some = extra.opens.some(o => o.paid != null) || [...items.values()].some(i => i.paid > 0); boxes = new Map(extra.opens.map(o => [o.id, { o, n: 0, v: 0 }])); for (const i of items.values()) { const z = boxes.get(i.op); if (z) { z.n++; z.v += (worth(i) || 0) * i.qty; } } queueMicrotask(() => { boxes = null; }); } return boxes; };
/** Los siete estados de Cardmarket, todos a la vista. */
export const conds = (get, set) => { const c = chips(Object.entries(COND), get, set); c.classList.add('varias'); return c; };
/** ¿Apunta lo que paga? Solo entonces se echa en falta: en una colección importada sin precios sería ruido. */
export const noted = () => { boxSum(); return some; };
/** Cómo va una copia frente a lo que costó. Comprada: su diferencia. De una caja: la de la caja entera, que es lo que se pagó; solo es también la de la carta si no salió ninguna más. */
export function standing(i, w = worth(i)) { const z = i.op && boxSum().get(i.op); if (z) { const g = z.o.paid == null ? null : z.v - z.o.paid; return { box: z.o, all: g, n: z.n, g: z.n === 1 && w != null ? g : null, base: z.o.paid }; } return { gift: !!i.gift, g: !i.gift && i.paid != null && w != null ? (w - i.paid) * i.qty : null, base: i.paid == null ? null : i.paid * i.qty }; }
/** «+65,70 € · +131 %». Lo regalado no tiene porcentaje. */
export const gains = (g, base) => signed(g) + (base > 0 ? ' · ' + pct(g / base * 100) : '');

/** Foto de carta. Si falta, se ve el nombre sobre el color de la carta: nunca un hueco roto. */
export function pic(c, { big, cls = '', eager } = {}) {
  const src = big ? c.big : c.img, box = el('span.pic' + (cls && '.' + cls), { style: { background: c.tint || '' } }), name = () => { box.classList.add('sin'); box.replaceChildren(el('b', { textContent: c.name }), el('i', { textContent: c.label })); };
  if (!src) { name(); return box; } const im = el('img', { alt: c.name, decoding: 'async', loading: eager ? 'eager' : 'lazy', referrerPolicy: 'no-referrer', draggable: false }); if (src.startsWith('https://assets.tcgdex.net')) im.crossOrigin = 'anonymous';
  im.onerror = () => { if (c.alt && im.src !== c.alt) im.src = c.alt; else name(); }; im.onload = () => im.classList.add('ya'); im.src = src; if (im.complete && im.naturalWidth) im.classList.add('ya'); box.append(im); return box;
}
export const tag = lang => ({ es: 'ES', en: 'EN', ja: 'JP', fr: 'FR', de: 'DE', it: 'IT', pt: 'PT', ko: 'KO', zh: 'ZH' })[lang] || '';
const R = (y, h, f, x = 0, w = 21) => `<path fill="${f}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`, V3 = (a, b, c) => R(0, 15, a, 0, 7) + R(0, 15, b, 7, 7) + R(0, 15, c, 14, 7);
const FLAG = { es: R(0, 15, '#c8102e') + R(3.75, 7.5, '#ffc72c'), en: R(0, 15, '#1b2f73') + '<path d="M0 0l21 15M21 0 0 15" stroke="#fff" stroke-width="3"/><path d="M0 0l21 15M21 0 0 15" stroke="#d3142f" stroke-width="1.2"/><path d="M10.5 0v15M0 7.5h21" stroke="#fff" stroke-width="5"/><path d="M10.5 0v15M0 7.5h21" stroke="#d3142f" stroke-width="2.8"/>', ja: R(0, 15, '#fff') + '<circle cx="10.5" cy="7.5" r="4.5" fill="#c8102e"/>', fr: V3('#20419a', '#fff', '#e1303d'), de: R(0, 5, '#1c1c1c') + R(5, 5, '#dd1f26') + R(10, 5, '#ffcf1f'), it: V3('#12935a', '#fff', '#d32f3c'), pt: R(0, 15, '#13703f', 0, 8.4) + R(0, 15, '#d7282f', 8.4, 12.6) + '<circle cx="8.4" cy="7.5" r="2.9" fill="#ffd93b"/>', ko: R(0, 15, '#fff') + '<path d="M6.5 7.5a4 4 0 0 1 8 0z" fill="#cd2e3a"/><path d="M6.5 7.5a4 4 0 0 0 8 0z" fill="#1c4fa1"/>', zh: R(0, 15, '#de2910') + '<path fill="#ffde00" d="m5 2.5.8 2.300h2.400L6.300 6.200l.7 2.300-2-1.400-2 1.400.7-2.300-1.900-1.400h2.400z"/>' };
/** Bandera del idioma de la carta. */
export const flag = lang => el('i.fl.f-' + (FLAG[lang] ? lang : 'no'), { title: LANGS[lang] || '' });
document.head.append(el('style', { textContent: Object.entries(FLAG).map(([l, g]) => `.f-${l}{background-image:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 15">${g}</svg>`)}")}`).join('') }));
/** Pastilla verde o roja con la flecha. */
export const delta = (n, text) => el('span.dl' + (n < 0 ? '.dn' : '.up'), { innerHTML: icon(n < 0 ? 'dnr' : 'upr', 13) }, text);
export const head = (t, more, go, cls = '') => el('div.hd' + (cls && '.' + cls), {}, el('h3', { textContent: t }), more && press(el('button.lk', { type: 'button', innerHTML: `<span>${more}</span>` + icon('next', 15) }), go));
/** Abanico de cartas. */
export const fan = (l, n = 4) => el('div.fan', { style: { '--n': Math.min(n, l.length) } }, ...l.slice(0, n).map((c, i) => { const p = pic(c); p.style.setProperty('--i', i); return p; }));
/** Página que entra por la derecha y se cierra con atrás. */
export function page(title, { sub, right, label = title } = {}) {
  const body = el('div.p-sc.scroll'), root = el('div.layer.pagina', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, el('div.p-top', {}, btn('back', 'Volver', () => back()), el('div.bv-t', {}, el('b', { textContent: title }), sub), right || el('span.ib')), body); document.body.append(root);
  root.animate([{ transform: 'translate3d(100%,0,0)' }, { transform: 'none' }], { duration: calm.matches ? 0 : 340, easing: DRAWER }); push(() => leave(root, [{ transform: 'none' }, { transform: 'translate3d(100%,0,0)' }], { duration: 260, easing: DRAWER }), root); body.addEventListener('scroll', () => root.classList.toggle('bajo', body.scrollTop > 6), { passive: true }); return { root, body };
}
export const press = (e, f) => { e.addEventListener('click', ev => { buzz(6); f(ev); }); return e; };
export const btn = (ic, label, f, cls = '') => press(el('button.ib' + (cls && '.' + cls), { type: 'button', 'aria-label': label, title: label, innerHTML: icon(ic) }), f);

/** Fila de opciones; una elegida. get() dice cuál. */
export function chips(opts, get, set, cls = '') {
  const row = el('div.chips.nodrag' + (cls && '.' + cls), { role: 'group' }), paint = () => { [...row.children].forEach(b => { const on = b.v === get(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); };
  opts.forEach(([v, t, ic]) => { const b = el('button', { type: 'button' }, ic || '', t); b.v = v; press(b, () => { set(v); paint(); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }); row.append(b); }); paint(); row.paint = paint; requestAnimationFrame(() => { const b = row.querySelector('.on'); if (b && row.scrollWidth > row.clientWidth && b.offsetLeft + b.offsetWidth > row.clientWidth) row.scrollLeft = b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; }); return row;
}
/** Interruptor con pastilla que se desliza de una opción a otra. */
export function seg(opts, get, set) {
  const pill = el('i.pill'), row = el('div.seg.nodrag', { role: 'group' }, pill), bs = opts.map(([v, t]) => { const b = el('button', { type: 'button', textContent: t }); b.v = v; press(b, () => { set(v); paint(); }); return b; }); row.append(...bs);
  const paint = () => { const k = Math.max(0, opts.findIndex(o => o[0] === get())); row.style.setProperty('--n', opts.length); pill.style.transform = `translate3d(${k * 100}%,0,0)`; bs.forEach((b, i) => { b.classList.toggle('on', i === k); b.setAttribute('aria-pressed', i === k); }); }; paint(); row.paint = paint; return row;
}
export function stepper(get, set, min = 0) { const n = el('b', { textContent: get() }), go = d => { const v = Math.max(min, get() + d); if (v === get()) return; set(v); n.textContent = v; n.animate([{ transform: `translateY(${d * 9}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 150, easing: 'cubic-bezier(.23,1,.32,1)' }); }; return el('div.step.nodrag', {}, btn('minus', 'Quitar una', () => go(-1)), n, btn('plus', 'Añadir una', () => go(1))); }
export const field = (label, input, hint) => el((input.matches('input,textarea,select') ? 'label' : 'div') + '.fld', {}, el('span', { textContent: label }), input, hint && el('small', { textContent: hint }));
export const money = (v, set, ph = 'Sin apuntar') => { const i = el('input.money', { type: 'text', inputMode: 'decimal', placeholder: ph, value: v == null ? '' : nf(v, 2), enterKeyHint: 'done' }); i.onfocus = () => i.select(); i.onchange = () => { const n = num(i.value); set(n != null && n >= 0 ? n : null); i.value = n != null && n >= 0 ? nf(n, 2) : ''; }; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; return i; };

/** Ficha de la rejilla: bandera y precio sobre la carta, como una etiqueta; debajo, qué carta es. */
export function tile(c, { count = 0, lang = '', grade = '', cond = '', dim, sub, note, up, box, plain: bare } = {}) {
  const p = pic(c), price = sub != null && el('span.t1', { textContent: sub }); if (count > 1) p.append(el('span.qty', { textContent: '×' + count })); if (grade) p.append(el('span.gr', { textContent: grade })); if (!bare && (lang || price)) p.append(el('span.tg', {}, lang && flag(lang), price, cond && el('i.cd.' + cond)));
  return el('button.tile' + (dim ? '.dim' : ''), { type: 'button', data: { k: c.key }, 'aria-label': `${c.name}, ${c.setName}, ${c.label}` }, p, el('span.tn', { textContent: c.name }), c.tv || c.g === 'op' && c.v ? el('span.tv', { textContent: c.tv || c.v }) : '', el('span.t2', {}, el('span', { textContent: c.label }), bare ? price : (note != null || box) && el('b' + (up > 0 ? '.up' : up < 0 ? '.dn' : '.gris') + (box ? '.bx' : ''), { innerHTML: box ? icon('box', 13) : '' }, note ?? '')));
}

/* ---------- gráficas ---------- */
const DAY = d => new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
/** Curva suave que nunca inventa picos entre dos puntos. */
function curve(P) {
  const n = P.length; if (n < 3) return P.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(''); const h = [], s = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = P[i + 1][0] - P[i][0] || 1e-6; s[i] = (P[i + 1][1] - P[i][1]) / h[i]; }
  m[0] = s[0]; m[n - 1] = s[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / s[i - 1] + (h[i] + 2 * h[i - 1]) / s[i]);
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`; for (let i = 0; i < n - 1; i++) { const k = h[i] / 3; d += `C${(P[i][0] + k).toFixed(1)} ${(P[i][1] + m[i] * k).toFixed(1)} ${(P[i + 1][0] - k).toFixed(1)} ${(P[i + 1][1] - m[i + 1] * k).toFixed(1)} ${P[i + 1][0].toFixed(1)} ${P[i + 1][1].toFixed(1)}`; } return d;
}
let gid = 0; const W = 1000, H = 300;
const area = (d, x0, x1) => { const id = 'g' + ++gid; return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path fill="url(#${id})" d="${d}L${x1} ${H}L${x0} ${H}Z"/><path class="l1" d="${d}"/>`; };
/** Gráfica pequeña, solo la forma. */
export function spark(vals) { const lo = Math.min(...vals), hi = Math.max(...vals), k = hi - lo || 1, P = vals.map((v, i) => [i / (vals.length - 1) * W, H * .92 - (v - lo) / k * H * .8]); return el('div.spark' + (vals.at(-1) < vals[0] ? '.dn' : '.up'), { 'aria-hidden': 'true' }, svg(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${area(curve(P), 0, W)}</svg>`)); }
/** pts: [{ d: 'AAAA-MM-DD', v, p }]. onScrub(punto | null) mientras se pasa el dedo. */
export function chart(pts, onScrub = () => {}) {
  const two = pts.some(p => p.p > 0), all = pts.flatMap(p => two ? [p.v, p.p] : [p.v]), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * .1 || hi * .05 || 1, t0 = Date.parse(pts[0].d), t1 = Date.parse(pts.at(-1).d), X = p => t1 > t0 ? (Date.parse(p.d) - t0) / (t1 - t0) * W : W / 2, Y = v => H - (v - lo + pad) / (hi - lo + pad * 2) * H, path = k => curve(pts.map(p => [X(p), Y(p[k] || 0)]));
  const s = svg(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${area(path('v'), X(pts[0]), X(pts.at(-1)))}${two ? `<path class="l2" d="${path('p')}"/>` : ''}</svg>`), end = pts.at(-1), vs = pts.map(p => p.v), top = Math.max(...vs), low = Math.min(...vs);
  const line = el('i.cx'), dot = el('i.dot'), plot = el('div.plot', { role: 'img', 'aria-label': `Valor del ${DAY(pts[0].d)} al ${DAY(end.d)}: de ${eur(pts[0].v)} a ${eur(end.v)}` }, s, line, dot), put = p => { line.style.left = dot.style.left = X(p) / W * 100 + '%'; dot.style.top = Y(p.v) / H * 100 + '%'; }; put(end);
  const move = e => { const r = plot.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1) * W; let b = pts[0]; for (const p of pts) if (Math.abs(X(p) - x) < Math.abs(X(b) - x)) b = p; if (plot.now !== b) { plot.now = b; put(b); buzz(4); onScrub(b, DAY(b.d)); } };
  plot.onpointerdown = e => { plot.setPointerCapture(e.pointerId); plot.classList.add('on'); move(e); }; plot.onpointermove = e => { if (plot.classList.contains('on') || e.pointerType === 'mouse') { plot.classList.add('on'); move(e); } }; const out = () => { plot.classList.remove('on'); plot.now = null; put(end); onScrub(null); }; plot.onpointerup = plot.onpointercancel = plot.onpointerleave = out;
  return el('div.chart.nodrag' + (end.v < pts[0].v ? '.dn' : '.up'), {}, el('small.mx', { textContent: eur(top, true) }), plot, el('div.axis', {}, el('span', { textContent: DAY(pts[0].d) }), two && el('span.key', {}, el('i.k1'), 'Valor', el('i.k2'), 'Pagado'), !two && top > low && el('span', { textContent: 'Mínimo ' + eur(low, true) }), el('span', { textContent: DAY(end.d) })));
}
/** Repinta mientras el elemento siga en la página. */
export function live(node, f) { const off = onChange(() => node.isConnected ? f() : off()); return off; }
export { items, price, LANGS };
