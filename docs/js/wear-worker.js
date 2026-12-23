import { inspect, reference } from './wear.js';
/** Imagen de catálogo (o del dorso) para saber cuánta luz hay cuando solo se ve un trozo. */
const refs = new Map();
const load = (url, back) => refs.get(url) ?? (() => { const p = (async () => { try { const r = await fetch(url); if (!r.ok) throw 0; const c = new OffscreenCanvas(96, 134), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(await createImageBitmap(await r.blob()), 0, 0, 96, 134); return reference(x.getImageData(0, 0, 96, 134).data, back); } catch { setTimeout(() => refs.delete(url), 20000); return null; } })(); refs.set(url, p); if (refs.size > 30) refs.delete(refs.keys().next().value); return p; })();
onmessage = async ({ data: m }) => { let r = null; try { r = inspect({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.quad, { front: m.front, part: m.part, ref: m.ref && await load(m.ref, !m.front) }); } catch (e) { console.warn(e); } postMessage({ id: m.id, r }); };
