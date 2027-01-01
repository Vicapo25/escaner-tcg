// Pokédex: un hueco por Pokémon, con la mejor carta que tengas de cada uno. docs/data/dex.json dice qué sale en cada carta.
import { el, sheet } from './fx.js'; import { icon } from './icons.js'; import { items, cfg, saveCfg, onChange, wish } from './store.js'; import { card, cardOf, worth, owned, plain, getIndex, ver, normNum, price, ask, artistOf } from './cat.js';
import { press, chips, seg, page, pic, live, btn, field } from './ui.js'; import { defLang } from './card.js'; import { addTile, feed } from './browse.js';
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
/** ¿Es una mega de ese Pokémon? No tienen número propio: van con el suyo. Meganium y Yanmega (メガヤンマ) no lo son, y en las de dos Pokémon la mega es el de número más alto. */
export const isMega = (k, n) => { const d = dexOf(k); if (!d.length || (n && d.length > 1 && n !== Math.max(...d))) return false; const t = card(k, k[0] === 'w' ? 'en' : 'ja')?.name || ''; return k[0] === 'w' ? /^M(ega)?[ -]/.test(t) : /^(メガ(?!ニウム|ヤンマ)|[MＭ](?=[ァ-ヶ]))/.test(t); };
let megas = null; const megaKeys = n => dexKeys(n).filter(k => isMega(k, n));
/** Los Pokémon con alguna mega en carta, por número. */
export const megaDex = () => { if (!megas) { megas = []; for (let n = 1; n <= total(); n++) if (megaKeys(n).length) megas.push(n); } return megas; };
/** Lo que tienes: Pokémon → { cuántas distintas, tu carta más valiosa }. */
export function mine(only) { const m = new Map(); for (const i of items.values()) for (const n of dexOf(i.key)) { if (only && !only(i.key, n)) continue; const o = m.get(n) || m.set(n, { k: new Set(), w: -1, at: 0 }).get(n), w = worth(i) ?? 0; o.k.add(i.key); o.at = Math.max(o.at, i.at || 0); if (w > o.w) { o.w = w; o.i = i; } } return m; }
/** La carta que lo enseña cuando no lo tienes: la más nueva con foto propia y él solo. */
function sample(n, mega) { const id = mega ? 'm' + n : n; if (!face.has(id)) { const K = mega ? megaKeys(n) : dexKeys(n), good = (k, one) => { const c = card(k, k[0] === 'w' ? 'en' : 'ja'); return c?.img && !c.borrowed && (!one || dexOf(k).length === 1) ? c : null; }; let c = null; for (const k of [...K.filter(k => k[0] === 'w'), ...K]) if (c = good(k, true)) break; if (!c) for (const k of K) if (c = good(k)) break; face.set(id, c); } return face.get(id); }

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

/* ---------- ordenar y filtrar ---------- */
const DSORT = { num: 'Número', nombre: 'Nombre', valor: 'Tu carta más valiosa', mas: 'De los que más tienes', nuevo: 'Últimos conseguidos' }, DONLY = { rep: 'Con varias cartas', una: 'Con una sola', deseo: 'En tus deseos' };
const MSORT = { nueva: 'Más nuevas', vieja: 'Más antiguas', cara: 'Más caras', barata: 'Más baratas', mias: 'Las tuyas primero' }, MED = { w: 'Occidentales', ja: 'Japonesas' }, MFORM = { mega: 'Solo megas', no: 'Sin megas' }, MPRICE = { h10: 'Hasta 10 €', h50: 'De 10 a 50 €', mas: 'Más de 50 €' };
const finder = (ph, label, go, tune) => { const i = el('input.q', { type: 'search', placeholder: ph, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterKeyHint: 'search' }); let w; i.oninput = () => { clearTimeout(w); w = setTimeout(() => go(i.value.trim()), 90); }; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; return { i, row: el('div.find', {}, el('label.lupa', { innerHTML: icon('search', 19) }, i), btn('sort', label, tune, 'sq')) }; };
/** La hoja de ordenar y filtrar: cada bloque es [título, opciones, cuál, al elegir]. El último, cartas por fila. */
const tuner = (label, rows, cols, now, setCols) => sheet((body, sh) => body.append(el('h2', { textContent: 'Ordenar y filtrar' }), ...rows.filter(Boolean).map(([t, o, get, set]) => field(t, chips(o, get, set, 'varias'))), field('Cartas por fila', seg(cols.map(n => [n, String(n)]), now, setCols)), press(el('button.go', { type: 'button', textContent: 'Listo' }), () => sh.close())), { label });
const wide = (grid, n) => { if (n) grid.style.setProperty('--cols', n); grid.classList.toggle('peq', n > 3); };
/** Renglón que dice cómo está ordenado y qué se está filtrando; no sale si está todo como siempre. */
const status = (box, text, on, clear) => { box.hidden = !text; box.replaceChildren(el('span', { textContent: text }), on ? press(el('button.quita', { type: 'button', innerHTML: 'Quitar filtros' + icon('x', 13) }), clear) : ''); };

/** La Pokédex entera, por regiones. */
export function openDex() {
  let reg = -1, only = '', q = '', some = '', M = false, m = mine(); const n = el('small'), bar = el('u'), { root, body } = page('Pokédex', { sub: n }), none = el('p.vacio'), info = el('p.count'), order = () => DSORT[cfg.dsort] ? cfg.dsort : 'num';
  const has = ([, a, b]) => { let k = 0; for (let i = a; i <= b; i++) if (m.has(i)) k++; return k; };
  const cell = x => {
    if (Array.isArray(x)) { const h = has(x), t = x[2] - x[1] + 1; return el('h3.dx-h', {}, x[0], el('small', { textContent: h === t ? 'Completa' : `${h} de ${t}` })); }
    const o = m.get(x), c = o ? cardOf(o.i) : sample(x, M), nm = (M ? 'Mega ' : '') + monName(x), p = c ? pic(c) : pic({ name: nm, label: '' }); if (o?.k.size > 1) p.append(el('b.own.on', { textContent: o.k.size }));
    return press(el('button.tile.dx' + (o ? '' : '.no'), { type: 'button', data: { n: x }, 'aria-label': `${nm}, número ${x}, ${o ? `tienes ${S(o.k.size)}` : 'te falta'}` }, p, el('span.tn', { textContent: monName(x) }), el('span.t2', { textContent: 'Nº ' + x })), () => openMon(x, M));
  };
  /** Los que no tienes van siempre detrás cuando se ordena por lo tuyo, y por número. */
  const sorted = l => { const k = order(), v = { valor: i => m.get(i)?.w ?? -1, mas: i => m.get(i)?.k.size || 0, nuevo: i => m.get(i)?.at || 0 }[k]; return k === 'num' ? l : [...l].sort(k === 'nombre' ? (a, b) => monName(a).localeCompare(monName(b), 'es') : (a, b) => v(b) - v(a) || a - b); };
  const F = feed(body, () => cell, { cls: 'g4', n: 72 }), paint = () => {
    const W = some === 'deseo' && new Set([...wish.keys()].flatMap(k => dexOf(k).filter(n => !M || isMega(k, n)))), Z = M && new Set(megaDex()), ok = i => (!Z || Z.has(i)) && (!only || (only === 'si') === m.has(i)) && (!some || (W ? W.has(i) : some === 'rep' ? m.get(i)?.k.size > 1 : m.get(i)?.k.size === 1)), R = REG.filter((_, i) => M || reg < 0 || i === reg), of = r => { const a = []; for (let i = r[1]; i <= r[2]; i++) if (ok(i)) a.push(i); return a; };
    const found = q && findMon(q).filter(ok), l = q ? order() === 'num' ? found : sorted(found) : order() === 'num' && !M ? R.flatMap(r => { const a = of(r); return a.length ? [r, ...a] : []; }) : sorted(R.flatMap(of)), c = l.filter(x => !Array.isArray(x)).length; F.set(l);
    none.hidden = c > 0; none.textContent = q ? (M ? 'Ninguna mega así' : 'Ningún Pokémon así') + (only || some ? ' con ese filtro' : '') : some ? 'Ninguno con ese filtro' : only === 'si' ? M ? 'Aún no tienes ninguna mega' : 'Aún no tienes ninguno de aquí' : 'No te falta ninguno: completa';
    status(info, some || order() !== 'num' ? [M ? `${N(c)} megas` : `${N(c)} Pokémon`, some && DONLY[some], DSORT[order()]].filter(Boolean).join('\u00a0· ') : '', some, () => { some = ''; top(); });
  };
  const say = () => { const t = M ? megaDex().length : total(); n.textContent = `${N(m.size)} de ${N(t)}${M ? ' megas' : ''}`; bar.style.transform = `scaleX(${m.size / t})`; }, count = () => mine(M && isMega), top = () => { body.scrollTop = 0; paint(); };
  const tune = () => tuner('Ordenar y filtrar la Pokédex', [['Orden', Object.entries(DSORT), order, v => { cfg.dsort = v; saveCfg(); top(); }], ['Mostrar', [['', 'Todos'], ...Object.entries(DONLY)], () => some, v => { some = v; top(); }]], [3, 4, 5], () => cfg.dcols || 4, v => { cfg.dcols = v; saveCfg(); wide(F.grid, v); });
  const find = finder('Nombre o número', 'Ordenar y filtrar', v => { q = v; top(); }, tune); root.classList.add('pset', 'pdex'); wide(F.grid, cfg.dcols);
  body.append(el('i.p-bar', {}, bar), find.row, seg([['', 'Todos'], ['si', 'Los tengo'], ['no', 'Me faltan']], () => only, v => { only = v; top(); }), chips([[-1, 'Todas'], ['mega', 'Megas'], ...REG.map((r, i) => [i, r[0]])], () => reg, v => { reg = v; M = v === 'mega'; m = count(); say(); top(); }), info, none, F.grid, F.more); say(); paint();
  const off = onChange(() => { if (!root.isConnected) return off(); m = count(); say(); for (const t of [...F.grid.querySelectorAll('.dx')]) { const x = +t.dataset.n, was = !t.classList.contains('no'); if (was || m.has(x)) t.replaceWith(cell(x)); } });
}

/** Todas las cartas de un Pokémon. Su familia, arriba, cambia de uno a otro sin salir. */
export function openMon(n, mega = false) {
  let only = '', form = mega ? 'mega' : '', ed = '', cash = '', q = '', run = 0; const sub = el('small'), { root, body } = page(monName(n), { sub, label: 'Cartas de ' + monName(n) }), title = root.querySelector('.bv-t b'), fam = el('div.chips.fam', { role: 'group', 'aria-label': 'Su familia' }), pick = chips([['', 'Todas'], ['si', 'Las que tengo'], ['no', 'Me faltan']], () => only, v => { only = v; top(); }), none = el('p.vacio'), info = el('p.count', { role: 'status' }); root.classList.add('pset', 'pmon');
  const order = () => MSORT[cfg.msort] ? cfg.msort : 'nueva', val = k => price(k, defLang(k))?.v, byCash = () => cash || order() === 'cara' || order() === 'barata', eds = () => Object.keys(MED).filter(e => dexKeys(n).some(k => k.startsWith(e + '|')));
  const list = () => {
    const m = owned(), w = plain(q).split(' ').filter(Boolean), P = { h10: v => v <= 10, h50: v => v > 10 && v <= 50, mas: v => v > 50 }[cash], l = dexKeys(n).filter(k => (!only || (only === 'si') === m.has(k)) && (!ed || k.startsWith(ed + '|')) && (!form || (form === 'mega') === isMega(k, n)) && (!P || val(k) != null && P(val(k))) && (!w.length || (t => w.every(x => t.includes(x)))(plain(`${card(k, defLang(k)).name} ${card(k, 'en')?.name || ''} ${card(k, defLang(k)).setName} ${card(k, 'en')?.setName || ''} ${card(k, defLang(k)).label} ${card(k).code} ${artistOf(k) || ''}`))));
    if (order() === 'nueva') return l; if (order() === 'vieja') { const sets = new Map(), no = []; for (const k of l) { if (!card(k, k[0] === 'w' ? 'en' : 'ja')?.img) { no.push(k); continue; } const s = k.slice(0, k.lastIndexOf('|')); (sets.get(s) || sets.set(s, []).get(s)).push(k); } return [...[...sets.values()].reverse().flat(), ...no]; }
    const O = { cara: (a, b) => (b[1] ?? -1) - (a[1] ?? -1), barata: (a, b) => (a[1] ?? 1e9) - (b[1] ?? 1e9), mias: (a, b) => b[2] - a[2] }[order()]; return l.map(k => [k, val(k), m.has(k)]).sort(O).map(x => x[0]);
  };
  const F = feed(body, () => { const m = owned(); return k => addTile(k, m); }), tell = (c, wait) => { const on = ed || form || cash || q; status(info, wait || (on || order() !== 'nueva' ? [S(c), form && MFORM[form], ed && MED[ed], cash && MPRICE[cash], MSORT[order()]].filter(Boolean).join('\u00a0· ') : ''), !wait && (ed || form || cash), () => { ed = form = cash = ''; top(); }); }, draw = () => { const l = list(); F.set(l); none.hidden = l.length > 0; none.textContent = only === 'si' && !ed && !form && !cash && !q ? `Aún no tienes ninguna de ${monName(n)}` : 'Ninguna con ese filtro'; tell(l.length); return l; };
  /** Ordenar por precio pide antes los que falten, de doce en doce: si se cierra o se cambia de orden, para. */
  const paint = async () => {
    const id = ++run; draw(); if (!byCash()) return; const K = dexKeys(n).filter(k => price(k, defLang(k)) === undefined); if (!K.length) return; let done = 0; none.hidden = true; const step = () => { if (id === run) tell(0, `Buscando precios · ${done} de ${K.length}`); }; step();
    for (let i = 0; i < K.length; i += 12) { await Promise.all(K.slice(i, i + 12).map(k => ask(k, false).then(() => { done++; step(); }))); if (id !== run || !root.isConnected) return; } body.scrollTop = 0; draw(); const left = K.filter(k => price(k, defLang(k)) === undefined).length; if (left) tell(0, `${S(left)} sin precio: no hay conexión o la fuente no contesta`);
  };
  const top = () => { body.scrollTop = 0; paint(); }, tune = () => tuner('Ordenar y filtrar sus cartas', [['Orden', Object.entries(MSORT), order, v => { cfg.msort = v; saveCfg(); top(); }], megaKeys(n).length > 0 && ['Megaevoluciones', [['', 'Todas'], ...Object.entries(MFORM)], () => form, v => { form = v; top(); }], eds().length > 1 && ['Edición', [['', 'Todas'], ...Object.entries(MED)], () => ed, v => { ed = v; top(); }], ['Precio', [['', 'Todos'], ...Object.entries(MPRICE)], () => cash, v => { cash = v; top(); }]], [2, 3, 4, 5], () => cfg.mcols || 3, v => { cfg.mcols = v; saveCfg(); wide(F.grid, v); });
  const find = finder('Set, número o artista', 'Ordenar y filtrar', v => { q = v; top(); }, tune); wide(F.grid, cfg.mcols);
  const say = () => { const h = mine().get(n)?.k.size; title.textContent = monName(n); sub.textContent = `Nº ${n} · ${S(dexKeys(n).length)}${h ? ` · tienes ${h}` : ''}`; }, kin = () => { const l = family(n), m = mine(); fam.hidden = l.length < 2; fam.replaceChildren(...l.map(x => press(el('button' + (x === n ? '.on' : ''), { type: 'button', 'aria-pressed': x === n }, m.has(x) && el('i.ya', { title: 'Lo tienes' }), monName(x)), () => { if (x === n) return; n = x; form = form === 'mega' && megaKeys(n).length ? form : ''; kin(); all(); }))); };
  const all = () => { only = ed = cash = q = find.i.value = ''; pick.paint(); say(); top(); }; body.append(fam, find.row, pick, info, none, F.grid, F.more); kin(); all(); live(root, () => { say(); kin(); });
}
