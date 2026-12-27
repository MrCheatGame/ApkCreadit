#!/usr/bin/env python3
"""F-4 Phantom II ایرانی: مدل (حدود ۱ میلیون مثلث) را سبک می‌کند، سه چرخ را جدا می‌کند و به‌جای رنگ و نشان آمریکایی
   استتار «آسیای صغیر» نیروی هوایی ایران، نشان دایره‌ای، پرچم و شمارهٔ فارسی روی سکان می‌کشد. دماغه رو به +Z است.
   اجرا:  python3 tools/make-f4.py <F-4.glb> dist/models/f4.glb [تعداد مثلث]"""
import sys, json, struct, io, heapq
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
TARGET = int(sys.argv[3]) if len(sys.argv) > 3 else 45000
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
C = P[Fn].mean(1); x, y, z = C[:, 0], C[:, 1], C[:, 2]
part = np.zeros(len(Fn), int)                                               # 0 = body
part[(np.abs(x) < .035) & (z > .40) & (z < .48) & (y < .10)] = 1
for k, s in ((2, -1), (3, 1)): part[(x * s > .174) & (x * s < .213) & (z > -.10) & (z < .005) & (y < .088)] = k
NAMES = ['body', 'gear_nose', 'gear_l', 'gear_r']
vmin = np.full(len(P), 99); vmax = np.full(len(P), -1)
for c in range(3): np.minimum.at(vmin, Fn[:, c], part); np.maximum.at(vmax, Fn[:, c], part)
mixed = (vmin != vmax).tolist()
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
    if ver[u] != vu or ver[v] != vv or mixed[u]: continue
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
F = np.array(F)[keep]; fw = np.array(fw)[keep]; part = part[keep]
print('بعد از ساده‌سازی: مثلث', len(F), flush=True)
# دماغه (-X خام) رو به +Z
W_uv = np.array(W_uv)
parts = {n: np.where(part == i)[0] for i, n in enumerate(NAMES)}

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
S = 2048
rgb = np.asarray(Image.open(io.BytesIO(BIN[bv.get('byteOffset', 0):][:bv['byteLength']])).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
pos = np.zeros((S, S, 3)); nrm = np.zeros((S, S, 3)); cov = np.zeros((S, S), bool); tpart = np.zeros((S, S), int)
for f, w, pt in zip(F, fw, part):
    t = W_uv[w] * S; A = P[f]; gn = np.cross(A[1] - A[0], A[2] - A[0]); gn /= np.linalg.norm(gn) + 1e-20
    x0, y0 = np.maximum(np.floor(t.min(0) - 1.5).astype(int), 0); x1, y1 = np.minimum(np.ceil(t.max(0) + 1.5).astype(int), S - 1)
    if x1 < x0 or y1 < y0: continue
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
    (ax, ay), (bx, by), (cx, cy) = t
    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-9: continue
    w0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den; w1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den
    W = np.stack([w0, w1, 1 - w0 - w1], -1); inside = W.min(-1) >= -0.02; near = (W.min(-1) >= -0.6) & ~inside
    iy, ix = (gy - .5).astype(int), (gx - .5).astype(int)
    for m in (near & ~cov[iy, ix], inside):
        pos[iy[m], ix[m]] = W[m] @ A; nrm[iy[m], ix[m]] = gn; cov[iy[m], ix[m]] = True; tpart[iy[m], ix[m]] = pt
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; nx, ny = nrm[..., 0], nrm[..., 1]; ax_ = np.abs(x)
r, g, bl = rgb[..., 0], rgb[..., 1], rgb[..., 2]; lum = rgb @ [0.3, 0.59, 0.11]
def noise(p, freq, seed):
    q = p * freq; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f)
    def h(dx, dy, dz):
        n = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647 + seed * 1274126177
        n = (n ^ (n >> 13)) * 1103515245; return ((n ^ (n >> 16)) & 0xffff) / 65535
    fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
    a = h(0, 0, 0) * (1 - fx) + h(1, 0, 0) * fx; bb = h(0, 1, 0) * (1 - fx) + h(1, 1, 0) * fx
    c = h(0, 0, 1) * (1 - fx) + h(1, 0, 1) * fx; dd = h(0, 1, 1) * (1 - fx) + h(1, 1, 1) * fx
    return (a * (1 - fy) + bb * fy) * (1 - fz) + (c * (1 - fy) + dd * fy) * fz
med = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)), float) / 255
detail = np.clip((lum + 0.04) / (med + 0.04), 0.78, 1.06)
detail[(lum > 0.68) | (bl > r + 0.06)] = 1
fin = cov & (ax_ < 0.03) & (y > 0.195) & (z < -0.3)
detail[fin] = 1
canopy = (z > 0.17) & (z < 0.47) & (y > 0.178) & (ax_ < 0.05) & (bl >= r - 0.015) & (lum < 0.62)
nozzle = (z < -0.2) & (z > -0.33) & (y > 0.07) & (y < 0.15) & (ax_ < 0.1) & (np.abs(r - bl) < 0.09)
warn = (r - g > 0.2) & (r - bl > 0.2) & ~fin
paint = cov & (tpart == 0) & ~canopy & ~nozzle & ~warn & ((lum > 0.07) | fin)
tank = (ax_ < 0.045) & (z > -0.17) & (z < 0.14) & (y < 0.088)
stores = ((ax_ > 0.115) & (y < 0.085)) | tank
flat = pos * [1, 0.5, 1]
n1 = noise(flat, 6.5, 21) * 0.78 + noise(flat, 17, 5) * 0.22
n2 = noise(flat, 8, 37) * 0.78 + noise(flat, 21, 13) * 0.22
col = np.zeros_like(rgb); col[:] = [0.78, 0.67, 0.48]                       # خاکی روشن
col[n1 > 0.55] = [0.48, 0.32, 0.22]                                         # قهوه‌ای سیر
col[(n2 > 0.57) & (n1 <= 0.55)] = [0.36, 0.45, 0.28]                        # سبز
col[ny < -0.35] = [0.74, 0.76, 0.75]                                        # شکم خاکستری روشن
col[stores] = [0.82, 0.82, 0.79]
col[(z > 0.515) & (y > 0.09)] = [0.09, 0.09, 0.10]                          # دماغهٔ رادار
out = rgb.copy(); out[paint] = np.clip(col * detail[..., None], 0, 1)[paint]

GREEN, WHITE, RED = [0.05, 0.55, 0.24], [0.97, 0.97, 0.95], [0.85, 0.07, 0.09]
def roundel(mask, du, dv, R):
    rr = np.hypot(du, dv)
    for k, c in ((1.0, RED), (0.70, WHITE), (0.38, GREEN)): out[mask & (rr < R * k)] = c
for s in (-1, 1):
    top = cov & (ny > 0.4) & (y > 0.085) & (y < 0.135); bot = cov & (ny < -0.4) & (y > 0.07) & (y < 0.12)
    for m in (top, bot): roundel(m, x - s * 0.262, z + 0.113, 0.042)
    roundel(cov & (tpart == 0) & (nx * s > 0.6) & (x * s > 0.055) & (x * s < 0.125) & ~stores, z - 0.12, y - 0.145, 0.028)   # کنار بدنه
# پرچم و شمارهٔ ردیف روی سکان
txt = Image.new('L', (600, 150), 0); dr = ImageDraw.Draw(txt)
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 120)
dr.text((300, 75), '۳-۶۶۰۲', fill=255, font=font, anchor='mm'); txt = np.asarray(txt) > 110
for s in (-1, 1):
    side = fin & (nx * s > 0.6)
    band = side & (z < -0.40 - (y - 0.29) * 1.6) & (y > 0.288) & (y < 0.324)
    out[band & (y >= 0.312)] = GREEN; out[band & (y < 0.312) & (y >= 0.300)] = WHITE; out[band & (y < 0.300)] = RED
    u = 0.5 - s * (z + 0.452) / 0.13; v = (0.282 - y) / 0.034          # هر دو طرف از چپ به راست خوانده می‌شود
    m = side & (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    hit = np.zeros_like(m); hit[m] = txt[(v[m] * 150).astype(int), (u[m] * 600).astype(int)]
    out[hit] = [0.06, 0.06, 0.07]
im = Image.fromarray((out * 255).astype(np.uint8)).resize((1536, 1536), Image.LANCZOS)
out = io.BytesIO(); im.save(out, 'JPEG', quality=84, optimize=True)
gj = {'asset': {'version': '2.0', 'generator': 'make-f4.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
      'images': [{'mimeType': 'image/jpeg', 'bufferView': view(out.getvalue())}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'textures': [{'source': 0, 'sampler': 0}],
      'materials': [{'name': 'f4', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.2, 'roughnessFactor': 0.8}}],
      'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': off}], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4); bin_ = b''.join(blobs)
data = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_
open(dst, 'wb').write(data); print('نوشته شد', dst, round(len(data) / 1024), 'KB', 'قبلی را جایگزین کرد')
