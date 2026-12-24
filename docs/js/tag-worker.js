import { unpack, price, TW, TH, UP, FILL } from './tag.js';
const net = fetch(new URL('../data/etq.bin', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(unpack), W = TW * UP, H = TH * UP, x = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
net.catch(() => {});
/** Una o varias cartas del mismo fotograma: { id, bmp, at } → { id, r }. */
onmessage = async ({ data: m }) => {
  const t0 = performance.now(), l = [];
  try { const N = await net; for (const { id, bmp, at: { cx, cy, w, a } } of m.l) { const k = FILL * W / w; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#777'; x.fillRect(0, 0, W, H); x.translate(W / 2, H / 2); x.rotate(-a); x.scale(k, k); x.translate(-cx, -cy); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0); bmp.close(); l.push({ id, r: price(N, x.getImageData(0, 0, W, H).data, m.lim) }); } } catch (e) { postMessage({ key: m.key, error: String(e) }); return; }
  postMessage({ key: m.key, l, ms: performance.now() - t0 });
};
