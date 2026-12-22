# Escáner TCG

PWA estática para escanear cartas de Pokémon TCG (EN / ES / JP) y ver si compensa comprarlas. Sin backend, sin claves y sin IA de pago: OCR en el móvil (Tesseract.js) y precios de Cardmarket a través de TCGdex.

- `docs/` — la app, lista para GitHub Pages (rama `main`, carpeta `/docs`).
- `docs/js/vision.js` localiza y limpia el número · `reader.js` OCR y votación · `match.js` validación contra el índice · `data.js` índice y precios · `extras.js` hueco para UV, pregradeo y avisos.
- `tools/build-index.mjs` regenera el índice de cartas. No es obligatorio: la app añade sola los sets nuevos.
- `tools/build-art-map.mjs` enlaza cartas japonesas sin imagen con la misma ilustración en inglés.
- `tests/` — `e2e.mjs` (cámara simulada), `features.mjs` (funciones), `bench-id.mjs` (fiabilidad).

Al cambiar algo en `docs/`, sube `V` en `docs/sw.js` para que los móviles reciban la versión nueva.

Proyecto de fans sin relación con Nintendo, The Pokémon Company, Cardmarket ni PSA.
