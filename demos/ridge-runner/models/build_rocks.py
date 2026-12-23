"""Reduces scanned rocks to game size and writes rocks.glb plus texture layers. Run inside Blender."""
import json
import os

import bpy
from mathutils import Matrix

SRC = os.environ.get('TREE_SRC') or globals().get('SRC')
OUT = os.environ.get('ROCK_OUT') or globals().get('OUT')
ROCKS = [
    ('boulder_01', 'boulder_01_LOD3'),
    ('namaqualand_boulder_03', 'namaqualand_boulder_03_LOD3'),
    ('namaqualand_boulder_04', 'namaqualand_boulder_04_LOD3'),
    ('rock_moss_set_01', 'rock_moss_set_01_rock04'),
    ('rock_moss_set_01', 'rock_moss_set_01_rock02'),
    ('rock_face_01', 'rock_face_01'),
    ('rock_face_02', 'rock_face_02'),
    ('mountainside', 'mountainside_LOD3'),
]
LEVELS = {'near': 520, 'far': 90}

os.makedirs(OUT, exist_ok=True)
layers = []
made = []
for i, (folder, name) in enumerate(ROCKS):
    if name not in bpy.data.objects:
        with bpy.data.libraries.load(f'{SRC}/{folder}/{folder}.blend', link=False) as (_, dst):
            dst.objects = [name]
    if folder not in layers:
        layers.append(folder)
    for level, tris in LEVELS.items():
        mesh = bpy.data.objects[name].data.copy()
        o = bpy.data.objects.new(f'rock{i}_{level}', mesh)
        bpy.context.scene.collection.objects.link(o)
        size = max(o.dimensions) or 1
        mid = [(min(v.co[k] for v in mesh.vertices) + max(v.co[k] for v in mesh.vertices)) / 2 for k in range(2)]
        mesh.transform(Matrix.Diagonal((1 / size, 1 / size, 1 / size, 1)) @ Matrix.Translation((-mid[0], -mid[1], 0)))
        mod = o.modifiers.new('reduce', 'DECIMATE')
        mod.ratio = tris / max(1, sum(len(p.vertices) - 2 for p in mesh.polygons))
        mod.use_collapse_triangulate = True
        o['layer'] = layers.index(folder)
        made.append(o)

bpy.ops.object.select_all(action='DESELECT')
for o in made:
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=f'{OUT}/rocks.glb',
    use_selection=True,
    export_apply=True,
    export_materials='NONE',
    export_extras=True,
    export_yup=True,
)
with open(f'{OUT}/layers.json', 'w') as f:
    json.dump(layers, f)
print([(o.name, len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons)) for o in made])
for o in made:
    bpy.data.objects.remove(o)
