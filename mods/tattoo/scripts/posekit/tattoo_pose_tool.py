# Tattoo Pose tool: a panel in the 3D view's sidebar (N) of TattooPoseKit.blend.
# Pose the artist's fingers and hands in Pose Mode, move or turn the machine, then press "Export to game".
# It writes grip_pose.json next to this .blend; the game reads it for the machine hand and the stretching hand.
import bpy, json, os
from mathutils import Matrix, Quaternion

# Blender is Z up, the game is Y up: (x, y, z) here is (x, z, -y) there.
A = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
AT = A.transposed()


def gl_rot(m3):
    return (A @ m3 @ AT).to_quaternion().normalized()


def gl_pos(v):
    return A @ v


def short(name):
    for p in ('mixamorig:', 'mixamorig_', 'mixamorig'):
        if name.startswith(p):
            return name[len(p):]
    return name


def machine_frame(machine):
    # The machine's own frame (its origin the needle's point). If its pieces were moved rather than the Machine
    # object itself, the move is found from a piece against where it sat when the kit was made (kit_local).
    pieces = [c for c in machine.children_recursive if c.type == 'MESH' and 'kit_local' in c]
    if not pieces:
        return machine.matrix_world.copy()
    c = max(pieces, key=lambda o: len(o.data.vertices))
    was = machine.matrix_world @ Matrix([list(r) for r in c['kit_local']])
    moved = c.matrix_world @ was.inverted()
    return moved @ machine.matrix_world


WANT = ('Hand', 'HandThumb', 'HandIndex', 'HandMiddle', 'HandRing', 'HandPinky')


def export_pose(context):
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    machine = bpy.data.objects.get('Machine')
    if not arm or not machine:
        return None, 'No armature or no object named Machine in this file.'
    out = {'bones': {}, 'machine': None, 'from': bpy.data.filepath}
    W = arm.matrix_world
    for pb in arm.pose.bones:
        n = short(pb.name)
        if not (n.startswith('Left') or n.startswith('Right')):
            continue
        rest = n[4:] if n.startswith('Left') else n[5:]
        if not rest.startswith(WANT):
            continue
        posed = (W @ pb.matrix)
        restm = (W @ pb.bone.matrix_local)
        d = gl_rot(posed.to_3x3().normalized() @ restm.to_3x3().normalized().inverted())
        head = gl_pos(posed.to_translation())
        out['bones'][n] = {'d': [d.x, d.y, d.z, d.w], 'p': list(head)}
    mw = machine_frame(machine)
    q = gl_rot(mw.to_3x3().normalized())
    out['machine'] = {'p': list(gl_pos(mw.to_translation())), 'q': [q.x, q.y, q.z, q.w]}
    path = bpy.path.abspath('//grip_pose.json')
    with open(path, 'w') as f:
        json.dump(out, f, indent=1)
    return path, None


class TATTOO_OT_export(bpy.types.Operator):
    bl_idname = 'tattoo.export_pose'
    bl_label = 'Export to game'
    bl_description = 'Write the hands and the machine as they are now to grip_pose.json, next to this file'

    def execute(self, context):
        if not bpy.data.filepath:
            self.report({'ERROR'}, 'Save this file first, so the pose has a folder to go in.')
            return {'CANCELLED'}
        path, err = export_pose(context)
        if err:
            self.report({'ERROR'}, err)
            return {'CANCELLED'}
        self.report({'INFO'}, 'Saved ' + path)
        return {'FINISHED'}


class TATTOO_OT_reset(bpy.types.Operator):
    bl_idname = 'tattoo.reset_hands'
    bl_label = 'Fingers back to how they came'
    bl_description = 'Put every finger back to the pose the kit came with'

    def execute(self, context):
        arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
        start = arm.get('kit_start') if arm else None
        if not start:
            return {'CANCELLED'}
        for name, q in json.loads(start).items():
            pb = arm.pose.bones.get(name)
            if pb:
                pb.rotation_mode = 'QUATERNION'
                pb.rotation_quaternion = Quaternion(q)
        return {'FINISHED'}


class TATTOO_PT_panel(bpy.types.Panel):
    bl_label = 'Tattoo Pose'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Tattoo'

    def draw(self, context):
        c = self.layout.column()
        c.label(text='1. Select the rig, Ctrl+Tab for Pose Mode')
        c.label(text='2. Rotate finger bones (R, R again for free)')
        c.label(text='3. Object Mode: move/turn Machine (G, R)')
        c.separator()
        c.operator('tattoo.export_pose', icon='EXPORT')
        c.operator('tattoo.reset_hands', icon='LOOP_BACK')


classes = (TATTOO_OT_export, TATTOO_OT_reset, TATTOO_PT_panel)


def register():
    for k in classes:
        try:
            bpy.utils.register_class(k)
        except ValueError:
            pass


if __name__ == '__main__':
    register()
