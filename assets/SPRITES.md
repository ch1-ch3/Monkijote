# Formato de hoja de sprites (D3)

La escena no dibuja monos a mano: pide cuadros a `js/sprites.js`. Hoy los monos se generan por código; más adelante se pueden reemplazar por PNG de Gemini **sin tocar el motor ni la escena**.

## Formato fijo
- **Cuadro cuadrado de tamaño constante** (hoy 16×16 px). Un mono + su pedazo de escritorio, con el mono centrado y el escritorio ocupando las 6 filas de abajo.
- **Una fila por estado**, de arriba hacia abajo, en este orden:

| Fila | Estado   | Cuadros | Estado en F1 |
|------|----------|---------|--------------|
| 0    | teclear  | 4       | animado (se alterna con cada letra real) |
| 1    | comer    | 2       | F3: banana (los ~2 s sin teclear; alterna cada 260 ms) |
| 2    | gritar   | 2       | F3: los primeros 0,7 s de "molestar" (manos arriba, boca abierta) |
| 3    | dormir   | 2       | **F4**: cabeza apoyada sobre el teclado, ojos cerrados; el cuadro 1 respira (mono dormido) |
| 4    | enojado  | 2       | F3: molestar (cara roja, cejas, puños que aporrean; alterna con cada letra) |
| 5    | parado   | 1       | quieto (entre teclas) |
| 6    | caminar  | 4       | **F3, fila nueva**: cuerpo entero SIN escritorio (lo usan el jefe y, desde F4, el mono del resbalón) |
| 7    | caido    | 2       | **F4**: cuerpo entero SIN escritorio, boca arriba, pataleando con estrellitas (resbalón) |
| 8    | aplaudir | 2       | **F4**: de pie detrás del escritorio, mira la pantalla; cuadro 0 manos abiertas, 1 manos juntas (mono crítico) |
| 9    | vacio    | 1       | **F4**: escritorio con la silla vacía (mientras el mono camina) |
| 10   | roto     | 2       | **F4**: teclado partido, mono triste; en el cuadro 1 se rasca la cabeza (Paignton) |
| 11   | estirarse | 2      | **F7**: bostezo contagioso. Cuadro 0: ojos cerrados, boca muy abierta, brazos subiendo (manos a la altura de las orejas); cuadro 1: brazos arriba del todo, manos por encima de la cabeza, el cuerpo un píxel más alto. La escena muestra 0 → 1 → 0 según el avance del bostezo |

- Hoja de **4 columnas × 12 filas** (F3 agregó `caminar`; F4 agregó `caido`, `aplaudir`, `vacio` y `roto`; F7 agregó `estirarse`; siempre al final, ninguna fila anterior cambió de lugar). Una hoja externa vieja de 7 filas sigue sirviendo: las filas que le faltan salen de la hoja generada. Los cuadros que sobran en una fila se dejan transparentes. Tamaño total: `4·C × 12·C` px (con C = lado del cuadro).
- Una hoja por variante de pelaje (hoy 6 variantes: marrón, oscuro, gris, beige, negro, rojizo) **+ la variante `BOSS` (= 6), el jefe**: mismo formato, con traje, camisa, corbata roja y maletín en `caminar`.
- `sheet(variante)` devuelve la hoja en uso (para revisarla o exportarla).

## Cómo reemplazar por arte externo
```js
import { registerAtlas } from './sprites.js';
const img = new Image(); img.src = 'assets/mono_marron.png'; await img.decode();
registerAtlas(0, img);   // variante 0 (registerAtlas(BOSS, img) para el jefe)
```
La imagen se escala a 16×16 × (1, 2 o 3) con vecino más cercano según la fila de escritorios. Si el arte final usa otro tamaño de cuadro, solo hay que cambiar `CELL` en `sprites.js` (la hoja tiene que tener 4 columnas de cuadros cuadrados).

## Hoja de objetos (F4)
Mismo formato (cuadros de C×C, 4 columnas, una fila por objeto), generada en `js/sprites.js` y reemplazable con `registerProps(img)`; `propSheet()` la devuelve.

| Fila | Objeto | Cuadros | Uso |
|------|--------|---------|-----|
| 0 | piedra | 1 | Paignton: la saca, la levanta y la baja sobre el teclado (centro del cuadro = la mano) |
| 1 | bollo  | 2 | mono crítico: bollo de papel que gira mientras vuela a la pantalla |
| 2 | ojos   | 2 | corte de luz: ojos en la oscuridad, en la misma posición que en el cuadro del mono; el cuadro 1 parpadea |
| 3 | globo  | 1 | plantilla del globo de diálogo en 3 partes: izquierda (cols 0–4, con la colita), centro (col 8, se estira según el texto) y derecha (cols 11–15). El texto va con la fuente 3×5 de `js/font.js`; cada globo armado queda en caché |

## F10: arte de Gemini (`assets/arte/`)

Lo arma `python tools/arte_gemini.py` desde `Arte/*.jpg` (que no va al repo): `mono.webp` (estados del escritorio, cuadros de 200×190, silla + escritorio de 150 px de ancho, piso en la fila 186), `mono_pelo.png` (rojo = pelo, verde = piel: los 6 pelajes salen por color en `js/arte.js`), `jefe.webp` (frente, espalda, parado, reta; cuadros de 140×200), `fondo.webp` (la pared, 3 px por píxel lógico) y `arte.json`. La escena se dibuja en píxeles reales del dispositivo. `caminar` y `caido` siguen con el dibujo de 16 px hasta que haya arte; `dormir`, `aplaudir`, `vacio`, `roto` y `estirarse` usan la pose más parecida (ver `STATES` en el script).
