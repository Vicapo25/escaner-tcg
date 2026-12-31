// La cámara de las dos pantallas que la usan (escanear y revisar): elegir la buena, linterna, zoom, enfocar y recuperarla al volver a la app.
import { el } from './fx.js'; import { btn, press } from './ui.js'; const LS = localStorage;
/** say(texto) cuenta qué pasa; msg es donde se explica un problema; borrow() presta una cámara ya abierta, que aquí no se apaga. */
export function camera(video, { say, msg, borrow }) {
  let stream, track, lent = false, light = false, zoom = 1, maxZ = 1, dead = false;
  const bT = btn('torch', 'Linterna', async () => { light = !light; bT.classList.toggle('on', light); await tune(); }), bZ = press(el('button.ib', { type: 'button', 'aria-label': 'Zoom' }, el('b', { textContent: '1×' })), async () => { zoom = zoom > 1 ? 1 : Math.min(2, maxZ); LS.vzoom = zoom; bZ.firstChild.textContent = zoom + '×'; await tune(); }); bT.hidden = bZ.hidden = true;
  const modes = () => track?.getCapabilities?.().focusMode || [], tune = () => track?.applyConstraints({ advanced: [...(modes().includes('continuous') ? [{ focusMode: 'continuous' }] : []), ...(maxZ > 1 ? [{ zoom }] : []), ...(bT.hidden ? [] : [{ torch: light }])] }).catch(() => {});
  const stop = () => { if (!lent) stream?.getTracks().forEach(t => t.stop()); else if (light) { light = false; tune(); } stream = track = null; }, ask1 = id => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 2560 }, height: { ideal: 1440 } } });
  const trouble = t => { say('Sin cámara'); msg.replaceChildren(el('p', { textContent: t }), press(el('button.go', { type: 'button', textContent: 'Reintentar' }), start)); };
  async function start() {
    msg.replaceChildren(); if (!navigator.mediaDevices?.getUserMedia) return trouble('Este navegador no da acceso a la cámara.'); stop();
    try {
      let s = borrow?.(); lent = !!s?.active; if (!lent) {
        try { s = await ask1(LS.cam); } catch (e) { if (!LS.cam || e.name === 'NotAllowedError') throw e; s = await ask1(); }
        const n = d => +(d.label.match(/camera2? (\d+)/i)?.[1] ?? 99), cams = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput' && !/front|frontal|user/i.test(d.label)).sort((a, b) => n(a) - n(b)), t = s.getVideoTracks()[0];
        if (!LS.cam && cams.length > 1 && n(cams[0]) < 99 && t.label !== cams[0].label) { s.getTracks().forEach(x => x.stop()); try { s = await ask1(cams[0].deviceId); } catch { s = await ask1(); } }   // en Android a veces toca el gran angular, que no enfoca de cerca
        if (dead || document.hidden) return s.getTracks().forEach(x => x.stop());
      }
      stream = s; video.srcObject = s; track = s.getVideoTracks()[0]; await video.play().catch(() => {}); const c = track?.getCapabilities?.() || {}; maxZ = c.zoom?.max || 1; zoom = maxZ >= 2 && LS.vzoom === '2' ? 2 : 1; bT.hidden = !c.torch; bZ.hidden = maxZ < 2; bZ.firstChild.textContent = zoom + '×'; light = false; bT.classList.remove('on'); tune();
    } catch (e) { trouble(e.name === 'NotAllowedError' ? 'Falta el permiso de la cámara. Actívalo en el candado de la barra de direcciones o en los ajustes del móvil.' : 'No se ha podido abrir la cámara.'); }
  }
  const vis = () => { if (document.hidden) stop(); else setTimeout(() => { if (!dead && !document.hidden && !stream) start(); }, borrow ? 700 : 0); }; document.addEventListener('visibilitychange', vis);
  return { bT, bZ, start, get stream() { return stream; }, end() { dead = true; stop(); document.removeEventListener('visibilitychange', vis); }, focus(x, y) { if (!modes().includes('single-shot')) return; track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x, y }] }, { focusMode: 'single-shot' }] }).catch(() => {}); setTimeout(tune, 2500); } };
}
/** Trozo del vídeo que se ve en pantalla: [x, y, ancho, alto]. */
export const view = v => { const k = Math.max(innerWidth / v.videoWidth, innerHeight / v.videoHeight), w = innerWidth / k, h = innerHeight / k; return [(v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h]; };
/** Ancho de una carta en píxeles de pantalla. */
export const wide = q => (Math.hypot((q[1][0] - q[0][0]) * innerWidth, (q[1][1] - q[0][1]) * innerHeight) + Math.hypot((q[2][0] - q[3][0]) * innerWidth, (q[2][1] - q[3][1]) * innerHeight)) / 2;
/** Recorte de la carta, con un margen, listo para los analizadores: { w, h, quad, buf } y dónde estaba. */
export function crop(full, fx, q, pad) { const w = wide(q) * full.width / innerWidth, P = q.map(p => [p[0] * full.width, p[1] * full.height]), X = P.map(p => p[0]), Y = P.map(p => p[1]), m = w * pad, x0 = Math.max(0, Math.min(...X) - m | 0), y0 = Math.max(0, Math.min(...Y) - m | 0), W = Math.min(full.width, Math.ceil(Math.max(...X) + m)) - x0, H = Math.min(full.height, Math.ceil(Math.max(...Y) + m)) - y0; return W < 100 || H < 100 ? null : { w: W, h: H, x0, y0, quad: P.map(p => [p[0] - x0, p[1] - y0]), buf: fx.getImageData(x0, y0, W, H).data.buffer }; }
