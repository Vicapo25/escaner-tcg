import { compare, print, PW, PH } from './print.js'; import { check } from './fake.js'; import { japanese } from './pokeja.js';
const prints = new Map();
const load = url => prints.get(url) ?? (() => { const p = (async () => { try { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; const x = new OffscreenCanvas(PW, PH).getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(await createImageBitmap(await r.blob()), 0, 0, PW, PH); return print(x.getImageData(0, 0, PW, PH).data); } catch { setTimeout(() => prints.delete(url), 20000); return null; } })(); prints.set(url, p); if (prints.size > 24) prints.delete(prints.keys().next().value); return p; })();
onmessage = async ({ data: m }) => {
  if (m.tongue) { let l = []; try { const im = { d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }; l = [0, 1].map(k => japanese(im, m.quad, k)).filter(v => v != null); } catch (e) { console.warn(e); } postMessage({ id: m.id, key: m.key, tongue: l }); return; }   // ¿japonesa u occidental?, cuando no hay foto con la que comparar
  if (m.check) { const P = await load(m.check); let z = null; if (P) try { z = check({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.quad, P, m.skip); } catch (e) { console.warn(e); } postMessage({ check: m.check, z, lost: !P }); return; }
  const P = await Promise.all(m.urls.map(load)); if (!m.buf) return;                    // solo ir descargando
  let r = null; const at = P.map((p, i) => p && i).filter(i => i !== null && i !== undefined && i !== false);
  if (at.length > 1) try { r = compare({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.quad, at.map(i => P[i])); r?.pairs.forEach(p => { p[0] = at[p[0]]; p[1] = at[p[1]]; }); } catch (e) { console.warn(e); }
  postMessage({ id: m.id, key: m.key, r, lost: at.length < 2 });
};
