"""Gera os ícones do PWA (glifo genérico de rota com marcador; sem logotipos de marca).

Uso: python3 scripts/gerar-icones.py   (requer Pillow)
Saída: dist/icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png.
O arquivo dist/icons/icon.svg é a versão vetorial equivalente, mantida à mão.
"""
from pathlib import Path

from PIL import Image, ImageDraw

GREEN = (29, 87, 53, 255)      # #1D5735
GOLD = (241, 190, 73, 255)     # #F1BE49
WHITE = (255, 255, 255, 255)
BASE = 512                      # coordenadas de desenho (iguais às do SVG)
SCALE = 4                       # superamostragem para bordas suaves
OUT = Path(__file__).resolve().parent.parent / 'dist' / 'icons'


def bezier(p0, p1, p2, p3, steps=80):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def draw_icon(maskable=False):
    s = SCALE
    img = Image.new('RGBA', (BASE * s, BASE * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, BASE * s, BASE * s], fill=GREEN)
        # Zona segura do ícone adaptável: o glifo ocupa ~70% do centro.
        k, off = 0.7, BASE * 0.15
    else:
        d.rounded_rectangle([0, 0, BASE * s - 1, BASE * s - 1], radius=112 * s, fill=GREEN)
        k, off = 1.0, 0

    def P(x, y):
        return ((off + x * k) * s, (off + y * k) * s)

    # Caminho tracejado (rota) entre a origem e o marcador.
    # Traços com pontas arredondadas: carimba círculos ao longo da curva nos trechos "ligados".
    path = bezier((140, 392), (250, 400), (170, 250), (300, 238), steps=600)
    dash, gap, width = 20, 42, 24
    walked, prev = 0.0, path[0]
    for q in path:
        walked += ((q[0] - prev[0]) ** 2 + (q[1] - prev[1]) ** 2) ** 0.5
        prev = q
        if walked % (dash + gap) <= dash and 34 < walked < 330:
            cx, cy = P(*q)
            rr = width / 2 * k * s
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=WHITE)

    # Origem: círculo branco com miolo verde.
    r = 40 * k * s
    cx, cy = P(140, 392)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=WHITE)
    r2 = 16 * k * s
    d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=GREEN)

    # Marcador de destino (gota) dourado.
    pin_cx, pin_cy, pin_r = 340, 170, 82
    cx, cy = P(pin_cx, pin_cy)
    pr = pin_r * k * s
    d.polygon([P(pin_cx - 70, pin_cy + 44), P(pin_cx + 70, pin_cy + 44), P(pin_cx, pin_cy + 160)], fill=GOLD)
    d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], fill=GOLD)
    hr = 32 * k * s
    d.ellipse([cx - hr, cy - hr, cx + hr, cy + hr], fill=GREEN)
    return img


def save(img, name, size):
    img.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    normal, mask = draw_icon(False), draw_icon(True)
    save(normal, 'icon-192.png', 192)
    save(normal, 'icon-512.png', 512)
    save(mask, 'icon-maskable-512.png', 512)
    save(mask.convert('RGB'), 'apple-touch-icon.png', 180)
    print('Ícones gerados em', OUT)


if __name__ == '__main__':
    main()
