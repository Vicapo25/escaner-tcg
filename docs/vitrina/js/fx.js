// Movimiento y navegación: muelles que se pueden agarrar a medias, capas que se cierran con «atrás», hojas que se arrastran y cifras que ruedan.
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const EASE = 'cubic-bezier(.23,1,.32,1)', DRAWER = 'cubic-bezier(.32,.72,0,1)', INOUT = 'cubic-bezier(.77,0,.175,1)';
/** el('div.clase', {propiedades}, ...hijos) */
export function el(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : e.style[s] = v[s]; else if (k === 'data') Object.assign(e.dataset, v); else if (k in e && !/^aria|^role$/.test(k)) e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
export const svg = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
export const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* sin vibración */ } };
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Muelle: conserva la velocidad del dedo y se puede parar en cualquier punto. eps = cuándo se da por quieto. */
export function spring({ from, to, v = 0, k = 300, c = 32, eps = .4, step, done }) {
  let x = from, last = 0, id = 0, dead = false; const end = () => { step(to, 0); dead = true; done?.(); };
  if (calm.matches || document.hidden) { end(); return { stop: () => to, get x() { return to; } }; }
  const tick = t => { if (dead) return; const dt = Math.min(.034, last ? (t - last) / 1000 : .008) / 4; last = t; for (let n = 4; n--;) { v += (-k * (x - to) - c * v) * dt; x += v * dt; } if (Math.abs(x - to) < eps && Math.abs(v) < eps * 12) return end(); step(x, v); id = requestAnimationFrame(tick); };
  id = requestAnimationFrame(tick); return { stop() { dead = true; cancelAnimationFrame(id); return x; }, get x() { return x; }, get v() { return v; } };
}
/** Velocidad del dedo (px/s) con las últimas muestras. */
export function meter() { let l = []; return { add(x, t = performance.now()) { l.push([x, t]); if (l.length > 6) l.shift(); }, get v() { const b = l.at(-1), a = l.find(p => b[1] - p[1] < 90) || l[0]; return b && b[1] > a[1] && performance.now() - b[1] < 80 ? (b[0] - a[0]) / (b[1] - a[1]) * 1000 : 0; } }; }

/* ---------- capas: todo lo que se abre encima se cierra con el gesto de atrás del móvil ---------- */
const stack = []; let waiting = null; history.replaceState({ v: 0 }, '');
export const depth = () => stack.length;
export function push(close, el) { stack.push({ close, el }); history.pushState({ v: stack.length }, ''); }
/** Cambia la capa de arriba por otra (pasar de una carta a la siguiente). */
export const swap = (close, el) => { stack[stack.length - 1] = { close, el }; };
/** Cierra las n de arriba y espera a que el navegador haya vuelto. */
export const back = (n = 1) => stack.length ? new Promise(ok => { waiting = ok; history.go(-Math.min(n, stack.length)); }) : Promise.resolve();
addEventListener('popstate', e => { const n = e.state?.v || 0; while (stack.length > n) stack.pop().close(); const w = waiting; waiting = null; w?.(); });

/** Quita un elemento cuando acaba su animación; si algo la corta, también. */
export const leave = (e, frames, o) => { e.style.pointerEvents = 'none'; if (calm.matches) { e.remove(); return Promise.resolve(); } const a = e.animate(frames, { fill: 'forwards', ...o }); return a.finished.catch(() => {}).then(() => e.remove()); };

/** Hoja inferior. fill(body, close) la rellena. Se arrastra desde arriba, o desde el contenido cuando ya está al principio. */
export function sheet(fill, { cls = '', label = '', onclose } = {}) {
  const shade = el('div.shade'), body = el('div.sheet-b'), box = el('div.sheet' + (cls && '.' + cls), { role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, el('div.grip'), body), root = el('div.layer', {}, shade, box); let y = 0, run, gone = false;
  const H = () => box.offsetHeight || innerHeight, put = v => { y = v; box.style.transform = `translate3d(0,${Math.max(0, v)}px,0)`; shade.style.opacity = clamp(1 - v / H(), 0, 1); };
  const close = v => { if (gone) return; gone = true; root.style.pointerEvents = 'none'; onclose?.(); run?.stop(); const h = H() + 20; run = spring({ from: y, to: h, v: Math.max(typeof v === 'number' ? v : 0, 900), k: 260, c: 32, eps: 6, step: put, done: () => root.remove() }); };
  let fling = 0; const api = { body, box, close: () => gone ? Promise.resolve() : back(), get open() { return !gone; } }; fill(body, api); document.body.append(root); put(H()); run = spring({ from: H(), to: 0, k: 280, c: 33, step: put }); push(() => close(fling), root); const born = performance.now(); shade.onclick = () => { if (performance.now() - born > 380) api.close(); };   // el clic del mismo toque que la abre no la cierra
  let s = null; const m = { x: null };
  box.addEventListener('touchstart', e => { if (e.touches.length > 1) return; const sc = e.target.closest('.scroll') || body, t = e.touches[0]; if (e.target.closest('input,textarea,.nodrag')) return; s = { y: t.clientY, x: t.clientX, sc, on: false }; m.x = meter(); m.x.add(t.clientY); }, { passive: true });
  box.addEventListener('touchmove', e => { if (!s) return; const t = e.touches[0], d = t.clientY - s.y; if (!s.on) { if (Math.abs(t.clientX - s.x) > Math.abs(d) + 4 || d < -4 || s.sc.scrollTop > 0 && !e.target.closest('.grip')) { s = null; return; } if (d < 4) return; s.on = true; run?.stop(); s.y = t.clientY - y; } if (e.cancelable) e.preventDefault(); m.x.add(t.clientY); const v = t.clientY - s.y; put(v < 0 ? 0 : v); }, { passive: false });
  const up = () => { if (!s?.on) { s = null; return; } s = null; const v = m.x.v; if (y + v * .16 > H() * .38) { fling = v; api.close(); } else run = spring({ from: y, to: 0, v, k: 300, c: 34, step: put }); };
  box.addEventListener('touchend', up); box.addEventListener('touchcancel', up); return api;
}

/* ---------- avisos con «Deshacer» ---------- */
let toastEl, toastT;
export function toast(text, undo, word = 'Deshacer') {
  const t = el('div.toast', { role: 'status' }, el('span', { textContent: text }), undo && el('button', { textContent: word, onclick: () => { hide(); undo(); buzz(); } })), old = toastEl, hide = () => { if (toastEl !== t) return; toastEl = null; clearTimeout(toastT); leave(t, [{}, { opacity: 0, transform: 'translate(-50%,24px) scale(.97)' }], { duration: 180, easing: EASE }); };
  if (old) leave(old, [{}, { opacity: 0 }], { duration: 120 }); toastEl = t; document.body.append(t); clearTimeout(toastT); toastT = setTimeout(hide, undo ? 5200 : 2600);
}

/* ---------- cuentakilómetros ---------- */
/** Cada cifra es una columna que rueda hasta su número; los demás signos se quedan quietos. */
/** Ancho de cada cifra (del 0 al 9) en la letra Cifras: así el 1 no deja huecos. */
const DW = [0.666, 0.378, 0.564, 0.559, 0.609, 0.56, 0.573, 0.527, 0.562, 0.573];
export function odometer(host) {
  host.classList.add('odo'); let now = []; const label = el('span.vh'), row = el('span', { 'aria-hidden': 'true' }); host.replaceChildren(label, row);
  return text => {
    label.textContent = text; const c = [...text].reverse(), out = [];
    c.forEach((ch, i) => { const d = /\d/.test(ch), was = now[i]; let e = was && was.d === d ? was : null; if (!e) { e = { d, el: el(d ? 'span.dg' : 'span.ch') }; if (d) { e.col = el('span', {}, ...Array.from({ length: 10 }, (_, n) => el('i', { textContent: n }))); e.el.append(e.col); if (now.length) e.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); } } if (d) { e.el.style.width = DW[ch] + 'em'; e.col.style.transitionDelay = Math.min(i, 6) * 28 + 'ms'; const y = `translate3d(0,${-ch * 10}%,0)`; if (!was) requestAnimationFrame(() => requestAnimationFrame(() => { e.col.style.transform = y; })); else e.col.style.transform = y; } else e.el.textContent = ch; out.push(e); });
    now = out; row.replaceChildren(...[...out].reverse().map(e => e.el));
  };
}

/** Lleva un elemento desde donde está `from` (rectángulo) a su sitio. */
export function flyFrom(e, from, { ms = 420, easing = DRAWER, extra = {}, to = e.getBoundingClientRect() } = {}) { if (!from || calm.matches) return Promise.resolve(); const k = from.width / to.width, x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2; return e.animate([{ transform: `translate3d(${x}px,${y}px,0) scale(${k})`, ...extra }, { transform: 'none' }], { duration: ms, easing }).finished.catch(() => {}); }
export const seen = r => r && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
/** Copia que vuela de un sitio a otro y desaparece (por ejemplo, la carta que entra en la colección). */
export function ghost(img, from, to, ms = 520) { if (!from || !to || calm.matches) return; const g = el('img.ghost', { src: img.currentSrc || img.src || img, style: { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' } }); document.body.append(g); const x = to.left + to.width / 2 - from.left - from.width / 2, y = to.top + to.height / 2 - from.top - from.height / 2; g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate3d(${x * .35}px,${y * .3 - 40}px,0) scale(.72)`, opacity: 1, offset: .4 }, { transform: `translate3d(${x}px,${y}px,0) scale(.12)`, opacity: .4 }], { duration: ms, easing: 'cubic-bezier(.45,.05,.35,1)' }).finished.catch(() => {}).then(() => g.remove()); }
