# Model credits
- `jet.glb`, `cockpit.glb`, `f16.blend`, `aggressor_*.jpg`: converted from the FlightGear F-16, https://github.com/NikolaiVChr/f16, GPL-2.0. Authors are in `F16-AUTHORS.txt`, the licence is in `LICENSE-F16-GPL-2.0.txt`.
- Altimeter in the cockpit: FlightGear fgdata, https://gitlab.com/flightgear/fgdata, GPL-2.0.

Rebuild with a local copy of the F-16 repository (put the fgdata `Aircraft/Instruments-3d/altimeter` folder inside it):

```
F16_SRC=<f16 repo> F16_LIVERY=<f16 repo>/Models/Liveries/Block50/91-0352.png Blender -b --factory-startup -P models/build_f16.py
```

# Trees and rocks
Scans from Poly Haven (https://polyhaven.com), licence CC0: fir_tree_01, fir_sapling_medium, boulder_01, namaqualand_boulder_03, namaqualand_boulder_04, rock_moss_set_01, rock_face_01, rock_face_02, mountainside.

Beech and maple are grown by `bake_impostors.py`; set `TREE_ONLY=beech,maple` to bake only those.

Rebuild from a folder that holds each asset in its own subfolder (1k .blend plus textures):

```
TREE_SRC=<scans> TREE_OUT=<exr folder> Blender -b --factory-startup -P models/bake_impostors.py
python models/pack_impostors.py <exr folder> public/plants
TREE_SRC=<scans> ROCK_OUT=public/rocks Blender -b --factory-startup -P models/build_rocks.py
python models/pack_rocks.py <scans> public/rocks
```
