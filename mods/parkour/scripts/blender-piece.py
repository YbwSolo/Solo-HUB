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

# What a piece covers of the ped's own body (the game does not draw those parts under it), from how far its
# cloth reaches along the arm and the calf. The body's parts are material slots on RW_body: RW_skin (head),
# RW_eye x2, RW_legs (hips and thighs), RW_feet, RW_torso, RW_forearms, RW_hands, RW_upperarms, RW_shins;
# after exporting RW_body run scripts/ped-parts.py, which puts those names back on the file.
B = arm2.data.bones
def reach(mesh, a, b, r=0.13):
    A, Bv = B[a].head_local, B[b].head_local; ab = Bv - A; L2 = ab.length_squared; best = -1.0
    for v in mesh.vertices:
        t = (v.co - A).dot(ab) / L2
        if -0.1 <= t <= 1.15 and (v.co - (A + ab * max(0, min(1, t)))).length < r: best = max(best, t)
    return best

def covers(o, slot):
    m = o.data
    if slot == 'top':
        fore = max(reach(m, 'SKEL_L_Forearm', 'SKEL_L_Hand'), reach(m, 'SKEL_R_Forearm', 'SKEL_R_Hand'))
        up = max(reach(m, 'SKEL_L_UpperArm', 'SKEL_L_Forearm'), reach(m, 'SKEL_R_UpperArm', 'SKEL_R_Forearm'))
        return ['RW_torso'] + (['RW_upperarms'] if up > 0.8 or fore > 0.2 else []) + (['RW_forearms'] if fore > 0.6 else [])
    if slot == 'legs':
        calf = max(reach(m, 'SKEL_L_Calf', 'SKEL_L_Foot'), reach(m, 'SKEL_R_Calf', 'SKEL_R_Foot'))
        return ['RW_legs'] + (['RW_shins'] if calf > 0.55 else [])
    return ['RW_feet'] if slot == 'feet' else []

# One piece by its file: one('Set', 'lowr_008_r.ydd', 'legs', 'set') -> clothes\legs-set.glb and what it covers
# (which goes in src/look/clothes.json). No texture is taken: every piece is plain in the game.
# A very heavy piece (hundreds of thousands of triangles) wants factor=0.0 or it will not thin enough.
def one(folder, ydd, slot, key, **how):
    o, tris = bring(folder, ydd, slot, key, **how)
    return {"covers": covers(o, slot), "tris": [tris, sum(len(p.vertices) - 2 for p in o.data.polygons)], "glb": export(o, os.path.join(OUT, f'{slot}-{key}.glb'))}

# Hair made here, from the ped's own scalp (nothing from the Hair folder, which is not all Shay's own): the
# faces of the head above a hairline, pushed out along their normals by grow(h), h being 0 at the hairline
# and 1 well above it, with some bump. hair('buzz', lambda h: 0.004 + 0.002 * h); crop: 0.004 + 0.014 h,
# bump 0.004, sub 1; curls: 0.006 + 0.034 h, bump 0.012, sub 2; top: 0.003 + 0.06 * max(0, h - 0.55) / 0.45.
def hair(key, grow, bump=0.0, sub=0):
    from mathutils import noise
    body = bpy.data.objects['RW_body']; hi = body.vertex_groups['SKEL_Head'].index
    def line(co):
        zf = -co.y
        return 0.722 + (zf * 0.5 if zf > 0 else zf * 0.67)
    bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
    dl = bm.verts.layers.deform.verify()
    keep = set(f for f in bm.faces if all(v.co.z > line(v.co) for v in f.verts) and all(v[dl].get(hi, 0) > 0.5 for v in f.verts))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
    if sub: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=sub, use_grid_fill=True, smooth=0.6)
    bm.normal_update()
    for v in bm.verts:
        h = max(0.0, min(1.0, (v.co.z - line(v.co)) / 0.07))
        v.co += v.normal * max(0.0015, grow(h) + (noise.noise(v.co * 55.0) * 0.5 + noise.noise(v.co * 23.0)) * bump * h)
        v[dl].clear(); v[dl][hi] = 1.0
    me = bpy.data.meshes.new('RW_hair_' + key); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.materials.append(bpy.data.materials.new('RW_hair_' + key))
    ob = bpy.data.objects.new('RW_hair_' + key, me); col.objects.link(ob)
    ob.vertex_groups.new(name='SKEL_Head').add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    ob.parent = arm2; ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.modifiers.new('Armature', 'ARMATURE').object = arm2
    return export(ob, os.path.join(OUT, f'hair-{key}.glb'))

# A .ydd that Sollumz will not read ("Mip N has invalid layer size": a texture embedded in the file with
# malformed smaller mips; the track tops and the 4s). No import setting skips textures, so for the length of
# one call the function that unpacks an embedded texture is wrapped to fall back to the texture's first mip,
# and put back after. His Sollumz files and preferences are not touched.
def lenient(fn):
    import sys, io
    m = sys.modules['szio.gta5.native.adapters.texture']; orig = m._extract_embedded_texture_dds_g8
    def first_mip(tex):
        try: return orig(tex)
        except RuntimeError:
            while len(tex.mips) > 1: tex.mips.pop()
            out = io.BytesIO(); tex.export_dds(out); return out.getvalue()
    m._extract_embedded_texture_dds_g8 = first_mip
    try: return fn()
    finally: m._extract_embedded_texture_dds_g8 = orig
# lenient(lambda: one('TrackSuitSet', 'jbib_012_u.ydd', 'top', 'track1'))

