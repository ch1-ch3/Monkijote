# F10: recorta el arte de Gemini (Arte/*.jpg, fondo verde o gris claro) y arma las hojas del juego.
#   python tools/arte_gemini.py            -> assets/arte/{mono.webp, mono_pelo.png, jefe.webp, fondo.webp, arte.json}
#   python tools/arte_gemini.py --revisar  -> además, una hoja de control en progreso/F10_hojas.png
# Los originales de Arte/ no van al repo; las hojas recortadas sí (son las que usa la página).
import json, sys, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda n: os.path.join(ROOT, 'Arte', n + '.jpg')
OUT = os.path.join(ROOT, 'assets', 'arte')

# Hojas de origen: banda (y0, y1) y columnas (x0, x1) en píxeles del original.
Y = '1796214209632'   # grito, salto y teclado roto (6 × 3)
B = '1796207931232'   # banana (4 × 2)
YB = [(0, 400), (400, 790), (790, 1184)]
YC = [[(164, 620), (731, 1186), (1302, 1755), (1857, 2314), (2428, 2897), (2985, 3436)],
      [(180, 611), (750, 1188), (1351, 1640), (1941, 2220), (2464, 2865), (3017, 3371)],
      [(176, 615), (793, 1188), (1370, 1767), (1949, 2344), (2521, 2922)]]
BB = [(0, 590), (590, 1184)]
BC = [[(37, 739), (871, 1574), (1925, 2556), (2648, 3340)], [(142, 754), (893, 1504), (1554, 2115), (2530, 3246)]]
y = lambda r, c: (Y, YB[r], YC[r][c])
b = lambda r, c: (B, BB[r], BC[r][c])

# Estados del juego (mismo orden que js/sprites.js) -> cuadros. Lo que todavía no tiene arte propio usa la pose más
# parecida (se reemplaza cuando llegue): dormir, aplaudir, estirarse, roto. 'caminar' y 'caido' siguen con el dibujo viejo.
STATES = {
    'teclear':   [y(2, 0), y(2, 1), y(2, 0), y(2, 1)],
    'comer':     [b(0, 3), b(1, 0)],
    'gritar':    [y(1, 0), y(1, 1)],
    'dormir':    [y(2, 0), y(2, 0)],
    'enojado':   [y(2, 2), y(0, 3)],
    'parado':    [y(2, 0)],
    'aplaudir':  [y(1, 5), y(1, 4)],
    'vacio':     ['vacio'],
    'roto':      [y(2, 4), y(2, 3)],
    'estirarse': [y(0, 4), y(1, 1)],
}
FRAMES = max(len(v) for v in STATES.values())
CH = 190                 # alto de cada cuadro de la hoja (px); el ancho sale de la proporción
CW = 200
DESK_X = 128             # desde esta columna, en un cuadro con los brazos arriba, solo hay escritorio
SUELO = CH - 4           # los pies del escritorio y la silla quedan en esta fila
DER = CW - 6             # el borde derecho del escritorio queda en esta columna

def key_verde(a):
    g = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    alpha = np.clip((45 - g) / 25, 0, 1)                 # borde suave
    out = a.copy().astype(float)
    spill = np.clip(g, 0, None) * (alpha > 0)             # le saca el verde que se coló en el borde
    out[..., 1] -= spill * 0.85
    return np.dstack([np.clip(out, 0, 255), alpha * 255]).astype(np.uint8)

def recorte(src, band, cols):
    im = np.array(Image.open(A(src)).convert('RGB')).astype(int)
    (y0, y1), (x0, x1) = band, cols
    rgba = key_verde(im[y0:y1, max(0, x0 - 20):x1 + 20])
    img = Image.fromarray(rgba, 'RGBA')
    a = np.array(img.getchannel('A')) > 128
    # se queda con la mancha más grande (saca cáscaras voladoras y migas lejos del mono)
    ys, xs = np.nonzero(a)
    return img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

def medidas(img):
    a = np.array(img.getchannel('A')) > 128
    h = a.shape[0]
    low = a[int(h * 0.80):]                               # patas del escritorio, ruedas de la silla
    xs = np.nonzero(low.any(0))[0]
    return xs.min(), xs.max(), h

ESCALA = {}  # escala por hoja de origen: dentro de una hoja, Gemini dibuja todos los cuadros del mismo tamaño

def escala_de(src, ancho_base):
    if src not in ESCALA:
        ref = {Y: y(2, 0), B: b(0, 3)}[src]
        l, r, h = medidas(recorte(*ref))
        ESCALA[src] = ancho_base / (r - l + 1)
    return ESCALA[src]

def normalizar(fr, ancho_base):
    img = recorte(*fr); s = escala_de(fr[0], ancho_base)
    img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)
    l, r, h = medidas(img)
    cell = Image.new('RGBA', (CW, CH))
    cell.alpha_composite(img, (DER - r, SUELO - img.height))
    return cell

def vacio(cell, desde):
    # escritorio sin mono (de un cuadro con los brazos arriba): solo la parte del escritorio; la silla llega con el arte propio
    a = np.array(cell); a[:, :desde, 3] = 0
    return Image.fromarray(a, 'RGBA')

def mascara_pelo(cell):
    # R = pelo (marrón, también las sombras violáceas); G = piel (cara, orejas, manos y pies: rosado claro).
    # Queda afuera la madera (naranja claro), el gris de la silla y el teclado, y la banana.
    a = np.array(cell.convert('RGBA')).astype(float)
    r, g, bl, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    mx, mn = np.maximum(np.maximum(r, g), bl), np.minimum(np.minimum(r, g), bl)
    pelo = (al > 40) & (((r - g >= 14) & (r < 145) & (r - mn >= 16)) | ((mx < 100) & (r - g >= 8) & (bl <= r + 14) & (r - mn >= 8)))
    piel = (al > 40) & ~pelo & (r >= 130) & (r < 215) & (r - g >= 28) & (g - bl > -8) & (g < 150) & (bl < 135)
    yy, xx = np.mgrid[0:r.shape[0], 0:r.shape[1]]
    escritorio = (xx >= DESK_X + 5) & (yy >= 117)           # la madera tiene el mismo color que la piel: se separa por lugar
    pelo &= ~escritorio; piel &= ~escritorio
    z = np.zeros_like(r)
    return Image.fromarray(np.dstack([pelo * 255, piel * 255, z]).astype(np.uint8), 'RGB')

def hojas_mono():
    # todos los cuadros quedan con el mismo ancho de silla + escritorio (las hojas de origen tienen escalas distintas)
    ancho = 150
    cells, ref = {}, None
    sheet = Image.new('RGBA', (CW * FRAMES, CH * len(STATES)))
    mask = Image.new('RGB', sheet.size)
    for row, (st, frs) in enumerate(STATES.items()):
        for col, fr in enumerate(frs):
            if fr == 'vacio': cell = vacio(cells[('gritar', 0)], DESK_X)
            else: cell = normalizar(fr, ancho)
            cells[(st, col)] = cell
            sheet.alpha_composite(cell, (col * CW, row * CH))
            if fr != 'vacio': mask.paste(mascara_pelo(cell), (col * CW, row * CH))
    return sheet, mask

# --- jefe (fondo gris claro con baldosas): se borra a partir de los bordes de cada panel ---
J_CAM = '1796213292951'   # caminata de frente (4 × 2)
J_ESP = '1796213295877'   # de espaldas
J_RET = '1796213393396'   # retando
JP = [[(60, 120, 694, 762), (742, 120, 1382, 762), (1428, 120, 2054, 762), (2100, 120, 2732, 762)],
      [(60, 820, 694, 1462), (742, 820, 1382, 1462), (1428, 820, 2054, 1462), (2100, 820, 2650, 1462)]]
JEFE = {
    'frente':  [(J_CAM, 0, 1), (J_CAM, 0, 2), (J_CAM, 0, 3), (J_CAM, 0, 2)],
    'espalda': [(J_ESP, 0, 1), (J_ESP, 0, 2), (J_ESP, 0, 3), (J_ESP, 0, 2)],
    'parado':  [(J_CAM, 0, 0)],
    'reta':    [(J_RET, 0, 2), (J_RET, 0, 1)],
}
JH, JW = 200, 140

def sin_fondo_claro(img):
    a = np.array(img.convert('RGB')).astype(int)
    mx, mn = a.max(2), a.min(2)
    claro = (mx > 150) & ((mx - mn) < 28)                 # gris claro casi sin color: pared, piso, sombra
    h, w = claro.shape
    fondo = np.zeros_like(claro)
    stack = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] + [(yy, 0) for yy in range(h)] + [(yy, w - 1) for yy in range(h)]
    while stack:
        yy, xx = stack.pop()
        if 0 <= yy < h and 0 <= xx < w and claro[yy, xx] and not fondo[yy, xx]:
            fondo[yy, xx] = True
            stack += [(yy + 1, xx), (yy - 1, xx), (yy, xx + 1), (yy, xx - 1)]
    alpha = np.where(fondo, 0, 255).astype(np.uint8)
    alpha = np.array(Image.fromarray(alpha).filter(ImageFilter.MinFilter(3)))  # come el halo claro del borde
    out = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), 'RGBA')
    bb = out.getchannel('A').getbbox()
    return out.crop(bb)

def hoja_jefe():
    filas = list(JEFE.items())
    sheet = Image.new('RGBA', (JW * 4, JH * len(filas)))
    for row, (st, frs) in enumerate(filas):
        for col, (src, r, c) in enumerate(frs):
            im = Image.open(A(src))
            f = im.width / 2816
            box = tuple(round(v * f) for v in JP[r][c])
            fig = sin_fondo_claro(im.crop(box))
            s = (JH - 6) / 600 * f                        # misma escala para todos los cuadros (la figura mide ~600 px en el original)
            fig = fig.resize((max(1, round(fig.width * s)), max(1, round(fig.height * s))), Image.LANCZOS)
            sheet.alpha_composite(fig, (col * JW + (JW - fig.width) // 2, row * JH + JH - 3 - fig.height))
    return sheet, [k for k, _ in filas]

# --- fondo: la pantalla del dibujo queda donde está la pantalla del juego (x 30–470, y 0–105 en 640×360) ---
def fondo(escala=3):
    im = Image.open(A('1796213005722')).convert('RGB')
    s = 440 / 2214 * escala                                 # ancho de la pantalla del dibujo -> 440 px lógicos
    big = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    ox, oy = round(30 * escala - 704 * s), round(-45 * escala)
    W, H = 640 * escala, 118 * escala                       # solo la pared: el piso lo dibuja el juego
    out = Image.new('RGB', (W, H))
    out.paste(big, (ox, oy))
    falta = W - (ox + big.width)
    if falta > 0:                                           # el borde derecho se completa espejando los racks
        tira = big.crop((big.width - falta, 0, big.width, big.height)).transpose(Image.FLIP_LEFT_RIGHT)
        out.paste(tira, (ox + big.width, oy))
    return out

def main():
    os.makedirs(OUT, exist_ok=True)
    mono, pelo = hojas_mono()
    mono.save(os.path.join(OUT, 'mono.webp'), quality=92, method=6)
    pelo.save(os.path.join(OUT, 'mono_pelo.png'), optimize=True)
    jefe, jstates = hoja_jefe()
    jefe.save(os.path.join(OUT, 'jefe.webp'), quality=92, method=6)
    fondo().save(os.path.join(OUT, 'fondo.webp'), quality=90, method=6)
    meta = {'mono': {'cw': CW, 'ch': CH, 'suelo': SUELO, 'der': DER, 'estados': list(STATES), 'cuadros': {k: len(v) for k, v in STATES.items()}},
            'jefe': {'cw': JW, 'ch': JH, 'estados': jstates, 'cuadros': {k: len(v) for k, v in JEFE.items()}},
            'fondo': {'escala': 3, 'alto': 118}}
    with open(os.path.join(OUT, 'arte.json'), 'w', encoding='utf-8') as f: json.dump(meta, f, indent=1)
    if '--revisar' in sys.argv:
        bg = Image.new('RGBA', (max(mono.width, jefe.width), mono.height + jefe.height), (90, 100, 120, 255))
        bg.alpha_composite(mono, (0, 0)); bg.alpha_composite(jefe, (0, mono.height))
        bg.save(os.path.join(ROOT, 'progreso', 'F10_hojas.png'))
        Image.fromarray(np.array(pelo)).save(os.path.join(ROOT, 'progreso', 'F10_pelo.png'))
    print('ok', mono.size, jefe.size)

if __name__ == '__main__':
    main()
