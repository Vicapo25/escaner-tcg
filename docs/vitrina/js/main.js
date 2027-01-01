// Rescate. Quien ya tuviera el escáner con la versión 33 o anterior recibe aquí, por error, la portada del escáner: su copia sin conexión respondía a
// cualquier dirección de esta web. Esa portada carga este archivo (vitrina/js/main.js): pone al día esa copia y vuelve a abrir la app.
document.title = 'Kartoteca'; const home = new URL('../../', import.meta.url).href, here = new URL('../', import.meta.url).href, tries = +sessionStorage.rescate || 0, wait = ms => new Promise(r => setTimeout(r, ms));
document.body.innerHTML = '<p style="position:fixed;inset:0;display:grid;place-content:center;margin:0;background:#000;color:#fff;font:600 17px system-ui">Abriendo Kartoteca…</p>';
(async () => {
  sessionStorage.rescate = tries + 1; const r = (await navigator.serviceWorker?.getRegistrations() || []).find(r => r.scope === home);
  if (tries > 4) { document.querySelector('p').textContent = 'No se ha podido abrir. Cierra el navegador y vuelve a entrar.'; return; }
  if (r && tries < 2) { await r.update().catch(() => {}); const w = r.installing || r.waiting; if (w) await Promise.race([new Promise(ok => w.addEventListener('statechange', () => w.state === 'activated' && ok())), wait(20000)]); }
  else if (r) await r.unregister(); await wait(150); location.replace(here + '?v=' + Date.now());
})();
