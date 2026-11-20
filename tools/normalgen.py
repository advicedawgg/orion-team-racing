#!/usr/bin/env python3
"""python3 tools/normalgen.py [--force] [name ...]

Derives a tileable tangent-space normal map from each shipped albedo texture (assets/tex/<name>.jpg →
assets/tex/n/<name>.jpg) for the ULTRA surfaces in src/trackmesh.js (SURF). No generation, no network:
height = the picture's luminance at three scales (fine grain + the stones/ripples + a little of the big shapes),
slopes by wrap-around differences so the result tiles exactly like its albedo, OpenGL convention (green = +V,
which is what three.js expects). Roads are written at 1024 px, everything else at 512 px.

  python3 tools/normalgen.py            every texture in LIST that has no normal map yet
  python3 tools/normalgen.py --force    redo them all
  python3 tools/normalgen.py sand mud   just these
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / 'assets' / 'tex'
# name: (output size, strength, invert height) — strength is slope gain; tuned by eye on shots (DESIGN.md "Quality")
LIST = {
    'road_beach': (1024, 2.2, False), 'road_ice': (1024, 1.6, False), 'road_volcano': (1024, 2.4, False),
    'road_castle': (1024, 2.8, False), 'road_jungle': (1024, 2.0, False), 'road_bedroom': (1024, 1.4, False),
    'sand': (512, 1.8, False), 'grass': (512, 1.6, False), 'snow': (512, 1.4, False), 'rock_volcanic': (512, 2.6, False),
    'jungle': (512, 1.6, False), 'carpet': (512, 1.5, False), 'castle_floor': (512, 2.6, False), 'mud': (512, 2.2, False),
    'quilt': (512, 2.0, False), 'wood': (512, 1.6, False),
}

def blur_wrap(a, sigma):
    """Gaussian blur with wrap-around edges (the texture tiles)."""
    h, w = a.shape
    pad = int(sigma * 3) + 2
    t = np.pad(a, pad, mode='wrap')
    im = Image.fromarray(np.clip(t * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sigma))
    return np.asarray(im, dtype=np.float32)[pad:pad + h, pad:pad + w] / 255.0

def make(name, size, strength, invert):
    src = ROOT / f'{name}.jpg'
    if not src.exists():
        print('skip (no albedo):', name); return
    im = Image.open(src).convert('RGB').resize((size, size), Image.LANCZOS)
    rgb = np.asarray(im, dtype=np.float32) / 255.0
    lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    if invert: lum = 1.0 - lum
    k = size / 512.0
    hgt = 0.5 * blur_wrap(lum, 0.8 * k) + 1.0 * blur_wrap(lum, 2.5 * k) + 0.8 * blur_wrap(lum, 7.0 * k)
    dx = (np.roll(hgt, -1, axis=1) - np.roll(hgt, 1, axis=1)) * 0.5     # d/du (u = right)
    dy = (np.roll(hgt, -1, axis=0) - np.roll(hgt, 1, axis=0)) * 0.5     # d/drow (row = down = -v)
    s = strength * 14.0 * k
    nx, ny, nz = -dx * s, dy * s, np.ones_like(hgt)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    out = np.stack([nx / ln, ny / ln, nz / ln], axis=-1) * 0.5 + 0.5
    dst = ROOT / 'n' / f'{name}.jpg'
    dst.parent.mkdir(exist_ok=True)
    Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(dst, quality=80, subsampling=0)
    print(f'{name}: {size}px strength {strength} → {dst.relative_to(ROOT.parent.parent)} ({dst.stat().st_size // 1024} KB)')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    for name in (args or LIST):
        if name not in LIST: print('unknown:', name); continue
        if not force and not args and (ROOT / 'n' / f'{name}.jpg').exists(): continue
        make(name, *LIST[name])
