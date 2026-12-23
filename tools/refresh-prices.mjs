// Renueva los precios de docs/data/prices.json con la guía diaria de Cardmarket. No cambia qué producto es cada carta: eso lo decide build-prices.mjs.
import fs from 'fs';
const file = new URL('../docs/data/prices.json', import.meta.url), old = JSON.parse(fs.readFileSync(file));
const r = await fetch('https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json', { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw Error('Cardmarket responde ' + r.status);
const guide = await r.json(), at = String(guide.createdAt).slice(0, 10), G = new Map(guide.priceGuides.map(x => [x.idProduct, x])), n = v => typeof v === 'number' && v > 0 ? v : 0;
if (!/^\d{4}-\d\d-\d\d$/.test(at)) throw Error('fecha ilegible en la guía: ' + guide.createdAt);
if (at < old.at) { console.log(`la guía (${at}) es anterior a lo guardado (${old.at}): no se toca nada`); process.exit(); }
const p = {}; let changed = 0; for (const [k, v] of Object.entries(old.p)) { const g = G.get(v[0]) || {}; p[k] = [v[0], n(g.low), n(g.trend), n(g.avg1), n(g.avg7), n(g.avg30)]; if (String(p[k]) !== String(v)) changed++; }
const has = o => Object.values(o).filter(v => v[1] || v[2]).length, a = has(old.p), b = has(p); if (b < a * .9) throw Error(`la guía parece incompleta: ${b} precios donde había ${a}. No se guarda.`);
fs.writeFileSync(file, JSON.stringify({ ...old, at, p })); console.log(`guía del ${at}: ${b} precios, ${changed} distintos`);
