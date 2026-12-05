# Recorta del arte de Gemini (Arte/aviones_gemini.jpg, la hoja de aviones de papel) el avión común (el dardo) y el avión
# súper (el de alas de jet), saca el fondo verde y los guarda en assets/arte/ (la escena los gira según hacia dónde vuelan).
#   python tools/aviones_gemini.py
from PIL import Image
import os
raiz = os.path.join(os.path.dirname(__file__), '..')
im = Image.open(os.path.join(raiz, 'Arte', 'aviones_gemini.jpg')).convert('RGB')
f = im.size[0] / 2000  # las cajas están medidas sobre la hoja a 2000 de ancho
CAJAS = {'avion_comun': ((80, 105, 460, 215), 64), 'avion_super': ((600, 680, 910, 1010), 84)}
for nombre, (caja, ancho) in CAJAS.items():
    c = im.crop(tuple(round(v * f) for v in caja)); w, h = c.size; px = c.load()
    out = Image.new('RGBA', (w, h)); po = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            verde = g > 90 and g > r + 18 and g > b + 18   # el fondo y las rayitas de movimiento (verde claro)
            po[x, y] = (0, 0, 0, 0) if verde else (r, g, b, 255)
    out = out.crop(out.getbbox())
    out = out.resize((ancho, max(1, round(out.size[1] * ancho / out.size[0]))), Image.LANCZOS)
    a = out.split()[3].point(lambda v: 255 if v > 110 else 0); out.putalpha(a)  # sin semitransparencias
    po = out.load()
    for y in range(out.size[1]):
        for x in range(out.size[0]):
            r, g, b, al = po[x, y]
            if al and g > r + 8 and g > b + 8: po[x, y] = (40, 44, 58, 255)  # borde verdoso del fondo → contorno oscuro
    out.save(os.path.join(raiz, 'assets', 'arte', nombre + '.png')); print(nombre, out.size)
