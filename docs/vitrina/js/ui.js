// Piezas comunes: dinero, foto de carta, fichas de rejilla, interruptores y la gráfica.
import { el, svg, clamp, buzz } from './fx.js'; import { icon } from './icons.js'; import { cfg, items, onChange } from './store.js'; import { worth, price, LANGS } from './cat.js';
const nf = (n, d) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
export const eur = (n, short) => n == null ? 'Sin precio' : nf(n, short && Math.abs(n) >= 100 || Math.abs(n) >= 10000 ? 0 : 2) + ' €';
export const signed = n => (n < 0 ? '−' : '+') + eur(Math.abs(n), true), pct = n => (n < 0 ? '−' : '+') + nf(Math.abs(n), Math.abs(n) < 10 ? 1 : 0) + ' %';
export const secret = t => cfg.hide ? '••••' : t;
/** «12,50», «12.5» o «1.250,00» → número; vacío o raro → null. */
export function num(t) { t = String(t ?? '').replace(/[^\d.,-]/g, ''); if (!/\d/.test(t)) return null; const c = t.lastIndexOf(','), d = t.lastIndexOf('.'); if (c > d) t = t.replace(/\./g, '').replace(',', '.'); else if (d > c && c >= 0) t = t.replace(/,/g, ''); else if (d >= 0 && t.split('.').length > 2) t = t.replace(/\./g, ''); const n = parseFloat(t); return isFinite(n) ? n : null; }
export const sum = l => { let v = 0, paid = 0, base = 0, n = 0, none = 0; for (const i of l) { const w = worth(i); n += i.qty; if (w == null) none += i.qty; else v += w * i.qty; if (i.paid != null) { paid += i.paid * i.qty; if (w != null) base += (w - i.paid) * i.qty; } } return { v, paid, gain: base, n, none, has: l.some(i => i.paid != null && worth(i) != null) }; };

/** Foto de carta. Si falta, se ve el nombre sobre el color de la carta: nunca un hueco roto. */
export function pic(c, { big, cls = '', eager } = {}) {
  const src = big ? c.big : c.img, box = el('span.pic' + (cls && '.' + cls), { style: { background: c.tint || '' } }), name = () => { box.classList.add('sin'); box.replaceChildren(el('b', { textContent: c.name }), el('i', { textContent: c.label })); };
  if (!src) { name(); return box; } const im = el('img', { alt: c.name, decoding: 'async', loading: eager ? 'eager' : 'lazy', referrerPolicy: 'no-referrer', draggable: false }); if (src.startsWith('https://assets.tcgdex.net')) im.crossOrigin = 'anonymous';
  im.onerror = name; im.onload = () => im.classList.add('ya'); im.src = src; if (im.complete && im.naturalWidth) im.classList.add('ya'); box.append(im); return box;
}
export const tag = lang => ({ es: 'ES', en: 'EN', ja: 'JP', fr: 'FR', de: 'DE', it: 'IT', pt: 'PT', ko: 'KO', zh: 'ZH' })[lang] || '';
export const press = (e, f) => { e.addEventListener('click', ev => { buzz(6); f(ev); }); return e; };
export const btn = (ic, label, f, cls = '') => press(el('button.ib' + (cls && '.' + cls), { type: 'button', 'aria-label': label, title: label, innerHTML: icon(ic) }), f);

/** Fila de opciones; una elegida. get() dice cuál. */
export function chips(opts, get, set, cls = '') {
  const row = el('div.chips.nodrag' + (cls && '.' + cls), { role: 'group' }), paint = () => { [...row.children].forEach(b => { const on = b.v === get(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); };
  opts.forEach(([v, t]) => { const b = el('button', { type: 'button', textContent: t }); b.v = v; press(b, () => { set(v); paint(); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }); row.append(b); }); paint(); row.paint = paint; return row;
}
/** Interruptor con pastilla que se desliza de una opción a otra. */
export function seg(opts, get, set) {
  const pill = el('i.pill'), row = el('div.seg.nodrag', { role: 'group' }, pill), bs = opts.map(([v, t]) => { const b = el('button', { type: 'button', textContent: t }); b.v = v; press(b, () => { set(v); paint(); }); return b; }); row.append(...bs);
  const paint = () => { const k = Math.max(0, opts.findIndex(o => o[0] === get())); row.style.setProperty('--n', opts.length); pill.style.transform = `translate3d(${k * 100}%,0,0)`; bs.forEach((b, i) => { b.classList.toggle('on', i === k); b.setAttribute('aria-pressed', i === k); }); }; paint(); row.paint = paint; return row;
}
export function stepper(get, set, min = 0) { const n = el('b', { textContent: get() }), go = d => { const v = Math.max(min, get() + d); if (v === get()) return; set(v); n.textContent = v; n.animate([{ transform: `translateY(${d * 9}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 150, easing: 'cubic-bezier(.23,1,.32,1)' }); }; return el('div.step.nodrag', {}, btn('minus', 'Quitar una', () => go(-1)), n, btn('plus', 'Añadir una', () => go(1))); }
export const field = (label, input, hint) => el('label.fld', {}, el('span', { textContent: label }), input, hint && el('small', { textContent: hint }));
export const money = (v, set, ph = 'Sin apuntar') => { const i = el('input.money', { type: 'text', inputMode: 'decimal', placeholder: ph, value: v == null ? '' : nf(v, 2), enterKeyHint: 'done' }); i.onfocus = () => i.select(); i.onchange = () => { const n = num(i.value); set(n != null && n >= 0 ? n : null); i.value = n != null && n >= 0 ? nf(n, 2) : ''; }; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; return i; };

/** Ficha de la rejilla. */
export function tile(c, { count = 0, lang = '', dim, sub, note, up } = {}) {
  return el('button.tile' + (dim ? '.dim' : ''), { type: 'button', data: { k: c.key }, 'aria-label': `${c.name}, ${c.setName}, ${c.label}` }, pic(c), count > 1 && el('span.qty', { textContent: '×' + count }), lang && el('span.lg', { textContent: lang }), sub != null && el('span.t1', { textContent: sub }), note != null && el('span.t2' + (up > 0 ? '.up' : up < 0 ? '.dn' : ''), { textContent: note }));
}

/* ---------- gráfica: lo que valen y lo que pagaste ---------- */
const DAY = d => new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
/** pts: [{ d: 'AAAA-MM-DD', v, p }]. onScrub(punto | null) mientras se pasa el dedo. */
export function chart(pts, onScrub = () => {}) {
  const W = 1000, H = 300, two = pts.some(p => p.p > 0), all = pts.flatMap(p => two ? [p.v, p.p] : [p.v]), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * .12 || hi * .05 || 1, t0 = Date.parse(pts[0].d), t1 = Date.parse(pts.at(-1).d), X = p => t1 > t0 ? (Date.parse(p.d) - t0) / (t1 - t0) * W : W / 2, Y = v => H - (v - lo + pad) / (hi - lo + pad * 2) * H;
  const path = k => pts.map((p, i) => (i ? 'L' : 'M') + X(p).toFixed(1) + ' ' + Y(p[k]).toFixed(1)).join(''), s = svg(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="ar" d="${path('v')}L${W} ${H}L0 ${H}Z"/>${two ? `<path class="l2" d="${path('p')}"/>` : ''}<path class="l1" d="${path('v')}"/></svg>`);
  const line = el('i.cx'), dot = el('i.dot'), plot = el('div.plot', { role: 'img', 'aria-label': `Valor del ${DAY(pts[0].d)} al ${DAY(pts.at(-1).d)}: de ${eur(pts[0].v)} a ${eur(pts.at(-1).v)}` }, s, line, dot), end = pts.at(-1), put = p => { const x = X(p) / W * 100, y = Y(p.v) / H * 100; line.style.left = dot.style.left = x + '%'; dot.style.top = y + '%'; }; put(end);
  const move = e => { const r = plot.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1) * W; let b = pts[0]; for (const p of pts) if (Math.abs(X(p) - x) < Math.abs(X(b) - x)) b = p; if (plot.now !== b) { plot.now = b; put(b); buzz(4); onScrub(b, DAY(b.d)); } };
  plot.onpointerdown = e => { plot.setPointerCapture(e.pointerId); plot.classList.add('on'); move(e); }; plot.onpointermove = e => { if (plot.classList.contains('on') || e.pointerType === 'mouse') { plot.classList.add('on'); move(e); } }; const out = () => { plot.classList.remove('on'); plot.now = null; put(end); onScrub(null); }; plot.onpointerup = plot.onpointercancel = plot.onpointerleave = out;
  return el('div.chart.nodrag', {}, plot, el('div.axis', {}, el('span', { textContent: DAY(pts[0].d) }), two && el('span.key', {}, el('i.k1'), 'Valor', el('i.k2'), 'Pagado'), el('span', { textContent: DAY(end.d) })));
}
/** Repinta mientras el elemento siga en la página. */
export function live(node, f) { const off = onChange(() => node.isConnected ? f() : off()); return off; }
export { items, price, LANGS };
