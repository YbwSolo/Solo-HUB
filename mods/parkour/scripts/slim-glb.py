# Makes the runner's GLBs smaller without moving a point: normals go from three floats to three signed bytes,
# skin weights from four floats to four bytes, joints to bytes, indices to 16 bits where they fit. Positions
# and UVs are untouched (the ped's bind and the studios' map of a shape depend on them exactly).
#   python3 scripts/slim-glb.py public/runner/ped.glb public/runner/clothes/*.glb
import json, struct, sys
import numpy as np

COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def slim(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); binary = b[20 + n + 8:]
    if 'EXT_meshopt_compression' in j.get('extensionsUsed', []): print(path, 'is packed (scripts/pack-glb.mjs): slim it before packing'); return
    def read(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = N[a['type']]; dt = np.dtype(COMP[a['componentType']])
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride') or dt.itemsize * c
        raw = np.frombuffer(binary, np.uint8, stride * (a['count'] - 1) + dt.itemsize * c, off)
        rows = np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * c), (stride, 1))
        out = np.ascontiguousarray(rows).view(dt).reshape(a['count'], c).copy()
        if a.get('normalized'): out = out.astype(np.float32) / np.iinfo(dt).max
        return out
    role = {}
    for m in j['meshes']:
        for p in m['primitives']:
            for k, i in p['attributes'].items(): role[i] = k
            if 'indices' in p: role[p['indices']] = 'INDEX'
    chunks, views = [], []
    def put(data, target=None, stride=None):
        while sum(len(c) for c in chunks) % 4: chunks.append(b'\0')
        off = sum(len(c) for c in chunks); chunks.append(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        views.append(v); return len(views) - 1
    for i, a in enumerate(j['accessors']):
        r = role.get(i); d = read(i)
        a.pop('byteOffset', None); a.pop('normalized', None)
        if r == 'NORMAL':
            q = np.zeros((len(d), 4), np.int8); q[:, :3] = np.clip(np.round(d * 127), -127, 127)
            a['bufferView'] = put(q.tobytes(), 34962, 4); a['componentType'] = 5120; a['normalized'] = True; a.pop('min', None); a.pop('max', None)
        elif r and r.startswith('WEIGHTS'):
            w = np.clip(d, 0, None); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
            q = np.round(w * 255).astype(np.int32); q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)     # they still add up to one
            a['bufferView'] = put(q.astype(np.uint8).tobytes(), 34962); a['componentType'] = 5121; a['normalized'] = True; a.pop('min', None); a.pop('max', None)
        elif r and r.startswith('JOINTS') and d.max() < 256:
            a['bufferView'] = put(d.astype(np.uint8).tobytes(), 34962); a['componentType'] = 5121
        elif r == 'INDEX':
            small = d.max() < 65535
            a['bufferView'] = put(d.astype(np.uint16 if small else np.uint32).tobytes(), 34963); a['componentType'] = 5123 if small else 5125
        else:
            a['bufferView'] = put(d.astype(COMP[a['componentType']]).tobytes(), 34962 if r else None)
    j['bufferViews'] = views
    used = set(j.get('extensionsUsed', [])) | {'KHR_mesh_quantization'}; j['extensionsUsed'] = sorted(used)
    j['extensionsRequired'] = sorted(set(j.get('extensionsRequired', [])) | {'KHR_mesh_quantization'})
    body = b''.join(chunks); body += b'\0' * ((4 - len(body) % 4) % 4)
    j['buffers'] = [{'byteLength': len(body)}]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(body)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(body)) + b'BIN\0' + body
    open(path, 'wb').write(out)
    return len(b), len(out)

was = now = 0
for f in sys.argv[1:]:
    a, c = slim(f); was += a; now += c
print(f'{len(sys.argv) - 1} files: {was // 1024} KB -> {now // 1024} KB')
