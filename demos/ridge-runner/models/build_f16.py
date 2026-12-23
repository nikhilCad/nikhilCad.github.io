"""Converts the FlightGear F-16 (GPL-2.0) into jet.glb and cockpit.glb.

F16_SRC=<checkout of github.com/NikolaiVChr/f16> Blender -b --factory-startup -P build_f16.py
"""
import bpy, os, sys, re, time
from mathutils import Matrix, Vector
from math import radians, pi
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from ac3d import tree, load_ac, AXES, ROOT
T0 = time.time()
BODY = Matrix(((0,1,0,0),(-1,0,0,0),(0,0,1,0),(0,0,0,1)))
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
images = {}; mats = {}

def image(path):
    if path not in images:
        img = bpy.data.images.load(path)
        limit = 2048 if 'f16.png' in path or path == os.environ.get('F16_LIVERY') else 1024
        if max(img.size) > limit: img.scale(*(max(1, round(s*limit/max(img.size))) for s in img.size))
        images[path] = img
    return images[path]

def material(m, tex, twosided):
    key = (tuple(round(c,2) for c in m['rgb']), round(m['shi']/16), round(m['trans'],2), tuple(round(c,1) for c in m['emis']), tex, twosided)
    if key in mats: return mats[key]
    b = bpy.data.materials.new((os.path.basename(tex)[:-4] if tex else m['name'].strip() or 'plain')); mats[key] = b
    b.use_nodes = True; n = b.node_tree.nodes['Principled BSDF']; nt = b.node_tree
    n.inputs['Roughness'].default_value = max(0.32, 0.85 - m['shi']/200)
    n.inputs['Base Color'].default_value = (*(min(1,c)**2.2 for c in m['rgb']), 1)
    b.use_backface_culling = not twosided
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(tex)
        nt.links.new(t.outputs['Color'], n.inputs['Base Color'])
        if t.image.depth == 32 and tex != os.environ.get('F16_LIVERY'):
            import numpy as np
            a = np.empty(len(t.image.pixels), np.float32); t.image.pixels.foreach_get(a)
            if a[3::4].min() < 0.9: nt.links.new(t.outputs['Alpha'], n.inputs['Alpha']); b.blend_method='CLIP'
    elif max(m['emis']) > 0.2:
        n.inputs['Emission Color'].default_value = (*m['emis'], 1); n.inputs['Emission Strength'].default_value = 0.6
    if m['trans'] > 0.02: n.inputs['Alpha'].default_value = 1 - m['trans']
    return b

def build(path, M, only=None, hide=(), skin=None):
    ms, objs = load_ac(path); out = []
    for o in objs:
        if o['name'] in hide or (only and not only(o['name'])): continue
        tex = os.path.normpath(os.path.join(os.path.dirname(path), o['tex'])) if o['tex'] else None
        if skin and o['tex'] == 'f16.png': tex = skin
        if tex and not os.path.exists(tex):
            alt = os.path.join(ROOT, 'Models', o['tex']); tex = alt if os.path.exists(alt) else None
        faces=[]; uv=[]; mi=[]; slots=[]; smooth=[]
        for fl, m, rf in o['surfs']:
            if fl & 15 or len({r[0] for r in rf}) < 3: continue
            mat = material(ms[m], tex, bool(fl & 32))
            if mat not in slots: slots.append(mat)
            seen=set(); rr=[r for r in rf if not (r[0] in seen or seen.add(r[0]))]
            faces.append([r[0] for r in rr]); uv += [r[1:] for r in rr]; mi.append(slots.index(mat)); smooth.append(bool(fl & 16))
        if not faces: continue
        me = bpy.data.meshes.new(o['name']); me.from_pydata(o['verts'], [], faces)
        for s in slots: me.materials.append(s)
        me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', smooth)
        if len(me.loops) == len(uv): me.uv_layers.new(name='UVMap').data.foreach_set('uv', [c for p in uv for c in p])
        me.transform(BODY @ M @ AXES @ o['M']); me.validate()
        ob = bpy.data.objects.new(o['name'], me); ob['src'] = o['name']; scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        me.set_sharp_from_angle(angle=radians(min(o['crease'], 50)))
        ob.select_set(False); out.append(ob)
    return out

def join(objs, name, pivot=None):
    objs=[o for o in objs if o]
    if not objs: print('EMPTY', name); return None
    for ob in bpy.context.selected_objects: ob.select_set(False)
    for ob in objs: ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.object; o.name = o.data.name = name
    if pivot:
        p = BODY @ Vector(pivot); o.data.transform(Matrix.Translation(-p)); o.location = p
    o.select_set(False); return o

def bake_ao(targets, samples, dist):
    scene.render.engine='CYCLES'; scene.cycles.device='CPU'; scene.cycles.samples=samples
    scene.world = scene.world or bpy.data.worlds.new('w'); scene.world.light_settings.distance = dist
    for o in targets:
        a = o.data.color_attributes.new('Col','BYTE_COLOR','CORNER'); o.data.color_attributes.active_color = a
        o.data.color_attributes.render_color_index = 0
        o.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in targets: o.select_set(False)

def export(name, objs):
    for o in bpy.data.objects: o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, name), use_selection=True, export_apply=False, export_yup=True,
        export_image_format='WEBP', export_image_quality=88, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False)
    print('[%ds]'%(time.time()-T0), name, os.path.getsize(os.path.join(HERE,name))//1000, 'kB', sum(len(p.vertices)-2 for o in objs for p in o.data.polygons), 'tris', flush=True)

def preview(name, loc, target, lens, hide=()):
    cam = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if cam.name not in scene.collection.objects: scene.collection.objects.link(cam)
    cam.location = loc; cam.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); cam.data.lens = lens; cam.data.clip_start=0.02
    scene.camera = cam
    if not bpy.data.objects.get('sun'):
        s = bpy.data.objects.new('sun', bpy.data.lights.new('sun','SUN')); s.data.energy = 3; s.rotation_euler=(0.7,0.4,0.5); scene.collection.objects.link(s)
        scene.world.use_nodes=True; scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.55,.65,.8,1)
    for o in hide: o.hide_render = True
    scene.render.engine='CYCLES'; scene.cycles.samples=12; scene.cycles.use_denoising=True; scene.view_settings.view_transform='AgX'
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720; scene.render.filepath = os.path.join(HERE, name)
    bpy.ops.render.render(write_still=True)
    for o in hide: o.hide_render = False

# --- exterior ---
F16 = ROOT+'Models/f16.ac'
GEAR = {'ArresterHook','Chute','InternalFrontGearDoor','FrontAftStrut','FrontLowerStrut','FrontTire','FrontUpperStrut','LeftLowerMainStrut','LeftInnerStrut',
  'LeftOuterLowerStrut','LeftOuterUpperStrut','LeftMainTire','LeftUpperMainStrut','RightLowerMainStrut','RightInnerStrut','RightOuterLowerStrut','RightOuterUpperStrut',
  'RightMainTire','RightUpperMainStrut','ExternalFlame','InternalFlame','RNLAF_Tailroot','FanSpinning','FanRHighSpeed','FanRHighSpeed.001','LogoPilotRight','Box','BoxLeft','BoxRight'}
DECAL = lambda n: n.startswith(('FuselageLogo','Vstab','Winglogo')) or n == 'Rect'
LIGHT = lambda n: 'PosLight' in n or 'Formation' in n or 'Strobe' in n
moving = lambda n: 'HorizonTail' in n or 'Aileron' in n or n.startswith('Rudder.') or n.startswith('Canopy')
part = lambda f: build(F16, Matrix(), f, skin=os.environ.get('F16_LIVERY'))
moving_door = 'ExternalFrontGearDoor'
body = part(lambda n: n != moving_door and n not in GEAR and not DECAL(n) and not LIGHT(n) and not moving(n))
hinge = BODY @ Vector((-2.5,0.28,-0.805))
for o in part(lambda n: n == moving_door):
    axis = BODY.to_3x3() @ Vector((0.999843,0.015871,0.007935))
    o.data.transform(Matrix.Translation(hinge) @ Matrix.Rotation(radians(-100),4,axis) @ Matrix.Translation(-hinge)); body.append(o)
parts = dict(
  tail_left=join(part(lambda n: n in('LeftUpperHorizonTail','LeftLowerHorizonTail')), 'tail_left', (5.0,-0.9,0.0)),
  tail_right=join(part(lambda n: n in('RightUpperHorizonTail','RightLowerHorizonTail')), 'tail_right', (5.0,0.9,0.0)),
  aileron_left=join(part(lambda n: n in('LeftUpperAileron','LeftLowerAileron')), 'aileron_left', (1.523,-2.32,0.122)),
  aileron_right=join(part(lambda n: n in('RightUpperAileron','RightLowerAileron')), 'aileron_right', (1.523,2.32,0.122)),
  rudder=join(part(lambda n: n.startswith('Rudder.')), 'rudder'),
  lights=join(part(LIGHT), 'lights'),
  canopy_frame=join(part(lambda n: n in('CanopyFrameInner','CanopyFrame')), 'canopy_frame'),
  glass_out=join(part(lambda n: n in('CanopyBackOutside','CanopyForwardOutside')), 'glass_out'),
)
noz = [o for t,p,M,h in tree('Models/nozzle.xml', Matrix.Translation((4.617,0,0))) for o in build(p,M,hide=h)]
parts['nozzle'] = join(noz, 'nozzle')
crew = [o for t,p,M,h in tree('Models/pilot_externalview.xml') for o in build(p,M)]
crew = join(crew, 'pilot'); d = crew.modifiers.new('d','DECIMATE'); d.ratio = 0.16; bpy.context.view_layer.objects.active=crew; bpy.ops.object.modifier_apply(modifier='d')
parts['pilot'] = crew
W = ROOT+'Models/Armament/Weapons/'
aim9 = join(build(W+'AIM-9M/AIM-9M.ac', Matrix()), 'aim9'); parts['aim9'] = aim9
aim120 = join(build(W+'AIM-120/AIM-120B.ac', Matrix()), 'aim120'); parts['aim120'] = aim120
parts['body'] = join(body, 'body')
for k,o in parts.items():
    v=[o.matrix_world@x.co for x in o.data.vertices]; print(k, len(o.data.polygons), [(round(min(a[i] for a in v),2),round(max(a[i] for a in v),2)) for i in range(3)], [round(c,2) for c in o.location])
aimed=[aim9,aim120]
for o in aimed: o.hide_render=True
bake_ao([parts['body'],crew], 24, 1.2)
jetobjs=[o for o in parts.values()]
export('jet.glb', jetobjs)
scene.world = scene.world or bpy.data.worlds.new('w')
preview('jet_preview.png', (8,13,-2.5), (0,0.8,0), 42)
for o in jetobjs: o.hide_render=True; o.hide_set(False)

# --- cockpit ---
SKIP={'HUDb','HUDc','HUDd','F-16-FS-B10','knee1','knee2','CDU','HSI','PFD'}
DROP=re.compile(r'(_lit|_on|-on)$|^(launch|canopy|dbu_on|eng_fire|active-off|stby-on|tissue)$|B10|^ecm-(1|2|3|4|5|frm|spl)$|^light_epu|_RUN_light')
NAMED={'MFDimage1':'mfd_left','MFDimage2':'mfd_right','EHSI-Display':'ehsi','EW_CANVAS_DISPLAY':'ew','HUDImage2':'hud_glass','HUDImage2.back':'drop','BackGlass':'hud_back','ADI_sphere':'adi','poly.003':'ded','cmDisplay':'drop','jmrDisplay':'drop'}
static=[]; named={}
for tag,p,M,h in tree('Models/Cockpit/Main/cockpit.xml', skip=SKIP):
    obs=build(p,M,hide=h)
    for o in obs:
        n=re.sub(r'\.\d+$','',o['src']) if o['src'] not in NAMED else o['src']
        base=o['src']
        if tag=='Throttle' and 'BASE' not in base: named.setdefault('throttle',[]).append(o)
        elif tag=='F-16-FS' and not base.startswith('base'): named.setdefault('stick',[]).append(o)
        elif tag=='DED' and base=='poly.003': named.setdefault('ded',[]).append(o)
        elif tag=='IFF' and base.startswith('bkg'): named.setdefault('rwr',[]).append(o)
        elif base!='poly.003' and (base in NAMED or n in NAMED): named.setdefault(NAMED.get(base) or NAMED[n],[]).append(o)
        elif DROP.search(n) or DROP.search(base): bpy.data.objects.remove(o)
        else: static.append(o)
for o in named.pop('drop',[]): bpy.data.objects.remove(o)
PIV={'throttle':(-4.29,-0.49,0.12),'stick':(-4.395,0.287,0.19)}
ck={k:join(v,k,PIV.get(k)) for k,v in named.items()}
ck['cockpit']=join(static,'cockpit')
ck['canopy_inner']=join(build(F16,Matrix(),lambda n:n in('CanopyFrameInner','CanopyFrame')),'canopy_inner')
ck['glass_in']=join(build(F16,Matrix(),lambda n:n in('CanopyBackInside','CanopyForwardInside')),'glass_in')
for o in build(F16,Matrix(),lambda n:'Station' in n): print(o['src'],[(round(min(v.co[i] for v in o.data.vertices),2),round(max(v.co[i] for v in o.data.vertices),2)) for i in range(3)]); bpy.data.objects.remove(o)
print('screens',{k:(len(o.data.polygons),[round(c,2) for c in (sum((o.matrix_world@v.co for v in o.data.vertices),Vector())/len(o.data.vertices))]) for k,o in ck.items()})
for k in ('hud_glass','hud_back','glass_in'):
    if k in ck: ck[k].hide_render=True
bake_ao([ck['cockpit'],ck['canopy_inner'],ck['stick'],ck['throttle']], 40, 0.45)
export('cockpit.glb', list(ck.values()))
preview('cockpit_preview.png', (0,4.13,0.93), (0,5.1,0.62), 17)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,'f16.blend'), compress=True)
print('[%ds] saved'%(time.time()-T0))
