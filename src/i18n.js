// Interface text in Spanish and English. The language comes from ?lang= or #es / #en, then the
// viewer's last choice, then the browser's languages (Spanish family -> es, anything else -> en).
// It runs right after the markup so the page is translated before the large core script loads.
(() => {
  'use strict';
  const I18N = {
    es: {
      docTitle: "Revelador de Game Boy Camera",
      lede: "Haz una foto a la pantalla de tu Game Boy mientras muestra una imagen de la Game Boy Camera. La reconstruyo píxel a píxel, lista para compartir: con una buena foto sale muy parecida a la original, aunque no siempre exacta.",
      inTitle: "Foto de la pantalla",
      tipsTitle: "Para una buena lectura",
      tip1: "Abre la foto en el álbum de la cámara, con su marco.",
      tip2: "Fotografía la pantalla de frente y que ocupe buena parte del encuadre.",
      tip3: "Evita reflejos. Con pantalla retroiluminada sale mejor.",
      tip4: "Usa la foto original del móvil, no una captura ni una reenviada por mensajería.",
      noPhoto: "Sin foto",
      takePhoto: "Hacer foto",
      openGallery: "Abrir galería",
      outTitle: "Imagen recuperada",
      sizePx: "{0} × {1} píxeles",
      whatToSave: "Qué guardar",
      viewPhoto: "Foto",
      viewFull: "Pantalla completa",
      colors: "Colores",
      palGray: "Grises",
      palDmg: "DMG",
      palPocket: "Pocket",
      palOrig: "Como en la foto",
      dpadFrame: "Mover el encuadre un píxel",
      moveUp: "Mover arriba",
      moveLeft: "Mover a la izquierda",
      moveRight: "Mover a la derecha",
      moveDown: "Mover abajo",
      nudgeHint: "Si ves el marco cortado por un lado, mueve el encuadre un píxel con la cruceta.",
      rotate: "Girar 90°",
      doubt: "Marcar píxeles dudosos",
      invert: "Invertir tonos",
      share: "Compartir",
      downloadPng: "Descargar PNG",
      savePng: "Guardar PNG",
      pngSize: "Tamaño del PNG",
      scale1: "Tamaño original",
      scale4: "Ampliada ×4",
      scale8: "Ampliada ×8",
      shareNote: "Para mensajería es mejor la versión ampliada: algunas apps estropean las imágenes muy pequeñas.",
      shareFallback: "Este navegador no deja compartir archivos directamente, así que lo he descargado. Compártelo desde tu galería o tus archivos.",
      shareTitle: "Foto de Game Boy Camera",
      saveUnavailable: "Aquí no se pueden guardar archivos. Abre esta página en el navegador o en un ordenador para guardar la foto.",
      saveBusy: "Ya hay una confirmación abierta: respóndela y vuelve a intentarlo.",
      saveTooLarge: "La imagen es demasiado grande para guardarla aquí: elige un tamaño menor.",
      saveFailed: "No se ha podido guardar la foto.",
      openEditor: "Ajustar las esquinas a mano",
      edTitle: "Ajuste manual de esquinas",
      edHint: "Toca cerca de una esquina y arrastra: se mueve con tu dedo sin quedar tapada. La lupa muestra la esquina activa. Coloca cada esquina en el borde exterior de la imagen de 160 × 144.",
      dpadCorner: "Mover la esquina activa",
      cornerUp: "Esquina arriba",
      cornerLeft: "Esquina a la izquierda",
      cornerRight: "Esquina a la derecha",
      cornerDown: "Esquina abajo",
      activeCorner: "Esquina activa: {0}",
      cornerTL: "superior izquierda",
      cornerTR: "superior derecha",
      cornerBR: "inferior derecha",
      cornerBL: "inferior izquierda",
      apply: "Aplicar",
      cancel: "Cancelar",
      howTitle: "Cómo funciona",
      how1: "Busca la rejilla de píxeles de la pantalla por su periodicidad, así que no hace falta marcar esquinas. Corrige la perspectiva y la curvatura de la lente.",
      how2: "Reconoce el marco del álbum por sus formas grandes (las bandas y los agujeros de la película): con ellas coloca la foto, sabe hacia dónde está girada y limpia esas partes del marco; los detalles se leen de la foto. Si no hay marco, se guía por el tramado de 4 × 4 de la Game Boy Camera.",
      how2b: "Con juegos y menús busca los cuatro bordes de la pantalla contra el fondo liso que la rodea (el negro de una GBA, el cristal de una Game Boy), así que captura la pantalla entera, también sus bordes oscuros. Si el juego tiene fondo negro y se confunde con ese borde, centra lo que se ve.",
      how2c: "Si el fondo de un juego es un dibujo que se repite (ladrillos, baldosas), los píxeles que un reflejo ha aclarado se corrigen con las demás copias del mismo bloque de 8 × 8.",
      how3: "Lee cada píxel en su centro y lo clasifica en uno de los 4 tonos, compensando la iluminación desigual. Una red neuronal pequeña, dentro de la propia página, ayuda donde un reflejo confunde los tonos. Funciona con cualquier paleta.",
      how4: "Todo se procesa en tu móvil: la foto no sale del dispositivo.",
      how5: "Si la pantalla muestra subpíxeles de color muy marcados (GBC sin modificar, algunas IPS), acércate más o desenfoca un poco: el resultado mejora.",
      license: "Software libre con licencia GPL-3.0.",
      source: "Código fuente en GitHub",
      stepPyramid: "Preparando la imagen",
      stepLattice: "Buscando la rejilla de píxeles",
      stepPlacement: "Localizando la foto dentro del marco",
      stepClassify: "Leyendo los 4 tonos",
      opening: "Abriendo la foto",
      openFailed: "No he podido abrir ese archivo. Prueba con una foto JPG, PNG o HEIC de la galería.",
      processFailed: "Algo ha fallado al procesar la foto ({0}). Prueba con otra foto o ajusta las esquinas a mano.",
      noGrid: "Sin rejilla",
      noGridMsg: "No encuentro la rejilla de píxeles. Acércate más, haz la foto de frente y sin reflejos, o marca las esquinas a mano.",
      printing: "Imprimiendo",
      noAlbum: "Pantalla completa (160 × 144), con sus bordes. Si era una foto del álbum, comprueba que el marco se vea entero en la foto.",
      edgesMsg: "No he encontrado bien la rejilla de píxeles y he colocado la imagen por los bordes de la pantalla: es una lectura aproximada, puede salir algo desplazada o con tonos cambiados. Puedes moverla con la cruceta o repetir la foto.",
      retakeTitle: "Para repetir la foto",
      retake1: "Acércate: que la pantalla ocupe al menos medio encuadre.",
      retake2: "Ponte de frente, con el móvil paralelo a la pantalla.",
      retake3: "Evita los reflejos: inclina un poco la consola o apaga la luz de encima.",
      retake4: "Enfoca tocando la pantalla de la consola en el visor.",
      retakeBtn: "Repetir la foto",
      weakGridMsg: "La rejilla de píxeles solo se ve en una parte de la pantalla, así que la imagen puede salir mal colocada. Acércate más, enfoca bien y evita los reflejos, o marca las esquinas a mano.",
      doubtMsg: "Hay zonas con lectura dudosa (reflejos o poca nitidez). Activa «Marcar píxeles dudosos» para verlas.",
      qClean: "Lectura limpia",
      qGood: "Lectura buena",
      qDoubt: "Lectura con dudas",
      albumFound: "Foto del álbum encontrada",
      moving: "Moviendo el encuadre",
      rotating: "Girando",
      readingCorners: "Leyendo con tus esquinas",
    },
    en: {
      docTitle: "Revelador GB: Game Boy Camera photo recovery",
      lede: "Take a photo of your Game Boy screen while it shows a Game Boy Camera picture. It's rebuilt pixel by pixel, ready to share: with a good photo it comes out very close to the original, though not always exact.",
      inTitle: "Photo of the screen",
      tipsTitle: "For a clean read",
      tip1: "Open the picture in the camera's album, with its frame.",
      tip2: "Shoot the screen head-on and let it fill a good part of the frame.",
      tip3: "Avoid reflections. Backlit screens work best.",
      tip4: "Use the original photo from your phone, not a screenshot or one forwarded through a messaging app.",
      noPhoto: "No photo",
      takePhoto: "Take photo",
      openGallery: "Open gallery",
      outTitle: "Recovered image",
      sizePx: "{0} × {1} pixels",
      whatToSave: "What to save",
      viewPhoto: "Picture",
      viewFull: "Full screen",
      colors: "Colors",
      palGray: "Grays",
      palDmg: "DMG",
      palPocket: "Pocket",
      palOrig: "As in the photo",
      dpadFrame: "Move the frame by one pixel",
      moveUp: "Move up",
      moveLeft: "Move left",
      moveRight: "Move right",
      moveDown: "Move down",
      nudgeHint: "If the frame looks cut off on one side, shift it by one pixel with the D-pad.",
      rotate: "Rotate 90°",
      doubt: "Mark uncertain pixels",
      invert: "Invert tones",
      share: "Share",
      downloadPng: "Download PNG",
      savePng: "Save PNG",
      pngSize: "PNG size",
      scale1: "Original size",
      scale4: "Enlarged ×4",
      scale8: "Enlarged ×8",
      shareNote: "For messaging apps, pick an enlarged size: some apps ruin very small images.",
      shareFallback: "This browser can't share files directly, so the image was downloaded. Share it from your gallery or files.",
      shareTitle: "Game Boy Camera picture",
      saveUnavailable: "Files can't be saved here. Open this page in a browser or on a computer to save the picture.",
      saveBusy: "A confirmation is already open: answer it, then try again.",
      saveTooLarge: "The image is too large to save here: choose a smaller size.",
      saveFailed: "The picture couldn't be saved.",
      openEditor: "Set the corners by hand",
      edTitle: "Manual corner adjustment",
      edHint: "Touch near a corner and drag: it moves with your finger without hiding under it. The magnifier shows the active corner. Place each corner on the outer edge of the 160 × 144 image.",
      dpadCorner: "Move the active corner",
      cornerUp: "Corner up",
      cornerLeft: "Corner left",
      cornerRight: "Corner right",
      cornerDown: "Corner down",
      activeCorner: "Active corner: {0}",
      cornerTL: "top left",
      cornerTR: "top right",
      cornerBR: "bottom right",
      cornerBL: "bottom left",
      apply: "Apply",
      cancel: "Cancel",
      howTitle: "How it works",
      how1: "It finds the screen's pixel grid from its repeating pattern, so there are no corners to mark. It corrects perspective and lens curvature.",
      how2: "It recognizes the album frame by its large shapes (the bands and the film's sprocket holes): it uses them to place the picture, tell which way up it is and clean up those parts of the frame; the details are read from the photo. Without a frame, it uses the 4 × 4 dither pattern of the Game Boy Camera.",
      how2b: "With games and menus it looks for the four edges of the screen against the plain surround (the black border of a GBA, the lens of a Game Boy), so it captures the whole screen, dark edges included. If the game has a black background that blends into that border, it centres what it can see.",
      how2c: "If a game's background is a repeating pattern (bricks, tiles), pixels lightened by a reflection are fixed from the other copies of the same 8 × 8 block.",
      how3: "It reads each pixel at its center and sorts it into one of the 4 tones, compensating for uneven lighting. A small neural network, inside the page itself, helps where a reflection confuses the tones. It works with any palette.",
      how4: "Everything runs on your phone: the photo never leaves the device.",
      how5: "If the screen shows strong color subpixels (unmodded GBC, some IPS screens), move closer or defocus slightly: the result improves.",
      license: "Free software under the GPL-3.0 license.",
      source: "Source code on GitHub",
      stepPyramid: "Preparing the image",
      stepLattice: "Looking for the pixel grid",
      stepPlacement: "Locating the picture inside the frame",
      stepClassify: "Reading the 4 tones",
      opening: "Opening the photo",
      openFailed: "That file couldn't be opened. Try a JPG, PNG or HEIC photo from your gallery.",
      processFailed: "Something went wrong while processing the photo ({0}). Try another photo or set the corners by hand.",
      noGrid: "No grid",
      noGridMsg: "The pixel grid wasn't found. Move closer, shoot head-on without reflections, or mark the corners by hand.",
      printing: "Printing",
      noAlbum: "Full screen (160 × 144), edges included. If it was an album picture, check that the whole frame is in the photo.",
      edgesMsg: "The pixel grid wasn't found well, so the picture was placed from the edges of the screen: it is an approximate reading and may be a little off or have some tones wrong. You can move it with the d-pad or retake the photo.",
      retakeTitle: "To retake the photo",
      retake1: "Move closer: let the screen fill at least half the frame.",
      retake2: "Face it head-on, with the phone parallel to the screen.",
      retake3: "Avoid reflections: tilt the console a little or turn off the light above.",
      retake4: "Focus by tapping the console's screen in the viewfinder.",
      retakeBtn: "Retake the photo",
      weakGridMsg: "The pixel grid only shows in part of the screen, so the picture may be misplaced. Move closer, focus and avoid reflections, or mark the corners by hand.",
      doubtMsg: "Some areas are uncertain (reflections or blur). Turn on “Mark uncertain pixels” to see them.",
      qClean: "Clean read",
      qGood: "Good read",
      qDoubt: "Uncertain read",
      albumFound: "Album picture found",
      moving: "Moving the frame",
      rotating: "Rotating",
      readingCorners: "Reading with your corners",
    },
  };
  const ES_FAMILY = ['es', 'ca', 'gl', 'eu', 'ast'];
  const KEY = 'revelador-gb-lang';
  function pick() {
    const m = /[?&]lang=(es|en)\b/.exec(location.search) || /^#(es|en)$/.exec(location.hash);
    if (m) return m[1];
    try { const s = localStorage.getItem(KEY); if (s === 'es' || s === 'en') return s; } catch (e) { /* no storage here */ }
    const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (const l of list) {
      const p = String(l).toLowerCase().split('-')[0];
      if (ES_FAMILY.includes(p)) return 'es';
      if (p === 'en') return 'en';
    }
    return 'en';
  }
  let lang = pick();
  const listeners = [];
  function t(key, ...args) {
    let s = I18N[lang][key];
    if (s == null) s = I18N.es[key];
    if (s == null) return key;
    return s.replace(/\{(\d)\}/g, (_, i) => (args[+i] != null ? String(args[+i]) : ''));
  }
  function apply() {
    document.documentElement.lang = lang;
    document.title = t('docTitle');
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    for (const b of document.querySelectorAll('#lang button')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    for (const f of listeners) { try { f(lang); } catch (e) { /* keep translating the rest */ } }
  }
  function set(l) {
    if ((l !== 'es' && l !== 'en') || l === lang) return;
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) { /* no storage here */ }
    apply();
  }
  for (const b of document.querySelectorAll('#lang button')) b.addEventListener('click', () => set(b.dataset.lang));
  window.addEventListener('hashchange', () => { const m = /^#(es|en)$/.exec(location.hash); if (m) set(m[1]); });
  window.RGBi18n = { t, set, get: () => lang, onChange: (f) => { listeners.push(f); } };
  apply();
})();
