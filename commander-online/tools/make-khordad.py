#!/usr/bin/env python3
"""مدل سامانهٔ ۱۵ خرداد (حدود ۱ میلیون مثلث) را برای بازی سبک می‌کند؛ ساختار گره‌ها و انیمیشن‌های خودِ مدل حفظ می‌شود.
   مش‌های سنگین (بدنه، لانچر، چرخ‌ها، درپوش‌ها) ساده می‌شوند، فقط تکسچر رنگ می‌ماند و دو انیمیشن نمایشی حذف می‌شود.
   اجرا:  python3 tools/make-khordad.py <15khordad_artesh.glb> dist/models/khordad.glb"""
import sys, json, struct, io, heapq
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + jl]); BIN = d[28 + jl:]
DT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def raw(v): o = v.get('byteOffset', 0); return BIN[o:o + v['byteLength']]
def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]
    return np.frombuffer(BIN, DT[a['componentType']], a['count'] * NC[a['type']], bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], NC[a['type']])

def simplify(pos0, uv0, idx, TARGET):
    P, pinv = np.unique(np.round(pos0, 5), axis=0, return_inverse=True)
    _, wfirst, winv = np.unique(np.concatenate([pinv.reshape(-1, 1), np.round(uv0 * 2048)], 1), axis=0, return_index=True, return_inverse=True)
    W_uv = uv0[wfirst]
    Fn = pinv.reshape(-1)[idx]; Wn = winv.reshape(-1)[idx]
    ok = (Fn[:, 0] != Fn[:, 1]) & (Fn[:, 1] != Fn[:, 2]) & (Fn[:, 0] != Fn[:, 2]); Fn, Wn = Fn[ok], Wn[ok]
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
        if ver[u] != vu or ver[v] != vv : continue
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
    fine = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, fw = F[fine], fw[fine]
    A = P[F]; gn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); u = gn / (np.linalg.norm(gn, axis=1, keepdims=True) + 1e-20)
    around = {}
    for i, f in enumerate(F.tolist()):
        for v in f: around.setdefault(v, []).append(i)
    keys = {}; vp = []; vw = []; vn = []; ind = []
    for i, (f, w) in enumerate(zip(F.tolist(), fw.tolist())):
        for k in range(3):
            v = f[k]; near = np.array(around[v]); sel = near[u[near] @ u[i] > 0.72]
            m = gn[sel].sum(0) if len(sel) else gn[i]; m = m / (np.linalg.norm(m) + 1e-20)
            q = np.clip(np.round(m * 127), -127, 127).astype(int)
            key = (v, w[k], q[0] // 8, q[1] // 8, q[2] // 8)
            if key not in keys: keys[key] = len(vp); vp.append(v); vw.append(w[k]); vn.append(q)
            ind.append(keys[key])
    nr = np.zeros((len(vn), 4), 'i1'); nr[:, :3] = np.array(vn)
    return P[vp].astype('<f4'), nr, W_uv[vw].astype('<f4'), np.array(ind, '<u2' if len(vp) < 65535 else '<u4')

J['animations'] = [a for a in J['animations'] if a['name'] in ('02_Jacks_Deploy', '03_Launcher_Raise', '04_Missile_Launch', '05_Stow')]
views, blobs, accs, off = [], [], [], 0
dup = {}
def view(b, **extra):
    global off
    b = bytes(b); key = (b, str(extra))
    if key in dup: return dup[key]                      # قطعه‌های تکراری (دودها) یک بار ذخیره می‌شوند
    dup[key] = len(views); pad = b + b'\0' * (-len(b) % 4); views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **extra}); blobs.append(pad); off += len(pad); return len(views) - 1
seen = {}
def copy(i):
    if i not in seen:
        a = dict(J['accessors'][i]); v = J['bufferViews'][a['bufferView']]; n = NC[a['type']] * {5126: 4, 5125: 4, 5123: 2, 5122: 2, 5121: 1, 5120: 1}[a['componentType']]
        st = v.get('byteStride') or n; o = v.get('byteOffset', 0) + a.pop('byteOffset', 0)
        data = b''.join(BIN[o + k * st:o + k * st + n] for k in range(a['count'])) if st != n else BIN[o:o + n * a['count']]
        a['bufferView'] = view(data); seen[i] = len(accs); accs.append(a)
    return seen[i]
def put(arr, ct, typ, **kw):
    ev = {}
    if 'target' in kw: ev['target'] = kw.pop('target')
    if 'stride' in kw: ev['byteStride'] = kw.pop('stride')
    accs.append({'bufferView': view(arr.tobytes(), **ev), 'componentType': ct, 'count': len(arr), 'type': typ, **kw}); return len(accs) - 1

budget = {'body_m': 46000, 'launcher_m': 30000, 'lid': 500, 'wheel': 2600}
names = {n['mesh']: n['name'] for n in J['nodes'] if 'mesh' in n}
for mi, m in enumerate(J['meshes']):
    name = names[mi]
    target = budget.get(name) or (budget['lid'] if name.startswith('lid') else budget['wheel'] if name.startswith('wheel') else 0)
    for p in m['primitives']:
        if target:
            pos, nr, uv, ind = simplify(acc(p['attributes']['POSITION']).astype(np.float64), acc(p['attributes']['TEXCOORD_0']).astype(np.float64), acc(p['indices']).reshape(-1, 3).astype(np.int64), target)
            print(name, len(ind) // 3, flush=True)
            p['attributes'] = {'POSITION': put(pos, 5126, 'VEC3', target=34962, min=pos.min(0).tolist(), max=pos.max(0).tolist()),
                               'NORMAL': put(nr, 5120, 'VEC3', target=34962, stride=4, normalized=True), 'TEXCOORD_0': put(uv, 5126, 'VEC2', target=34962)}
            p['indices'] = put(ind, 5123 if ind.dtype.itemsize == 2 else 5125, 'SCALAR', target=34963)
        else:
            p['attributes'] = {k: copy(v) for k, v in p['attributes'].items()}
            if 'indices' in p: p['indices'] = copy(p['indices'])
            if 'targets' in p: p['targets'] = [{k: copy(v) for k, v in t.items()} for t in p['targets']]
for a in J['animations']:
    for s in a['samplers']: s['input'] = copy(s['input']); s['output'] = copy(s['output'])

# فقط تکسچر رنگ بدنه و برچسب‌ها
main = J['materials'][0]; main.pop('normalTexture', None); main['pbrMetallicRoughness'].pop('metallicRoughnessTexture', None)
main['pbrMetallicRoughness'].update(metallicFactor=0.2, roughnessFactor=0.7)
srcs = []
for mat in J['materials']:
    t = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if t:
        s = J['textures'][t['index']]['source']
        if s not in srcs: srcs.append(s)
        t['index'] = srcs.index(s); t.pop('texCoord', None)
images = []
for k, s in enumerate(srcs):
    im = J['images'][s]; b = raw(J['bufferViews'][im['bufferView']])
    if im['mimeType'] == 'image/jpeg':
        img = Image.open(io.BytesIO(b)).convert('RGB').resize((1536, 1536), Image.LANCZOS)
        x = (np.asarray(img) / 255.0) ** 0.74; x = x + (x.mean(2, keepdims=True) - x) * 0.16      # بازی خروجی خطی دارد؛ روشن‌تر و کمی خاکی‌تر
        o = io.BytesIO(); Image.fromarray((x * 255).astype(np.uint8)).save(o, 'JPEG', quality=83, optimize=True); b = o.getvalue()
    images.append({'mimeType': im['mimeType'], 'bufferView': view(b)})
J['images'] = images; J['textures'] = [{'source': i} for i in range(len(images))]; J.pop('samplers', None)
J['accessors'] = accs; J['bufferViews'] = views; J['buffers'] = [{'byteLength': off}]
J['extensionsUsed'] = J.get('extensionsUsed', []) + ['KHR_mesh_quantization']; J['extensionsRequired'] = ['KHR_mesh_quantization']
js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); b = b''.join(blobs)
open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(b), b'BIN\0') + b)
print('نوشته شد', dst, round((28 + len(js) + len(b)) / 1024), 'KB')
