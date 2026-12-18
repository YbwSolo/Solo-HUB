# Makes TattooPoseKit.blend from pose_kit.glb (the artist as he sits in the game, exported by the game's
# ?play=session page, window.__kit()). Run: blender -b --python build_kit.py -- <folder>
import bpy, sys, os, json
folder = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(folder, 'pose_kit.glb'), guess_original_bind_pose=True)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
start = {}
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
    start[pb.name] = list(pb.rotation_quaternion)
arm['kit_start'] = json.dumps(start)
arm.show_in_front = True
arm.data.display_type = 'OCTAHEDRAL'
# only the hands' bones show, as plain bones (the importer's round shapes hide the fingers)
for pb in arm.pose.bones:
    pb.custom_shape = None
    n = pb.name.replace('mixamorig:', '').replace('mixamorig', '')
    pb.hide = pb.bone.hide = not n.startswith(('LeftHand', 'RightHand'))
for o in bpy.data.objects:
    if o.name.startswith('Icosphere'): o.hide_set(True)
# a light and a view from the artist's eyes
sun = bpy.data.objects.new('Key', bpy.data.lights.new('Key', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.7, 0.2, 0.5); bpy.context.scene.collection.objects.link(sun)
m = bpy.data.objects.get('Machine')
# where each piece of the machine sits in it, so moving the pieces instead of the Machine still exports right
if m:
    for c in m.children_recursive:
        if c.type == 'MESH':
            c['kit_local'] = [list(r) for r in (m.matrix_world.inverted() @ c.matrix_world)]
# the tool, run every time the file opens
t = bpy.data.texts.new('tattoo_pose_tool.py'); t.from_string(open(os.path.join(folder, 'tattoo_pose_tool.py')).read()); t.use_module = True
exec(compile(t.as_string(), 'tattoo_pose_tool.py', 'exec'), {'__name__': '__main__'})
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(folder, 'TattooPoseKit.blend'))
print('KIT OK', arm.name, len(arm.pose.bones), 'machine' if m else 'NO MACHINE')
