# Revelador GB

**Get your Game Boy Camera pictures out with nothing but the Game Boy and your phone.**
No cables, no cartridge reader, no Game Boy Printer emulator, no microcontroller. Take a photo of the screen and it rebuilds the 4-tone picture, pixel by pixel. With a good photo it comes out very close to the original, though not always exact.

**Saca las fotos de tu Game Boy Camera solo con la Game Boy y el móvil.**
Sin cables, sin lector de cartuchos, sin emulador de Game Boy Printer, sin microcontroladores. Haces una foto a la pantalla y reconstruye la imagen de 4 tonos, píxel a píxel. Con una buena foto sale muy parecida a la original, aunque no siempre exacta.

### ▶ Try it / Pruébalo: **https://bignumber4.github.io/revelador-gb/**

A hobby project, still being tested: see [what to expect](#what-to-expect). · Un proyecto personal, todavía en pruebas: mira [qué esperar](#qué-esperar).

![A phone photo of a Game Boy Advance SP screen showing a Game Boy Camera picture, and the 160 × 144 picture the app rebuilt from it](docs/before-after.png)

[English](#english) · [Español](#español)

## English

### Why

Getting pictures off a Game Boy Camera usually means extra hardware: a cartridge reader to dump the save, or a microcontroller pretending to be a Game Boy Printer, plus a cable for the link port. Revelador GB only needs what you already have in your pocket. The trade-off: it reads the picture from a photo, so the result is only as good as the photo.

| | What you need | What you get |
|---|---|---|
| Cartridge dump | Cartridge reader/flasher + computer | An exact copy of the pictures |
| Printer emulation | Microcontroller + link cable + computer | An exact copy of each printed picture |
| **Revelador GB** | **The Game Boy you already have + a phone** | **A reconstruction from a photo: very close, not always exact** |

### How it works

![How it works: a phone photo, the grid of pixels of the whole screen found on it, the average colour of each pixel, the light worked out, the 4 tones told apart, and the rebuilt 160 × 144 picture](docs/how-it-works.png)

1. **Phone photo.** An ordinary photo of the screen, with no extra hardware.
2. **Find the whole screen.** It looks for the grid of 160 × 144 pixels all over the photo, at any size, and makes it follow the perspective and the curvature of the lens. There are no corners to mark.
3. **Measure each pixel.** The average colour inside every cell of that grid.
4. **Work out the light.** How it falls across the screen, the stripes that the screen itself draws, and what spills over from the neighbouring pixels.
5. **Tell the 4 tones apart.** At the same time as the light: the step between two pixels side by side says how many tones apart they are, even where the light changes. Then a small neural network points out where a reflection may have passed for picture, and the screen is read again with that hint. The new reading stays only if it fits the photo.
6. **Result.** The 128 × 112 picture or the full 160 × 144 screen, in the palette you choose.

### What to expect

So far Revelador GB has been tested by its author, on a handful of consoles and with two phones (mostly an iPhone, and an Oppo), plus some photos found on the internet and in the test sets of two other projects. Most of these photos were also used to tune it, so with new ones expect it to do somewhat worse. This is how it does so far:

| Console and screen | What to expect | Real photos tested |
|---|---|---|
| GBA SP with an IPS screen, with its pixel grid on, off or showing only the vertical lines | ✅ The most reliable case: 98.5–100 % of the pixels right in the photos that can be compared with the original | 12, from one console |
| Original GBA with an IPS screen | ✅ Works: more than 99 % of the pixels right | 3 |
| GBA SP with its original front light (AGS-001) | ✅ Works: all of them come out in place, with 94–99 % of the pixels right in ours and 97–100 % in those taken by another person (another phone, the picture shown with Frame 02) | 5 + 10 by another person |
| Game Boy Pocket with an IPS screen | ✅ Works: all of them come out in place, with 94–99 % of the pixels right in ours | 4 + 1 from the internet |
| Game Boy Color with an IPS screen | ✅ Works: 97 % of the pixels right | 1, from the internet |
| Original Game Boy Color, no backlight | ⚠️ Works with plenty of even light (95–99.5 % of the pixels right). With reflections, shadows or little light, whole areas can come out a tone off | 17 + 4 from the internet |
| Original Game Boy (DMG) | ⚠️ New, and only tested with games so far: in 7 of the 8 photos from the internet, and in 22 of the 24 of a test program, the screen comes out in place and the picture can be recognised. With uneven light, whole areas can come out a tone off | 8 from the internet (one with a backlight mod) + 24 by another person |
| Analogue Pocket | ❓ Hardly tested: all 5 photos come out in place, some with areas a tone off | 5, from the internet |
| ModRetro Chromatic | ❓ Hardly tested: one photo comes out in place, and the other two columns off (the D-pad puts it right) | 2, from the internet |
| Game Boy Pocket with its original screen, which has no light | ❓ Hardly tested: 2 of the 3 photos come out in place | 3, from the internet |
| Game Boy Pocket modded with a light behind its original screen (Nintendo never made a backlit Pocket) | ❓ Hardly tested: both photos come out in place, one of them with many tones wrong | 2, from the internet |
| Game Boy Light | ❓ Hardly tested: the only photo comes out in place, with 84 % of the pixels right | 1 by another person |

**Camera pictures in the album frame are the best case.** There are 17 real photos that can be compared with a reference we can trust (close-up photos of the screen taken with a camera, in which every pixel can be seen, or the original file). On IPS screens (8 photos), 98.5–100 % of the pixels came out right, and on the GBA SP with front light (2), 94–98 %. On the original Game Boy Color without backlight (7) it depends on the photo: 97–99.5 % in four, 79 and 94 % in two where the screen is small, and one with a strong reflection doesn't come out. When it goes well the picture looks the same, but some pixels can be one tone off. If every pixel must be exact, a cartridge dump is still the safest way. Screenshots of games and menus are newer and less tested.

### What it does

- Finds the screen by itself, wherever it is in the photo and whatever its size. If it can't, you can mark its four corners by hand.
- Looks at where the colour changes from one pixel to the next, so it doesn't need to see the lines between them: an IPS screen can have its pixel grid on or off.
- On an original Game Boy, places the picture by the yellow border without pixels that surrounds it, and goes by the colour of the ink to tell a tone from a reflection.
- Takes out uneven light and the stripes of the screen before deciding each tone. In an album picture, the main shapes of the frame are known, and they help too.
- Gives you the 128 × 112 picture or the full 160 × 144 screen, in the palette you choose.
- Also takes a full 160 × 144 screenshot of any screen: games, menus, title screens. On repeating backgrounds (bricks, tiles), pixels lightened by a reflection are fixed from the other copies of the same 8 × 8 tile.
- Also reads camera pictures shown with a frame other than the album's film strip: it places them by their dither pattern and by the edges of the screen.
- Tells you when a reading is approximate or uncertain and how to take a better photo, and can mark the pixels it isn't sure about.
- Everything runs in the browser: the photo never leaves your phone.
- A single file, `index.html`, with no dependencies. The interface is in English and Spanish: it follows your phone's language and has an ES/EN switch.

### How to use it

1. Open the picture in the camera's album, with its frame showing. For a screenshot of a game or a menu, just leave it on the screen.
2. Photograph the screen head-on, so that it fills most of the picture without being cut off.
3. Open https://bignumber4.github.io/revelador-gb/ and load the photo. Use the original photo, not a screenshot or a copy forwarded through a chat app.

**On iPhone,** open it from the link: iOS doesn't run the JavaScript of HTML files saved on the phone. On Android, opening the file in Chrome also works.

Tips for a better result, if the first try doesn't come out clean:

- If your phone has a 2x zoom, use it from a little further back rather than getting very close: the pixels come out sharper (most phones can't focus very close) and the phone doesn't shade the screen or show up in its reflection.
- Tap the Game Boy screen in the camera view to focus on it, and hold the phone steady. On iPhone, a long press locks focus and exposure.
- Avoid reflections. Backlit screens (GBA SP AGS-101, Game Boy Color/Pocket with an IPS mod, etc.) work best. An original Game Boy Color without backlight works too, even with uneven light, but give it plenty of light.
- On an original Game Boy, leave the yellow border around the picture in the photo: the app needs to see it on at least three sides.
- With a backlit screen, don't let the light tones burn out to white: two tones that look equally white can't be told apart.
- If a screenshot comes out one pixel off, move it with the D-pad.

### Known limits

Game Boy Camera pictures in the album frame are the most reliable case: in the tests they come out very close to the original, though some pixels can be one tone off. Screenshots of games and menus, the original Game Boy Color and the original Game Boy can still fail:

- **Original Game Boy (DMG):** it works since version 0.4.0, but no real photo of a Game Boy Camera picture on this console has been tested yet, only games. If the yellow border around the picture can't be seen on at least three sides, the app usually can't place the screen. With very uneven light nearly half of the tones can come out wrong, and in screens with only two or three tones (text, menus) black can come out as dark grey.
- **Reflections, shadows or little light,** above all on an original Game Boy Color: light that changes little by little is worked out and taken out, but where a reflection or a shadow is strong or has a clear edge (a hand, a lamp, the phone itself), whole areas can come out one tone off. The top row, shaded by the lens, and very dark areas can come out one tone off too.
- **Overexposed backlit screens:** if the light tones burn out to white in the photo, they can't be told apart.
- **GBA SP with front light (AGS-001):** its own lines can leave a few false stripes, one tone off, in the black areas. [The Game Boy Camera Picture Extractor](https://github.com/tjcouch1/game-boy-camera-picture-extractor) by tjcouch1 is made for that console, if you show the picture with its Frame 02 and the Game Boy Color palette it asks for.
- **Photos where the screen is sideways:** album pictures come out at any quarter turn. For screenshots, for pictures with another frame and for any photo of an original Game Boy, turn the photo upright before loading it.
- **Pictures shown with a frame other than the album's film strip:** the picture can come out shifted a row or a column when the edges of the screen don't show clearly. Move it with the D-pad.
- **Very small or blurred screens** in the photo (less than about 5 phone pixels per Game Boy pixel): get closer.
- **When the grid of pixels can't be found,** the app places the picture from the outline of the screen instead and says so: an approximate result that can be a few pixels off.
- **Full 160 × 144 view of album pictures:** the app knows the main shapes of the album frame, not its drawing, so in difficult photos (an original Game Boy Color with uneven light) the film strip at the bottom can come out noisy. The 128 × 112 picture is not affected.

### FAQ

**Do I need to turn on the pixel grid (pixel dividers) of my IPS screen?**
No. In our tests it works just as well with the grid on or off.

**Does it work on an unmodded console?**
On an original Game Boy Color, yes, with plenty of even light. On a GBA SP with its front light, yes in all our tests (15 photos, with three phones). On an original Game Boy it's new: the screen comes out in place in nearly all the photos tested, but uneven light can still leave areas a tone off. The unmodified Game Boy Pocket has hardly been tested.

**Is the result pixel-perfect?**
Not always. Camera pictures in the album frame come out very close to the original, but a reflection, a shadow or a blurry photo can turn some pixels or areas one tone off.

**Does it use AI? Can it make things up?**
It uses a small neural network to correct the tones, and it runs inside the page, on your phone. It doesn't draw the picture: it only helps to choose one of the 4 tones for each pixel, and its corrections stay only if they fit the colours in the photo. It can still get a tone wrong. It learnt from made-up screens, not from users' photos.

**Does it work with Game Boy Color games in colour?**
No. It reads the 4 tones of the original Game Boy. Original Game Boy games shown with a colour palette on a Game Boy Color have been tested and work.

**Is my photo uploaded anywhere?**
No. Everything runs in your browser and the photo never leaves your phone.

**Who made it?**
The idea and the testing are by bignumber4: checking how it works and where it fails, photo after photo. The algorithm was written by Claude, Anthropic's AI, which refined it with every round of tests.

**Will my console or my photo get fixed?**
It's a hobby project with no schedule, so I can't promise when, or whether, a given case will work. But a photo that fails is the most useful thing you can send: every new kind of screen so far has needed changes, and each change is checked against all the earlier photos so that nothing that worked gets worse.

### Feedback welcome

If a photo doesn't come out right, please [open an issue with the photo template](https://github.com/bignumber4/revelador-gb/issues/new/choose): attach the original phone photo and say which console and screen you used. If you also have the exact picture (from a cartridge dump, a printer emulator or an emulator), add it: it lets us measure the result pixel by pixel. Those cases are what help most to improve it.

## Español

### Por qué

Sacar las fotos de una Game Boy Camera suele exigir hardware extra: un lector de cartuchos para volcar la partida, o un microcontrolador que se hace pasar por la Game Boy Printer, más un cable para el puerto link. Revelador GB solo necesita lo que ya llevas en el bolsillo. A cambio, lee la imagen de una foto, así que el resultado depende de lo buena que sea la foto.

| | Qué necesitas | Qué obtienes |
|---|---|---|
| Volcado del cartucho | Lector/grabador de cartuchos + ordenador | Una copia exacta de las fotos |
| Emulación de impresora | Microcontrolador + cable link + ordenador | Una copia exacta de cada foto impresa |
| **Revelador GB** | **La Game Boy que ya tienes + un móvil** | **Una reconstrucción a partir de una foto: muy parecida, no siempre exacta** |

### Cómo funciona

![Cómo funciona: una foto del móvil, la rejilla de píxeles de la pantalla entera encontrada en ella, el color medio de cada píxel, la luz calculada, los 4 tonos distinguidos y la imagen de 160 × 144 reconstruida](docs/como-funciona.png)

1. **Foto con el móvil.** Una foto normal de la pantalla, sin hardware extra.
2. **Encuentra la pantalla entera.** Busca la rejilla de 160 × 144 píxeles por toda la foto, a cualquier tamaño, y la adapta a la perspectiva y a la curvatura de la lente. No hay que marcar esquinas.
3. **Mide cada píxel.** El color medio dentro de cada celda de esa rejilla.
4. **Calcula la luz.** Cómo cae de un lado a otro de la pantalla, las rayas que dibuja la propia pantalla y lo que se cuela de los píxeles vecinos.
5. **Distingue los 4 tonos.** A la vez que la luz: el salto entre dos píxeles contiguos dice cuántos tonos los separan, también donde cambia la luz. Después, una red neuronal pequeña señala dónde un reflejo puede haber pasado por dibujo, y la pantalla se vuelve a leer con esa pista. La lectura nueva se queda solo si casa con la foto.
6. **Resultado.** La foto de 128 × 112 o la pantalla completa de 160 × 144, con la paleta que elijas.

### Qué esperar

Hasta ahora Revelador GB lo ha probado su autor, en unas pocas consolas y con dos móviles (casi siempre un iPhone, y un Oppo), además de algunas fotos sacadas de internet y de los bancos de pruebas de otros dos proyectos. La mayoría de esas fotos se han usado también para ajustarlo, así que con fotos nuevas saldrá algo peor. Así funciona por ahora:

| Consola y pantalla | Qué esperar | Fotos reales probadas |
|---|---|---|
| GBA SP con pantalla IPS, con la rejilla de píxeles activada, apagada o con solo las líneas verticales | ✅ El caso más fiable: del 98,5 al 100 % de los píxeles bien en las fotos que se pueden comparar con el original | 12, de una consola |
| GBA original con pantalla IPS | ✅ Funciona: más del 99 % de los píxeles bien | 3 |
| GBA SP con su luz frontal de serie (AGS-001) | ✅ Funciona: todas salen en su sitio, con el 94-99 % de los píxeles bien en las nuestras y el 97-100 % en las de otra persona (otro móvil, la foto mostrada con el Frame 02) | 5 + 10 de otra persona |
| Game Boy Pocket con pantalla IPS | ✅ Funciona: todas salen en su sitio, con el 94-99 % de los píxeles bien en las nuestras | 4 + 1 de internet |
| Game Boy Color con pantalla IPS | ✅ Funciona: el 97 % de los píxeles bien | 1, de internet |
| Game Boy Color original, sin luz propia | ⚠️ Funciona con bastante luz y uniforme (el 95-99,5 % de los píxeles bien). Con reflejos, sombras o poca luz, zonas enteras pueden salir un tono desviadas | 17 + 4 de internet |
| Game Boy original (DMG) | ⚠️ Nuevo, y probado solo con juegos: en 7 de las 8 fotos de internet, y en 22 de las 24 de un programa de pruebas, la pantalla sale en su sitio y se reconoce el dibujo. Con luz desigual, zonas enteras pueden salir un tono desviadas | 8 de internet (una con un mod de luz trasera) + 24 de otra persona |
| Analogue Pocket | ❓ Casi sin probar: las 5 fotos salen en su sitio, algunas con zonas un tono desviadas | 5, de internet |
| ModRetro Chromatic | ❓ Casi sin probar: una foto sale en su sitio y la otra, dos columnas corrida (se arregla con la cruceta) | 2, de internet |
| Game Boy Pocket con su pantalla original, que no tiene luz | ❓ Casi sin probar: 2 de las 3 fotos salen en su sitio | 3, de internet |
| Game Boy Pocket modificada con una luz detrás de su pantalla original (Nintendo nunca hizo una Pocket con luz) | ❓ Casi sin probar: las 2 fotos salen en su sitio, una de ellas con muchos tonos mal | 2, de internet |
| Game Boy Light | ❓ Casi sin probar: la única foto sale en su sitio, con el 84 % de los píxeles bien | 1 de otra persona |

**Las fotos de la cámara con el marco del álbum son el mejor caso.** Hay 17 fotos reales que se pueden comparar con una referencia de fiar (fotos de la pantalla hechas de cerca con una cámara, en las que se ve cada píxel, o el archivo original). En pantallas IPS (8 fotos) salió bien del 98,5 al 100 % de los píxeles, y en la GBA SP con luz frontal (2), del 94 al 98 %. En la Game Boy Color original sin luz (7) depende de la foto: del 97 al 99,5 % en cuatro, el 79 y el 94 % en dos en las que la pantalla se ve pequeña, y una con un reflejo fuerte no sale. Cuando va bien, la imagen se ve igual, pero algunos píxeles pueden salir un tono desviados. Si necesitas que cada píxel sea exacto, el volcado del cartucho sigue siendo lo más seguro. Los pantallazos de juegos y menús son más recientes y están menos probados.

### Qué hace

- Encuentra la pantalla sola, esté donde esté en la foto y tenga el tamaño que tenga. Si no la encuentra, puedes marcar sus cuatro esquinas a mano.
- Se fija en dónde cambia el color de un píxel al siguiente, así que no necesita ver las líneas que los separan: una pantalla IPS puede tener la rejilla de píxeles activada o apagada.
- En una Game Boy original, coloca la imagen por el margen amarillo sin píxeles que la rodea, y se guía por el color de la tinta para distinguir un tono de un reflejo.
- Descuenta la luz desigual y las rayas de la pantalla antes de decidir cada tono. En una foto del álbum, las formas principales del marco se conocen y también ayudan.
- Devuelve la foto de 128 × 112 o la pantalla completa de 160 × 144, con la paleta que elijas.
- También hace un pantallazo completo de 160 × 144 de cualquier pantalla: juegos, menús, pantallas de título. En fondos que se repiten (ladrillos, baldosas), los píxeles que un reflejo ha aclarado se corrigen con las demás copias del mismo bloque de 8 × 8.
- También lee fotos de la cámara mostradas con un marco que no es la tira del álbum: las coloca por su tramado y por los bordes de la pantalla.
- Te avisa cuando una lectura es aproximada o dudosa y te dice cómo hacer una foto mejor, y puede marcar los píxeles de los que no está segura.
- Todo se procesa en el navegador: la foto no sale del teléfono.
- Es un único archivo, `index.html`, sin dependencias. La interfaz está en español e inglés: sigue el idioma del teléfono y tiene un selector ES/EN.

### Cómo se usa

1. Abre la foto en el álbum de la cámara, con su marco. Para un pantallazo de un juego o un menú, basta con tenerlo en pantalla.
2. Fotografía la pantalla de frente, que ocupe buena parte del encuadre sin cortarla.
3. Abre https://bignumber4.github.io/revelador-gb/ y carga la foto. Usa la foto original, no una captura ni una reenviada por una app de mensajería.

**En el iPhone** hay que abrirla desde el enlace: iOS no ejecuta el JavaScript de los archivos HTML guardados en el teléfono. En Android también funciona abriendo el archivo con Chrome.

Consejos para mejorar el resultado, si a la primera no sale limpio:

- Si tu móvil tiene zoom 2x, úsalo desde un poco más lejos en vez de acercarte mucho: los píxeles salen más nítidos (la mayoría de los móviles no enfocan muy de cerca) y el móvil no hace sombra ni se refleja en la pantalla.
- Toca la pantalla de la Game Boy en el visor para enfocarla y sujeta el móvil firme. En el iPhone, si dejas el dedo pulsado, se bloquean el enfoque y la exposición.
- Evita los reflejos. Con pantalla retroiluminada (GBA SP AGS-101, Game Boy Color/Pocket con mod IPS, etc.) sale mejor. Una Game Boy Color original, sin luz propia, también funciona aunque la luz no sea uniforme, pero dale bastante luz.
- En una Game Boy original, deja en la foto el margen amarillo que rodea la imagen: la app necesita verlo al menos por tres lados.
- Con pantalla retroiluminada, que los tonos claros no se quemen en blanco: dos tonos que salen igual de blancos no se pueden distinguir.
- Si un pantallazo sale desplazado un píxel, muévelo con la cruceta.

### Límites conocidos

Las fotos de la Game Boy Camera con el marco del álbum son el caso más fiable: en las pruebas salen muy parecidas al original, aunque algunos píxeles pueden salir un tono desviados. Los pantallazos de juegos y menús, la Game Boy Color original y la Game Boy original todavía pueden fallar:

- **Game Boy original (DMG):** funciona desde la versión 0.4.0, pero todavía no se ha probado ninguna foto real de una imagen de la Game Boy Camera en esa consola, solo juegos. Si el margen amarillo que rodea la imagen no se ve al menos por tres lados, casi siempre la app no consigue colocar la pantalla. Con luz muy desigual pueden salir mal casi la mitad de los tonos, y en las pantallas con solo dos o tres tonos (textos, menús) el negro puede salir gris oscuro.
- **Reflejos, sombras o poca luz,** sobre todo en una Game Boy Color original: la luz que cambia poco a poco se calcula y se descuenta, pero donde un reflejo o una sombra es fuerte o tiene un borde claro (una mano, una lámpara, el propio móvil), zonas enteras pueden salir un tono desviadas. La fila de arriba, que el cristal sombrea, y las zonas muy oscuras también pueden salir un tono desviadas.
- **Pantallas retroiluminadas sobreexpuestas:** si los tonos claros se queman en blanco en la foto, no se pueden distinguir.
- **GBA SP con luz frontal (AGS-001):** sus propias líneas pueden dejar unas pocas rayas falsas, de un tono de diferencia, en las zonas negras. [The Game Boy Camera Picture Extractor](https://github.com/tjcouch1/game-boy-camera-picture-extractor), de tjcouch1, está hecha para esa consola, si muestras la foto con su Frame 02 y la paleta de la Game Boy Color que pide.
- **Fotos con la pantalla de lado:** las fotos del álbum salen con cualquier cuarto de vuelta. Para los pantallazos, para las fotos con otro marco y para cualquier foto de una Game Boy original, pon la foto derecha antes de cargarla.
- **Fotos mostradas con un marco que no es la tira del álbum:** la foto puede salir desplazada una fila o una columna cuando los bordes de la pantalla no se ven claros. Se recoloca con la cruceta.
- **Pantallas muy pequeñas o borrosas** en la foto (menos de unos 5 píxeles del móvil por píxel de Game Boy): acércate más.
- **Cuando no se encuentra la rejilla de píxeles,** la app coloca la imagen por el contorno de la pantalla y te lo dice: un resultado aproximado, que puede salir desplazado unos píxeles.
- **Pantalla completa de 160 × 144 de las fotos del álbum:** la app conoce las formas principales del marco del álbum, no su dibujo, así que en fotos difíciles (una Game Boy Color original con luz desigual) la tira de abajo puede salir con ruido. La foto de 128 × 112 no cambia.

### Preguntas frecuentes

**¿Tengo que activar la rejilla de píxeles de mi pantalla IPS?**
No. En nuestras pruebas funciona igual de bien con la rejilla activada o apagada.

**¿Funciona en una consola sin modificar?**
En una Game Boy Color original, sí, con bastante luz y uniforme. En una GBA SP con su luz frontal, sí en todas nuestras pruebas (15 fotos, con tres móviles). En una Game Boy original es nuevo: la pantalla sale en su sitio en casi todas las fotos probadas, pero la luz desigual todavía puede dejar zonas un tono desviadas. La Game Boy Pocket sin modificar está casi sin probar.

**¿El resultado es exacto píxel a píxel?**
No siempre. Las fotos de la cámara con el marco del álbum salen muy parecidas al original, pero un reflejo, una sombra o una foto borrosa pueden dejar algunos píxeles o zonas un tono desviados.

**¿Usa inteligencia artificial? ¿Puede inventarse algo?**
Usa una red neuronal pequeña para corregir los tonos, y funciona dentro de la página, en tu móvil. No dibuja la imagen: solo ayuda a elegir uno de los 4 tonos para cada píxel, y sus correcciones se quedan solo si casan con los colores de la foto. Aun así, puede equivocarse de tono. Aprendió con pantallas inventadas, no con fotos de usuarios.

**¿Funciona con los juegos en color de Game Boy Color?**
No. Lee los 4 tonos de la Game Boy original. Los juegos de la Game Boy original mostrados con una paleta de color en una Game Boy Color sí se han probado y funcionan.

**¿Se sube mi foto a algún sitio?**
No. Todo se procesa en el navegador y la foto no sale del teléfono.

**¿Quién lo ha hecho?**
La idea y las pruebas son de bignumber4: comprobar cómo funciona y dónde falla, foto a foto. El algoritmo lo ha escrito Claude, la IA de Anthropic, que lo ha ido afinando con cada tanda de pruebas.

**¿Se va a arreglar mi consola o mi foto?**
Es un proyecto personal y sin calendario, así que no puedo prometer cuándo, ni si, funcionará un caso concreto. Pero una foto que falla es lo más útil que puedes enviar: cada tipo de pantalla nuevo ha necesitado cambios hasta ahora, y cada cambio se comprueba con todas las fotos anteriores para que no empeore nada de lo que ya funcionaba.

### Se agradecen las pruebas

Si una foto no sale bien, [abre una issue con la plantilla de fotos](https://github.com/bignumber4/revelador-gb/issues/new/choose): adjunta la foto original del móvil e indica qué consola y pantalla usaste. Si además tienes la imagen exacta (de un volcado del cartucho, un emulador de impresora o un emulador), añádela: permite medir el resultado píxel a píxel. Esos casos son los que más ayudan a mejorarlo.

## Community / Comunidad

- [Game Boy Camera Club (Discord)](https://gameboycamera.club/)
- [Game Boy Camera Gallery](https://github.com/HerrZatacke/gb-printer-web), to organise and edit your pictures once they're out / para organizar y editar tus fotos una vez extraídas.
- [Awesome Game Boy Camera and Game Boy Printer projects](https://github.com/Raphael-Boichot/Awesome-Game-Boy-Camera-and-Game-Boy-Printer-projects)
- [The Game Boy Camera Picture Extractor](https://github.com/tjcouch1/game-boy-camera-picture-extractor) by tjcouch1, a similar app made for the GBA SP AGS-001 with the picture shown in its Frame 02. Its test photos (MIT licence) are now part of our test set. / una app parecida, hecha para la GBA SP AGS-001 con la foto mostrada en su Frame 02. Sus fotos de prueba (licencia MIT) forman parte ahora de nuestro banco de pruebas.

## Development / Desarrollo

`index.html` is generated: edit the files in `src/` and run `node build.js` (Node, no dependencies). That writes the test version, `beta/index.html`, served at https://bignumber4.github.io/revelador-gb/beta/. `node build.js --stable` publishes it as `index.html`, and `node build.js --check` tells whether both pages are up to date. The files in `src/core/` are pieces of one script, joined in the order listed in `src/page.html`.

`index.html` se genera: edita los archivos de `src/` y ejecuta `node build.js` (Node, sin dependencias). Así se escribe la versión de pruebas, `beta/index.html`, que se sirve en https://bignumber4.github.io/revelador-gb/beta/. `node build.js --stable` la publica como `index.html`, y `node build.js --check` dice si las dos páginas están al día. Los archivos de `src/core/` son trozos de un mismo script, que se juntan en el orden de `src/page.html`.

## License / Licencia

Copyright (C) 2026 bignumber4

This program is free software, released under the GNU General Public License, version 3 or (at your option) any later version. See [LICENSE](LICENSE).

Es software libre, publicado bajo la Licencia Pública General de GNU, versión 3 o (a tu elección) cualquier versión posterior. Consulta [LICENSE](LICENSE).

The neural network was trained on made-up screens based on photos from [Open Images](https://storage.googleapis.com/openimages/web/index.html) (CC BY 2.0). / La red neuronal se entrenó con pantallas inventadas a partir de fotos de Open Images (CC BY 2.0).

The example photos in `docs/` were taken by the author, who agreed to their use. / Las fotos de ejemplo de `docs/` son del autor, que autoriza su uso.
