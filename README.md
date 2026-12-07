# Monkijote

*Monkey + Quijote.* 
100 monos tecleando al azar en vivo, en pixel art. La página detecta palabras reales que escriben de casualidad y en "La ley" muestra la matemática real del teorema de los infinitos monos, según cómo interactúes con la sala: banana, molestar, llamar al jefe, velocidad. También tiene eventos al azar (dormidos, apagón, gritadera, bostezo contagioso, tos…) con sonido.

**Verla:** https://ch1-ch3.github.io/Monkijote/

**En local:** `node tools/serve.mjs` y abrir http://localhost:8138 (los módulos JS no cargan con doble clic en `index.html`).

**Tests:** `node tests/<archivo>.mjs` (Node 18 o más).

**La granja (modo incremental, en construcción):** `juego.html` (en local, http://localhost:8138/juego.html). `?vel=100` acelera el tiempo; `?nueva` empieza sin lo guardado.

## Créditos

- Sonidos: detalle completo y licencias en [`assets/sonidos/CREDITOS.md`](assets/sonidos/CREDITOS.md). Los gritos, shhh, bostezos, toses y el carraspeo son de autores de [Pixabay](https://pixabay.com/) (Licencia de contenido de Pixabay), recortados y procesados para esta página. El resto es CC0, CC BY 2.5 o de dominio público (Wikimedia Commons, BigSoundBank, Kenney).
- Fuente: la licencia está en `assets/fonts/`.
