#!/usr/bin/env python3
"""Su-35 ایرانی: استتار کویری، نشان دایره‌ای و پرچم ایران را از روی مختصات سه‌بعدی روی بافت می‌کشد
   (به‌جای استتار و ستارهٔ روسی) و سه چرخ را جدا می‌کند (gear_nose / gear_l / gear_r). دماغه رو به +Z.
   اجرا:  python3 tools/make-su35.py <SU-35.glb> dist/models/su35.glb"""
import sys, json, struct, io
import numpy as np
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + jl]); BIN = d[28 + jl:]
def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]
    t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(BIN, t, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], n)
pr = J['meshes'][0]['primitives'][0]
P = acc(pr['attributes']['POSITION']).astype(float); N = acc(pr['attributes']['NORMAL']).astype(float); UV = acc(pr['attributes']['TEXCOORD_0']).astype(float)
I = acc(pr['indices']).reshape(-1, 3).astype(np.int64)
tx = J['textures'][J['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']; bv = J['bufferViews'][J['images'][tx]['bufferView']]
S = 2048
im = Image.open(io.BytesIO(BIN[bv.get('byteOffset', 0):][:bv['byteLength']])).convert('RGB').resize((S, S), Image.LANCZOS)
rgb = np.asarray(im, float) / 255

# نقشهٔ مختصات سه‌بعدی و نرمال برای هر تکسل
pos = np.zeros((S, S, 3)); nrm = np.zeros((S, S, 3)); cov = np.zeros((S, S), bool)
T = UV[I] * S
for f, t in zip(I, T):
    x0, y0 = np.floor(t.min(0) - 1.5).astype(int); x1, y1 = np.ceil(t.max(0) + 1.5).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, S - 1), min(y1, S - 1)
    if x1 < x0 or y1 < y0: continue
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
    (ax, ay), (bx, by), (cx, cy) = t
    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-9: continue
    w0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den; w1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den; w2 = 1 - w0 - w1
    W = np.stack([w0, w1, w2], -1); inside = W.min(-1) >= -0.02; near = (W.min(-1) >= -0.6) & ~inside
    iy, ix = (gy - .5).astype(int), (gx - .5).astype(int)
    for m in (near & ~cov[iy, ix], inside):
        pos[iy[m], ix[m]] = W[m] @ P[f]; nrm[iy[m], ix[m]] = W[m] @ N[f]; cov[iy[m], ix[m]] = True
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; ny = nrm[..., 1] / (np.linalg.norm(nrm, axis=2) + 1e-9); nx = nrm[..., 0] / (np.linalg.norm(nrm, axis=2) + 1e-9)

r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
lum = rgb @ [0.3, 0.59, 0.11]; mx = rgb.max(2); sat = mx - rgb.min(2)
red = (r - g > 0.18) & (r - b > 0.12) & (g < 0.45)                          # ستاره‌ها
navy = (b - r > 0.05) & (lum < 0.36) & (b - g > 0.02)
paint = cov & (((sat < 0.12) & (lum > 0.3)) | navy | red)

# خطوط بدنه: روشنایی نسبت به میانه
L8 = Image.fromarray((lum * 255).astype(np.uint8))
med = np.asarray(L8.filter(ImageFilter.MedianFilter(9)), float) / 255
detail = np.clip((lum + 0.04) / (med + 0.04), 0.7, 1.12); detail[red] = 1

def noise(p, freq, seed):
    q = p * freq; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f)
    def h(dx, dy, dz):
        n = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647 + seed * 1274126177
        n = (n ^ (n >> 13)) * 1103515245; return ((n ^ (n >> 16)) & 0xffff) / 65535
    fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
    a = h(0, 0, 0) * (1 - fx) + h(1, 0, 0) * fx; bb = h(0, 1, 0) * (1 - fx) + h(1, 1, 0) * fx
    c = h(0, 0, 1) * (1 - fx) + h(1, 0, 1) * fx; dd = h(0, 1, 1) * (1 - fx) + h(1, 1, 1) * fx
    return (a * (1 - fy) + bb * fy) * (1 - fz) + (c * (1 - fy) + dd * fy) * fz
flat = pos * [1, 0.45, 1]
n1 = noise(flat, 7.5, 3) * 0.75 + noise(flat, 19, 5) * 0.25
n2 = noise(flat, 9, 11) * 0.75 + noise(flat, 23, 13) * 0.25
col = np.zeros_like(rgb); col[:] = [0.76, 0.64, 0.43]                       # شنی
col[n1 > 0.57] = [0.45, 0.29, 0.17]                                         # قهوه‌ای
col[(n2 > 0.61) & (n1 <= 0.57)] = [0.36, 0.40, 0.24]                        # زیتونی
under = ny < -0.35; col[under] = [0.62, 0.72, 0.80]                         # شکم آبی-خاکستری
ax_ = np.abs(x); wtop = np.where(x < 0, 0.153, 0.150 - 0.065 * ax_)            # سطح بالایی بال (مدل کمی نامتقارن است)
stores = (((ax_ > 0.15) & (y < wtop - 0.022)) | (ax_ > 0.515)) & (z > -0.12) & (z < 0.14) & (ax_ > 0.15)   # موشک‌ها و پایه‌ها
col[stores] = [0.84, 0.85, 0.83]
radome = z > 0.515; col[radome] = [0.50, 0.52, 0.55]
out = rgb.copy(); out[paint] = np.clip(col * detail[..., None], 0, 1)[paint]

# نشان‌های ایران
def disc(mask, cx, cz, R):
    rr = np.hypot(x - cx, z - cz)
    for k, c in ((1.0, [0.84, 0.08, 0.10]), (0.70, [0.97, 0.97, 0.95]), (0.38, [0.06, 0.55, 0.25])):
        out[mask & (rr < R * k)] = c
for sgn in (-1, 1):
    top = cov & (ny > 0.4) & (y > wtop - 0.016); bot = cov & (ny < -0.4) & (y > wtop - 0.04)
    disc(top, sgn * 0.335, -0.018, 0.05)
    disc(bot, sgn * 0.335, -0.018, 0.05)
    fin = cov & (np.abs(nx) > 0.55) & (np.abs(x) > 0.1) & (np.abs(x) < 0.19) & (x * sgn > 0)
    yy = y + 0.0 * z
    zc = -0.175 - (yy - 0.25) * 0.7                                          # پرچم هم‌راستا با شیب سکان
    flag = fin & (np.abs(z - zc) < 0.036) & (yy > 0.228) & (yy < 0.276)
    out[flag & (yy >= 0.260)] = [0.06, 0.55, 0.25]; out[flag & (yy < 0.260) & (yy >= 0.244)] = [0.97, 0.97, 0.95]; out[flag & (yy < 0.244)] = [0.84, 0.08, 0.10]
print('بافت رنگ شد', flush=True)

C = P[I].mean(1); cx, cy, cz = C[:, 0], C[:, 1], C[:, 2]
part = np.zeros(len(I), int)
part[(np.abs(cx) < 0.04) & (cz > 0.35) & (cz < 0.46) & (cy < 0.128)] = 1
for k, s in ((2, -1), (3, 1)):
    part[(cx * s > 0.075) & (cx * s < 0.17) & (cz > -0.075) & (cz < 0.075) & (cy < 0.078)] = k
views = []; accs = []; blobs = []; off = 0
def view(bb, target=None):
    global off
    bb = bytes(bb); bb += b'\0' * ((4 - len(bb) % 4) % 4); v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(bb)}
    if target: v['target'] = target
    views.append(v); blobs.append(bb); off += len(bb); return len(views) - 1
def accessor(a, ct, typ, target, mm=False):
    q = {'bufferView': view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': typ}
    if mm: q['min'] = a.min(0).tolist(); q['max'] = a.max(0).tolist()
    accs.append(q); return len(accs) - 1
meshes = []; nodes = []
for k, name in enumerate(['body', 'gear_nose', 'gear_l', 'gear_r']):
    f = I[part == k]; used, ind = np.unique(f, return_inverse=True); pts = P[used]; print(' ', name, len(f))
    piv = np.zeros(3) if k == 0 else np.array([(pts[:, 0].min() + pts[:, 0].max()) / 2, pts[:, 1].max(), (pts[:, 2].min() + pts[:, 2].max()) / 2])
    at = {'POSITION': accessor((pts - piv).astype('<f4'), 5126, 'VEC3', 34962, True), 'NORMAL': accessor(N[used].astype('<f4'), 5126, 'VEC3', 34962),
          'TEXCOORD_0': accessor(UV[used].astype('<f4'), 5126, 'VEC2', 34962)}
    big = len(used) > 65535
    ia = accessor(ind.reshape(-1).astype('<u4' if big else '<u2'), 5125 if big else 5123, 'SCALAR', 34963)
    meshes.append({'primitives': [{'attributes': at, 'indices': ia, 'material': 0}]}); nodes.append({'name': name, 'mesh': k, 'translation': piv.tolist()})
buf = io.BytesIO(); Image.fromarray((out * 255).astype(np.uint8)).resize((1536, 1536), Image.LANCZOS).save(buf, 'JPEG', quality=86, optimize=True)
gj = {'asset': {'version': '2.0', 'generator': 'make-su35.py'}, 'scene': 0, 'scenes': [{'nodes': [0, 1, 2, 3]}], 'nodes': nodes, 'meshes': meshes,
      'images': [{'mimeType': 'image/jpeg', 'bufferView': view(buf.getvalue())}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'textures': [{'source': 0, 'sampler': 0}],
      'materials': [{'name': 'su35', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.2, 'roughnessFactor': 0.8}}],
      'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': off}]}
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4); bn = b''.join(blobs)
data = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bn)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bn), b'BIN\0') + bn
open(dst, 'wb').write(data); print('نوشته شد', dst, round(len(data) / 1024), 'KB')
