# Cada pueblo, una luz

Postal navideña animada creada para el concurso **«Postales de Navidad con IA»** de **CyL Digital 2026** (Junta de Castilla y León).

Treinta y un pueblos de la provincia de León se encienden sobre un paisaje nevado, colocados según su situación real en el mapa y unidos por guirnaldas de luces. Después, cada pueblo se deshace en puntos de luz que viajan hasta formar la **catedral de León**. Al completarse se enciende la estrella de Belén y llega la felicitación.

> Vídeo final: MP4 horizontal, 1920×1080, 29 s, con música.

## Qué hay en la animación

| Segundos | Qué pasa |
|---|---|
| 0 - 7 | Los 31 pueblos se encienden con su nombre, unidos por guirnaldas con bombillas. Aparecen símbolos navideños de fondo (bolas, campana, copo, regalo, árbol y la caravana de los Reyes Magos) y frases navideñas. |
| 7 - 20 | Cada pueblo se deshace en puntos de luz que vuelan hacia una parte de la catedral. |
| 16 - 20 | Se forma la catedral y las vidrieras se tiñen de colores. |
| 20,5 | Destello, estrella de Belén y campanada. |
| 23 - 29 | Mensaje final: «Feliz Navidad · Cada pueblo, una luz». |

## Tecnologías

- **Three.js** (WebGL): partículas, cámara, halo, post-procesado con *bloom*.
- **JavaScript** y **Vite**: código y servidor de desarrollo.
- **Canvas 2D**: la silueta de la catedral y de cada pueblo se dibujan por código y se convierten en miles de puntos objetivo.
- **Puppeteer** + **ffmpeg**: captura fotograma a fotograma (30 fps) y montaje del MP4.
- **Python** + **NumPy**: síntesis de la música (caja de música sobre «Noche de paz»).

La animación es **determinista**: `render(t)` depende solo del tiempo, así que se puede grabar sin tirones y siempre sale igual.

## Estructura

```
postal-navidad-leon/
├─ index.html          Texto final, frases y estilos
├─ src/
│  ├─ main.js          Escena, línea de tiempo, partículas, cámara
│  └─ silhouette.js    Catedral, pueblos y símbolos navideños (a puntos)
├─ public/
│  ├─ musica.wav       Música (generada con tools/make_music.py)
│  └─ fondo.jpg        Fondo generado con IA (Gemini), opcional
├─ tools/make_music.py Sintetizador de la música
├─ capture.mjs         Graba los fotogramas en ./frames
└─ package.json
```

## Cómo ejecutarlo

Necesitas [Node.js](https://nodejs.org/). Para generar el vídeo también [ffmpeg](https://ffmpeg.org/).

```bash
cd postal-navidad-leon
npm install
npm run dev
```

Abre la URL que muestre Vite (normalmente `http://localhost:5173`) y **toca la pantalla de inicio**: el navegador no deja sonar el audio hasta el primer clic.

### Ajustes

En la parte superior de `src/main.js`:

| Constante | Para qué sirve |
|---|---|
| `N` | Número de partículas de la catedral |
| `BODY_BRIGHT`, `GLASS_BRIGHT`, `BLOOM` | Brillo de la piedra, de las vidrieras y del resplandor |
| `SYMBOLS`, `SYMBOL_BRIGHT` | Símbolos navideños de fondo (activar, desactivar, intensidad) |
| `PHRASES` | Frases del principio y sus tiempos |
| `GEO` | Los 31 pueblos con latitud y longitud **aproximadas** |
| `T_DONE` | Segundo en que se completa la catedral |

El texto final se edita en `index.html`.

## Generar el vídeo

Con `npm run dev` en marcha, en otra terminal:

```bash
npm run capture
ffmpeg -framerate 30 -i frames/f_%04d.png -i public/musica.wav -t 29 \
  -c:v libx264 -pix_fmt yuv420p -crf 18 -c:a aac -shortest postal.mp4
```

`capture.mjs` genera unos 870 PNG de 1920×1080 en `frames/` (puede tardar un buen rato porque renderiza por software). Si falla, se puede grabar el navegador a pantalla completa con OBS.

## Regenerar la música

```bash
pip install numpy
python tools/make_music.py
```

Escribe `public/musica.wav` (29 s).

## Uso de inteligencia artificial

Este proyecto se hizo con ayuda de IA, que se declara en la memoria del concurso:

- **Gemini** (Google): imagen de fondo del paisaje nevado. Prompt: *«Paisaje nocturno de la provincia de León en Navidad: campos nevados, cielo estrellado azul marino, montañas lejanas y pueblos diminutos con luces cálidas, atmósfera mágica y serena, sin personas, sin texto, composición horizontal 16:9, centro despejado»*.
- **Claude** (Anthropic): asistente de ideas y de programación. Ayudó a escribir el código de la animación y el script de la música, siguiendo mis instrucciones y revisiones.

La idea, la dirección artística, la elección de los pueblos, los textos finales, las pruebas y el montaje son del autor.

## Créditos y derechos

- Música: sintetizada por código sobre la melodía de «Noche de paz» (Franz Xaver Gruber, 1818), de dominio público. No se usan grabaciones de terceros.
- La silueta de la catedral está dibujada por código, tomando una fotografía solo como referencia visual.
- Librerías de código abierto: Three.js, Vite, Puppeteer.
- Fondo generado con Gemini; no contiene personas, texto ni marcas.

## Autor

**Iván García Fernández** · CyL Digital 2026

## Licencia

Código bajo licencia MIT.