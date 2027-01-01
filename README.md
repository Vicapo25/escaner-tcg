# Escáner TCG

PWA estática para escanear cartas de Pokémon TCG (EN / ES / JP) y ver si compensa comprarlas. Sin backend, sin claves y sin IA de pago: reconoce la ilustración y el texto en el propio móvil, y precios de Cardmarket a través de TCGdex.

- `docs/` — la app, lista para GitHub Pages (rama `main`, carpeta `/docs`).
- `docs/js/eye.js` (worker) sigue las cartas a la vista: `see.js` encuentra sus bordes y `art.js` las reconoce por la ilustración contra `data/art.bin`.
- `docs/js/vision.js` localiza y limpia el número · `reader.js` OCR · `match.js` validación contra el índice · `data.js` índice y precios · `extras.js` hueco para UV, pregradeo y avisos.
- PSA 10: con una clave gratuita de PokeInvest (cada cual la suya, en Ajustes; se guarda solo en el móvil) muestra la mediana de ventas cerradas, en euros al cambio del BCE. Sin clave, la casilla explica cómo conseguirla.  Al desplegar la ficha salen también el PSA 9 y qué parte de las enviadas a PSA sacó un 10.
- Índice de ilustraciones: `tools/fetch-art.mjs` → `tools/fetch-art-extra.mjs` (añade las que TCGdex no tiene y las descarga) → `tools/fetch-art-tcgplayer.mjs` (promos, energías y kits ingleses) → `tools/build-art.mjs`.
- Idioma y edición: `docs/js/print.js` compara la carta con las imágenes de catálogo solo donde esas imágenes son distintas (textos, número, símbolo). El lector de texto queda para cuando falta alguna imagen o no hay red.
- Centrado: `docs/js/center.js` encaja la carta sobre su imagen de catálogo y mide dónde cae cada filo. `CUT` guarda las colecciones cuya imagen inglesa viene recortada.
- Desgaste por delante y por detrás (dorso occidental y japonés): `docs/js/wear.js`; prueba de punta a punta en `tests/wear.mjs`.
- Precio de la etiqueta: `docs/js/tag.js` busca el precio pegado a la carta y lo lee con dos redes pequeñas (`docs/data/etq.bin`), sin conexión. Se entrenan con `tools/etiquetas/`: escenas inventadas con tipografías de Google Fonts y cifras manuscritas de MNIST. Lo que tapa la pegatina no cuenta para el desgaste ni para las falsas. Prueba en `tests/tag.mjs`.
- Señales de carta falsa: `docs/js/fake.js` compara los PS y los colores con la imagen oficial. Es un aviso, no un certificado: que no salga nada no prueba que la carta sea auténtica. El relieve, el brillo y el canto se miran a mano. Prueba en `tests/fake.mjs`.
- `node tests/real.mjs <salida> <fotos…>` — qué reconoce el visor en fotos reales.
- Colecciones nuevas: `tools/refresh-cards.mjs` corre a diario en GitHub (`precios.yml`) y guarda en `docs/data/nuevas.json` los sets y las huellas que faltan en los ficheros grandes. Depende de que TCGdex haya dado de alta el set; si no tiene foto, prueba en otros idiomas y en el catálogo de TCGplayer. Las japonesas con el mismo dibujo que una inglesa se enlazan en vez de duplicarse.
- `tools/build-index.mjs` regenera el índice de cartas. No es obligatorio: la app añade sola los sets nuevos.
- `tools/build-prices.mjs` revisa los precios de TCGdex contra el catálogo público de Cardmarket y guarda en `docs/data/prices.json` los que faltan o están cruzados con otra carta. Qué carta es cada una se decide ahí; el precio lo renueva cada día `tools/refresh-prices.mjs` desde `.github/workflows/precios.yml`.
- `tools/build-art-map.mjs` enlaza cartas japonesas sin imagen con la misma ilustración en inglés.
- `tests/` — `e2e.mjs` (cámara simulada), `features.mjs` (funciones), `bench-live.mjs` (varias cartas en vivo), `bench-unseen.mjs` (que no invente cartas), `editions.mjs` (idioma y edición cuando el dibujo se repite), `center.mjs` (centrado con fotos reales), `fake.mjs` (falsas simuladas), `tag.mjs` (precio pegado a la carta), `varias.mjs` (varias cartas con etiqueta a la vez), `clip.mjs` (un trozo de grabación de pantalla hace de cámara).

## Kartoteca (`docs/vitrina/`)

Se llamaba Vitrina: la carpeta, la base de datos y las copias conservan ese nombre para no perder lo guardado.

Otra app, en `/vitrina/`: la colección propia de Pokémon y One Piece, con lo pagado, lo que vale, binders e importación desde otras apps. Los datos viven solo en el móvil (IndexedDB «vitrina»).

- `store.js` guarda · `cat.js` catálogo, buscador y precios · `past.js` historial · `dash.js` (Inicio y valor), `home.js` (Colección), `binder.js`, `browse.js`, `card.js`, `scan.js`, `io.js` pantallas · `fx.js` muelles, capas y hojas · `ui.js` piezas comunes. Usa del escáner `data.js`, `eye.js`, `art.js` y `print-worker.js`.
- One Piece: `tools/build-op.mjs` genera catálogo, precios y huellas; corre a diario en `precios.yml`. Lo que no cuadra entre catálogos se queda sin precio en euros.
- `docs/vitrina/js/main.js` y `docs/vitrina/app.css` son un rescate para quien tuviera el escáner v33 o anterior, no parte de la app. No borrar.
- Precio: la «Tendencia» de Cardmarket (`cat.js`, vía TCGdex; One Piece, de `docs/data/op-precios.json`). Si se aparta más de 1,5 veces de la cifra central entre tendencia y medias de 7 y 30 días, se usa esa central y la ficha lo dice. `past.js` (`renew`) pasó el historial de la medida antigua a esta.
- Historial (`market.js`): Cardmarket no publica el suyo, así que `tools/historial.mjs` apunta cada noche la tendencia en `docs/data/hist/` (empieza el 31-12-2026). El del mercado americano se lee en el móvil de [rarebox-price-history](https://github.com/novaoc/rarebox-price-history) (CC0, precios de TCGplayer); si no responde, la ficha sigue sin esa línea. El mismo archivo pinta tiendas, datos de la carta y avisos.
- Aperturas (`opens.js`): lo que sale de una ETB, caja o sobre cuenta junto contra lo que costó abrirlo. Una carta suelta de una apertura no tiene ganancia propia.
- One Piece japonesas: las promos `P-` y las de otras colecciones salen de Cardmarket (claves `op|c<idProduct>`), comprobadas contra los números de la lista oficial japonesa que recoge [punk-records](https://github.com/buhbbl/punk-records). Las fotos japonesas las enlaza `tools/build-op-ja.mjs` (`docs/data/op-fotos.json`): se enseñan desde Limitless, y las que allí no están (promos y sets recién salidos) desde PriceCharting (`tools/fotos-pc.json`, recogido a mano), porque la web oficial no deja mostrarlas fuera. Se emparejan por el dibujo, no por el nombre del archivo. En `op.json` cada promo japonesa lleva al final la lista de inglesas con su mismo dibujo: compartir número no basta (la Koala OP05-006 tiene cuatro). Si no hay la exacta, la ficha dice que la foto es de otra edición o versión; si se sabe que la suya es otra («!» en `op-fotos.json`), no enseña ninguna.
- Gradeadas (`grad.js`): ventas de PokeInvest con la clave gratuita de cada persona (`localStorage.pokeinvest`, la misma que usa el escáner). Se guardan una semana; solo se piden al abrir una carta y para las copias marcadas como gradeadas. One Piece va por `onepiece/card/<producto de TCGplayer>` y solo existe la edición inglesa: en una japonesa se enseña la inglesa con el mismo dibujo, avisando, y no cuenta para el valor. Si PokeInvest falla se prueba OnePrice, sin clave.
- Artistas: `tools/build-artistas.mjs` genera `docs/data/artistas.json` (Pokémon, de TCGdex y pokemon-tcg-data; One Piece, de Limitless, con lo leído en `tools/artistas-op.json`). Las reimpresiones heredan el artista por el dibujo; `mano` son las leídas en el borde de la carta. Nombre vacío = la carta no acredita a nadie. Erratas: `tools/artistas-alias.json`.
- One Piece en el escáner: `idioma.js` dice si la carta está en japonés con dos redes pequeñas, una para la franja del nombre y otra para el texto del efecto, en la misma mirada (`tools/idioma/entrenar.py` las entrena con parejas `tr/<set>+<número>_EN.png` y `_JP.png`; `exportar.py nombre.pt texto.pt` las pasa a JS). Las promos japonesas con foto propia tienen su huella; si dos tiradas comparten dibujo (P-072 de MONSTERS y de Asia) no se adivina: se pregunta. Prueba: `node tests/onepiece.mjs idiomas|tirada|dibujo|dorso`.
- Cartas sin foto en TCGplayer: contesta con un cartel apaisado que no debe entrar en las huellas. `build-op.mjs` las aparta en `op.json` (`lim`) y usa la foto de Limitless.
- DON!!: tienen huella como las demás. `js/don.js` sabe el idioma por su única línea («Your Turn +1000» / «自分のターン +1000») y separa la dorada por el marco. Sus precios en euros salen de Cardmarket solo si el set tiene una pareja clara (`dons` en `build-op.mjs`); si no, dólares o sin precio.
- One Piece en «Revisar estado»: solo el dorso azul (`docs/data/dorso-op.webp`, un calco a tintas planas). El frente va a ojo; líderes y DON!! no se revisan.
- El botón de arriba del escáner abre el de compra (`../?vitrina`), que enseña cómo volver. La bandeja sin guardar aguanta la salida (`localStorage['vitrina.bandeja']`, 12 h).
- «Revisar estado» (`check.js`): usa los analizadores del escáner (`wear`, `center`, `fake`) y la cámara de `cam.js`. Prueba: `node tests/revisar.mjs <frontal> <dorso.png> <l,t,r,b> <clave> <salida.png>`.
- Pruebas: `node tests/vitrina.mjs basico|inicio|binders|traer|dinero|mercado|artistas|escaner|muchas`, `tests/convivir.mjs` (las dos apps sin pisarse) y `tests/juegos.mjs` (que el reconocedor no mezcle juegos).
- Al cambiar algo suyo, sube `V` en `docs/vitrina/sw.js`; si es de lo compartido, sube las dos.

Al cambiar algo en `docs/`, sube `V` en `docs/sw.js` para que los móviles reciban la versión nueva.

Proyecto de fans sin relación con Nintendo, The Pokémon Company, Bandai, Toei, TCGplayer, Cardmarket ni PSA.
