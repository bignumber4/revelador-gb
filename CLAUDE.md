# Revelador GB: cómo trabajar en este repositorio

Web-app de un solo archivo que recupera las fotos de la Game Boy Camera a partir de una foto de la pantalla hecha con el móvil. El usuario habla español: explicaciones, commits y documentos en español; los comentarios del código, en inglés.

## Las dos páginas

- `index.html` → https://bignumber4.github.io/revelador-gb/ es la versión pública, la que usa la comunidad. Solo llega aquí lo que el usuario ha aprobado.
- `beta/index.html` → https://bignumber4.github.io/revelador-gb/beta/ es la versión de pruebas, con una franja «BETA» arriba. GitHub Pages tarda unos minutos en publicar cada cambio.
- Las dos se generan desde `src/` con `node build.js` (Node, sin dependencias). No las edites a mano: `build.js` lo detecta por la línea final con el sha256 y se niega a sobrescribirlas.

## El código

- `src/page.html`: el HTML, con las líneas `<!-- @include … -->` en el orden en que se juntan los archivos. Además: `src/styles.css`, `src/i18n.js` (textos en español e inglés), `src/ui.js` (interfaz) y `src/worker.js`.
- `src/core/`: el núcleo, por etapas: imagen (01), geometría (02), FFT (03), candidatas de rejilla (04), ajuste de la rejilla (05), tonos con k-means (06), umbrales `TUNE` (07), tonos con GMM y luz desigual (08), pruebas de rejilla (09), detección de la rejilla (10), utilidades de pantalla (11), marco del álbum (12), colocación de la ventana (13), lectura y fondos repetidos (14), la pantalla entera de una vez (15), notas que eligen la ventana de 160 × 144 (16), tonos y luz leídos a la vez (17), corrector de tonos con una red neuronal pequeña (18) y sus pesos (19), el margen sin píxeles de la Game Boy original (20), y API (21). Son trozos de un mismo script y comparten ámbito: están separados para leerlos, no son módulos independientes.
- Primero se busca la pantalla entera en toda la foto (15 y 16). Si lo que encuentra casa bien con la foto (`TUNE.whole.sure`), la búsqueda por trozos (04, 05 y 10) no se usa; si no, se prueban las dos y se queda la que mejor casa. Con los tonos pasa igual: la lectura nueva (17) solo sustituye a la de antes (06 y 08) si su nota es claramente mejor (`TUNE.steps.better`).
- Al final, el corrector (18) mira la foto y los tonos leídos y dice cómo de probable es cada tono en cada celda; el modelo de luz (17) vuelve a leer con esa pista. La lectura corregida se queda solo si entre los dos le ponen mejor nota y no casa mucho peor con la foto (`TUNE.net`). Después se repasan las manchas sospechosas (`mendAreas`, en 18): zonas enteras de un tono en cuyo borde la foto cambia menos de lo que debería entre ese tono y el de al lado (una sombra suave que pasó por dibujo). Cada una se prueba con el otro tono y se cambia si sube la nota (`TUNE.net.areas`); el resto de la imagen solo se vuelve a leer si así mejora claramente (`again`). En las pantallas que se leen por el margen (20) no se hace: allí acierta y falla a partes iguales.
- Game Boy original (20): alrededor de los píxeles queda un margen sin ellos, más amarillo que cualquier píxel, hasta los blancos. Si en la foto se ve ese margen (`TUNE.rim`), la pantalla se coloca por él, y la rejilla solo la afina. Puede faltar uno de los cuatro lados, tapado por un brillo, por la sombra o por el propio marco de la consola: entonces manda el de enfrente (a 160 columnas o a 144 filas), y la rejilla tiene que confirmarlo. El margen también dice qué luz llega a cada zona y cuánto rojo pone el móvil (en todas las consolas el margen es del mismo color).
- Los tonos de esa pantalla no se leen como los demás (`readByRim`, en 20): se parte de la lectura de siempre (06 y 08), de esa misma sin los brillos que haya tomado por tonos y de cuatro hechas solo con el color, que los brillos no cambian; el modelo de luz (17) y el corrector (18) trabajan cada una, y se queda la que acaba con mejor nota. A las mejores se les pone una segunda nota, que cuenta una cuarta parte (`TUNE.rim.second`): la del mismo modelo de luz, pero sabiendo que las fotos guardan el color más borroso que la luz (`blurry`, en 17); en estas pantallas los tonos se distinguen sobre todo por el color. Una lectura pierde nota si un tono es tan amarillo como otro más claro (eso es un brillo, que no tiene color, y no tinta; entre gris oscuro y negro no cuenta, porque ya no les queda amarillo) o si su blanco está solo en el borde o casi en ningún sitio; y un poco, para desempatar entre lecturas parecidas, si le falta alguno de los cuatro tonos. Lo amarillo que es un tono se mide en cantidad de luz, no en los números de la foto: solo ahí un brillo suma lo mismo al rojo que al azul. Los tonos no se ordenan por claridad, porque lo más claro suele ser un brillo. Con las flechas se conserva la lectura que había y solo se leen las celdas que entran.
- Si la búsqueda de la pantalla entera no encuentra la rejilla, se prueba con la zona iluminada de la foto menos un margen de 0 a 4 celdas por lado (`placeLit`, en 15): la luz de una Game Boy Light, por ejemplo, sobresale unas tres.
- Los pesos de `TUNE.window` no se retocan a mano: se ajustan con las fotos del banco cuya ventana se conoce (`tools/ventana.js` y `tools/ventana.py`, en el repositorio del banco).
- `19-tone-net-weights.js` tampoco se edita: lo escribe el entrenamiento, que está en `tonos/`, en el repositorio del banco. Los números que recibe la red se calculan igual allí (`tonos/pistas.py`) y en `18-tone-net.js`: si cambian en un sitio, hay que cambiarlos en el otro y volver a entrenar.
- `node build.js --core gbx-core.js` escribe el núcleo solo. En Node, `require('./gbx-core.js')` da la API (`process`, `nudge`, `processWithCorners`…).

## Cómo se hace un cambio

1. Una sola conversación toca el código a la vez. Si el usuario tiene otra trabajando en el repositorio, espera a que acabe.
2. Cambia `src/` y ejecuta `node build.js`: se regenera la beta.
3. Pasa el banco de pruebas sobre `beta/index.html`. Está en el repositorio privado `bignumber4/revelador-gb-banco`, y su README explica cómo usarlo; si todavía no existe, díselo al usuario. Enséñale qué casos cambian. Ninguno que estaba bien puede empeorar sin que él lo acepte.
4. Sube el cambio. Como `index.html` no cambia, la web pública sigue igual y el usuario puede probar la beta en el móvil.
5. Solo cuando el usuario lo apruebe: `node build.js --stable`, y commit «Publica: …».
6. Antes de terminar: `node build.js --check`. Actualiza `claude/plan-v2-extractor.md` en el proyecto de claude.ai (cómo funciona, resultados, límites y siguientes pasos) y, si cambia lo que puede fallar, la sección de límites conocidos del README, en los dos idiomas.

## Criterios para el núcleo

- Un arreglo pensado para un tipo de pantalla debe activarse solo cuando se mide la causa que corrige, no con un umbral general que también afecte a las demás.
- Los umbrales van en `TUNE` (07-tuning.js).
- Cuando se ve el marco del álbum, sus formas grandes son conocidas por el esquema de rectángulos de `12-album-frame.js`: sirven como referencia objetiva para elegir entre alternativas.
- No metas en el código el dibujo del marco ni otros gráficos de Nintendo copiados píxel a píxel: del marco solo se guarda ese esquema (bandas y agujeros, sin la «A» ni los detalles de la tira).
