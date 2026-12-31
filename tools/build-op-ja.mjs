// Foto japonesa de cada carta de One Piece → docs/data/op-fotos.json: { idCarta: 'OP06/OP06-036_p3' }; o la dirección entera, o «=id» de la inglesa con el mismo dibujo, o «~ruta» si la foto es de otra versión. «_n» es el nombre de la edición de algunas promos.
// Lo ya mirado queda en tools/op-fotos-vistas.json (código japonés: día) y se vuelve a mirar al mes si faltaba algo.
// node tools/build-op-ja.mjs [máximo de fotos a mirar]   (después de build-op.mjs; antes: npm ci --ignore-scripts --prefix tools)
// La web oficial japonesa no deja enseñar sus fotos desde otras páginas; las de Limitless (las mismas, a 600 × 838) sí. Aquí no se guarda ninguna: solo qué foto toca a qué carta.
// El número no basta: cada carta tiene varias versiones y cada web las numera a su manera. Se emparejan por el dibujo, con las mismas huellas que usa el escáner.
import fs from 'fs'; import sharp from 'sharp'; import { SW, SH, BYTES, DIM, integral, vec } from '../docs/js/art.js';
const D = new URL('../docs/data/', import.meta.url), R = f => { try { return JSON.parse(fs.readFileSync(new URL(f, D))); } catch { return null; } }, day = Math.floor(Date.now() / 864e5), MAX = +process.argv[2] || 400, wait = ms => new Promise(r => setTimeout(r, ms));
const LIM = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/', OFI = 'https://www.onepiece-cardgame.com/images/cardlist/card/', PUNK = 'https://raw.githubusercontent.com/buhbbl/punk-records/main/japanese/';
async function get(u, kind = 'arrayBuffer') { for (let t = 0; ; t++) try { const r = await fetch(u, { headers: { 'user-agent': 'card-index/1.0' }, signal: AbortSignal.timeout(30000) }); if (r.status === 403 || r.status === 404) return null; if (!r.ok) throw Error('HTTP ' + r.status); return await r[kind](); } catch (e) { if (t > 2) throw Error(u + ' ' + e.message); await wait(700 * 2 ** t); } }
const pool = async (l, n, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < l.length) await f(l[i++]); })); }, dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const see = async b => vec(integral(await sharp(Buffer.from(b)).ensureAlpha().resize(SW, SH, { fit: 'fill' }).raw().toBuffer())), path = id => id.split('-')[0] + '/' + id;
/* a mano: la P-072 de la caja MONSTERS y la de Asia son a tinta; en Limitless solo está la dorada de Best Selection */
const PC = 'https://storage.googleapis.com/images.pricecharting.com/', HAND = { c804768: PC + 'ea5qqbir3wav7hcs/', c870417: PC + 'zoownr6zdurumgu7/', c902504: '!', c928349: '!', c928350: '!', c928351: '!' };
/* huellas de las inglesas */
const meta = R('op-art.json'), bin = fs.readFileSync(new URL('op-art-0.bin', D)), prints = new Map(); let n = 0;
for (const [, , l] of meta.sets) for (const id of l) { const b = bin.subarray(n * BYTES, ++n * BYTES), v = new Float32Array(DIM); for (let k = 0; k < BYTES; k++) { v[k * 2] = (b[k] >> 4) - 8; v[k * 2 + 1] = (b[k] & 15) - 8; } const q = Math.sqrt(dot(v, v)) || 1; prints.set(id, v.map(a => a / q)); }
const en = new Map(), ja = new Map(); for (const s of R('op.json').sets) for (const c of s.c) { const m = /-JP$/.test(s.id) ? ja : en; if (c[1] !== 'DON!!') (m.get(c[1]) || m.set(c[1], []).get(c[1])).push(c); }
/* cartas que existen en japonés */
const packs = await get(PUNK + 'packs.json', 'json'), ids = new Map(); await pool(Object.keys(packs || {}), 6, async p => { const L = await get(`${PUNK}data/${p}.json`, 'json'); for (const c of L ? Array.isArray(L) ? L : Object.values(L) : []) { const k = c.id.split('_')[0]; (ids.get(k) || ids.set(k, new Set()).get(k)).add(c.id); } }); if (ids.size < 2500) throw Error('La lista japonesa solo trae ' + ids.size + ' números');
const out = { j: R('op-fotos.json') || {}, no: R('../../tools/op-fotos-vistas.json') || {} }; const why = { varias: 0, nose: 0, oficial: 0, inglesa: 0, ninguna: 0 }; let left = MAX, seen = 0, made = 0, gone = 0;
/** Solo números con alguna carta sin foto y fotos que no se hayan buscado este mes. */
const todo = [...ids].filter(([num, s]) => [...en.get(num) || [], ...ja.get(num) || []].some(c => (out.j[c[0]] || '~')[0] === '~') && [...s].some(id => !(day - out.no[id] < 10)));
await pool(todo, 6, async ([num, all]) => {
  const list = [...all].filter(id => !/_r/.test(id)).sort((a, b) => a.length - b.length || a.localeCompare(b)); if (left < list.length) return; left -= list.length; const got = [];
  for (const id of list) { const b = await get(LIM + path(id) + '_JP.webp'); seen++; if (!b) { gone++; out.no[id] = day; continue; } got.push([id, await see(b)]); }
  for (const id of all) out.no[id] ??= day;
  for (const c of en.get(num) || []) { const p = prints.get(String(c[0])); if (!p) continue; const best = got.map(([id, v]) => [dot(p, v), id]).sort((a, b) => b[0] - a[0])[0]; if (best?.[0] > .68) { out.j[c[0]] = path(best[1]); made++; } }
  /* las promos de Cardmarket traen el nombre de su foto oficial: se busca la que es igual, no la que se llama igual */
  for (const c of ja.get(num) || []) {
    const other = () => { if (got[0]) out.j[c[0]] = '~' + path(got[0][0]); }; if (c[8]) { why.varias++; other(); continue; } if (!c[6]) { why.nose++; other(); continue; } const b = await get(OFI + c[6] + '.png').catch(() => null); if (!b) { why.oficial++; other(); continue; } const v = await see(b), top = l => l.map(([id, w]) => [dot(v, w), id]).sort((x, y) => y[0] - x[0])[0] || [0], best = top(got), eng = top((en.get(num) || []).map(e => [String(e[0]), prints.get(String(e[0]))]).filter(e => e[1]));
    if (best[0] > .95) { out.j[c[0]] = path(best[1]); made++; } else if (eng[0] > .84) { out.j[c[0]] = '=' + eng[1]; made++; why.inglesa++; } else { why.ninguna++; other(); }
  }
});
/* PriceCharting tiene las que Limitless no: promos y los sets recién salidos (tools/fotos-pc.json, { número: [[foto, edición]] }, recogido a mano). Mismo criterio: manda el dibujo, no el nombre. */
const PCJ = R('../../tools/fotos-pc.json') || {}, name = out.j._n ||= {}, weak = f => !f || /^[~=!]/.test(f), ES = { Event: 'Evento', 'Full Art': 'Arte completo', 'Alternate Art': 'Arte alternativo', Tournament: 'Torneo', Winner: 'Ganador', Judge: 'Juez', 'Magazine Promo': 'Promo de revista', Comic: 'Promo del cómic', 'Promotion Pack': 'Pack promocional', 'Live Action': 'Imagen real' }; let pcs = 0;
await pool(Object.entries(PCJ).filter(([num, l]) => l.some(([k]) => !(day - out.no['pc:' + k] < 30)) && ([...en.get(num) || []].some(c => weak(out.j[c[0]])) || (ja.get(num) || []).some(c => weak(out.j[c[0]])))), 6, async ([num, l]) => {
  const got = []; for (const [k, label] of l) { const b = await get(PC + k + '/240.jpg'); out.no['pc:' + k] = day; if (b) got.push([k, await see(b), label]); } if (!got.length) return; const top = v => got.map(([k, w, label]) => [dot(v, w), k, label]).sort((a, b) => b[0] - a[0]);
  for (const c of en.get(num) || []) { const p = prints.get(String(c[0])); if (!p || !weak(out.j[c[0]])) continue; const best = top(p)[0]; if (best[0] > .68) { out.j[c[0]] = PC + best[1] + '/'; pcs++; } }
  const J = ja.get(num) || []; for (const c of J) { if (!weak(out.j[c[0]])) continue; const b = c[6] && await get(OFI + c[6] + '.png').catch(() => null), t = b ? top(await see(b)) : null, alone = J.length === 1 && got.length === 1;
    if (t ? !c[8] && t[0][0] > .84 : alone) { const [, k, label] = t?.[0] || [0, got[0][0], got[0][2]]; out.j[c[0]] = PC + k + '/'; pcs++; if (label && !(t?.[1]?.[0] > .84)) name[c[0]] = ES[label] || label; }
    else if (!out.j[c[0]] || out.j[c[0]][0] === '=' && t?.[0][0] > .84) out.j[c[0]] = '~' + PC + (t?.[0][1] || got[0][0]) + '/'; }
});
Object.assign(out.j, HAND); const live = new Set([...en.values(), ...ja.values()].flat().map(c => String(c[0]))); for (const k in out.j) if (k !== '_n' && !live.has(k)) delete out.j[k]; for (const k in name) if (!live.has(k) || !/^(Versión|$)/.test([...ja.values()].flat().find(c => String(c[0]) === k)[3])) delete name[k];
const W = (f, o) => fs.writeFileSync(new URL(f, D), JSON.stringify(Object.fromEntries(Object.entries(o).sort()))); W('op-fotos.json', out.j); W('../../tools/op-fotos-vistas.json', out.no);
console.log(`Fotos japonesas: ${Object.values(out.j).filter(f => !weak(f)).length - 1} cartas con la suya (${pcs} nuevas de PriceCharting), ${Object.values(out.j).filter(weak).length} con otra parecida (${made} nuevas) · ${seen} miradas, ${gone} no están · quedan ${Math.max(0, todo.length - seen)} números por mirar · promos:`, JSON.stringify(why));
