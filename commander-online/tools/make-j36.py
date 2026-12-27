#!/usr/bin/env python3
"""مدل J-36 (حدود ۱ میلیون مثلث) را برای موبایل سبک می‌کند:
   ساده‌سازی با جمع‌کردن یال (خطای مربعی، حفظ درزهای UV)، دماغه رو به +Z،
   جدا کردن سه چرخ (gear_nose / gear_l / gear_r) و بریدن دو درِ واقعی دریچهٔ سلاح از شکم (door_l / door_r).
   اجرا:  python3 tools/make-j36.py <j-36.glb> dist/models/j36.glb [تعداد مثلث]"""
import sys, json, struct, io, heapq
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
TARGET = int(sys.argv[3]) if len(sys.argv) > 3 else 60000
d = open(src, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + jl]); BIN = d[28 + jl:]
def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]
    t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(BIN, t, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], n)
prim = J['meshes'][0]['primitives'][0]
pos0 = acc(prim['attributes']['POSITION']).astype(np.float64); uv0 = acc(prim['attributes']['TEXCOORD_0']).astype(np.float64); idx = acc(prim['indices']).reshape(-1, 3).astype(np.int64)

# جوش رأس‌ها بر اساس موقعیت؛ UV گوشه‌به‌گوشه
P, pinv = np.unique(np.round(pos0, 5), axis=0, return_inverse=True)
_, wfirst, winv = np.unique(np.concatenate([pinv.reshape(-1, 1), np.round(uv0 * 2048)], 1), axis=0, return_index=True, return_inverse=True)
W_uv = uv0[wfirst]
Fn = pinv.reshape(-1)[idx]; Wn = winv.reshape(-1)[idx]
ok = (Fn[:, 0] != Fn[:, 1]) & (Fn[:, 1] != Fn[:, 2]) & (Fn[:, 0] != Fn[:, 2]); Fn, Wn = Fn[ok], Wn[ok]
print('اصلی: مثلث', len(Fn), flush=True)

# صفحه‌های خطای هر رأس
a, b, c = P[Fn[:, 0]], P[Fn[:, 1]], P[Fn[:, 2]]
n = np.cross(b - a, c - a); L = np.linalg.norm(n, axis=1) + 1e-20; un = n / L[:, None]
pl = np.concatenate([un, -(un * a).sum(1)[:, None]], 1)
iu = [(0, 0), (0, 1), (0, 2), (0, 3), (1, 1), (1, 2), (1, 3), (2, 2), (2, 3), (3, 3)]
Qa = np.zeros((len(P), 10))
for k, (i, j) in enumerate(iu):
    v = pl[:, i] * pl[:, j] * L / 2
    for corner in range(3): Qa[:, k] += np.bincount(Fn[:, corner], v, len(P))
Q = Qa.tolist(); PL = P.tolist(); F = Fn.tolist(); fw = Wn.tolist()
total = len(F); alive = bytearray([1]) * total
VF = [[] for _ in range(len(P))]
for fi, f in enumerate(F):
    VF[f[0]].append(fi); VF[f[1]].append(fi); VF[f[2]].append(fi)

def cost(u, v):
    q = Q[u]; r = Q[v]; x, y, z = PL[v]
    e = ((q[0]+r[0])*x*x + 2*(q[1]+r[1])*x*y + 2*(q[2]+r[2])*x*z + 2*(q[3]+r[3])*x + (q[4]+r[4])*y*y + 2*(q[5]+r[5])*y*z + 2*(q[6]+r[6])*y
         + (q[7]+r[7])*z*z + 2*(q[8]+r[8])*z + q[9]+r[9])
    ux, uy, uz = PL[u]
    return (e if e > 0 else 0.0) + 1e-9 * ((ux-x)**2 + (uy-y)**2 + (uz-z)**2)
def cross(a, b, c):
    ux, uy, uz = b[0]-a[0], b[1]-a[1], b[2]-a[2]; vx, vy, vz = c[0]-a[0], c[1]-a[1], c[2]-a[2]
    return (uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx)
ver = [0] * len(PL)
E = np.sort(np.concatenate([Fn[:, [0, 1]], Fn[:, [1, 2]], Fn[:, [2, 0]]]), axis=1); E = np.unique(E, axis=0)
heap = []
for u, v in E.tolist():
    cu, cv = cost(u, v), cost(v, u)
    heap.append((cu, u, v, 0, 0) if cu <= cv else (cv, v, u, 0, 0))
heapq.heapify(heap)
del E
while heap and total > TARGET:
    _, u, v, vu, vv = heapq.heappop(heap)
    if ver[u] != vu or ver[v] != vv: continue
    shared = []; rest = []
    for fi in VF[u]:
        if not alive[fi]: continue
        f = F[fi]
        if u not in f: continue
        (shared if v in f else rest).append(fi)
    if not shared: continue
    wmap = {}
    for fi in shared: wmap[fw[fi][F[fi].index(u)]] = fw[fi][F[fi].index(v)]
    good = True
    for fi in rest:
        f = F[fi]; k = f.index(u)
        if fw[fi][k] not in wmap: good = False; break
        n0 = cross(PL[f[0]], PL[f[1]], PL[f[2]]); g = f[:]; g[k] = v; n1 = cross(PL[g[0]], PL[g[1]], PL[g[2]])
        l0 = (n0[0]**2+n0[1]**2+n0[2]**2)**.5; l1 = (n1[0]**2+n1[1]**2+n1[2]**2)**.5
        if l1 < 1e-14 or (l0 > 1e-14 and (n0[0]*n1[0]+n0[1]*n1[1]+n0[2]*n1[2])/(l0*l1) < 0.2): good = False; break
    if not good: continue
    for fi in shared: alive[fi] = 0; total -= 1
    for fi in rest:
        k = F[fi].index(u); fw[fi][k] = wmap[fw[fi][k]]; F[fi][k] = v; VF[v].append(fi)
    VF[u] = []; ver[u] += 1
    q = Q[u]; r = Q[v]; Q[v] = [q[i] + r[i] for i in range(10)]; ver[v] += 1
    VF[v] = [fi for fi in VF[v] if alive[fi]]
    nb = set()
    for fi in VF[v]: nb.update(F[fi])
    nb.discard(v)
    for w in nb:
        cu, cv = cost(v, w), cost(w, v)
        heapq.heappush(heap, (cu, v, w, ver[v], ver[w]) if cu <= cv else (cv, w, v, ver[w], ver[v]))
keep = np.frombuffer(bytes(alive), np.uint8).astype(bool)
F = np.array(F)[keep]; fw = np.array(fw)[keep]
print('بعد از ساده‌سازی: مثلث', len(F), flush=True)

# جدا کردن چرخ‌ها (مختصات خام مدل: دماغه -X ، کف چرخ y=0)
C = P[F].mean(1); x, y, z = C[:, 0], C[:, 1], C[:, 2]; az = np.abs(z)
gear_main = (x > 0.02) & (x < 0.165) & (((az > 0.104) & (az < 0.172) & (y < 0.062))
            | ((az > 0.1165) & (az < 0.139) & (y < 0.099)) | ((az > 0.138) & (az < 0.17) & (x > 0.06) & (x < 0.146) & (y < 0.087)))
gears = {
    'gear_nose': (x > -0.515) & (x < -0.29) & (az < 0.032) & (y < 0.0655),
    'gear_l':    gear_main & (z > 0),
    'gear_r':    gear_main & (z < 0),
}
isgear = gears['gear_nose'] | gear_main

# درهای دریچهٔ سلاح: مثلث‌های شکم دقیقاً روی لبهٔ مستطیل بریده می‌شوند (UV درون‌یابی می‌شود)
BX0, BX1, BW = -0.175, 0.035, 0.068
P = list(map(np.array, P)); UVS = list(map(np.array, W_uv))
def split(poly, axis, val):   # poly: [(موقعیت, uv)]
    lo, hi = [], []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; da, db = a[0][axis] - val, b[0][axis] - val
        if da <= 0: lo.append(a)
        if da >= 0: hi.append(a)
        if da * db < 0:
            t = da / (da - db); m = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); lo.append(m); hi.append(m)
    return lo, hi
out = {k: ([], []) for k in ('body', 'gear_nose', 'gear_l', 'gear_r', 'door_l', 'door_r')}
def emit(name, poly):
    if len(poly) < 3: return
    ids = []
    for p, t in poly: ids.append(len(P)); P.append(p); UVS.append(t)
    for i in range(1, len(ids) - 1): out[name][0].append([ids[0], ids[i], ids[i + 1]]); out[name][1].append([ids[0], ids[i], ids[i + 1]])
for fi, (f, w) in enumerate(zip(F.tolist(), fw.tolist())):
    g = next((k for k, m in gears.items() if m[fi]), None)
    A = np.array([P[v] for v in f])
    belly = g is None and A[:, 0].max() > BX0 and A[:, 0].min() < BX1 and A[:, 2].max() > -BW and A[:, 2].min() < BW and A[:, 1].max() < 0.075
    if not belly:
        out[g or 'body'][0].append(f); out[g or 'body'][1].append(w); continue
    poly = [(P[v], UVS[u]) for v, u in zip(f, w)]
    for axis, val, keep_hi in ((0, BX0, True), (0, BX1, False), (2, -BW, True), (2, BW, False)):
        lo, hi = split(poly, axis, val)
        emit('body', lo if keep_hi else hi); poly = hi if keep_hi else lo
        if len(poly) < 3: break
    else:
        r, l = split(poly, 2, 0.0); emit('door_r', r); emit('door_l', l)

# دماغه رو به +Z ، رأس‌های هم‌مکان دوباره یکی می‌شوند
P = np.array(P); W_uv = np.array(UVS)
P = np.stack([P[:, 2], P[:, 1], -P[:, 0]], 1)
P, remap = np.unique(np.round(P, 6), axis=0, return_inverse=True); remap = remap.reshape(-1)
parts = {}
allF = []; allW = []
for name, (fl, wl) in out.items():
    n0 = len(allF); allF += remap[np.array(fl)].tolist(); allW += wl; parts[name] = slice(n0, len(allF))
F = np.array(allF); fw = np.array(allW)

views = []; accs = []; blobs = []; off = 0
def view(b, target=None, stride=None):
    global off
    b = bytes(b); b += b'\0' * ((4 - len(b) % 4) % 4); v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(b)}
    if target: v['target'] = target
    if stride: v['byteStride'] = stride
    views.append(v); blobs.append(b); off += len(b); return len(views) - 1
def accessor(arr, ct, typ, target=None, mm=False, normalized=False, stride=None):
    a = {'bufferView': view(arr.tobytes(), target, stride), 'componentType': ct, 'count': len(arr), 'type': typ}
    if normalized: a['normalized'] = True
    if mm: a['min'] = np.atleast_1d(arr.min(0)).tolist(); a['max'] = np.atleast_1d(arr.max(0)).tolist()
    accs.append(a); return len(accs) - 1

meshes = []; nodes = []
for name, mask in parts.items():
    fl = F[mask]; wl = fw[mask]
    fine = (fl[:, 0] != fl[:, 1]) & (fl[:, 1] != fl[:, 2]) & (fl[:, 0] != fl[:, 2]); fl, wl = fl[fine], wl[fine]
    print(' ', name, len(fl))
    A = P[fl]; gn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); u = gn / (np.linalg.norm(gn, axis=1, keepdims=True) + 1e-20)
    around = {}
    for i, f in enumerate(fl.tolist()):
        for v in f: around.setdefault(v, []).append(i)
    keys = {}; vp = []; vw = []; vn = []; ind = []
    for i, (f, w) in enumerate(zip(fl.tolist(), wl.tolist())):
        for k in range(3):
            v = f[k]; near = np.array(around[v]); sel = near[u[near] @ u[i] > 0.72]
            m = gn[sel].sum(0) if len(sel) else gn[i]; m = m / (np.linalg.norm(m) + 1e-20)
            q = np.clip(np.round(m * 127), -127, 127).astype(int)
            key = (v, w[k], q[0] // 8, q[1] // 8, q[2] // 8)
            if key not in keys: keys[key] = len(vp); vp.append(v); vw.append(w[k]); vn.append(q)
            ind.append(keys[key])
    pts = P[vp]
    pivot = np.zeros(3)
    if name.startswith('gear'):   # لولا: بالای پایهٔ چرخ
        pivot = np.array([(pts[:, 0].min() + pts[:, 0].max()) / 2, pts[:, 1].max(), (pts[:, 2].min() + pts[:, 2].max()) / 2])
    elif name.startswith('door'):   # لولا: لبهٔ بیرونی در
        edge = pts[:, 0].max() if pts[:, 0].mean() > 0 else pts[:, 0].min()
        pivot = np.array([edge, np.median(pts[np.abs(pts[:, 0] - edge) < 0.004, 1]), (pts[:, 2].min() + pts[:, 2].max()) / 2])
    nr8 = np.zeros((len(vn), 4), 'i1'); nr8[:, :3] = np.array(vn)
    attrs = {'POSITION': accessor((pts - pivot).astype('<f4'), 5126, 'VEC3', 34962, mm=True), 'NORMAL': accessor(nr8, 5120, 'VEC3', 34962, normalized=True, stride=4),
             'TEXCOORD_0': accessor(W_uv[vw].astype('<f4'), 5126, 'VEC2', 34962)}
    ia = np.array(ind, '<u2' if len(vp) < 65535 else '<u4')
    meshes.append({'primitives': [{'attributes': attrs, 'indices': accessor(ia, 5123 if len(vp) < 65535 else 5125, 'SCALAR', 34963), 'material': 0}]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': pivot.tolist()})

tx = J['textures'][J['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']; bv = J['bufferViews'][J['images'][tx]['bufferView']]
im = Image.open(io.BytesIO(BIN[bv.get('byteOffset', 0):][:bv['byteLength']])).convert('RGB').resize((1024, 1024), Image.LANCZOS)
x = np.asarray(im) / 255.0
x = x ** 0.72                                                  # بازی خروجی خطی دارد؛ استتار تیره روشن‌تر می‌شود
out = io.BytesIO(); Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).save(out, 'JPEG', quality=84, optimize=True)
gj = {'asset': {'version': '2.0', 'generator': 'make-j36.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
      'images': [{'mimeType': 'image/jpeg', 'bufferView': view(out.getvalue())}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'textures': [{'source': 0, 'sampler': 0}],
      'materials': [{'name': 'j36', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.2, 'roughnessFactor': 0.65}}],
      'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': off}], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4); bin_ = b''.join(blobs)
data = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_
open(dst, 'wb').write(data); print('نوشته شد', dst, round(len(data) / 1024), 'KB', 'قبلی را جایگزین کرد')
