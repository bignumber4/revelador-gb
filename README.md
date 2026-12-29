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

### How it works / Cómo funciona

![How it works: phone photo, zoom on the LCD, pixel grid locked onto the screen, average colour of each cell, the 4 tones, and the rebuilt 160 × 144 picture](docs/how-it-works.png)

### What to expect

So far Revelador GB has been tested by its author, on a handful of consoles and with two phones (mostly an iPhone, and an Oppo), plus some photos found on the internet and in the test sets of two other projects. Most of these photos were also used to tune it, so with new ones expect it to do somewhat worse. This is how it does so far:

| Console and screen | What to expect | Real photos tested |
|---|---|---|
| IPS mod with the pixel grid on (e.g. GBA SP) | ✅ The most reliable case | Several, from one console |
| IPS with the pixel grid off, where the panel's own pixels show | ✅ Works, takes a few seconds longer | 3, GBA SP |
| Original GBA with an IPS kit with no grid option | ✅ Works well | 3 |
| IPS where only the vertical lines between pixels show | ⚠️ Works with a warning; on one side of the picture a few pixels can come out a tone off | 3, GBA SP |
| GBA SP with its original front light (AGS-001) | ✅ Works: all of them come out in place, with 94–98 % of the pixels right in ours and 97–100 % in the 14 test photos by another person (another phone, the picture shown with Frame 02) | 5 + 14 by another person |
| Game Boy Pocket with an IPS screen | ✅ Works: 93–99 % of the pixels right | 4 |
| Original Game Boy Color, no backlight | ⚠️ Works with plenty of even light (95–99.5 % of the pixels right). With reflections, shadows or little light, whole areas can come out a tone off | 17 |
| Game Boy Pocket, original or with a backlight | ❓ Hardly tested: only a few photos from the internet | 4 from the internet |
| Original Game Boy (DMG) | ❌ Doesn't work yet: of 24 test photos from another project, none comes out right | 24 by another person |
| ModRetro Chromatic and other screens where no pixel grid shows | ⚠️ Approximate at best: when the screen stands out from its border, the picture is placed from the screen's outline; of 2 photos from the internet, 1 comes out | 2 from the internet |

**Camera pictures in the album frame are the best case.** There are 17 real photos that can be compared with a reference we can trust (close-up photos of the screen taken with a camera, in which every pixel can be seen, or the original file). On IPS screens (8 photos), 98.5–100 % of the pixels came out right, and on the GBA SP with front light (2), 94–97 %. On the original Game Boy Color without backlight (7) it depends on the photo: 96.5–99.5 % in four, 76 and 84 % in two where the screen is small, and one with a strong reflection doesn't come out. When it goes well the picture looks the same, but some pixels can be one tone off. If every pixel must be exact, a cartridge dump is still the safest way. Screenshots of games and menus are newer and less tested.

### What it does

- Finds the whole screen at once, wherever it is in the photo and whatever its size, with no corners to mark, and corrects perspective and lens curvature.
- Reads the tones and the light together, so that reflections, the stripes of the screen and what spills over from the neighbouring pixels count for less.
- Sorts each pixel into one of the 4 tones and gives you the 128 × 112 picture or the full 160 × 144 screen, in the palette you choose.
- Also takes a full 160 × 144 screenshot of any screen (games, menus, title screens): it finds the four edges of the screen against the plain border around it (the black margin of a GBA, the lens of a Game Boy), dark edges included. On repeating backgrounds (bricks, tiles), pixels lightened by a reflection are fixed from the other copies of the same 8 × 8 tile.
- On a Game Boy Color, the camera can catch the red, green and blue stripes inside each pixel. Then it reads every pixel across its whole width, so a photo taken at a slant still gets the right tones.
- On a Game Boy Color without its own light, the light usually falls off across the screen. With an album picture, it measures that light on the frame, whose main shapes are known, and takes it out before reading the tones. The frame also tells it whether it is reading the pixels off their centres.
- With an album picture under fairly even light (every other screen), the frame and the picture are read together: the frame holds the light near the edges of the picture and the picture carries it inside, and each of the four tones is taken from both.
- On IPS screens with the pixel grid turned off, it follows the panel's own pixels, which are finer (on a GBA SP IPS each Game Boy pixel is 3 × 3 of them), to get the shape of the screen right and find the album frame. It looks for them where the picture has detail, not only in the middle. That finer grid is only known up to whole panel pixels, so it also checks, all over the screen, where the blocks of panel pixels start: a slip of one panel pixel across a flat area no longer leaves part of the picture read a third of a pixel off.
- Game Boy pixels are square, so if the grid it finds is not, it tries the square one. This happens on a GBA SP with its original front light (AGS-001), whose own lines run a little closer together than the rows of pixels, and on IPS screens where only the vertical lines between pixels show. With the front light, it also reads every pixel so that the lines weigh the same on all of them.
- A camera picture shown with a frame other than the album's film strip is placed by its dither pattern and, when they show clearly, by the edges of the screen.
- If it can't find the pixel grid, or the grid it finds doesn't match the size of the screen, it looks for the screen by its outline (the lit screen against its darker border) and reads it from its corners. That reading is approximate and can come out a few pixels off, but you can see what's on the screen.
- When the reading is approximate, or the pixel grid only shows in part of the screen (the screen is too small or blurred in the photo), it tells you why and how to take a better photo, with a button to retake it.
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
- With a backlit screen, don't let the light tones burn out to white: two tones that look equally white can't be told apart.
- If a screenshot comes out one pixel off, move it with the D-pad.

### Known limits

Game Boy Camera pictures in the album frame are the most reliable case: in the tests they come out very close to the original, though some pixels can be one tone off. Screenshots of games and menus and the original Game Boy Color can still fail, and the original Game Boy doesn't work yet:

- **Original Game Boy (DMG):** the app usually can't find the screen, or reads it at the wrong size.
- **Original Game Boy Color:** with reflections, shadows or little light, whole areas can come out a tone off. There is a lighter column just outside the right edge of the screen, and it can shift a screenshot one column. Move it back with the D-pad. The top row, shaded by the lens, and very dark areas can come out one tone off.
- **Overexposed backlit screens:** if the light tones burn out to white in the photo, they can't be told apart.
- **GBA SP with front light (AGS-001):** its own lines can leave a few false stripes, one tone off, in the black areas. [The Game Boy Camera Picture Extractor](https://github.com/tjcouch1/game-boy-camera-picture-extractor) by tjcouch1 is made for that console, if you show the picture with its Frame 02 and the Game Boy Color palette it asks for.
- **Photos where the screen is sideways:** album pictures come out at any quarter turn. For screenshots, and for pictures with another frame, turn the photo upright before loading it.
- **Pictures shown with a frame other than the album's film strip:** the picture can come out shifted a row when the edges of the screen don't show clearly. Move it with the D-pad.
- **IPS screens where no grid at all shows** (neither the Game Boy's nor the panel's own pixels), and photos taken at a very strong angle: the grid may not be found, or the result may come out misplaced. The app warns you when the grid only covers part of the screen. If the screen stands out from its border, the app places it from its outline instead and says so: an approximate result that can be a few pixels off.
- **IPS screens where only the vertical lines between pixels show:** the grid is weak (the app warns you). Where the reading drifts on one side of the picture, the app now corrects most of it from the panel's own pixels, but some pixels there can still come out a tone off.
- **Reflections or shadows on part of a camera picture:** light that falls off across the whole screen is measured on the album frame and taken out, but a reflection or a shadow that only touches the picture can turn whole areas one tone off.
- **Very small or blurred screens** in the photo (less than about 5 phone pixels per Game Boy pixel): get closer.
- **Full 160 × 144 view of album pictures:** the app no longer carries a copy of the album frame's drawing. It knows the frame's main shapes and reads the rest from the photo, so in difficult photos (an original Game Boy Color with uneven light) the film strip at the bottom can come out noisy. The 128 × 112 picture is not affected.

### FAQ

**Do I need to turn on the pixel grid (pixel dividers) of my IPS screen?**
No. It works with the grid on or off, but with it on it's the most reliable case.

**Does it work on an unmodded console?**
On an original Game Boy Color, yes, with plenty of even light. On a GBA SP with its front light, yes in all our tests (19 photos, with three phones). The original Game Boy doesn't work yet, and the unmodified Game Boy Pocket has hardly been tested.

**Is the result pixel-perfect?**
Not always. Camera pictures in the album frame come out very close to the original, but a reflection, a shadow or a blurry photo can turn some pixels or areas one tone off.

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

### Qué esperar

Hasta ahora Revelador GB lo ha probado su autor, en unas pocas consolas y con dos móviles (casi siempre un iPhone, y un Oppo), además de algunas fotos sacadas de internet y de los bancos de pruebas de otros dos proyectos. La mayoría de esas fotos se han usado también para ajustarlo, así que con fotos nuevas saldrá algo peor. Así funciona por ahora:

| Consola y pantalla | Qué esperar | Fotos reales probadas |
|---|---|---|
| Mod IPS con la rejilla de píxeles activada (p. ej. GBA SP) | ✅ El caso más fiable | Varias, de una consola |
| IPS con la rejilla apagada, en la que se ven los píxeles del propio panel | ✅ Funciona, tarda unos segundos más | 3, GBA SP |
| GBA original con un kit IPS sin opción de rejilla | ✅ Funciona bien | 3 |
| IPS en la que solo se ven las líneas verticales entre píxeles | ⚠️ Funciona con aviso; en un lado de la imagen algunos píxeles pueden salir un tono desviados | 3, GBA SP |
| GBA SP con su luz frontal de serie (AGS-001) | ✅ Funciona: todas salen en su sitio, con el 94-98 % de los píxeles bien en las nuestras y el 97-100 % en las 14 fotos de prueba de otra persona (otro móvil, la foto mostrada con el Frame 02) | 5 + 14 de otra persona |
| Game Boy Pocket con pantalla IPS | ✅ Funciona: el 93-99 % de los píxeles bien | 4 |
| Game Boy Color original, sin luz propia | ⚠️ Funciona con bastante luz y uniforme (el 95-99,5 % de los píxeles bien). Con reflejos, sombras o poca luz, zonas enteras pueden salir un tono desviadas | 17 |
| Game Boy Pocket, original o con luz trasera | ❓ Casi sin probar: solo unas pocas fotos de internet | 4 de internet |
| Game Boy original (DMG) | ❌ Todavía no funciona: de 24 fotos de prueba de otro proyecto, no sale bien ninguna | 24 de otra persona |
| ModRetro Chromatic y otras pantallas en las que no se ve rejilla de píxeles | ⚠️ Como mucho, aproximada: si la pantalla se distingue de su borde, la imagen se coloca por su contorno; de 2 fotos de internet, sale 1 | 2 de internet |

**Las fotos de la cámara con el marco del álbum son el mejor caso.** Hay 17 fotos reales que se pueden comparar con una referencia de fiar (fotos de la pantalla hechas de cerca con una cámara, en las que se ve cada píxel, o el archivo original). En pantallas IPS (8 fotos) salió bien del 98,5 al 100 % de los píxeles, y en la GBA SP con luz frontal (2), del 94 al 97 %. En la Game Boy Color original sin luz (7) depende de la foto: del 96,5 al 99,5 % en cuatro, el 76 y el 84 % en dos en las que la pantalla se ve pequeña, y una con un reflejo fuerte no sale. Cuando va bien, la imagen se ve igual, pero algunos píxeles pueden salir un tono desviados. Si necesitas que cada píxel sea exacto, el volcado del cartucho sigue siendo lo más seguro. Los pantallazos de juegos y menús son más recientes y están menos probados.

### Qué hace

- Encuentra la pantalla entera de una vez, esté donde esté en la foto y tenga el tamaño que tenga, sin marcar esquinas, y corrige la perspectiva y la curvatura de la lente.
- Lee los tonos y la luz a la vez, para que los reflejos, las rayas de la pantalla y lo que se cuela de los píxeles vecinos cuenten menos.
- Clasifica cada píxel en uno de los 4 tonos y devuelve la foto de 128 × 112 o la pantalla completa de 160 × 144, con la paleta que elijas.
- También hace un pantallazo completo de 160 × 144 de cualquier pantalla (juegos, menús, pantallas de título): encuentra los cuatro bordes de la pantalla contra el fondo liso que la rodea (el margen negro de una GBA, el cristal de una Game Boy), también cuando los bordes son oscuros. En fondos que se repiten (ladrillos, baldosas), los píxeles que un reflejo ha aclarado se corrigen con las demás copias del mismo bloque de 8 × 8.
- En una Game Boy Color, la cámara puede captar las franjas roja, verde y azul de cada píxel. Entonces lee cada píxel a lo ancho entero, y una foto hecha algo de lado también saca bien los tonos.
- En una Game Boy Color sin luz propia, la luz suele caer de un lado a otro de la pantalla. Con una foto del álbum, la mide en el marco, cuyas formas principales se conocen, y la descuenta antes de leer los tonos. El marco también le dice si está leyendo los píxeles descentrados.
- Con una foto del álbum y una luz bastante pareja (en todas las demás pantallas), el marco y la foto se leen juntos: el marco sujeta la luz cerca de los bordes de la foto y la foto la lleva hacia dentro, y cada uno de los cuatro tonos se saca de los dos.
- En pantallas IPS con la rejilla de píxeles apagada, se guía por los píxeles propios del panel, que son más finos (en una IPS de GBA SP cada píxel de Game Boy son 3 × 3 de ellos), para sacar bien la forma de la pantalla y encontrar el marco del álbum. Los busca donde la foto tiene detalle, no solo en el centro. Esa rejilla fina solo se conoce salvo píxeles enteros del panel, así que además comprueba por toda la pantalla dónde empiezan los bloques de píxeles del panel: si la rejilla se salta un píxel del panel al cruzar una zona lisa, esa parte de la foto ya no se lee un tercio de píxel corrida.
- Los píxeles de la Game Boy son cuadrados, así que, si la rejilla que encuentra no lo es, prueba la cuadrada. Pasa en una GBA SP con su luz frontal de serie (AGS-001), cuyas propias líneas van un poco más juntas que las filas de píxeles, y en pantallas IPS en las que solo se ven las líneas verticales entre píxeles. Con la luz frontal, además, lee cada píxel de forma que las líneas pesen lo mismo en todos.
- Una foto de la cámara mostrada con un marco que no es la tira del álbum se coloca por su tramado y, cuando se ven claros, por los bordes de la pantalla.
- Si no encuentra la rejilla de píxeles, o la que encuentra no cuadra con el tamaño de la pantalla, busca la pantalla por su contorno (la pantalla iluminada contra su borde más oscuro) y la lee desde sus esquinas. Esa lectura es aproximada y puede salir desplazada unos píxeles, pero se ve lo que hay en la pantalla.
- Cuando la lectura es aproximada, o la rejilla de píxeles solo se ve en una parte de la pantalla (pantalla muy pequeña o borrosa en la foto), te dice por qué y cómo hacer una foto mejor, con un botón para repetirla.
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
- Con pantalla retroiluminada, que los tonos claros no se quemen en blanco: dos tonos que salen igual de blancos no se pueden distinguir.
- Si un pantallazo sale desplazado un píxel, muévelo con la cruceta.

### Límites conocidos

Las fotos de la Game Boy Camera con el marco del álbum son el caso más fiable: en las pruebas salen muy parecidas al original, aunque algunos píxeles pueden salir un tono desviados. Los pantallazos de juegos y menús y la Game Boy Color original todavía pueden fallar, y la Game Boy original aún no funciona:

- **Game Boy original (DMG):** casi siempre la app no encuentra la pantalla, o la lee con un tamaño que no es.
- **Game Boy Color original:** con reflejos, sombras o poca luz, zonas enteras pueden salir un tono desviadas. Justo fuera del borde derecho de la pantalla hay una columna más clara, que puede desplazar un pantallazo una columna. Se recoloca con la cruceta. La fila de arriba, que el cristal sombrea, y las zonas muy oscuras pueden salir un tono desviadas.
- **Pantallas retroiluminadas sobreexpuestas:** si los tonos claros se queman en blanco en la foto, no se pueden distinguir.
- **GBA SP con luz frontal (AGS-001):** sus propias líneas pueden dejar unas pocas rayas falsas, de un tono de diferencia, en las zonas negras. [The Game Boy Camera Picture Extractor](https://github.com/tjcouch1/game-boy-camera-picture-extractor), de tjcouch1, está hecha para esa consola, si muestras la foto con su Frame 02 y la paleta de la Game Boy Color que pide.
- **Fotos con la pantalla de lado:** las fotos del álbum salen con cualquier cuarto de vuelta. Para los pantallazos, y para las fotos con otro marco, pon la foto derecha antes de cargarla.
- **Fotos mostradas con un marco que no es la tira del álbum:** la foto puede salir desplazada una fila cuando los bordes de la pantalla no se ven claros. Se recoloca con la cruceta.
- **Pantallas IPS en las que no se ve ninguna rejilla** (ni la de la Game Boy ni la de los píxeles del propio panel), y fotos hechas muy en ángulo: puede no encontrar la rejilla o salir mal colocada. La app avisa cuando la rejilla solo cubre una parte de la pantalla. Si la pantalla se distingue de su borde, la app la coloca por su contorno y te lo dice: un resultado aproximado, que puede salir desplazado unos píxeles.
- **Pantallas IPS en las que solo se ven las líneas verticales entre píxeles:** la rejilla es débil (la app te avisa). Donde la lectura se desvía en un lado de la foto, ahora la app corrige casi todo con los píxeles propios del panel, pero ahí algunos píxeles pueden seguir saliendo un tono desviados.
- **Reflejos o sombras sobre una parte de la foto de la cámara:** la luz que cae de un lado a otro de la pantalla se mide en el marco del álbum y se descuenta, pero un reflejo o una sombra que solo toca la foto puede dejar zonas enteras con un tono desviado.
- **Pantallas muy pequeñas o borrosas** en la foto (menos de unos 5 píxeles del móvil por píxel de Game Boy): acércate más.
- **Pantalla completa de 160 × 144 de las fotos del álbum:** la app ya no lleva una copia del dibujo del marco del álbum. Conoce sus formas principales y lee lo demás de la foto, así que en fotos difíciles (una Game Boy Color original con luz desigual) la tira de abajo puede salir con ruido. La foto de 128 × 112 no cambia.

### Preguntas frecuentes

**¿Tengo que activar la rejilla de píxeles de mi pantalla IPS?**
No. Funciona con la rejilla activada o apagada, aunque activada es el caso más fiable.

**¿Funciona en una consola sin modificar?**
En una Game Boy Color original, sí, con bastante luz y uniforme. En una GBA SP con su luz frontal, sí en todas nuestras pruebas (19 fotos, con tres móviles). La Game Boy original todavía no funciona, y la Game Boy Pocket sin modificar está casi sin probar.

**¿El resultado es exacto píxel a píxel?**
No siempre. Las fotos de la cámara con el marco del álbum salen muy parecidas al original, pero un reflejo, una sombra o una foto borrosa pueden dejar algunos píxeles o zonas un tono desviados.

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

The example photos in `docs/` were taken by the author, who agreed to their use. / Las fotos de ejemplo de `docs/` son del autor, que autoriza su uso.
