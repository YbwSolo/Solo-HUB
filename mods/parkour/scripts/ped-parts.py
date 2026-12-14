# The ped's body comes out of Blender with its parts as unnamed primitives (the exporter's placeholder
# materials carry no names). The game hides a part by its material's name, so the names go back on here, in
# the order of the material slots on RW_body in Shay's Blender.
#   python3 scripts/ped-parts.py <runner-ped.glb as exported> public/runner/ped.glb
import json, struct, sys
NAMES = ['RW_skin', 'RW_eye', 'RW_eye', 'RW_legs', 'RW_feet', 'RW_torso', 'RW_forearms', 'RW_hands', 'RW_upperarms', 'RW_shins']
b = open(sys.argv[1], 'rb').read()
n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); rest = b[20 + n:]
prims = j['meshes'][0]['primitives']
assert len(prims) == len(NAMES), (len(prims), 'parts; the slots have changed')
uniq = list(dict.fromkeys(NAMES))
j['materials'] = [{'name': m, 'pbrMetallicRoughness': {'baseColorFactor': [0.8, 0.8, 0.8, 1], 'metallicFactor': 0, 'roughnessFactor': 0.8}} for m in uniq]
for m, p in zip(NAMES, prims):
    p['material'] = uniq.index(m)
    a = j['accessors'][p['attributes']['POSITION']]; print(m.ljust(13), 'y', round(a['min'][1], 2), 'to', round(a['max'][1], 2), a['count'], 'points')
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(sys.argv[2], 'wb').write(b[:8] + struct.pack('<I', 20 + len(js) + len(rest)) + struct.pack('<I', len(js)) + b'JSON' + js + rest)
