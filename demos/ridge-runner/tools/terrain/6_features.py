"""Turns OpenStreetMap features into buildings, a built-up mask, cable cars, waterfalls, roads and railways.

python 6_features.py <osm.json> <public/terrain>. Get osm.json from the Overpass API with 6_features.overpassql.
"""
import heapq
import json
import math
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

SRC, OUT = sys.argv[1:3]
E0, N1 = 2623000, 1176000
# The first 4 km of the tile are a cross-fade of two places, so nothing is placed there.
LO, HI = 4000, 23990
N, S = 2048, 4


def game(p):
    """WGS84 to LV95 (swisstopo approximation), then to metres in the game tile."""
    a = (p['lat'] * 3600 - 169028.66) / 10000
    b = (p['lon'] * 3600 - 26782.5) / 10000
    e = 2600072.37 + 211455.93 * b - 10938.51 * b * a - 0.36 * b * a * a - 44.54 * b**3
    n = 1200147.07 + 308807.95 * a + 3745.25 * b * b + 76.63 * a * a - 194.56 * b * b * a + 119.79 * a**3
    return e - E0, N1 - n


def inside(p):
    return LO < p[0] < HI and LO < p[1] < HI


def box(pts):
    """Smallest rectangle around a footprint: centre, half sizes and direction of the long side."""
    p = np.array(pts)
    best = None
    for q, r in zip(p[:-1], p[1:]):
        t = math.atan2(r[1] - q[1], r[0] - q[0])
        c, s = math.cos(t), math.sin(t)
        u, v = p[:, 0] * c + p[:, 1] * s, -p[:, 0] * s + p[:, 1] * c
        w, d = np.ptp(u) / 2, np.ptp(v) / 2
        if best is None or w * d < best[0]:
            mu, mv = (u.max() + u.min()) / 2, (v.max() + v.min()) / 2
            best = (w * d, mu * c - mv * s, mu * s + mv * c, w, d, t)
    _, x, z, w, d, t = best
    return (x, z, w, d, t % math.pi) if w >= d else (x, z, d, w, (t + math.pi / 2) % math.pi)


KINDS = {'house': 0, 'barn': 1, 'block': 2, 'hall': 3}


def kind_of(tag, area):
    if tag in ('barn', 'shed', 'cabin', 'farm_auxiliary', 'hut', 'stable'):
        return 'barn'
    if tag in ('industrial', 'warehouse', 'hangar', 'roof', 'garage', 'garages', 'service', 'retail') or area > 1400:
        return 'hall'
    return 'block' if tag in ('apartments', 'hotel', 'commercial', 'office', 'school', 'hospital') or area > 420 else 'house'


def height_of(tags, kind, area, seed):
    if 'building:levels' in tags:
        try:
            return float(tags['building:levels'].split(';')[0]) * 2.9 + 0.6
        except ValueError:
            pass
    base = {'house': 5.6, 'barn': 3.4, 'block': 11, 'hall': 6}[kind]
    if kind == 'hall' and area < 60:
        base = 2.8
    return base * (0.85 + 0.4 * seed)


items = json.load(open(SRC))['elements']
image = Image.new('L', (N * S, N * S))
draw = ImageDraw.Draw(image)
px = N * S / 24000
rows, cables, falls, roads, rails = [], [], [], [], []
for e in items:
    tags = e.get('tags', {})
    if e['type'] == 'node':
        p = game(e)
        if inside(p):
            digits = ''.join(ch for ch in tags.get('height', '') if ch.isdigit())
            falls.append({'at': [round(v) for v in p], 'height': int(digits or 0), 'name': tags.get('name', '')})
        continue
    pts = [game(p) for p in e['geometry']]
    line = [[round(v, 1) for v in p] for p in pts]
    if 'landuse' in tags and all(map(inside, pts)):
        draw.polygon([(x * px, z * px) for x, z in pts], fill=140)
    elif 'aerialway' in tags and len(pts) > 1 and all(map(inside, pts)) and math.dist(pts[0], pts[-1]) > 300:
        cables.append({'kind': tags['aerialway'], 'name': tags.get('name', ''), 'line': line})
    elif 'highway' in tags:
        if all(map(inside, pts)):
            roads.append({'kind': tags['highway'], 'line': line})
    elif 'railway' in tags and not tags.get('tunnel') and not tags.get('service') and all(map(inside, pts)):
        rails.append(line)
for e in items:
    tags = e.get('tags', {})
    if 'building' not in tags or len(e['geometry']) < 4:
        continue
    pts = [game(p) for p in e['geometry']]
    if not all(map(inside, pts)):
        continue
    x, z, w, d, t = box(pts)
    if w * d * 4 < 24 or d < 1.5:
        continue
    kind = kind_of(tags['building'], w * d * 4)
    h = height_of(tags, kind, w * d * 4, (x * 7.31 + z * 3.17) % 1)
    rows.append((x, z, t, w, d, h, KINDS[kind]))
    draw.polygon([(a * px, b * px) for a, b in pts], fill=255)



def route(*stops):
    """Shortest way along the main roads, for convoys."""
    links = {}
    for r in roads:
        for p, q in zip(r['line'][:-1], r['line'][1:]):
            p, q = tuple(p), tuple(q)
            links.setdefault(p, []).append((q, math.dist(p, q)))
            links.setdefault(q, []).append((p, math.dist(p, q)))
    near = [min(links, key=lambda p: math.dist(p, s)) for s in stops]
    path = [near[0]]
    for a, b in zip(near[:-1], near[1:]):
        heap, seen, back = [(0, a)], {}, {}
        cost = {a: 0}
        while heap:
            d, p = heapq.heappop(heap)
            if p in seen:
                continue
            seen[p] = d
            if p == b:
                break
            for q, w in links[p]:
                if d + w < cost.get(q, math.inf):
                    cost[q], back[q] = d + w, p
                    heapq.heappush(heap, (d + w, q))
        leg = [b]
        while leg[-1] != a:
            leg.append(back[leg[-1]])
        path += leg[-2::-1]
    return path


routes = {'grindelwald': route((9401, 7827), (12406, 11257), (21500, 12100))}
rows.sort(key=lambda r: (r[0] // 750, r[1] // 750))
dt = np.dtype([('x', '<u2'), ('z', '<u2'), ('yaw', '<u2'), ('w', 'u1'), ('d', 'u1'), ('h', 'u1'), ('kind', 'u1')])
out = np.zeros(len(rows), dt)
for i, (x, z, t, w, d, h, k) in enumerate(rows):
    out[i] = (round(x * 2), round(z * 2), round(t / math.pi * 65535), min(round(w * 4), 255), min(round(d * 4), 255), min(round(h * 4), 255), k)
out.tofile(f'{OUT}/buildings.bin')

built = np.asarray(image, np.float32).reshape(N, S, N, S).mean((1, 3))
built = np.maximum(built, nd.gaussian_filter(built, 1.2))
masks = np.asarray(Image.open(f'{OUT}/masks.png').convert('RGB')).copy()
masks[..., 2] = np.clip(built, 0, 255).astype(np.uint8)
Image.fromarray(masks).save(f'{OUT}/masks.png')
json.dump({'cables': cables, 'falls': falls, 'roads': roads, 'rails': rails, 'routes': routes}, open(f'{OUT}/features.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'buildings', len(cables), 'cables', len(falls), 'falls', len(roads), 'roads', len(rails), 'rails')
