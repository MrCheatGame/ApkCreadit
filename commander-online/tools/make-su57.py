#!/usr/bin/env python3
"""مدل Su-57 (bohmerang، Sketchfab، مجوز CC BY-NC-SA 4.0 — فقط استفادهٔ غیرتجاری) را برای بازی سبک می‌کند:
   تکسچرها کوچک می‌شوند و فقط سه انیمیشنِ لازم (جمع شدن چرخ، شلیک، سطوح فرمان) می‌ماند.
   اجرا:  python3 tools/make-su57.py <su57_VKS_HD.glb> dist/models/su57.glb"""
import sys, json, struct, io
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + jl]); BIN = d[28 + jl:]
J['animations'] = [a for a in J['animations'] if a['name'] in ('02_Gear_Up', '04_Weapons_Fire', '06_Flight_Controls')]
used = []
def use(i):
    if i not in used: used.append(i)
    return used.index(i)
for m in J['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: use(v) for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = use(p['indices'])
for a in J['animations']:
    for s in a['samplers']: s['input'] = use(s['input']); s['output'] = use(s['output'])
views, blobs, off = [], [], 0
def add(b, extra):
    global off
    pad = b + b'\0' * (-len(b) % 4); views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **extra}); blobs.append(pad); off += len(pad); return len(views) - 1
def raw(v): o = v.get('byteOffset', 0); return BIN[o:o + v['byteLength']]
accs, seen = [], {}
for i in used:
    a = dict(J['accessors'][i]); vi = a['bufferView']
    if vi not in seen:
        v = J['bufferViews'][vi]; seen[vi] = add(raw(v), {k: v[k] for k in ('byteStride', 'target') if k in v})
    a['bufferView'] = seen[vi]; accs.append(a)
for im in J['images']:
    img = Image.open(io.BytesIO(raw(J['bufferViews'][im['bufferView']]))).convert('RGB'); img.thumbnail((1024, 1024), Image.LANCZOS)
    o = io.BytesIO(); img.save(o, 'JPEG', quality=84, optimize=True); im['bufferView'] = add(o.getvalue(), {}); im['mimeType'] = 'image/jpeg'
J['asset'].get('extras', {}).pop('author', None)   # اعتبار سازنده در پایین صفحهٔ تنظیمات بازی آمده است
J['accessors'] = accs; J['bufferViews'] = views; J['buffers'] = [{'byteLength': off}]
js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); b = b''.join(blobs)
open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(b), b'BIN\0') + b)
print('su57', round((28 + len(js) + len(b)) / 1024), 'KB')
