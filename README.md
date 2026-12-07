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

### What it does

- Finds the screen's pixel grid on its own, with no corners to mark, and corrects perspective and lens curvature.
- Sorts each pixel into one of the 4 tones and gives you the 128 × 112 picture or the full 160 × 144 screen, in the palette you choose.
- Also takes a full 160 × 144 screenshot of any screen (games, menus, title screens): it finds the four edges of the screen against the plain border around it (the black margin of a GBA, the lens of a Game Boy), dark edges included. On repeating backgrounds (bricks, tiles), pixels lightened by a reflection are fixed from the other copies of the same 8 × 8 tile.
- On a Game Boy Color, the camera can catch the red, green and blue stripes inside each pixel. Then it reads every pixel across its whole width, so a photo taken at a slant still gets the right tones.
- If the pixel grid only shows in part of the screen (the screen is too small or blurred in the photo), it warns you that the result may be misplaced.
- Everything runs in the browser: the photo never leaves your phone.
- A single file, `index.html`, with no dependencies. The interface is in English and Spanish: it follows your phone's language and has an ES/EN switch.

### How to use it

1. Open the picture in the camera's album, with its frame showing. For a screenshot of a game or a menu, just leave it on the screen.
2. Photograph the screen head-on, filling the frame, and avoid reflections. Backlit screens (GBA SP AGS-101, Game Boy Color/Pocket with an IPS mod, etc.) work best. An original Game Boy Color without backlight works too, even with uneven light, but give it plenty of light. With a backlit screen, don't let the light tones burn out to white in the photo: two tones that look equally white can't be told apart. If a screenshot comes out one pixel off, move it with the D-pad.
3. Open https://bignumber4.github.io/revelador-gb/ and load the photo. Use the original photo, not a screenshot or a copy forwarded through a chat app.

**On iPhone,** open it from the link: iOS doesn't run the JavaScript of HTML files saved on the phone. On Android, opening the file in Chrome also works.

### Feedback welcome

It's an early version. If a photo doesn't come out right, please [open an issue](https://github.com/bignumber4/revelador-gb/issues) and attach the original phone photo and say which console and screen you used: those cases are what help most to improve it.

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
- Si la rejilla de píxeles solo se ve en una parte de la pantalla (pantalla muy pequeña o borrosa en la foto), te avisa de que el resultado puede salir mal colocado.
- Todo se procesa en el navegador: la foto no sale del teléfono.
- Es un único archivo, `index.html`, sin dependencias. La interfaz está en español e inglés: sigue el idioma del teléfono y tiene un selector ES/EN.

### Cómo se usa

1. Abre la foto en el álbum de la cámara, con su marco. Para un pantallazo de un juego o un menú, basta con tenerlo en pantalla.
2. Fotografía la pantalla de frente, que ocupe el encuadre, y sin reflejos. Con pantalla retroiluminada (GBA SP AGS-101, Game Boy Color/Pocket con mod IPS, etc.) sale mejor. Una Game Boy Color original, sin luz propia, también funciona aunque la luz no sea uniforme, pero dale bastante luz. Con pantalla retroiluminada, que los tonos claros no se quemen en blanco en la foto: dos tonos que salen igual de blancos no se pueden distinguir. Si un pantallazo sale desplazado un píxel, muévelo con la cruceta.
3. Abre https://bignumber4.github.io/revelador-gb/ y carga la foto. Usa la foto original, no una captura ni una reenviada por una app de mensajería.

**En el iPhone** hay que abrirla desde el enlace: iOS no ejecuta el JavaScript de los archivos HTML guardados en el teléfono. En Android también funciona abriendo el archivo con Chrome.

### Se agradecen las pruebas

Es una versión temprana. Si una foto no sale bien, [abre una issue](https://github.com/bignumber4/revelador-gb/issues) adjuntando la foto original del móvil e indicando qué consola y pantalla usaste: esos casos son los que más ayudan a mejorarlo.

## Community / Comunidad

- [Game Boy Camera Club (Discord)](https://gameboycamera.club/)
- [Game Boy Camera Gallery](https://github.com/HerrZatacke/gb-printer-web), to organise and edit your pictures once they're out / para organizar y editar tus fotos una vez extraídas.
- [Awesome Game Boy Camera and Game Boy Printer projects](https://github.com/Raphael-Boichot/Awesome-Game-Boy-Camera-and-Game-Boy-Printer-projects)

## License / Licencia

Copyright (C) 2026 bignumber4

This program is free software, released under the GNU General Public License, version 3 or (at your option) any later version. See [LICENSE](LICENSE).

Es software libre, publicado bajo la Licencia Pública General de GNU, versión 3 o (a tu elección) cualquier versión posterior. Consulta [LICENSE](LICENSE).

The example photo in `docs/` shows the author, who agreed to its use. / La foto de ejemplo de `docs/` es del autor, que autoriza su uso.
