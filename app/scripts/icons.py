"""Shuttle Park app icons (12-08). Run from app/:  python scripts/icons.py

Source: lobby/icons/mwg-512.png (the web app icon). Writes the launcher icons for both apps:
  main/res      - Shuttle Park (prod)
  staging/res   - the same art with a yellow TEST band, so the test app is easy to tell apart on the phone
Adaptive icon: the art fills the 108dp foreground; the launcher mask keeps the middle (racket head and shuttle).
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT.parent / 'lobby' / 'icons' / 'mwg-512.png'
RES = ROOT / 'android' / 'app' / 'src'
DENSITY = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def band(img):
    """Yellow TEST band across the lower part (inside the adaptive-icon safe zone)."""
    img = img.copy()
    w, h = img.size
    d = ImageDraw.Draw(img)
    top, bottom = int(h * .60), int(h * .76)
    d.rectangle([0, top, w, bottom], fill=(255, 214, 10, 255))
    try:
        font = ImageFont.truetype('arialbd.ttf', int((bottom - top) * .78))
    except OSError:
        font = ImageFont.load_default()
    box = d.textbbox((0, 0), 'TEST', font=font)
    d.text(((w - (box[2] - box[0])) / 2 - box[0], top + (bottom - top - (box[3] - box[1])) / 2 - box[1]), 'TEST', fill=(16, 23, 29, 255), font=font)
    return img


def masked(img, size, radius):
    img = img.resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def write(art, res):
    for name, k in DENSITY.items():
        folder = res / f'mipmap-{name}'
        folder.mkdir(parents=True, exist_ok=True)
        legacy = round(48 * k)
        masked(art, legacy, legacy * .18).save(folder / 'ic_launcher.png')
        masked(art, legacy, legacy / 2).save(folder / 'ic_launcher_round.png')
        art.resize((round(108 * k),) * 2, Image.LANCZOS).save(folder / 'ic_launcher_foreground.png')


art = Image.open(SRC).convert('RGBA')
write(art, RES / 'main' / 'res')
write(band(art), RES / 'staging' / 'res')
print('icons written')
