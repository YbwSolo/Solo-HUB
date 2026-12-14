# Bringing one of Shay's FiveM clothes into Runaway, run inside his Blender (Sollumz 2.9) through the connector.
# It works only in the collection Runaway_runner_test, never saves his file, and writes only to
# Documents\SoloHubParkour. ROADMAP "The ped's clothes" says why each step is there.
#
#   piece('Set', 'legs', 'set', nvar=3, which=1)   ->  clothes\legs-set.glb and clothes\legs-set-a/b/c.jpg
#
# `which` picks the .ydd when a folder holds more than one (sorted by name). Textures then go through
# scripts/clothes-marks.py before anything is shipped.
import bpy, os, shutil, bmesh, io, contextlib
from mathutils import Matrix
WORK = r'C:\Users\shays\Documents\SoloHubParkour\import'   # holds a copy of mp_m_freemode_01.yft, so weights come in
OUT = r'C:\Users\shays\Documents\SoloHubParkour\clothes'
CLOTH = r'C:\Users\shays\Downloads\Clothing'
col = bpy.data.collections['Runaway_runner_test']; arm2 = bpy.data.objects['RW_skeleton']
FOLD = {'RB_L_ThighRoll': 'SKEL_L_Thigh', 'RB_R_ThighRoll': 'SKEL_R_Thigh'}

def quiet(fn, *a, **k):
    with contextlib.redirect_stdout(io.StringIO()): return fn(*a, **k)

def skel_parent(name, bones):
    if name in FOLD: return FOLD[name]
    b = bones.get(name)
    while b and not (b.name.startswith('SKEL_') and b.name != 'SKEL_ROOT'): b = b.parent
    return b.name if b else 'SKEL_Pelvis'

def save_tex(im, path, size=1024):
    w, h = im.size
    c = bpy.data.images.new('rw_out', w, h, alpha=False); c.pixels.foreach_set(im.pixels[:])
    if w > size: c.scale(size, size)
    c.filepath_raw = path; c.file_format = 'JPEG'; c.save(); bpy.data.images.remove(c)

def texture(folder, ytd):
    shutil.copy2(os.path.join(CLOTH, folder, ytd), os.path.join(WORK, ytd))
    imgs = set(bpy.data.images.keys())
    quiet(bpy.ops.sollumz.import_assets, directory=WORK + '\\', files=[{"name": ytd}])
    tex = [bpy.data.images[n] for n in set(bpy.data.images.keys()) - imgs if bpy.data.images[n].size[0] >= 256 and 'normal' not in n.lower() and 'spec' not in n.lower()]
    tex.sort(key=lambda i: -i.size[0])
    return tex[0] if tex else None

def bring(folder, ydd, slot, name, limit=24000, target=16000, factor=2.0, weld=True):
    shutil.copy2(os.path.join(CLOTH, folder, ydd), os.path.join(WORK, ydd))
    before = set(bpy.data.objects.keys())
    quiet(bpy.ops.sollumz.import_assets, directory=WORK + '\\', files=[{"name": ydd}])
    new = [bpy.data.objects[n] for n in set(bpy.data.objects.keys()) - before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    src = sorted([o for o in new if o.type == 'MESH'], key=lambda o: -len(o.data.vertices))[0]
    heavy = sum(len(p.vertices) - 2 for p in src.data.polygons) > limit
    bm = bmesh.new(); bm.from_mesh(src.data)
    # Weld only what will be thinned: a piece with inner and outer faces on the same points loses faces to it.
    if weld and heavy: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.verts.index_update()
    uv = bm.loops.layers.uv.active; keep = set()
    for e in bm.edges:
        if len(e.link_faces) != 2: keep.update(v.index for v in e.verts); continue
        for v in e.verts:
            a = [l[uv].uv.copy() for f in e.link_faces for l in f.loops if l.vert == v]
            if (a[0] - a[1]).length > 1e-4: keep.add(v.index)
    me0 = src.data.copy(); bm.to_mesh(me0); bm.free()     # a copy, so the vertex groups' names come too
    for an in ('custom_normal', 'sharp_edge', 'sharp_face'):
        if an in me0.attributes: me0.attributes.remove(me0.attributes[an])
    tmp = src.copy(); tmp.data = me0; col.objects.link(tmp); new.append(tmp)
    tris = sum(len(p.vertices) - 2 for p in me0.polygons)
    for m in list(tmp.modifiers): tmp.modifiers.remove(m)
    if heavy:
        # Thinned, sparing the points on a UV seam or an open edge: plain decimation tears the UVs there.
        gk = tmp.vertex_groups.new(name='RW_keep'); gk.add(list(keep), 1.0, 'REPLACE')
        md = tmp.modifiers.new('RW_dec', 'DECIMATE'); md.ratio = target / tris; md.vertex_group = 'RW_keep'; md.invert_vertex_group = True; md.vertex_group_factor = factor
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.name = f'RW_{slot}_{name}'; me.transform(src.matrix_world)
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    for p in me.polygons: p.use_smooth = True
    for n in [o.name for o in bpy.data.objects if o.name.startswith(me.name) and o.name in col.objects]: bpy.data.objects.remove(bpy.data.objects[n], do_unlink=True)
    ob = bpy.data.objects.new(me.name, me); col.objects.link(ob)
    k = ob.vertex_groups.get('RW_keep')
    if k: ob.vertex_groups.remove(k)
    # Only the skeleton's own bones go to the game: every other group is folded into the bone it hangs from.
    bones = arm.data.bones
    for vg in list(ob.vertex_groups):
        if vg.name.startswith('SKEL_') and vg.name != 'SKEL_ROOT': continue
        to = skel_parent(vg.name, bones); tg = ob.vertex_groups.get(to) or ob.vertex_groups.new(name=to); gi = vg.index
        for v in me.vertices:
            for e in v.groups:
                if e.group == gi and e.weight > 0: tg.add([v.index], e.weight, 'ADD')
        ob.vertex_groups.remove(vg)
    ob.parent = arm2; ob.matrix_parent_inverse = Matrix.Identity(4)
    am = ob.modifiers.new('Armature', 'ARMATURE'); am.object = arm2
    mat = bpy.data.materials.new(me.name); mat.use_nodes = True; me.materials.clear(); me.materials.append(mat)
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
    return ob, tris

def export(ob, path):
    for pb in arm2.pose.bones: pb.matrix_basis.identity()
    arm2.location.x = 0.0; bpy.context.view_layer.update()      # it stands beside his ped at x = 1.6; exported at 0
    for o in bpy.context.view_layer.objects: o.select_set(False)
    arm2.select_set(True); ob.select_set(True); bpy.context.view_layer.objects.active = arm2
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_skins=True, export_def_bones=True, export_animations=False, export_normals=True, export_yup=True, export_morph=False, export_texcoords=True, export_materials='PLACEHOLDER', export_tangents=False)
    try:
        with bpy.context.temp_override(active_object=arm2, selected_objects=[arm2, ob]):
            try: quiet(bpy.ops.export_scene.gltf, export_vertex_color='NONE', **kw)
            except TypeError: quiet(bpy.ops.export_scene.gltf, **kw)
        return os.path.getsize(path)
    finally:
        arm2.location.x = 1.6; bpy.context.view_layer.update()

def piece(folder, slot, name, nvar=3, which=0, **how):
    d = os.path.join(CLOTH, folder)
    ydds = sorted(f for f in os.listdir(d) if f.lower().endswith('.ydd'))
    num = ydds[which].split('_')[1]
    ytds = sorted(f for f in os.listdir(d) if f.lower().endswith('.ytd') and 'diff' in f.lower() and f'_{num}_' in f)[:nvar]
    ob, tris = bring(folder, ydds[which], slot, name, **how)
    key = f'{slot}-{name}'
    r = {"ydd": ydds[which], "tris_in": tris, "tris_out": sum(len(p.vertices) - 2 for p in ob.data.polygons), "verts": len(ob.data.vertices), "groups": len(ob.vertex_groups), "glb": export(ob, os.path.join(OUT, key + '.glb')), "tex": []}
    for i, ytd in enumerate(ytds):
        im = texture(folder, ytd)
        if im: save_tex(im, os.path.join(OUT, f'{key}-{"abc"[i]}.jpg')); r["tex"].append(ytd)
    return r

bpy.app.driver_namespace['rw_piece'] = piece
