// Qué comprar para acabar un set: lo que falta, lo que cuesta y por cuáles empezar con el dinero que haya. Todo con precios que la app ya sabe pedir; los de Pokémon que falten se miran al abrir.
import { el, odometer, toast } from './fx.js'; import { icon } from './icons.js'; import { cfg, saveCfg, wish, setWish, onChange } from './store.js'; import { card, price, ask, variants } from './cat.js';
import { eur, full, btn, press, chips, seg, page, money, head } from './ui.js'; import { addTile, feed } from './browse.js'; import { defLang } from './card.js'; import { drift } from './past.js';

const keyOf = id => id.split('#')[0], labelOf = id => id.split('#')[1] || '', isDon = c => /^DON/.test(c.num);
/** Lo que cuesta un hueco: número, null si no hay precio, undefined si aún no se ha mirado. */
const cost = (id, lang) => { const k = keyOf(id), v = labelOf(id); if (v && variants(k).length && !variants(k).includes(v)) return null; const p = price(k, lang || defLang(k), v); return p === undefined ? undefined : p?.v || null; };
/** Los huecos de un set: cada uno, las cartas que lo llenan. base: en Pokémon, las numeradas del set; en One Piece, una de cada número, valga la versión que valga. null si «lo básico» sería lo mismo que todo. */
export function slots(s, K, base) {
  if (!base) return K.map(k => [k]);
  if (s.g === 'pk') { const l = K.filter(k => { const r = card(keyOf(k))?.ref; return r?.official > 0 && /^\d+$/.test(r.num) && +r.num <= r.official; }); return l.length && l.length < K.length ? l.map(k => [k]) : null; }
  const by = new Map(); for (const k of K) { const c = card(k); if (!c || isDon(c)) continue; const g = by.get(c.num) || by.set(c.num, { l: [], plain: false }).get(c.num); g.l.push(k); if (!c.v) g.plain = true; }
  const all = [...by.values()], own = all.filter(g => g.plain), l = (own.length > all.length * .3 ? own : all).map(g => g.l); return l.length && l.length < K.length ? l : null;   // un número que solo sale aquí en versión especial viene de otro set: no es de lo básico
}
/** Lo que falta, de más barato a más caro: con un presupuesto, es el orden que más cartas da. */
export function missing(S, m, lang) {
  const out = { have: 0, total: S.length, buy: [], none: [], ask: [], sum: 0 };
  for (const l of S) { if (l.some(k => m.has(k))) { out.have++; continue; } const P = l.map(id => ({ id, v: cost(id, lang) })), ok = P.filter(x => x.v > 0).sort((a, b) => a.v - b.v); if (P.some(x => x.v === undefined)) out.ask.push(l[0]); else if (ok[0]) { out.buy.push(ok[0]); out.sum += ok[0].v; } else out.none.push({ id: l[0], v: null }); }
  out.buy.sort((a, b) => a.v - b.v); return out;
}
/** Hasta dónde llega el dinero. */
export const upTo = (buy, money) => { let n = 0, sum = 0; while (n < buy.length && (money == null || sum + buy[n].v <= money + 1e-6)) sum += buy[n++].v; return { n, sum }; };
/** Unas pocas cartas que se llevan la mayor parte del dinero, si las hay. */
export const heavy = (buy, sum) => { if (buy.length < 10) return null; let n = 0, v = 0; for (const x of [...buy].reverse()) { n++; v += x.v; if (v >= sum * .6) break; } return n <= Math.max(1, buy.length * .12) ? { n, v } : null; };
const many = (n, a = 'carta', b = a + 's') => `${n.toLocaleString('es-ES')} ${n === 1 ? a : b}`;

/** La fila que lleva aquí desde la página del set. look() dice qué se está mirando. */
export function buyRow(s, look) {
  const small = el('small'), row = press(el('button.panel.dexb.ac-r', { type: 'button' }, el('i.ac-i', { innerHTML: icon('tag', 21) }), el('span.mr', {}, el('b', { textContent: 'Qué comprar para acabarlo' }), small), el('i.chv', { innerHTML: icon('next', 18) })), () => openBuy(s, look)); let S, sig = '';
  row.paint = () => { const { keys, have, lang } = look(), K = keys(), goal = cfg.meta !== 'todo'; if (sig !== K.length + '|' + goal) { sig = K.length + '|' + goal; S = goal && slots(s, K, true) || slots(s, K); } const r = missing(S, have(), lang), left = r.total - r.have; row.hidden = !K.some(k => !have().has(k)); small.textContent = !left ? 'Lo básico ya lo tienes. Mira lo que falta para tenerlo todo' : `Te ${left === 1 ? 'falta' : 'faltan'} ${many(left)}${r.ask.length || !r.buy.length ? '' : ` · ${eur(r.sum, true)}`}`; }; row.paint(); return row;
}

let purse = null;
export function openBuy(s, look) {
  const { keys, have, lang } = look(), K = keys(), B = slots(s, K, true); let goal = B ? cfg.meta === 'todo' ? 'todo' : 'base' : 'todo', R, plan = { n: 0, sum: 0 }, list = [], left = 0, all = 0, run = 0;
  const { root, body } = page('Qué comprar', { sub: el('small', { textContent: s.name + (s.ja && s.ed !== 'op' || s.ed === 'ja' ? ' · en japonés' : '') }) }); root.classList.add('pset', 'acabar');
  const cap = el('span.cap'), pr = el('div.pr'), roll = odometer(pr), u1 = el('u.luego'), u2 = el('u'), tip = el('p.ac-tip'), line = el('p.ac-l', { role: 'status' }), again = press(el('button.lk', { type: 'button', textContent: 'Volver a intentarlo' }), () => load());
  const box = money(purse, v => { purse = v; quick.paint(); paint(); }, 'Sin tope'); box.setAttribute('aria-label', 'Tu presupuesto en euros');
  const quick = chips([[null, 'Sin tope'], ...[10, 25, 50, 100, 200].map(n => [n, `${n} €`])], () => purse, v => { purse = v; box.value = v == null ? '' : full(v).replace(' €', ''); paint(); });
  const acts = el('div.ac-a', {}, press(el('button.chipb', { type: 'button', innerHTML: icon('heart', 17) + '<span>A deseos</span>' }), toWish), press(el('button.chipb', { type: 'button', innerHTML: icon('share', 17) + '<span>Pasar la lista</span>' }), send));
  const hero = el('section.panel.caja.ac-h', {}, cap, pr, el('i.p-bar.doble', {}, u1, u2), tip, again), ask$ = el('section.panel.caja.ac-p', {}, el('div.ac-e', {}, el('b', { textContent: 'Presupuesto' }), box), quick, line, acts), cheap = el('p.pie.ac-b'), foot = el('p.pie', { textContent: `Es la tendencia de Cardmarket: no incluye el envío ni separa por ${lang === 'ja' || s.ed === 'ja' ? 'estado' : 'idioma o estado'}. En las cartas de céntimos pesa más el envío que la carta: sale mejor pedir muchas al mismo vendedor.` });
  const F = feed(body, () => { const m = have(); return x => { if (x.t) return head(x.t, '', null, 'ac-t'); const k = keyOf(x.id), v = labelOf(x.id), L = lang || defLang(k), t = addTile(x.id, m, { lang: L }), d = x.v >= 1 ? drift(k, L, v) : null; if (d != null && d <= -10) t.querySelector('.pic').append(el('b.rebaja', { textContent: `−${Math.round(-d)} %` })); return t; }; });
  body.append(hero, B ? seg([['base', `${s.g === 'op' ? 'Una de cada' : 'Lo básico'} · ${B.length}`], ['todo', `Todo · ${K.length}`]], () => goal, v => { goal = cfg.meta = v; saveCfg(); body.scrollTop = 0; load(); }) : '', ask$, cheap, F.grid, F.more, foot);
  const S = () => goal === 'base' ? B : slots(s, K);
  /** Cifras de arriba: siguen al día mientras se van marcando como compradas. */
  function top() {
    R = missing(S(), have(), lang); const miss = R.total - R.have, wait = R.ask.length, h = heavy(R.buy, R.sum); cap.textContent = !miss ? 'Ya lo tienes' : `Te ${miss === 1 ? 'falta' : 'faltan'} ${miss} de ${R.total}`;
    roll(!miss ? 'Completo' : wait && left ? `${all - left} de ${all}` : R.buy.length ? full(R.sum) : wait ? 'No disponible' : 'Sin precio'); u2.style.transform = `scaleX(${R.have / R.total})`;
    tip.textContent = wait && left ? 'Mirando el precio de cada una…' : [wait && `De ${many(wait)} no he podido mirar el precio.`, R.none.length && miss && `${many(R.none.length)} sin precio, que no ${R.none.length === 1 ? 'suma' : 'suman'}.`, h && `Solo ${many(h.n)} ${h.n === 1 ? 'es' : 'son'} ${eur(h.v, true)} de ese total.`].filter(Boolean).join(' '); again.hidden = !wait || !!left;
    const got = list.filter(x => have().has(x.id)), rest = list.length - got.length; ask$.hidden = !R.buy.length && !list.length || wait > 0 && !!left;
    const to = R.have + rest; u1.style.transform = `scaleX(${(purse == null ? R.have : to) / R.total})`; acts.hidden = !rest;
    line.textContent = got.length ? rest ? `Llevas ${got.length} de estas ${list.length}. Quedan ${eur(list.reduce((a, x) => a + (have().has(x.id) ? 0 : x.v), 0))}.` : 'Ya tienes todas las de esta lista.' : !list.length ? R.buy[0] ? `Con eso no llega: la más barata cuesta ${eur(R.buy[0].v)}.` : '' : purse == null ? '' : list.length === R.buy.length ? `Las ${many(list.length)} cuestan ${eur(plan.sum)}${to === R.total ? ' y lo acabas.' : `: llegas a ${to} de ${R.total}.`}` : `Te llevas ${many(list.length)} por ${eur(plan.sum)} y llegas a ${to} de ${R.total}.`;
  }
  function paint() {
    R = missing(S(), have(), lang); plan = upTo(R.buy, purse); list = R.buy.slice(0, plan.n); const rest = R.buy.slice(plan.n), busy = R.ask.length && left;
    F.set(busy ? [] : [...list.length ? [{ t: rest.length ? 'Empieza por estas' : 'De más barata a más cara' }, ...list] : [], ...rest.length ? [{ t: 'Para más adelante' }, ...rest] : [], ...R.none.length ? [{ t: 'Sin precio' }, ...R.none] : []]);
    const low = !busy && R.buy.some(x => { const k = keyOf(x.id); return x.v >= 1 && drift(k, lang || defLang(k), labelOf(x.id)) <= -10; }); cheap.hidden = !low; cheap.textContent = 'El % verde marca las que ahora están más baratas que su media del mes.'; foot.hidden = !R.buy.length; top();
  }
  /** Mira los precios que falten; el resto ya se sabe. */
  async function load() {
    const id = ++run; R = missing(S(), have(), lang); const need = [...new Set(S().filter(l => !l.some(k => have().has(k))).flat().filter(k => cost(k, lang) === undefined).map(keyOf))]; all = left = need.length; paint(); if (!all) return;
    await Promise.all(need.map(k => ask(k).catch(() => false).then(() => { if (id !== run) return; left--; if (root.isConnected) { roll(`${all - left} de ${all}`); } }))); if (id === run && root.isConnected) paint();
  }
  const todo = () => list.filter(x => !have().has(x.id));
  function toWish() { const l = todo().map(x => keyOf(x.id)).filter((k, i, a) => !wish.has(k) && a.indexOf(k) === i); if (!l.length) return toast('Ya estaban todas en tus deseos'); for (const k of l) setWish(k, { lang: lang || defLang(k), at: Date.now(), v: price(k, lang || defLang(k))?.v || 0 }); toast(`${many(l.length)} en deseos`, () => l.forEach(k => setWish(k, null))); }
  async function send() {
    const l = todo(), text = `${s.name}: me ${l.length === 1 ? 'falta' : 'faltan'} ${many(l.length)}, ${eur(l.reduce((a, x) => a + x.v, 0))}\n\n` + l.map(x => { const c = card(keyOf(x.id), lang || defLang(keyOf(x.id))); return `${c.label} ${c.name}${labelOf(x.id) || c.v ? ` (${labelOf(x.id) || c.v})` : ''} · ${eur(x.v)}`; }).join('\n');
    if (navigator.share && matchMedia('(pointer: coarse)').matches) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); toast('Lista copiada'); } catch { toast('No he podido copiar la lista'); }
  }
  load(); const off = onChange(() => { if (!root.isConnected) return off(); if (!left) top(); });
}
