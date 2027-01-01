// Pokédex: un hueco por Pokémon, con la mejor carta que tengas de cada uno. docs/data/dex.json dice qué sale en cada carta.
import { el } from './fx.js'; import { icon } from './icons.js'; import { items, onChange } from './store.js'; import { card, cardOf, worth, owned, plain, getIndex, ver, normNum } from './cat.js';
import { press, chips, seg, page, pic, live } from './ui.js'; import { addTile, feed } from './browse.js';
const REG = [['Kanto', 1, 151], ['Johto', 152, 251], ['Hoenn', 252, 386], ['Sinnoh', 387, 493], ['Teselia', 494, 649], ['Kalos', 650, 721], ['Alola', 722, 809], ['Galar e Hisui', 810, 905], ['Paldea', 906, 1025]], N = n => n.toLocaleString('es-ES', { useGrouping: 'always' });
let D = null, by = null, of = null, face = new Map();
export async function loadDex() { D = await fetch('data/dex.json').then(r => r.ok ? r.json() : null).catch(() => null); if (D?.n.length > 1025) REG.push(['Las nuevas', 1026, D.n.length]); }
/** Las dos direcciones se montan la primera vez que hacen falta: carta → Pokémon y Pokémon → cartas, de la más nueva a la más antigua. */
function build() {
  of = new Map(); by = []; if (!D) return; const day = new Map(['en', 'es', 'ja'].flatMap(l => getIndex(l).sets.map(s => [`${l === 'ja' ? 'ja' : 'w'}|${s.id}`, s.d || '']))), put = (g, n, v) => { if (v) of.set(`${g}|${n}`, v.split('+').map(Number)); };
  for (const g of Object.keys(D.c).sort((a, b) => (day.get(b) || '').localeCompare(day.get(a) || '') || a.localeCompare(b))) { const [a, b] = D.c[g].split('|'); a.split(',').forEach((v, i) => put(g, i + 1, v)); b?.split(',').forEach(x => put(g, ...x.split(':'))); }
  for (const [k, l] of of) for (const n of l) (by[n] ||= []).push(k);
}
/* ---------- reverse ---------- */
const REV = { R: 'Reverse', P: 'Poké Ball', M: 'Master Ball', E: 'Energía', F: 'Friend Ball', L: 'Love Ball', Q: 'Quick Ball', D: 'Dusk Ball', T: 'Team Rocket', W: 'Reverse' }, revs = new Map();
/** Las reverse de un set: número de carta → letras. null si de ese set no se sabe. */
function revMap(ed, id) { const g = ed + '|' + id; if (!D?.r?.[g]) return null; if (!revs.has(g)) { const m = new Map(), [a, b] = D.r[g].split('|'); a.split(',').forEach((v, i) => v && m.set(String(i + 1), v)); b?.split(',').forEach(x => { const [n, v] = x.split(':'); m.set(n, v); }); revs.set(g, m); } return revs.get(g); }
/** Un set contado de verdad: cada carta y, detrás, cada una de sus reverse. Devuelve ['w|set|num', 'w|set|num#Reverse'…] o null. */
export function slotsOf(ed, id, keys) { const m = revMap(ed, id); return m && keys.flatMap(k => { const v = m.get(normNum(k.split('|')[2])) || ''; return [...(v[0] === '-' ? [] : [k]), ...[...v.replace('-', '')].map(c => `${k}#${REV[c]}`)]; }); }
const KINDS = new Set(Object.values(REV));
/** Lo que tienes, separando las reverse de la carta normal: 'clave' o 'clave#versión' → copias. */
export function ownedSlots() { const m = new Map(); for (const i of items.values()) { const v = ver(i.var), k = KINDS.has(v) ? `${i.key}#${v}` : i.key; m.set(k, (m.get(k) || 0) + i.qty); } return m; }

/** Qué Pokémon salen en una carta: sus números. */
export const dexOf = key => { if (!of) build(); return of.get(key) || []; };
const shown = new Map();
/** Las cartas de un Pokémon, de la más nueva a la más antigua; las que no tienen foto, al final. */
export const dexKeys = n => { if (!of) build(); if (!shown.has(n)) { const a = [], b = []; for (const k of by[n] || []) (card(k, k[0] === 'w' ? 'en' : 'ja')?.img ? a : b).push(k); shown.set(n, [...a, ...b]); } return shown.get(n); };
export const monName = n => [].concat(D?.n[n - 1] || '')[0];
const total = () => D?.n.length || 0, family = n => D.f.map((f, i) => f === D.f[n - 1] ? i + 1 : 0).filter(Boolean);
/** Lo que tienes: Pokémon → { cuántas distintas, tu carta más valiosa }. */
export function mine() { const m = new Map(); for (const i of items.values()) for (const n of dexOf(i.key)) { const o = m.get(n) || m.set(n, { k: new Set(), w: -1 }).get(n), w = worth(i) ?? 0; o.k.add(i.key); if (w > o.w) { o.w = w; o.i = i; } } return m; }
/** La carta que lo enseña cuando no lo tienes: la más nueva con foto propia y él solo. */
function sample(n) { if (!face.has(n)) { const K = dexKeys(n), good = (k, one) => { const c = card(k, k[0] === 'w' ? 'en' : 'ja'); return c?.img && !c.borrowed && (!one || dexOf(k).length === 1) ? c : null; }; let c = null; for (const k of [...K.filter(k => k[0] === 'w'), ...K]) if (c = good(k, true)) break; if (!c) for (const k of K) if (c = good(k)) break; face.set(n, c); } return face.get(n); }

/** Por nombre (español o inglés) o por número: [números]. */
export function findMon(q, max = 99) {
  const w = plain(q); if (!D || (w.length < 3 && max < 99) || !w) return []; const num = /^\d+$/.test(w) && max > 9 ? +w : 0, out = []; D.n.forEach((x, i) => { const l = [].concat(x).map(plain), s = num ? (i + 1 === num ? 9 : String(i + 1).startsWith(w) ? 1 : 0) : Math.max(...l.map(t => t === w ? 9 : t.startsWith(w) ? 3 : (' ' + t).includes(' ' + w) ? 2 : max > 9 && t.includes(w) ? 1 : 0)); if (s) out.push([s, i + 1]); });
  const top = out.some(x => x[0] === 9) && max < 99 ? out.filter(x => x[0] === 9) : out; return top.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, max).map(x => x[1]);
}
const S = n => `${N(n)} ${n === 1 ? 'carta' : 'cartas'}`;
/** Un Pokémon en los resultados de la búsqueda. */
export function monRow(n) { const K = dexKeys(n), h = mine().get(n)?.k.size, c = h ? cardOf(mine().get(n).i) : sample(n); return press(el('button.panel.art-r.mon-r', { type: 'button' }, c ? pic(c) : '', el('span.mr', {}, el('b', { textContent: monName(n) }), el('small', { textContent: `Pokédex nº ${n} · ${S(K.length)}${h ? ` · tienes ${h}` : ''}` })), el('i.chv', { innerHTML: icon('next', 18) })), () => openMon(n)); }
/** El acceso, con lo que llevas. Sin cartas de Pokémon no sale. */
export function dexBtn() {
  const m = mine(); if (!m.size || !D) return null; const best = [...m.values()].sort((a, b) => b.w - a.w).slice(0, 3).map(x => cardOf(x.i));
  return press(el('button.panel.dexb', { type: 'button' }, el('span.art-f', {}, ...best.map(c => pic(c))), el('span.mr', {}, el('b', { textContent: 'Tu Pokédex' }), el('small', { textContent: `${N(m.size)} de ${N(total())} Pokémon` }), el('i.p-bar', {}, el('u', { style: { transform: `scaleX(${m.size / total()})` } }))), el('i.chv', { innerHTML: icon('next', 18) })), () => openDex());
}

/** La Pokédex entera, por regiones. */
export function openDex() {
  let reg = -1, only = '', q = '', m = mine(); const n = el('small'), bar = el('u'), { root, body } = page('Pokédex', { sub: n }), input = el('input.q', { type: 'search', placeholder: 'Nombre o número', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterKeyHint: 'search' }), none = el('p.vacio');
  const has = ([, a, b]) => { let k = 0; for (let i = a; i <= b; i++) if (m.has(i)) k++; return k; };
  const cell = x => {
    if (Array.isArray(x)) { const h = has(x), t = x[2] - x[1] + 1; return el('h3.dx-h', {}, x[0], el('small', { textContent: h === t ? 'Completa' : `${h} de ${t}` })); }
    const o = m.get(x), c = o ? cardOf(o.i) : sample(x), p = c ? pic(c) : pic({ name: monName(x), label: '' }); if (o?.k.size > 1) p.append(el('b.own.on', { textContent: o.k.size }));
    return press(el('button.tile.dx' + (o ? '' : '.no'), { type: 'button', data: { n: x }, 'aria-label': `${monName(x)}, número ${x}, ${o ? `tienes ${S(o.k.size)}` : 'te falta'}` }, p, el('span.tn', { textContent: monName(x) }), el('span.t2', { textContent: 'Nº ' + x })), () => openMon(x));
  };
  const F = feed(body, () => cell, { cls: 'g4', n: 72 }), paint = () => {
    const ok = i => !only || (only === 'si') === m.has(i), l = q ? findMon(q).filter(ok) : REG.filter((_, i) => reg < 0 || i === reg).flatMap(r => { const a = []; for (let i = r[1]; i <= r[2]; i++) if (ok(i)) a.push(i); return a.length ? [r, ...a] : []; }); F.set(l); none.hidden = l.length > 0; none.textContent = q ? 'Ningún Pokémon así' + (only ? ' con ese filtro' : '') : only === 'si' ? 'Aún no tienes ninguno de aquí' : 'No te falta ninguno: completa'; };
  const say = () => { n.textContent = `${N(m.size)} de ${N(total())}`; bar.style.transform = `scaleX(${m.size / total()})`; }, top = () => { body.scrollTop = 0; paint(); };
  let w; input.oninput = () => { q = input.value.trim(); clearTimeout(w); w = setTimeout(top, 90); }; input.onkeydown = e => { if (e.key === 'Enter') input.blur(); }; root.classList.add('pset', 'pdex');
  body.append(el('i.p-bar', {}, bar), el('label.lupa', { innerHTML: icon('search', 19) }, input), seg([['', 'Todos'], ['si', 'Los tengo'], ['no', 'Me faltan']], () => only, v => { only = v; top(); }), chips([[-1, 'Todas'], ...REG.map((r, i) => [i, r[0]])], () => reg, v => { reg = v; top(); }), none, F.grid, F.more); say(); paint();
  const off = onChange(() => { if (!root.isConnected) return off(); m = mine(); say(); for (const t of [...F.grid.querySelectorAll('.dx')]) { const x = +t.dataset.n, was = !t.classList.contains('no'); if (was || m.has(x)) t.replaceWith(cell(x)); } });
}

/** Todas las cartas de un Pokémon. Su familia, arriba, cambia de uno a otro sin salir. */
export function openMon(n) {
  let only = ''; const sub = el('small'), { root, body } = page(monName(n), { sub, label: 'Cartas de ' + monName(n) }), title = root.querySelector('.bv-t b'), fam = el('div.chips.fam', { role: 'group', 'aria-label': 'Su familia' }), pick = el('div'), none = el('p.vacio'); root.classList.add('pset');
  const F = feed(body, () => { const m = owned(); return k => addTile(k, m); }), paint = () => { const m = owned(), l = dexKeys(n).filter(k => !only || (only === 'si' ? m.has(k) : only === 'no' ? !m.has(k) : k.startsWith(only))); F.set(l); none.hidden = l.length > 0; none.textContent = only === 'si' ? `Aún no tienes ninguna de ${monName(n)}` : 'Ninguna con ese filtro'; };
  const say = () => { const h = mine().get(n)?.k.size; title.textContent = monName(n); sub.textContent = `Nº ${n} · ${S(dexKeys(n).length)}${h ? ` · tienes ${h}` : ''}`; }, kin = () => { const l = family(n), m = mine(); fam.hidden = l.length < 2; fam.replaceChildren(...l.map(x => press(el('button' + (x === n ? '.on' : ''), { type: 'button', 'aria-pressed': x === n }, m.has(x) && el('i.ya', { title: 'Lo tienes' }), monName(x)), () => { if (x === n) return; n = x; body.scrollTop = 0; kin(); all(); }))); };
  const all = () => { only = ''; const K = dexKeys(n), w = K.some(k => k[0] === 'w'), j = K.some(k => k[0] === 'j'); pick.replaceChildren(chips([['', 'Todas'], ['si', 'Las que tengo'], ['no', 'Me faltan'], w && j && ['w', 'Occidentales'], w && j && ['ja', 'Japonesas']].filter(Boolean), () => only, v => { only = v; body.scrollTop = 0; paint(); })); say(); paint(); };
  body.append(fam, pick, none, F.grid, F.more); kin(); all(); live(root, () => { say(); kin(); });
}
