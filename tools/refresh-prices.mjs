// Renueva los precios de docs/data/prices.json con la guía diaria de Cardmarket. No cambia qué producto es cada carta: eso lo decide build-prices.mjs.
import fs from 'fs';
const file = new URL('../docs/data/prices.json', import.meta.url), old = JSON.parse(fs.readFileSync(file));
const r = await fetch('https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json', { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw Error('Cardmarket responde ' + r.status);
const guide = await r.json(), at = String(guide.createdAt).slice(0, 10), G = new Map(guide.priceGuides.map(x => [x.idProduct, x])), n = v => typeof v === 'number' && v > 0 ? v : 0;
if (!/^\d{4}-\d\d-\d\d$/.test(at)) throw Error('fecha ilegible en la guía: ' + guide.createdAt);
if (at < old.at) { console.log(`la guía (${at}) es anterior a lo guardado (${old.at}): no se toca nada`); process.exit(); }
const p = {}; let changed = 0; for (const [k, v] of Object.entries(old.p)) { const g = G.get(v[0]) || {}; p[k] = [v[0], n(g.low), n(g.trend), n(g.avg1), n(g.avg7), n(g.avg30)]; if (String(p[k]) !== String(v)) changed++; }
const has = o => Object.values(o).filter(v => v[1] || v[2]).length, a = has(old.p), b = has(p); if (b < a * .9) throw Error(`la guía parece incompleta: ${b} precios donde había ${a}. No se guarda.`);
// cambio oficial del BCE, para enseñar en euros las ventas en dólares; si falla, vale el último guardado
const usd = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { signal: AbortSignal.timeout(20000) }).then(r => r.text()).then(t => +(1 / +t.match(/currency=['"]USD['"]\s+rate=['"]([\d.]+)/)[1]).toFixed(5)).catch(e => (console.log('sin cambio del BCE:', e.message), old.usd));
fs.writeFileSync(file, JSON.stringify({ ...old, at, ...(usd > .4 && usd < 2 && { usd }), p })); console.log(`guía del ${at}: ${b} precios, ${changed} distintos`);
