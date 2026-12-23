"""Photographs scanned trees from 64 directions into one sheet per tree. Run inside Blender.

Set SRC to a folder of Poly Haven .blend files (1k) and OUT to a folder for the raw EXR sheets.
"""
import json
import math
import os
import random

import bpy
from mathutils import Matrix, Vector

SRC = os.environ.get('TREE_SRC') or globals().get('SRC')
OUT = os.environ.get('TREE_OUT') or globals().get('OUT')
ONLY = os.environ.get('TREE_ONLY', '').split(',') if os.environ.get('TREE_ONLY') else globals().get('ONLY')
GRID = 8
CELL = (128, 256)
FILL = 0.96
# (file, object, stretch, copies). Nested, turned copies of a loose scan make a dense alpine spruce.
SAPLING = 'fir_sapling_medium'
TREES = {
    'spruce_a': (SAPLING, f'{SAPLING}_a_LOD1', 1.55, 4),
    'spruce_b': (SAPLING, f'{SAPLING}_b_LOD1', 1.7, 4),
    'spruce_c': (SAPLING, f'{SAPLING}_a_LOD1', 1.3, 2),
    'fir': ('fir_tree_01', 'fir_tree_01_a_LOD0', 1, 1),
    'beech': (None, 'beech', 1, 1),
    'maple': (None, 'maple', 1, 1),
}
# No scan of an alpine broadleaf tree is free to use, so these are grown here.
# (height, crown radius, height of the lowest leaves, clumps, leaf size, linear leaf colour)
GROWN = {
    'beech': (21, 6.6, 2.6, 150, 0.34, (0.040, 0.092, 0.016)),
    'maple': (16, 6.2, 2.2, 120, 0.42, (0.058, 0.112, 0.020)),
}


def direction(i, j):
    """Centre of a hemi-octahedral cell, in y-up game space."""
    ex, ey = ((i + 0.5) / GRID * 2 - 1, (j + 0.5) / GRID * 2 - 1)
    x, z = (ex + ey) / 2, (ex - ey) / 2
    return Vector((x, 1 - abs(x) - abs(z), z)).normalized()


def setup():
    s = bpy.data.scenes.get('impostors') or bpy.data.scenes.new('impostors')
    for o in list(s.collection.objects):
        s.collection.objects.unlink(o)
    s.render.engine = 'CYCLES'
    # The first GPU run compiles kernels for many minutes; the CPU needs seconds per sheet.
    s.cycles.device = 'CPU'
    s.cycles.samples = 16
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 0
    s.cycles.transparent_max_bounces = 12
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = GRID * CELL[0], GRID * CELL[1]
    s.render.resolution_percentage = 100
    s.world = s.world or bpy.data.worlds.new('impostors')
    s.world.light_settings.distance = 0.35
    layer = s.view_layers[0]
    layer.use_pass_diffuse_color = layer.use_pass_normal = layer.use_pass_ambient_occlusion = True
    image = s.render.image_settings
    if hasattr(image, 'media_type'):
        image.media_type = 'MULTI_LAYER_IMAGE'
    image.file_format = 'OPEN_EXR_MULTILAYER'
    image.color_depth = '16'
    cam = bpy.data.objects.new('impostor_cam', bpy.data.cameras.new('impostor_cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = GRID * 2
    cam.data.clip_end = 100
    cam.location = (GRID / 2, GRID, 50)
    s.collection.objects.link(cam)
    s.camera = cam
    return s


def paint(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*color, 1)
    return m


def grow(name):
    """A trunk with limbs that carry rounded clumps of leaves, denser towards the outside of the crown."""
    height, radius, low, clumps, leaf, color = GROWN[name]
    rnd = random.Random(name)
    verts, faces, slots = [], [], []

    def limb(a, b, ra, rb):
        axis = (b - a).normalized()
        u = axis.orthogonal().normalized()
        w = axis.cross(u)
        base = len(verts)
        for centre, r in ((a, ra), (b, rb)):
            verts.extend(centre + (u * math.cos(t * math.pi / 3) + w * math.sin(t * math.pi / 3)) * r for t in range(6))
        faces.extend((base + t, base + (t + 1) % 6, base + 6 + (t + 1) % 6, base + 6 + t) for t in range(6))
        slots.extend([0] * 6)

    top = Vector((0, 0, height * 0.72))
    limb(Vector((0, 0, 0)), Vector((0, 0, low + 1)), radius * 0.062, radius * 0.05)
    limb(Vector((0, 0, low + 1)), top, radius * 0.05, radius * 0.012)
    middle = (height + low) / 2
    for k in range(clumps):
        z = 1 - 2 * (k + 0.5) / clumps
        turn = k * 2.39996 + rnd.uniform(-0.3, 0.3)
        # Broad shoulders and a rounded top.
        girth = math.sqrt(max(0, 1 - z * z)) ** 0.8 * (1 if z < 0 else 1 - 0.18 * z)
        reach = rnd.uniform(0.55, 0.92)
        size = radius * rnd.uniform(0.16, 0.27)
        centre = Vector((math.cos(turn) * girth * radius * reach, math.sin(turn) * girth * radius * reach, middle + z * (height - low) / 2 * rnd.uniform(0.80, 0.93)))
        if k % 6 == 0:
            limb(Vector((0, 0, min(max(low, centre.z * 0.7), top.z))), centre, radius * 0.02, radius * 0.006)
        shade = 1 + rnd.randrange(3)
        for _ in range(230):
            out = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.25, 0.8))).normalized()
            at = centre + Vector((out.x, out.y, out.z * 0.72)) * size * rnd.uniform(0.75, 1.08)
            face = (out + Vector((rnd.gauss(0, 0.45), rnd.gauss(0, 0.45), rnd.gauss(0.2, 0.45)))).normalized()
            u = face.orthogonal().normalized()
            u.rotate(Matrix.Rotation(rnd.uniform(0, 6.28), 3, face))
            w = face.cross(u)
            s = leaf * rnd.uniform(0.6, 1.1)
            base = len(verts)
            verts.extend((at - u * s, at - w * s * 0.6, at + u * s, at + w * s * 0.6))
            faces.append((base, base + 1, base + 2, base + 3))
            slots.append(shade)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(paint(f'{name}_bark', (0.09, 0.075, 0.058)))
    for k, gain in enumerate((0.78, 1.0, 1.25)):
        mesh.materials.append(paint(f'{name}_leaf{k}', [c * gain for c in color]))
    mesh.polygons.foreach_set('material_index', slots)
    return bpy.data.objects.new(name, mesh)


def load(folder, name):
    if folder is None:
        return bpy.data.objects.get(name) or grow(name)
    if name not in bpy.data.objects:
        with bpy.data.libraries.load(f'{SRC}/{folder}/{folder}.blend', link=False) as (_, dst):
            dst.objects = [name]
    return bpy.data.objects[name]


def sheet(scene, key, folder, name, stretch, turns):
    mesh = load(folder, name).data
    pts = [v.co for v in mesh.vertices]
    height = max(p.z for p in pts) * stretch
    radius = max(math.hypot(p.x, p.y) for p in pts)
    copies = []
    for j in range(GRID):
        for i in range(GRID):
            v = direction(i, j)
            right = Vector((0, 1, 0)).cross(v).normalized()
            up = v.cross(right)
            half = height / 2 * math.hypot(v.x, v.z) + radius * v.y
            rows = [Vector((a.x, -a.z, a.y)) for a in (right, up, v)]
            view = Matrix([[*r, 0] for r in rows] + [[0, 0, 0, 1]])
            scale = Matrix.Diagonal((FILL * 0.5 / radius, FILL / half, 1 / half, 1))
            place = Matrix.Translation((i + 0.5, j * 2 + 1, 0)) @ scale @ view @ Matrix.Translation((0, 0, -height / 2))
            for k in range(turns):
                o = bpy.data.objects.new(f'cell_{i}_{j}_{k}', mesh)
                girth = 1 - 0.07 * k
                turn = Matrix.Rotation(k * 2.4, 4, 'Z') @ Matrix.Diagonal((girth, girth, stretch * (1 - 0.04 * k), 1))
                o.matrix_world = place @ turn
                scene.collection.objects.link(o)
                copies.append(o)
    scene.render.filepath = f'{OUT}/{key}.exr'
    bpy.ops.render.render(write_still=True, scene=scene.name)
    for o in copies:
        bpy.data.objects.remove(o)
    return {'height': round(height, 3), 'radius': round(radius, 3)}


scene = setup()
for key, spec in TREES.items():
    if ONLY and key not in ONLY:
        continue
    size = sheet(scene, key, *spec)
    with open(f'{OUT}/{key}.json', 'w') as f:
        json.dump(size, f)
    print(key, size)
