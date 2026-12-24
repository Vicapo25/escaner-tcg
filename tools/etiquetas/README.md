Redes que leen el precio pegado a una carta (`docs/data/etq.bin`). Solo hace falta para volver a entrenarlas.

1. En esta carpeta: `fonts/` con tipografías de Google Fonts (`h_*.ttf` manuscritas, `p_*.ttf` de imprenta), `cards/` con imágenes de cartas y `data/mnist.npz`.
2. `python3 generar.py r <parte> <cuántas>` (recortes de cifras) y `python3 generar.py d <parte> <cuántas>` (escenas). Las partes 90 y siguientes son el examen, con cartas y cifras aparte.
3. `python3 entrenar.py rec <vueltas> <hilos> <segundos> [pesos.pt]` y lo mismo con `det`.
4. `python3 exportar.py`, y después `node tests/tag.mjs`.
