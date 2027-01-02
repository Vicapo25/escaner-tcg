// Sets japoneses de One Piece → docs/data/op-ja.json: { sets: [{ id, n, d, c: [producto…] }] }. El escaparate de Explorar › One Piece › Japonés.
// node tools/build-op-sets-ja.mjs   (después de build-op.mjs y build-op-ja.mjs)
// Qué cartas lleva cada set lo dice la lista oficial japonesa (punk-records) y la fecha, la web oficial. No basta con repetir los ingleses: allí OP14 y EB04 van juntos y aquí separados,
// (esta última, en inglés, repartida entre dos sets), salieron en otras fechas y las cartas de las presentaciones inglesas no existen. Cada carta es la misma ficha que la inglesa, con su foto y su precio japoneses.
import fs from 'fs'; const D = new URL('../docs/data/', import.meta.url), R = f => { try { return JSON.parse(fs.readFileSync(new URL(f, D))); } catch { return null; } }, wait = ms => new Promise(r => setTimeout(r, ms));
const PUNK = 'https://raw.githubusercontent.com/buhbbl/punk-records/main/japanese/', WEB = 'https://www.onepiece-cardgame.com/products/?subcategory=';
async function get(u, kind) { for (let t = 0; ; t++) try { const r = await fetch(u, { headers: { 'user-agent': 'card-index/1.0' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error('HTTP ' + r.status); return await r[kind](); } catch (e) { if (t > 2) throw Error(u + ' ' + e.message); await wait(700 * 2 ** t); } }
const op = R('op.json'), P = R('op-precios.json'), F = R('op-fotos.json') || {}, old = R('op-ja.json'), bare = s => s.replace(/-/g, ''), NAME = { EB04: 'Egghead Crisis' };   // en inglés nunca salió solo
const packs = Object.values(await get(PUNK + 'packs.json', 'json')).map(p => [p.id, p.raw_title.match(/【([A-Z]+-\d+)】/)?.[1], p.raw_title]).filter(p => p[1]); if (packs.length < 55) throw Error(`La lista japonesa solo trae ${packs.length} sets`);

/* fechas: las que ya se saben no se vuelven a pedir */
const dates = Object.fromEntries((old?.sets || []).filter(s => s.ok).map(s => [bare(s.id), s.d]));
if (packs.some(p => !dates[bare(p[1])])) for (const sub of ['decks', 'boosters']) for (let n = 1; n < 12; n++) {
  const t = (await get(`${WEB}${sub}&page=${n}`, 'text').catch(() => '')).replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, ' ').replace(/\s+/g, ' '), l = [...t.matchAll(/【([A-Z]+-\d+)】[^【]{0,60}?(20\d\d)\.(\d\d)\.(\d\d)/g)]; if (!l.length) break; for (const [, c, y, m, d] of l) dates[bare(c)] ??= `${y}-${m}-${d}`; await wait(300);
}

const west = op.sets.filter(s => !/-JP$| (RE|PRE|ANN)$/.test(s.id)), own = f => f && !/^[~=!]/.test(f), sets = [], lost = []; let official = 0;
for (const [pack, code, title] of packs) {
  const id = bare(code), T = west.filter(s => s.id.split('-').reduce((a, x) => /^\d+$/.test(x) ? [...a.slice(0, -1), a.at(-1) + x] : [...a, x], []).includes(id)), tw = T.at(-1); if (!tw) { lost.push(code); continue; }
  const raw = await get(`${PUNK}data/${pack}.json`, 'json'), ja = new Map(), by = new Map(), c = new Set(); for (const x of Array.isArray(raw) ? raw : Object.values(raw)) { const n = x.id.split('_')[0]; (ja.get(n) || ja.set(n, new Set()).get(n)).add(x.id); official++; }
  for (const x of T.flatMap(s => s.c)) (by.get(x[1]) || by.set(x[1], []).get(x[1])).push(x);
  /* de cada número, tantas versiones como salieron en japonés: primero las que llevan su foto, luego las que tienen precio japonés y, si no, las más corrientes */
  for (const [n, s] of ja) { const l = (by.get(n) || []).map((x, i) => [(own(F[x[0]]) && s.has(F[x[0]].split('/').pop()) ? 4 : 0) + (P.j[x[0]] ? 2 : 0) - i / 100, x[0]]); l.sort((a, b) => b[0] - a[0]).slice(0, s.size).forEach(x => c.add(x[1])); }
  /* las DON!! no salen en la lista oficial: las que Cardmarket vende en japonés */
  if (tw.id.startsWith(code) || tw.id.startsWith(id)) for (const x of tw.c) if (x[1] === 'DON!!' && P.j[x[0]]) c.add(x[0]);
  const l = T.flatMap(s => s.c).filter(x => c.has(x[0])).sort((a, b) => T.length > 1 ? a[1].localeCompare(b[1]) : 0).map(x => x[0]); if (l.length) sets.push({ id: /^ST/.test(id) ? code : id, n: NAME[id] || tw.n || title, d: dates[id] || tw.d, ...dates[id] && { ok: 1 }, c: l });
}
sets.sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id)); const n = sets.reduce((a, s) => a + s.c.length, 0), had = old?.sets.reduce((a, s) => a + s.c.length, 0) || 0; if (n < had * .97) throw Error(`Ahora salen ${n} cartas japonesas y había ${had}`);
fs.writeFileSync(new URL('op-ja.json', D), JSON.stringify({ v: 1, sets }));
console.log(`Sets japoneses de One Piece: ${sets.length}, con ${n} cartas (la lista oficial trae ${official}) · sin fecha propia: ${sets.filter(s => !s.ok).map(s => s.id).join(', ') || 'ninguno'} · sin gemelo: ${lost.join(', ') || 'ninguno'}`);
