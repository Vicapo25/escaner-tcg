// Archivo propio de la tendencia de Cardmarket: nadie publica su historial, así que cada noche se apunta un punto por carta.
// node tools/historial.mjs   →  docs/data/hist/<idProduct >> 11>.json = { d0, p: { idProduct: [día - d0, céntimos, …] } }
// Solo cartas de 1 € o más (o que ya tengan puntos), y solo si el precio se ha movido un 3 % o ha pasado una semana: así ocupa poco. El móvil lee un trozo, no todo.
import fs from 'fs'; const DIR = new URL('../docs/data/hist/', import.meta.url), CM = 'https://downloads.s3.cardmarket.com/productCatalog', D0 = 20818, wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { for (let t = 0; ; t++) try { const r = await fetch(u, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (t > 3) throw Error(u + ' ' + e.message); await wait(600 * 2 ** t); } }
fs.mkdirSync(DIR, { recursive: true }); const files = new Map(), open = n => { if (!files.has(n)) { let j = { d0: D0, p: {} }; try { j = JSON.parse(fs.readFileSync(new URL(n + '.json', DIR))); } catch (e) { if (e.code !== 'ENOENT') throw e; } files.set(n, { j, ch: false }); } return files.get(n); }; let added = 0, all = 0;
for (const game of [6, 18]) {
  const [guide, prod] = await Promise.all([get(`${CM}/priceGuide/price_guide_${game}.json`), get(`${CM}/productList/products_singles_${game}.json`)]), day = Math.floor(Date.parse(guide.createdAt.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) / 864e5), singles = new Set(prod.products.map(p => p.idProduct)); if (!(day >= D0) || singles.size < 5000) throw Error(`Guía ${game} rara: ${guide.createdAt}, ${singles.size} cartas`);
  for (const g of guide.priceGuides) {
    if (!singles.has(g.idProduct)) continue; const v = Math.round((g.trend || g['trend-holo'] || 0) * 100), f = open(g.idProduct >> 11), l = f.j.p[g.idProduct]; if (!v || v < 100 && !l) continue; all++; const d = day - f.j.d0;
    if (l && l.at(-2) >= d) continue; if (l && Math.abs(v / l.at(-1) - 1) < .03 && d - l.at(-2) < 7) continue; (f.j.p[g.idProduct] ??= []).push(d, v); f.ch = true; added++;
  }
}
let size = 0, n = 0; for (const [k, f] of files) if (f.ch) { const t = JSON.stringify(f.j); size += t.length; n++; fs.writeFileSync(new URL(k + '.json', DIR), t); } console.log(`Historial: ${added} puntos nuevos de ${all} cartas, en ${n} archivos (${Math.round(size / 1024)} KB)`);
