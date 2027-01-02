import { compare, print, PW, PH } from './print.js'; import { check } from './fake.js'; import { japanese } from './pokeja.js'; import { spanish } from './pokees.js';
const prints = new Map(), have = new Map();
const load = url => prints.get(url) ?? (() => { const p = (async () => { try { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; const x = new OffscreenCanvas(PW, PH).getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(await createImageBitmap(await r.blob()), 0, 0, PW, PH); const p = print(x.getImageData(0, 0, PW, PH).data); have.set(url, p); if (have.size > 24) have.delete(have.keys().next().value); return p; } catch { setTimeout(() => prints.delete(url), 20000); return null; } })(); prints.set(url, p); if (prints.size > 24) prints.delete(prints.keys().next().value); return p; })();
onmessage = async ({ data: m }) => {
  if (m.look) {   // una mirada de Kartoteca: las dos redes y, si se piden, las fotos de cada edición. Se las espera poco: sin ellas también se puede saber
    const o = { look: true, id: m.id }, im = { d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }; try { o.tongue = [0, 1].map(k => japanese(im, m.quad, k)).filter(v => v != null); o.es = spanish(im, m.quad); } catch (e) { console.warn(e); } o.done = !m.urls; postMessage(o); if (o.done) return;   // el idioma, en cuanto se sabe; las fotos, si se han pedido, en otro mensaje
    const f = { look: true, id: m.id, photos: true };
    try { const all = Promise.all(m.urls.map(load)); await Promise.race([all, new Promise(ok => setTimeout(ok, 300))]); const at = m.urls.map((u, i) => have.has(u) ? i : -1).filter(i => i >= 0); if (at.length > 1) { f.r = compare(im, m.quad, at.map(i => have.get(m.urls[i]))); f.r?.pairs.forEach(p => { p[0] = at[p[0]]; p[1] = at[p[1]]; }); } } catch (e) { console.warn(e); }
    postMessage(f); return;
  }
  if (m.tongue) { let l = []; try { const im = { d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }; l = [0, 1].map(k => japanese(im, m.quad, k)).filter(v => v != null); } catch (e) { console.warn(e); } postMessage({ id: m.id, key: m.key, tongue: l }); return; }   // ¿japonesa u occidental?, cuando no hay foto con la que comparar
  if (m.check) { const P = await load(m.check); let z = null; if (P) try { z = check({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.quad, P, m.skip); } catch (e) { console.warn(e); } postMessage({ check: m.check, z, lost: !P }); return; }
  const P = await Promise.all(m.urls.map(load)); if (!m.buf) return;                    // solo ir descargando
  let r = null; const at = P.map((p, i) => p && i).filter(i => i !== null && i !== undefined && i !== false);
  if (at.length > 1) try { r = compare({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.quad, at.map(i => P[i])); r?.pairs.forEach(p => { p[0] = at[p[0]]; p[1] = at[p[1]]; }); } catch (e) { console.warn(e); }
  postMessage({ id: m.id, key: m.key, r, lost: at.length < 2 });
};
