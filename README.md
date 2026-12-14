# Revelador GB

**Get your Game Boy Camera pictures out with nothing but the Game Boy and your phone.**
No cables, no cartridge reader, no Game Boy Printer emulator, no microcontroller. Take a photo of the screen and get back the original 4-tone picture, pixel by pixel.

**Saca las fotos de tu Game Boy Camera solo con la Game Boy y el móvil.**
Sin cables, sin lector de cartuchos, sin emulador de Game Boy Printer, sin microcontroladores. Haces una foto a la pantalla y recuperas la imagen original de 4 tonos, píxel a píxel.

### ▶ Try it / Pruébalo: **https://bignumber4.github.io/revelador-gb/**

![A phone photo of a Game Boy Advance SP screen showing a Game Boy Camera picture, and the 160 × 144 picture recovered from it](docs/before-after.png)

[English](#english) · [Español](#español)

## English

### Why

Getting pictures off a Game Boy Camera usually means extra hardware: a cartridge reader to dump the save, or a microcontroller pretending to be a Game Boy Printer, plus a cable for the link port. Revelador GB only needs what you already have in your pocket.

| | What you need |
|---|---|
| Cartridge dump | Cartridge reader/flasher + computer |
| Printer emulation | Microcontroller + link cable + computer |
| **Revelador GB** | **The Game Boy you already have + a phone** |

### How it works / Cómo funciona

![How it works: phone photo, zoom on the LCD, pixel grid locked onto the screen, average colour of each cell, the 4 tones, and the recovered 160 × 144 picture](docs/how-it-works.png)

### What it does

- Finds the screen's pixel grid on its own, with no corners to mark, and corrects perspective and lens curvature.
- Sorts each pixel into one of the 4 tones and gives you the 128 × 112 picture or the full 160 × 144 screen, in the palette you choose.
- Also takes a full 160 × 144 screenshot of any screen (games, menus, title screens): it finds the four edges of the screen against the plain border around it (the black margin of a GBA, the lens of a Game Boy), dark edges included. On repeating backgrounds (bricks, tiles), pixels lightened by a reflection are fixed from the other copies of the same 8 × 8 tile.
- On a Game Boy Color, the camera can catch the red, green and blue stripes inside each pixel. Then it reads every pixel across its whole width, so a photo taken at a slant still gets the right tones.
- On a Game Boy Color without its own light, the light usually falls off across the screen. With an album picture, it measures that light on the frame, whose drawing is known, and takes it out before reading the tones. The frame also tells it whether it is reading the pixels off their centres.
- On IPS screens with the pixel grid turned off, it follows the panel's own pixels, which are finer (on a GBA SP IPS each Game Boy pixel is 3 × 3 of them), to get the shape of the screen right and find the album frame. It looks for them where the picture has detail, not only in the middle.
- Game Boy pixels are square, so if the grid it finds is not, it tries the square one. This happens on a GBA SP with its original front light (AGS-001), whose own lines run a little closer together than the rows of pixels, and on IPS screens where only the vertical lines between pixels show. With the front light, it also reads every pixel so that the lines weigh the same on all of them.
- If the pixel grid only shows in part of the screen (the screen is too small or blurred in the photo), it warns you that the result may be misplaced.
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

Game Boy Camera pictures in the album frame are the most reliable case: in the tests they come out very close to the original, though some pixels can be one tone off. Screenshots of games and menus, the original Game Boy Color and the GBA SP with front light are newer and can still fail:

- **Original Game Boy Color:** there is a lighter column just outside the right edge of the screen, and it can shift a screenshot one column. Move it back with the D-pad. The top row, shaded by the lens, and very dark areas can come out one tone off.
- **Overexposed backlit screens:** if the light tones burn out to white in the photo, they can't be told apart.
- **IPS screens where no grid at all shows** (neither the Game Boy's nor the panel's own pixels), and photos taken at a strong angle or turned by about 10°: the grid may not be found, or the result may come out misplaced. The app warns you when the grid only covers part of the screen.
- **IPS screens where only the vertical lines between pixels show:** the grid is weak, and the reading can drift on one side of the picture. The app warns you.
- **Reflections or shadows on part of a camera picture:** light that falls off across the whole screen is measured on the album frame and taken out, but a reflection or a shadow that only touches the picture can turn whole areas one tone off.
- **Very small or blurred screens** in the photo (less than about 6 phone pixels per Game Boy pixel): get closer.

### Feedback welcome

If a photo doesn't come out right, please [open an issue with the photo template](https://github.com/bignumber4/revelador-gb/issues/new/choose): attach the original phone photo and say which console and screen you used. If you also have the exact picture (from a cartridge dump, a printer emulator or an emulator), add it: it lets us measure the result pixel by pixel. Those cases are what help most to improve it.

## Español

### Por qué

Sacar las fotos de una Game Boy Camera suele exigir hardware extra: un lector de cartuchos para volcar la partida, o un microcontrolador que se hace pasar por la Game Boy Printer, más un cable para el puerto link. Revelador GB solo necesita lo que ya llevas en el bolsillo.

| | Qué necesitas |
|---|---|
| Volcado del cartucho | Lector/grabador de cartuchos + ordenador |
| Emulación de impresora | Microcontrolador + cable link + ordenador |
| **Revelador GB** | **La Game Boy que ya tienes + un móvil** |

### Qué hace

- Encuentra sola la rejilla de píxeles de la pantalla, sin marcar esquinas, y corrige la perspectiva y la curvatura de la lente.
- Clasifica cada píxel en uno de los 4 tonos y devuelve la foto de 128 × 112 o la pantalla completa de 160 × 144, con la paleta que elijas.
- También hace un pantallazo completo de 160 × 144 de cualquier pantalla (juegos, menús, pantallas de título): encuentra los cuatro bordes de la pantalla contra el fondo liso que la rodea (el margen negro de una GBA, el cristal de una Game Boy), también cuando los bordes son oscuros. En fondos que se repiten (ladrillos, baldosas), los píxeles que un reflejo ha aclarado se corrigen con las demás copias del mismo bloque de 8 × 8.
- En una Game Boy Color, la cámara puede captar las franjas roja, verde y azul de cada píxel. Entonces lee cada píxel a lo ancho entero, y una foto hecha algo de lado también saca bien los tonos.
- En una Game Boy Color sin luz propia, la luz suele caer de un lado a otro de la pantalla. Con una foto del álbum, la mide en el marco, cuyo dibujo se conoce, y la descuenta antes de leer los tonos. El marco también le dice si está leyendo los píxeles descentrados.
- En pantallas IPS con la rejilla de píxeles apagada, se guía por los píxeles propios del panel, que son más finos (en una IPS de GBA SP cada píxel de Game Boy son 3 × 3 de ellos), para sacar bien la forma de la pantalla y encontrar el marco del álbum. Los busca donde la foto tiene detalle, no solo en el centro.
- Los píxeles de la Game Boy son cuadrados, así que, si la rejilla que encuentra no lo es, prueba la cuadrada. Pasa en una GBA SP con su luz frontal de serie (AGS-001), cuyas propias líneas van un poco más juntas que las filas de píxeles, y en pantallas IPS en las que solo se ven las líneas verticales entre píxeles. Con la luz frontal, además, lee cada píxel de forma que las líneas pesen lo mismo en todos.
- Si la rejilla de píxeles solo se ve en una parte de la pantalla (pantalla muy pequeña o borrosa en la foto), te avisa de que el resultado puede salir mal colocado.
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

Las fotos de la Game Boy Camera con el marco del álbum son el caso más fiable: en las pruebas salen muy parecidas al original, aunque algunos píxeles pueden salir un tono desviados. Los pantallazos de juegos y menús, la Game Boy Color original y la GBA SP con luz frontal son más recientes y todavía pueden fallar:

- **Game Boy Color original:** justo fuera del borde derecho de la pantalla hay una columna más clara, que puede desplazar un pantallazo una columna. Se recoloca con la cruceta. La fila de arriba, que el cristal sombrea, y las zonas muy oscuras pueden salir un tono desviadas.
- **Pantallas retroiluminadas sobreexpuestas:** si los tonos claros se queman en blanco en la foto, no se pueden distinguir.
- **Pantallas IPS en las que no se ve ninguna rejilla** (ni la de la Game Boy ni la de los píxeles del propio panel), y fotos muy de lado o giradas unos 10°: puede no encontrar la rejilla o salir mal colocada. La app avisa cuando la rejilla solo cubre una parte de la pantalla.
- **Pantallas IPS en las que solo se ven las líneas verticales entre píxeles:** la rejilla es débil y la lectura puede desviarse en un lado de la foto. La app te avisa.
- **Reflejos o sombras sobre una parte de la foto de la cámara:** la luz que cae de un lado a otro de la pantalla se mide en el marco del álbum y se descuenta, pero un reflejo o una sombra que solo toca la foto puede dejar zonas enteras con un tono desviado.
- **Pantallas muy pequeñas o borrosas** en la foto (menos de unos 6 píxeles del móvil por píxel de Game Boy): acércate más.

### Se agradecen las pruebas

Si una foto no sale bien, [abre una issue con la plantilla de fotos](https://github.com/bignumber4/revelador-gb/issues/new/choose): adjunta la foto original del móvil e indica qué consola y pantalla usaste. Si además tienes la imagen exacta (de un volcado del cartucho, un emulador de impresora o un emulador), añádela: permite medir el resultado píxel a píxel. Esos casos son los que más ayudan a mejorarlo.

## Community / Comunidad

- [Game Boy Camera Club (Discord)](https://gameboycamera.club/)
- [Game Boy Camera Gallery](https://github.com/HerrZatacke/gb-printer-web), to organise and edit your pictures once they're out / para organizar y editar tus fotos una vez extraídas.
- [Awesome Game Boy Camera and Game Boy Printer projects](https://github.com/Raphael-Boichot/Awesome-Game-Boy-Camera-and-Game-Boy-Printer-projects)

## Development / Desarrollo

`index.html` is generated: edit the files in `src/` and run `node build.js` (Node, no dependencies). That writes the test version, `beta/index.html`, served at https://bignumber4.github.io/revelador-gb/beta/. `node build.js --stable` publishes it as `index.html`, and `node build.js --check` tells whether both pages are up to date. The files in `src/core/` are pieces of one script, joined in the order listed in `src/page.html`.

`index.html` se genera: edita los archivos de `src/` y ejecuta `node build.js` (Node, sin dependencias). Así se escribe la versión de pruebas, `beta/index.html`, que se sirve en https://bignumber4.github.io/revelador-gb/beta/. `node build.js --stable` la publica como `index.html`, y `node build.js --check` dice si las dos páginas están al día. Los archivos de `src/core/` son trozos de un mismo script, que se juntan en el orden de `src/page.html`.

## License / Licencia

Copyright (C) 2026 bignumber4

This program is free software, released under the GNU General Public License, version 3 or (at your option) any later version. See [LICENSE](LICENSE).

Es software libre, publicado bajo la Licencia Pública General de GNU, versión 3 o (a tu elección) cualquier versión posterior. Consulta [LICENSE](LICENSE).

The example photo in `docs/` shows the author, who agreed to its use. / La foto de ejemplo de `docs/` es del autor, que autoriza su uso.
