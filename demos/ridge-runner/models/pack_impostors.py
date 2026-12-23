"""Turns the raw EXR sheets into the webp files the game loads: python pack_impostors.py <exr folder> <public/plants>"""
import json
import math
import os
import sys

import numpy as np
import OpenEXR
from PIL import Image
from scipy import ndimage as nd

SRC, OUT = sys.argv[1:3]
GRID, CW, CH, FILL = 8, 128, 256, 0.96
os.makedirs(OUT, exist_ok=True)


def cell_dir(i, j):
    ex, ey = (i + 0.5) / GRID * 2 - 1, (j + 0.5) / GRID * 2 - 1
    x, z = (ex + ey) / 2, (ex - ey) / 2
    v = np.array([x, 1 - abs(x) - abs(z), z])
    return v / np.linalg.norm(v)


def planes(path):
    ch = {}
    for part in OpenEXR.File(path, separate_channels=True).parts:
        ch.update({f'{part.name()}|{k}': c for k, c in part.channels.items()})

    def get(tag, names):
        found = [next(k for k in ch if tag.replace(' ', '') in k.replace(' ', '') and k.endswith('.' + n)) for n in names]
        return np.stack([np.nan_to_num(ch[k].pixels.astype(np.float32)) for k in found], -1)

    alpha = np.clip(get('Combined', 'A')[..., 0], 0, 1)
    return alpha, get('Diffuse Color', 'RGB'), get('Normal', 'XYZ'), get('Ambient Occlusion', 'RGB').mean(-1)


known = f'{OUT}/trees.json'
sizes = json.load(open(known)) if os.path.exists(known) else {}
for name in sorted(f[:-4] for f in os.listdir(SRC) if f.endswith('.exr')):
    size = json.load(open(f'{SRC}/{name}.json'))
    sizes[name] = size
    alpha, color, normal, ao = (np.flipud(p) for p in planes(f'{SRC}/{name}.exr'))
    out = np.zeros_like(normal)
    for j in range(GRID):
        for i in range(GRID):
            cell = (slice(j * CH, (j + 1) * CH), slice(i * CW, (i + 1) * CW))
            v = cell_dir(i, j)
            right = np.cross([0, 1, 0], v)
            right /= np.linalg.norm(right)
            up = np.cross(v, right)
            half = size['height'] / 2 * math.hypot(v[0], v[2]) + size['radius'] * v[1]
            # Undoes the squash that fitted the tree into its cell.
            basis = np.stack([right * FILL * 0.5 / size['radius'], up * FILL / half, v / half])
            n = normal[cell] @ basis
            n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
            # Bent outwards from the trunk, so the crown is lit as one volume.
            yy, xx = np.mgrid[0:CH, 0:CW]
            px = ((xx + 0.5) / CW * 2 - 1)[..., None]
            py = ((yy + 0.5) / CH * 2 - 1)[..., None]
            round_ = px * right + 0.5 * py * up + np.sqrt(np.clip(1 - px * px, 0, 1)) * v + np.array([0, 0.25, 0])
            round_ /= np.linalg.norm(round_, axis=-1, keepdims=True)
            m = 0.5 * n + 0.5 * round_
            out[cell] = m / (np.linalg.norm(m, axis=-1, keepdims=True) + 1e-6)
    solid = alpha > 0.4
    fill = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    w = np.maximum(alpha, 1e-3)
    color = np.clip(color / w[..., None], 0, 1)[tuple(fill)]
    ao = np.clip(ao / w, 0, 1)[tuple(fill)]
    ao = np.clip(ao / np.percentile(ao[solid], 92), 0, 1)
    out = out[tuple(fill)]
    rgba = np.dstack([np.where(color < 0.0031308, color * 12.92, 1.055 * color ** (1 / 2.4) - 0.055), alpha])
    nrm = np.dstack([out * 0.5 + 0.5, ao])
    for suffix, a, q in (('', rgba, 86), ('_n', nrm, 88)):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
        im.save(f'{OUT}/{name}{suffix}.webp', quality=q, alpha_quality=90, exact=True, method=4)
    print(name, size, 'cover', round(float(solid.mean()), 3), 'albedo', color[solid].mean(0).round(3), 'ao', round(float(ao[solid].mean()), 2))
json.dump(sizes, open(known, 'w'))
