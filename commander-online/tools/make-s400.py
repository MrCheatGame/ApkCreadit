#!/usr/bin/env python3
"""مدل S-400 (۳۶ مگابایت، ۲۷۸ هزار مثلث) را برای موبایل سبک می‌کند:
   حذف پایهٔ نمایشی کنار خودرو، ساده‌سازی هندسه (جمع‌کردن یال با خطای مربعی، با حفظ درزهای UV)،
   فقط بافت رنگ (کوچک‌شده) و فقط انیمیشن‌های Raise و Launch با کلیدهای کمتر. ساختار گره‌ها دست نمی‌خورد.
   اجرا:  python3 tools/make-s400.py <source.glb> dist/models/s400.glb [تعداد مثلث]"""
import sys, json, struct, io, heapq
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
TARGET = int(sys.argv[3]) if len(sys.argv) > 3 else 62000
d = open(src, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + jl]); BIN = d[28 + jl:]
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; n = NC[a['type']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0); size = t().itemsize * n
    if st and st != size:
        raw = np.frombuffer(BIN, np.uint8, st * (a['count'] - 1) + size, o)
        return np.stack([raw[k * st:k * st + size] for k in range(a['count'])]).view(t).reshape(a['count'], n)
    return np.frombuffer(BIN, t, a['count'] * n, o).reshape(a['count'], n)

# ---- گره‌های حذفی: پایه و موشک نمایشی کنار کامیون ----
drop = {i for i, n in enumerate(J['nodes']) if n.get('name', '').startswith(('stand_', 'V55_', 'msl_show'))}
for n in J['nodes']:
    if 'children' in n: n['children'] = [c for c in n['children'] if c not in drop]
live = []
def walk(i):
    live.append(i)
    for c in J['nodes'][i].get('children', []): walk(c)
for r in J['scenes'][0]['nodes']: walk(r)
used_meshes = sorted({J['nodes'][i]['mesh'] for i in live if 'mesh' in J['nodes'][i]})
# مش‌های جلوه (دود/شعله) کوچک‌اند و ساده نمی‌شوند
mat_name = lambda p: J['materials'][p.get('material', 0)]['name']

# ---- آماده‌سازی مثلث‌ها (جوش رأس‌ها بر اساس موقعیت؛ ویژگی‌ها گوشه‌به‌گوشه) ----
prims = []   # (mesh, prim)
P = []; faces = []; fw = []; fprim = []; fs = []; W_uv = []
for mi in used_meshes:
    for p in J['meshes'][mi]['primitives']:
        at = p['attributes']
        pos = acc(at['POSITION']).astype(np.float64); nr = acc(at['NORMAL']).astype(np.float64)
        uv = acc(at['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in at else np.zeros((len(pos), 2))
        idx = acc(p['indices']).reshape(-1).astype(np.int64) if 'indices' in p else np.arange(len(pos))
        upos, pinv = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
        if 'baseColorTexture' not in J['materials'][p.get('material', 0)].get('pbrMetallicRoughness', {}): uv = np.zeros_like(uv)
        wk = np.concatenate([pinv.reshape(-1, 1), np.round(uv * 1024)], 1)   # نرمال‌ها در پایان دوباره ساخته می‌شوند
        uw, wfirst, winv = np.unique(wk, axis=0, return_index=True, return_inverse=True)
        base_p = len(P); base_w = len(W_uv)
        P.extend(upos.tolist()); W_uv.extend(uv[wfirst].tolist())
        for t in idx.reshape(-1, 3):
            a, b, c = (int(pinv[k]) + base_p for k in t)
            if a == b or b == c or a == c: continue
            g = np.cross(upos[b - base_p] - upos[a - base_p], upos[c - base_p] - upos[a - base_p])
            fs.append(1.0 if np.dot(g, nr[t].sum(0)) >= 0 else -1.0)
            faces.append([a, b, c]); fw.append([int(winv[k]) + base_w for k in t]); fprim.append(len(prims))
        prims.append((mi, p))
P = np.array(P); F = faces; alive = [True] * len(F); total = len(F)
print('اصلی: مثلث', total)
fixed_prim = [mat_name(p).startswith('FX_') for _, p in prims]

VF = [set() for _ in range(len(P))]
for fi, f in enumerate(F):
    for v in f: VF[v].add(fi)
def cross(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]; vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    return (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
PL = P.tolist()
Q = [[0.0] * 10 for _ in range(len(PL))]
def add_plane(v, nx, ny, nz, dd, w):
    q = Q[v]
    for k, val in enumerate((nx * nx, nx * ny, nx * nz, nx * dd, ny * ny, ny * nz, ny * dd, nz * nz, nz * dd, dd * dd)): q[k] += val * w
edges = {}
for fi, f in enumerate(F):
    n = cross(PL[f[0]], PL[f[1]], PL[f[2]]); L = (n[0] ** 2 + n[1] ** 2 + n[2] ** 2) ** .5
    if L < 1e-12: continue
    nx, ny, nz = n[0] / L, n[1] / L, n[2] / L; dd = -(nx * PL[f[0]][0] + ny * PL[f[0]][1] + nz * PL[f[0]][2])
    for v in f: add_plane(v, nx, ny, nz, dd, L / 2)
    for k in range(3):
        e = tuple(sorted((f[k], f[(k + 1) % 3]))); edges.setdefault(e, []).append((nx, ny, nz))
for (a, b), ns in edges.items():   # لبه‌های باز: صفحهٔ عمود برای حفظ شکل
    if len(ns) != 1: continue
    n = ns[0]; e = [PL[b][k] - PL[a][k] for k in range(3)]
    m = (e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]); L = (m[0] ** 2 + m[1] ** 2 + m[2] ** 2) ** .5
    if L < 1e-12: continue
    mx, my, mz = m[0] / L, m[1] / L, m[2] / L; dd = -(mx * PL[a][0] + my * PL[a][1] + mz * PL[a][2]); w = sum(x * x for x in e) * 4
    add_plane(a, mx, my, mz, dd, w); add_plane(b, mx, my, mz, dd, w)
def cost(u, v):
    q = [Q[u][k] + Q[v][k] for k in range(10)]; x, y, z = PL[v]
    err = q[0]*x*x + 2*q[1]*x*y + 2*q[2]*x*z + 2*q[3]*x + q[4]*y*y + 2*q[5]*y*z + 2*q[6]*y + q[7]*z*z + 2*q[8]*z + q[9]
    return max(err, 0.0) + 1e-9 * sum((PL[u][k] - PL[v][k]) ** 2 for k in range(3))
ver = [0] * len(PL); gone = [False] * len(PL); heap = []
def push_edges(u):
    nb = set()
    for fi in VF[u]: nb.update(F[fi])
    nb.discard(u)
    for v in nb:
        heapq.heappush(heap, (cost(u, v), u, v, ver[u], ver[v])); heapq.heappush(heap, (cost(v, u), v, u, ver[v], ver[u]))
for (a, b) in edges:
    heapq.heappush(heap, (cost(a, b), a, b, 0, 0)); heapq.heappush(heap, (cost(b, a), b, a, 0, 0))
while heap and total > TARGET:
    c, u, v, vu, vv = heapq.heappop(heap)
    if gone[u] or gone[v] or ver[u] != vu or ver[v] != vv: continue
    shared = [fi for fi in VF[u] if v in F[fi]]
    if not shared or fixed_prim[fprim[shared[0]]]: continue
    wmap = {}
    for fi in shared: wmap[fw[fi][F[fi].index(u)]] = fw[fi][F[fi].index(v)]
    rest = [fi for fi in VF[u] if fi not in shared]
    ok = True
    for fi in rest:
        k = F[fi].index(u)
        if fw[fi][k] not in wmap: ok = False; break
        f = F[fi]; n0 = cross(PL[f[0]], PL[f[1]], PL[f[2]])
        g = f[:]; g[k] = v; n1 = cross(PL[g[0]], PL[g[1]], PL[g[2]])
        l0 = (n0[0]**2 + n0[1]**2 + n0[2]**2) ** .5; l1 = (n1[0]**2 + n1[1]**2 + n1[2]**2) ** .5
        if l1 < 1e-12 or (l0 > 1e-12 and (n0[0]*n1[0] + n0[1]*n1[1] + n0[2]*n1[2]) / (l0 * l1) < 0.2): ok = False; break
    if not ok: continue
    for fi in shared:
        alive[fi] = False; total -= 1
        for x in F[fi]: VF[x].discard(fi)
    for fi in rest:
        k = F[fi].index(u); fw[fi][k] = wmap[fw[fi][k]]; F[fi][k] = v; VF[v].add(fi)
    VF[u] = set(); gone[u] = True
    Q[v] = [Q[u][k] + Q[v][k] for k in range(10)]; ver[v] += 1
    push_edges(v)
print('بعد از ساده‌سازی: مثلث', total)

# ---- نوشتن GLB ----
views = []; accs = []; blobs = []; off = 0
def view(b, target=None, stride=None):
    global off
    b = bytes(b); b += b'\0' * ((4 - len(b) % 4) % 4)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(b)}
    if target: v['target'] = target
    if stride: v['byteStride'] = stride
    views.append(v); blobs.append(b); off += len(b); return len(views) - 1
def accessor(arr, ct, typ, target=None, mm=False, normalized=False, stride=None):
    a = {'bufferView': view(arr.tobytes(), target, stride), 'componentType': ct, 'count': len(arr), 'type': typ}
    if normalized: a['normalized'] = True
    if mm: a['min'] = np.atleast_1d(arr.min(0)).tolist(); a['max'] = np.atleast_1d(arr.max(0)).tolist()
    accs.append(a); return len(accs) - 1

# بافت‌ها: فقط رنگ پایه
KEEP_SIZE = {'S3_A': (1024, 1024), 'S3_B': (1024, 1024), 'S3_PA': (1024, 256), 'S3_PB': (512, 256), 'V55_atlas': (512, 512)}
images = []; textures = []; mats = []; matmap = {}
def material(i):
    if i in matmap: return matmap[i]
    m = J['materials'][i]; pbr = m.get('pbrMetallicRoughness', {})
    nm = {'name': m['name'], 'doubleSided': True}
    np_ = {'metallicFactor': min(pbr.get('metallicFactor', 0.2), 0.25), 'roughnessFactor': max(pbr.get('roughnessFactor', 0.85), 0.6)}
    if 'baseColorFactor' in pbr:
        c = pbr['baseColorFactor']
        # رنگ‌های تخت مدل خیلی تیره‌اند و در نقشهٔ بازی سیاه دیده می‌شوند
        np_['baseColorFactor'] = c if m['name'].startswith('FX_') or m.get('alphaMode') else [min(1, x ** 0.5) for x in c[:3]] + [c[3]]   # بازی خروجی خطی دارد؛ بدون این، رنگ‌ها سیاه دیده می‌شوند
    if 'baseColorTexture' in pbr:
        s = J['textures'][pbr['baseColorTexture']['index']]['source']; bv = J['bufferViews'][J['images'][s]['bufferView']]
        im = Image.open(io.BytesIO(BIN[bv.get('byteOffset', 0):][:bv['byteLength']])).convert('RGB').resize(KEEP_SIZE.get(m['name'], (512, 512)), Image.LANCZOS)
        im = Image.fromarray((255 * (np.asarray(im) / 255.0) ** 0.68).astype(np.uint8))   # روشن‌تر برای نقشهٔ بازی
        out = io.BytesIO(); im.save(out, 'JPEG', quality=82, optimize=True)
        images.append({'mimeType': 'image/jpeg', 'bufferView': view(out.getvalue())}); textures.append({'source': len(images) - 1, 'sampler': 0})
        np_['baseColorTexture'] = {'index': len(textures) - 1}
    for k in ('alphaMode', 'emissiveFactor'):
        if k in m: nm[k] = m[k]
    nm['pbrMetallicRoughness'] = np_; mats.append(nm); matmap[i] = len(mats) - 1; return matmap[i]

perprim = [[] for _ in prims]
for fi, f in enumerate(F):
    if alive[fi]: perprim[fprim[fi]].append(fi)
meshes = {}
for pi, (mi, p) in enumerate(prims):
    fl = perprim[pi]
    if not fl: continue
    A = P[np.array([F[fi] for fi in fl])]
    gn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]) * np.array([fs[fi] for fi in fl])[:, None]   # نرمال وزن‌دار با مساحت
    un = gn / (np.linalg.norm(gn, axis=1, keepdims=True) + 1e-20)
    around = {}
    for n, fi in enumerate(fl):
        for v in F[fi]: around.setdefault(v, []).append(n)
    keys = {}; vp = []; vw = []; vn = []; idx = []
    for n, fi in enumerate(fl):
        for k in range(3):
            v = F[fi][k]; near = np.array(around[v]); sel = near[un[near] @ un[n] > 0.72]   # لبهٔ تیز بیش از حدود ۴۴ درجه
            m = gn[sel].sum(0) if len(sel) else gn[n]; m = m / (np.linalg.norm(m) + 1e-20)
            q = np.clip(np.round(m * 127), -127, 127).astype(int)
            key = (v, fw[fi][k], q[0] // 6, q[1] // 6, q[2] // 6)
            if key not in keys: keys[key] = len(vp); vp.append(v); vw.append(fw[fi][k]); vn.append(q)
            idx.append(keys[key])
    pos = P[vp].astype('<f4'); nr8 = np.zeros((len(vw), 4), 'i1'); nr8[:, :3] = np.array(vn)
    at = {'POSITION': accessor(pos, 5126, 'VEC3', 34962, mm=True), 'NORMAL': accessor(nr8, 5120, 'VEC3', 34962, normalized=True, stride=4)}
    mid = material(p.get('material', 0))
    if 'baseColorTexture' in mats[mid]['pbrMetallicRoughness']:
        at['TEXCOORD_0'] = accessor(np.array([W_uv[w] for w in vw], '<f4'), 5126, 'VEC2', 34962)
    ia = np.array(idx, '<u2' if len(vp) < 65535 else '<u4')
    meshes.setdefault(mi, []).append({'attributes': at, 'indices': accessor(ia, 5123 if len(vp) < 65535 else 5125, 'SCALAR', 34963), 'material': mid})
new_meshes = []; mmap = {}
for mi, pr in meshes.items(): mmap[mi] = len(new_meshes); new_meshes.append({'primitives': pr})
for n in J['nodes']:
    if 'mesh' in n:
        if n['mesh'] in mmap: n['mesh'] = mmap[n['mesh']]
        else: del n['mesh']

# انیمیشن‌ها
def reduce_keys(t, v, tol):
    keep = {0, len(t) - 1}; stack = [(0, len(t) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        w = ((t[a + 1:b] - t[a]) / max(t[b] - t[a], 1e-9))[:, None]
        e = np.abs(v[a + 1:b] - (v[a] * (1 - w) + v[b] * w)).max(1); k = int(e.argmax())
        if e[k] > tol: m = a + 1 + k; keep.add(m); stack += [(a, m), (m, b)]
    return np.array(sorted(keep))
anims = []
for an in J['animations']:
    if an['name'] not in ('Raise', 'Launch'): continue
    chans = []; samps = []
    for c in an['channels']:
        if c['target']['node'] not in live: continue
        s = an['samplers'][c['sampler']]; t = acc(s['input'])[:, 0].astype('<f4'); v = acc(s['output']).astype('<f4'); interp = s.get('interpolation', 'LINEAR')
        if len(t) > 2 and interp == 'LINEAR':
            k = reduce_keys(t, v, 0.0015); t, v = t[k], v[k]
            if len(t) == 2 and np.abs(v[0] - v[1]).max() <= 0.0015: t, v = t[:1], v[:1]
        samps.append({'input': accessor(t.reshape(-1), 5126, 'SCALAR', mm=True), 'output': accessor(v, 5126, {3: 'VEC3', 4: 'VEC4'}[v.shape[1]]), 'interpolation': interp})
        chans.append({'sampler': len(samps) - 1, 'target': c['target']})
    anims.append({'name': an['name'], 'channels': chans, 'samplers': samps})

gj = {'asset': {'version': '2.0', 'generator': 'make-s400.py', 'extras': J['asset'].get('extras')}, 'scene': 0, 'scenes': J['scenes'], 'nodes': J['nodes'], 'meshes': new_meshes,
      'materials': mats, 'textures': textures, 'images': images, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
      'animations': anims, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': off}],
      'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4); bin_ = b''.join(blobs)
out = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_
open(dst, 'wb').write(out); print('نوشته شد', dst, round(len(out) / 1024), 'KB')
