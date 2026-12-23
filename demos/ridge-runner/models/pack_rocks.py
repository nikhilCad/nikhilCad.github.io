"""Shrinks the scan textures for the game: python pack_rocks.py <scan folder> <public/rocks>"""
import json
import sys

import numpy as np
import OpenEXR
from PIL import Image

SRC, OUT = sys.argv[1:3]
for name in json.load(open(f'{OUT}/layers.json')):
    folder = f'{SRC}/{name}/textures/{name}'
    color = Image.open(f'{folder}_diff_1k.jpg').convert('RGB')
    ch = OpenEXR.File(f'{folder}_nor_gl_1k.exr', separate_channels=True).channels()
    n = np.stack([ch[c].pixels.astype(np.float32) for c in 'RGB'], -1)
    normal = Image.fromarray((np.clip(n, 0, 1) * 255 + 0.5).astype(np.uint8))
    for im, suffix in ((color, ''), (normal, '_n')):
        im.convert('RGBA').save(f'{OUT}/{name}{suffix}.webp', quality=86)
    print(name, np.asarray(color).mean((0, 1)).round(), n.mean((0, 1)).round(2))
