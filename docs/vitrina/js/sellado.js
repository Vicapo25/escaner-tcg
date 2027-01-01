// Lo que se abre para sacar cartas: cada producto con el nombre exacto que usa Cardmarket y, debajo, qué es en castellano. Los datos, de tools/build-productos.mjs.
import { card, getIndex, plain } from './cat.js';
let D = null, wait = null, flat = {};
/** Se pide la primera vez que hace falta. */
export const loadGoods = () => wait ??= fetch('data/productos.json').then(r => r.ok ? r.json() : Promise.reject(Error(r.status))).then(j => { D = j; }).catch(() => { wait = null; });
export const loaded = () => !!D;
/* Qué es cada cosa. En Pokémon, los nombres de pokemon.com/es; gana la primera que encaja, y el orden es el de la lista. */
const n = (t, x) => t.replace('#', x), packs = (a, b) => x => +x === 1 ? a : n(b, x);
const PK = [
  ['caja18', /Booster Box \(18 Boosters\)|Half Booster Box/, 'Caja de 18 sobres'], ['caja', /Booster Box/, 'Caja de sobres'], ['lote', /Booster Bundle/, 'Lote de 6 sobres de mejora'],
  ['etbpc', /Pokémon Center Elite Trainer Box/, 'Caja de Entrenador Élite de Pokémon Center (ETB)'], ['etb', /Elite Trainer Box/, 'Caja de Entrenador Élite (ETB)'],
  ['blister', /(\d+)-Pack Blister/, packs('Blíster de 1 sobre', 'Blíster de # sobres')], ['blister', /Checklane Blister/, 'Blíster de 1 sobre (Checklane)'], ['blister', /Blister/, 'Blíster'],
  ['combina', /Build (&|and) Battle Stadium/, 'Caja grande de Combina y Combate'], ['combina', /Build (&|and) Battle|Prerelease Kit/, 'Caja de Combina y Combate (presentación)'],
  ['ultra', /Ultra[- ]Premium/, 'Colección ultraprémium'], ['ultra', /Super[- ]Premium/, 'Colección superprémium'], ['mini', /Mini Tin/, 'Minilata'], ['lata', /Collector Chest/, 'Maletín metálico con sobres'], ['lata', /\bTins?\b/, 'Lata'],
  ['mazo', /League Battle Deck/, 'Baraja Combate de Liga'], ['mazo', /Battle Deck/, 'Baraja Combate'], ['mazo', /Theme Deck/, 'Baraja temática'], ['mazo', /Trainer Kit/, 'Kit de Entrenador'], ['mazo', /\bDecks?\b|Starter Set|Battle Academy|My First Battle|^WCD/, 'Baraja'],
  ['colec', /Binder Collection/, 'Álbum para colecciones'], ['colec', /Poster Collection/, 'Colección con póster'], ['colec', /Figure Collection/, 'Colección con figura'], ['colec', /Pin Collection/, 'Colección con insignia'], ['colec', /Sticker Collection/, 'Colección con pegatinas'],
  ['suelto', /Sleeved Booster/, 'Sobre suelto con funda de cartón'], ['suelto', /\((\d+) Cards\)/, x => `Sobre de ${x} cartas`], ['suelto', /Jumbo (Booster|Pack)/, 'Sobre grande'], ['suelto', /Booster$|Booster \(|Booster Pack|Booster Series|\bPack\b/, 'Sobre'],
  ['colec', /Premium.*Collection/, 'Colección prémium'], ['colec', /Collection|Box|Set|Chest|Calendar|Case|Kit|Bundle|Stadium/, 'Caja de colección'], ['colec', /./, 'Producto especial']
], OP = [
  ['caja', /Booster Box/, 'Caja de sobres'], ['suelto', /Sleeved Booster/, 'Sobre suelto con funda de cartón'], ['promo', /DON!!.*(Pack|Set)/, 'Cartas DON!! de promoción'], ['promo', /(Tournament|Winner|Winners|Event|Participation|Celebration|Player|Players|Battle|Dash|Promotion|Promo|Judge|Welcome|Theme|Campaign|Topper|Bonus|Standard|Finalist|Special|Exchange|Pre-?[Rr]elease)\b.*Pack|Pack de Tournoi|Pack Winner|Championship|Treasure Cup/, 'Sobre de torneo o de promoción'],
  ['doble', /Double Pack Set/, 'Pack de 2 sobres'], ['lata', /Mini-tin/i, 'Minilata con sobres'], ['lata', /\bTin\b/, 'Lata con sobres'], ['mazo', /Deck Pack/, 'Sobre de mazo'], ['mazo', /Ultimate Deck|Ultra Deck/, 'Mazo de inicio Ultra Deck'], ['mazo', /\bDeck\b/, 'Mazo de inicio'],
  ['colec', /Illustration Box/, 'Caja con ilustración'], ['colec', /Gift (Collection|Box)/, 'Caja de regalo'], ['colec', /Premium Card Collection/, 'Colección de cartas promocionales'], ['colec', /Devil Fruits/, 'Caja de Frutas del Diablo'], ['colec', /Anniversary.*Set/, 'Set de aniversario'], ['suelto', /Booster$|Booster \(|Booster Pack|\bPack\b/, 'Sobre'], ['colec', /./, 'Producto especial']
];
/** Los tipos que se pueden tocar para acotar, con su nombre exacto. Cada juego, los suyos. */
export const KINDS = {
  pk: [['caja', 'Booster Box', 'Caja de sobres'], ['suelto', 'Booster', 'Sobre'], ['lote', 'Booster Bundle', 'Lote de 6 sobres de mejora'], ['etb', 'Elite Trainer Box', 'Caja de Entrenador Élite (ETB)'], ['blister', 'Blister', 'Blíster'], ['combina', 'Build & Battle Box', 'Caja de Combina y Combate'], ['lata', 'Tin', 'Lata'], ['mini', 'Mini Tin', 'Minilata'], ['colec', 'Collection Box', 'Caja de colección'], ['ultra', 'Ultra-Premium Collection', 'Colección ultraprémium'], ['mazo', 'Deck', 'Baraja']],
  op: [['caja', 'Booster Box', 'Caja de sobres'], ['suelto', 'Booster', 'Sobre'], ['doble', 'Double Pack Set', 'Pack de 2 sobres'], ['mazo', 'Starter Deck', 'Mazo de inicio'], ['lata', 'Tin Pack Set', 'Lata con sobres'], ['colec', 'Premium Collection', 'Caja o colección especial'], ['promo', 'Promotion Pack', 'Sobre de torneo o de promoción']]
};
const RANK = { caja: 0, caja18: 1, suelto: 2, lote: 3, doble: 3, etb: 4, etbpc: 5, blister: 6, combina: 7, lata: 8, mini: 9, colec: 10, ultra: 11, mazo: 12, promo: 13 }, base = k => k === 'caja18' ? 'caja' : k === 'etbpc' ? 'etb' : k, ASIA = / \((Non-English|Asia Region Legal( Version)?|Japanese)\)/;
/** Un producto: su tipo, qué es y de qué edición. */
function good(g, id, name, e) { let k = 'colec', say = ''; for (const [a, re, t] of g === 'op' ? OP : PK) { const m = re.exec(name); if (m) { k = a; say = typeof t === 'function' ? t(m[1]) : t; break; } } return { id, name, g, e, k: base(k), r: RANK[k], say, asia: g === 'op' && ASIA.test(name) }; }
const all = g => flat[g] ??= D ? Object.entries(D[g].p).flatMap(([e, l]) => { const o = []; for (let i = 0; i < l.length; i += 2) o.push(good(g, l[i], l[i + 1], +e)); return o; }).sort((a, b) => b.id - a.id) : [];
export const goodOf = (g, id) => id ? all(g).find(p => p.id === id) || null : null;
/** El set por el que preguntar: el de la carta; en una promo japonesa de otra colección, el del número impreso. */
const setsOf = key => { const c = card(key, key[0] === 'w' ? 'en' : 'ja'); if (!c) return []; if (c.g === 'op') { const n = c.num?.split('-')[0]; return [c.set, ...c.set === 'PR-JP' && n ? Object.keys(D.op.x).filter(s => s.replace(/-(?=\d)/, '').split(/[ -]/).includes(n)) : []]; } return [`${key.split('|')[0]}|${c.set}`]; };
const word = s => plain(String(s).replace(/vol\.?\s*(?=\d)/gi, ' ')).split(' ').filter(x => (x.length > 2 || /^\d+$/.test(x)) && !/^(one|piece|game|non|english|asia|region|legal|and|pack|set|vol|the|promo|card|cards|promotion|collection|version|ver|edition)$/.test(x)), promoSet = c => c?.g === 'op' ? /^(OP-PR|OP-DD|P-JP|PR-JP)$/.test(c.set) : /promo/i.test(c?.setName || '');
const SAID = { Torneo: 'Tournament', Ganador: 'Winner', Aniversario: 'Anniversary', Juez: 'Judge', 'Presentación': 'Release Event' };
/** Lo que se pudo abrir para sacar esta carta: primero la edición de su idioma, y las cajas antes que los sobres. Devuelve grupos [título, productos]. */
export function goodsFor(key, lang) {
  if (!D) return []; const c = card(key, key[0] === 'w' ? 'en' : 'ja'), g = key.slice(0, 2) === 'op' ? 'op' : 'pk', E = new Set(setsOf(key).flatMap(s => D[g].x[s] || [])), asia = g === 'op' && !['en', 'fr'].includes(lang), L = all(g).filter(p => E.has(p.e)), by = l => [...l].sort((a, b) => a.r - b.r || a.id - b.id); if (!c) return [];
  if (promoSet(c)) {   // una promo no tiene colección propia: primero lo que se llama como ella o como el sobre del que dice salir
    const say = new Set(word(g === 'op' ? Object.entries(SAID).reduce((t, [a, b]) => t.replace(a, b), c.v || '') : c.name)), hit = g === 'op' ? L : all(g), pts = p => { const w = new Set(word(p.name)); let n = 0, t = 0; for (const x of w) if (say.has(x)) { n += 2; if (/\D/.test(x)) t++; } return t ? n - (w.size - n / 2) * .5 : 0; };
    const own = g === 'pk' ? word(c.name).filter(x => !/^(mega|vmax|vstar|with|hisuian|alolan|galarian|team|rocket)$/.test(x))[0] : '', A = (g === 'pk' ? own ? hit.filter(p => word(p.name).includes(own)) : [] : say.size ? hit.filter(p => pts(p) > 1).sort((a, b) => pts(b) - pts(a)) : []).slice(0, 30), R = g === 'op' ? L.filter(p => !A.includes(p)).sort((a, b) => (b.asia === asia) - (a.asia === asia)).slice(0, 40) : by(L);
    return [[A.length ? 'Se parecen a tu carta' : '', A], [A.length ? 'Otros con promos' : '', R]].filter(x => x[1].length);
  }
  let l = L; if (!l.length) { const w = plain(c.setName || '').replace(/^(extra booster|premium booster|starter deck \d*) /, ''); l = w.length > 5 ? all(g).filter(p => plain(p.name).startsWith(w)) : []; }
  if (g !== 'op') return l.length ? [['', by(l)]] : []; const a = by(l.filter(p => p.asia === asia)), b = by(l.filter(p => p.asia !== asia)); return [[b.length && a.length ? asia ? 'Edición japonesa' : 'Edición inglesa' : '', a], [asia ? 'Edición inglesa' : 'Edición japonesa', b]].filter(x => x[1].length);
}
export const isPromo = key => promoSet(card(key, key[0] === 'w' ? 'en' : 'ja'));
/* Para buscar como se habla: «etb chispas», «caja op13», «lata pikachu» */
const ALSO = { caja: 'box caja display booster box', suelto: 'sobre booster pack', lote: 'lote bundle 6 sobres', doble: 'double pack doble', etb: 'etb elite trainer caja entrenador', blister: 'blister', combina: 'build battle combina combate prerelease presentacion', lata: 'lata tin', mini: 'mini lata tin', colec: 'coleccion collection caja box', ultra: 'upc ultra premium coleccion', mazo: 'mazo baraja deck', promo: 'torneo promo tournament promotion' }; let names = null;
const setNames = () => { if (names) return names; names = { pk: new Map(), op: new Map() }; const put = (g, k, t) => { for (const e of D[g].x[k] || []) names[g].set(e, (names[g].get(e) || '') + ' ' + t); }; for (const l of ['en', 'es', 'ja']) for (const s of getIndex(l).sets) put('pk', `${l === 'ja' ? 'ja' : 'w'}|${s.id}`, `${s.n} ${s.id}`); for (const k of Object.keys(D.op.x)) if (!/PR|P-JP/.test(k)) put('op', k, `${k} ${k.replace('-', '')}`); return names; };
/** Busca entre todos los del juego; los de la colección de la carta, delante. */
export function findGoods(g, q, kind = '', near = []) { if (!D) return []; const w = plain(q).split(' ').filter(Boolean), N = setNames()[g]; return all(g).filter(p => (!kind || p.k === kind) && (!w.length || (t => w.every(x => t.some(y => y.startsWith(x))))((p.hay ??= plain(`${p.name} ${p.say} ${p.say === 'Producto especial' ? '' : ALSO[p.k]} ${N.get(p.e) || ''}`).split(' '))))).sort((a, b) => near.includes(b.id) - near.includes(a.id) || a.r - b.r); }
