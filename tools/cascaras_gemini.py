# Recorta del arte de Gemini (Arte/1796207931232.jpg, la hoja de la banana del chimpancé) la cáscara en el piso y la
# que vuela por el aire, saca el fondo verde y las guarda chicas en assets/arte/ (la escena las escala).
#   python tools/cascaras_gemini.py
from PIL import Image
import sys, os
raiz = os.path.join(os.path.dirname(__file__), '..')
im = Image.open(os.path.join(raiz, 'Arte', '1796207931232.jpg')).convert('RGB')
CAJAS = {'cascara_piso': (2520, 990, 2730, 1112), 'cascara_vuela': (1945, 600, 2100, 745)}
for nombre, caja in CAJAS.items():
    c = im.crop(caja); w, h = c.size; px = c.load()
    out = Image.new('RGBA', (w, h)); po = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            verde = g > 90 and g > r + 18 and g > b + 18
            po[x, y] = (0, 0, 0, 0) if verde else (r, g, b, 255)
    bb = out.getbbox(); out = out.crop(bb)
    ancho = 40 if nombre == 'cascara_piso' else 30
    out = out.resize((ancho, max(1, round(out.size[1] * ancho / out.size[0]))), Image.LANCZOS)
    # sin semitransparencias: o se ve o no (pixel art)
    a = out.split()[3].point(lambda v: 255 if v > 110 else 0); out.putalpha(a)
    # borde verdoso que quedó del fondo: pasa a contorno marrón oscuro (como el del arte)
    po = out.load()
    for y in range(out.size[1]):
        for x in range(out.size[0]):
            r, g, b, al = po[x, y]
            if al and g > r - 10 and g > b + 10 and r < 200: po[x, y] = (58, 38, 18, 255)
    out.save(os.path.join(raiz, 'assets', 'arte', nombre + '.png')); print(nombre, out.size)
