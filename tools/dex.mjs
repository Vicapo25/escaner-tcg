// Qué Pokémon sale en cada carta: docs/data/dex.json. Lo llama build-artistas.mjs, que ya tiene abiertas las fichas de TCGdex; los nombres de las especies son de PokeAPI.
// Y qué versiones «reverse» salen en los sobres de cada colección (r), para contar los sets completos de verdad.
// Salida: { v, n: [[español, inglés si es distinto]], f: [familia], c: { 'w|set': 'especies de la 1, la 2, la 3…|lo que no es un número seguido' } }. Varias especies en una carta: con «+». Vacío = no es un Pokémon. r lleva lo mismo con las letras de REV; «-» = solo existe en reverse. }
import fs from 'fs';
const D = new URL('../docs/data/', import.meta.url), SP = new URL('especies.json', import.meta.url), J = f => JSON.parse(fs.readFileSync(new URL(f, D), 'utf8')), norm = n => String(n).toUpperCase().replace(/^0+(?=\d)/, '');
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/', csv = async f => { const r = await fetch(CSV + f, { signal: AbortSignal.timeout(60e3) }); if (!r.ok) throw Error(`${f}: HTTP ${r.status}`); return (await r.text()).trim().split('\n').slice(1).map(l => l.split(',')); };
/** [[español, inglés, japonés, familia]] por número de la Pokédex. Si PokeAPI no contesta vale lo guardado. */
async function species(say) {
  const had = fs.existsSync(SP) ? JSON.parse(fs.readFileSync(SP, 'utf8')) : []; try {
    const n = new Map(), at = { 1: 2, 7: 0, 9: 1, 11: 2 }; for (const [id, l, t] of await csv('pokemon_species_names.csv')) if (l in at) { const o = n.get(+id) || n.set(+id, []).get(+id); o[at[l]] = t.trim(); } const out = []; for (const [id, , , , f] of await csv('pokemon_species.csv')) { const o = n.get(+id) || []; out[id - 1] = [o[0] || o[1] || '', o[1] || '', o[2] || '', +f]; }
    if (out.length < had.length || [...out].some(x => !x?.[1])) throw Error('lista incompleta'); fs.writeFileSync(SP, '[\n' + out.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); return out;
  } catch (e) { if (!had.length) throw e; say.push('PokeAPI no contesta (valen los nombres guardados): ' + e.message); return had; }
}
const en = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`´.]/g, '').toLowerCase().replace(/♀/g, ' f').replace(/♂/g, ' m').replace(/[^a-z0-9]+/g, ' ').trim(), ja = s => s.normalize('NFKC').replace(/\s/g, '');
/** Las reverse que salen en los sobres. Las selladas, las de tamaño gigante, las de mazo y los errores de imprenta no cuentan para completar un set. */
export const REV = { '': 'R', pokeball: 'P', masterball: 'M', energy: 'E', friendball: 'F', loveball: 'L', quickball: 'Q', duskball: 'D', 'team-rocket': 'T', firework: 'W' };
/** Lee «variants: [ … ]» de una ficha como texto, sin ejecutarla: letras de sus reverse, o null si la ficha no lo dice. */
export function reverses(t) {
  const i = t.search(/\bvariants:\s*\[/); if (i < 0) return null; let d = 0, from = 0, base = false; const got = new Set(), take = o => { const f = n => o.match(new RegExp(`\\b${n}:\\s*\\[?\\s*["']([^"']+)`))?.[1] || '', ty = f('type'), sub = f('subtype'), size = f('size'); if (f('stamp') || sub && sub !== 'unlimited' || size && size !== 'standard') return; if (ty !== 'reverse') { if (ty === 'normal' || ty === 'holo') base = true; return; } const c = REV[f('foil')]; if (c) got.add(c); };
  for (let j = t.indexOf('[', i) + 1; j < t.length; j++) { const c = t[j]; if (c === '{') { if (!d++) from = j; } else if (c === '}') { if (!--d) take(t.slice(from, j + 1)); } else if (c === ']' && !d) break; }
  const s = Object.values(REV).filter(x => got.has(x)).join(''); return base || !s ? s : '-' + s;
}
/** cards: Map 'w|set|número' → { pk: ¿es un Pokémon?, d: [números], r: sus reverse }. */
export async function saveDex(cards, say = []) {
  const S = await species(say), news = J('nuevas.json'), of = l => { const m = new Map(J(`index-${l}.json`).sets.map(s => [s.id, s])); for (const s of news.sets?.[l] || []) m.set(s.id, s); return [...m.values()]; }, EN = S.map(x => en(x[1])), JA = S.map(x => ja(x[2])), by = JA.map((n, i) => [n, i + 1]).sort((a, b) => b[0].length - a[0].length), fix = { nombre: 0, sin: 0 };
  /** TCGdex se equivoca en una de cada mil: si el nombre dice otra cosa, manda el nombre. Sin número, se saca del nombre japonés. */
  const pick = (k, name, l) => {
    const c = cards.get(k); if (!c?.pk) return []; let d = c.d.map(Math.floor).filter(x => x > 0 && x <= S.length); if (l === 'ja') { let n = ja(name); if (!d.length) { for (const [t, i] of by) if (n.includes(t)) { d.push(i); n = n.replace(t, ' '); } if (d.length) fix.sin++; } else { const t = n.replace(/(ex|EX|GX|V|VMAX|VSTAR)$/, ''), i = JA.indexOf(t) + 1; if (i && !d.includes(i)) { d = [i]; fix.nombre++; } } }
    else { const n = ` ${en(name)} `, hit = EN.map((t, i) => n.includes(` ${t} `) ? i + 1 : 0).filter(Boolean).filter((i, _, a) => !a.some(j => j !== i && ` ${EN[j - 1]} `.includes(` ${EN[i - 1]} `))); if (hit.length && !hit.some(i => d.includes(i))) { d = hit; fix.nombre++; } else if (!hit.length && d.length > 1) d = []; }   // «Buried Fossil»: varios dibujados y ninguno en el nombre
    if (d.length > 1 && d.includes(1)) { const own = l === 'ja' ? ja(name).includes(JA[0]) : ` ${en(name)} `.includes(` ${EN[0]} `); if (!own) d = d.filter(x => x !== 1); }   // un 1 que se cuela en varias de Rayquaza
    return [...new Set(d)];
  };
  const pack = (g, l, f) => { const seq = [], rest = []; for (const x of l) { const q = norm(x[0]), v = f(`${g}|${q}`, x); if (!v) continue; if (/^\d{1,3}$/.test(q) && +q > 0) seq[q - 1] = v; else rest.push(`${q}:${v}`); } return Array.from(seq, x => x || '').join(',') + (rest.length ? '|' + rest.join(',') : ''); };
  const c = {}, r = {}, seen = new Set(); let n = 0, all = 0; for (const l of ['en', 'es', 'ja']) for (const s of of(l)) { const e = l === 'ja' ? 'ja' : 'w', g = `${e}|${s.id}`; if (c[g]) continue; c[g] = pack(g, s.c, (k, x) => { const d = pick(k, x[1], l); all++; if (d.length) n++; d.forEach(i => seen.add(i)); return d.join('+'); });
    const R = s.c.map(x => cards.get(`${g}|${norm(x[0])}`)?.r), known = R.filter(x => x != null).length; const few = Object.values(REV).filter(x => R.filter(v => v?.includes(x)).length < 5), only = v => few.reduce((a, x) => a.replace(x, ''), v || ''); if (known >= s.c.length * .95 && R.filter(only).length > 9) r[g] = pack(g, s.c, k => only(cards.get(k)?.r)); }   // si a la colección le faltan datos, mejor no ofrecerlo que contar mal
  const F = new URL('dex.json', D), had = fs.existsSync(F) ? J('dex.json').k || 0 : 0; if (n < had * .97) throw Error(`solo ${n} cartas con su Pokémon y había ${had}`);
  fs.writeFileSync(F, JSON.stringify({ v: 1, k: n, n: S.map(x => x[0] === x[1] ? x[0] : [x[0], x[1]]), f: S.map(x => x[3]), c, r })); return { n, all, conReverse: Object.keys(r).length, especies: seen.size, de: S.length, ...fix, faltan: S.map((_, i) => i + 1).filter(i => !seen.has(i)) };
}
