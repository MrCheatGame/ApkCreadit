#!/usr/bin/env python3
"""بافت‌های «ماهواره‌ای» زمین و دریا (یک‌بار ساخته می‌شوند؛ بازی فقط آن‌ها را می‌خواند).
اجرا:  python3 -I make-earth.py land.json ../dist/textures
land.json = فهرست [x,y] مرکز خانه‌های خشکی در مختصات بازی."""
import json, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

land_json, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)

W, H = 4096, 2048
lon = (np.arange(W, dtype=np.float32) + 0.5) / W * 360 - 180
lat = 90 - (np.arange(H, dtype=np.float32) + 0.5) / H * 180
LON, LAT = np.meshgrid(lon, lat)


def vnoise(w, h, cells_x, cells_y):
    """نویز نرمِ تکرارشونده (کاشی‌پذیر) در بازهٔ ۰..۱"""
    g = rng.random((cells_y, cells_x)).astype(np.float32)
    x = np.arange(w, dtype=np.float32) * cells_x / w
    y = np.arange(h, dtype=np.float32) * cells_y / h
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
    x1, y1 = (x0 + 1) % cells_x, (y0 + 1) % cells_y
    x0 %= cells_x
    y0 %= cells_y
    a = g[y0][:, x0] * (1 - fx) + g[y0][:, x1] * fx
    b = g[y1][:, x0] * (1 - fx) + g[y1][:, x1] * fx
    return a * (1 - fy) + b * fy


def fbm(w, h, cx, cy, octaves, gain=0.55):
    s, a, n = 0, 1.0, 0
    for o in range(octaves):
        s = s + a * vnoise(w, h, cx << o, cy << o)
        n += a
        a *= gain
    return s / n


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# تاب دادن مختصات تا مرزِ اقلیم‌ها و رشته‌کوه‌ها طبیعی شود
wx = (fbm(W, H, 40, 20, 5) - 0.5) * 9
wy = (fbm(W, H, 40, 20, 5) - 0.5) * 7
WLON, WLAT = LON + wx, LAT + wy


def area(cx, cy, rx, ry, soft=0.45):
    d = np.sqrt(((WLON - cx) / rx) ** 2 + ((WLAT - cy) / ry) ** 2)
    return 1 - smooth(1 - soft, 1 + soft, d)


def areas(lst):
    m = np.zeros((H, W), np.float32)
    for a in lst:
        np.maximum(m, area(*a), out=m)
    return m


desert = areas([(10, 23, 27, 9), (-6, 26, 12, 8), (28, 22, 10, 9), (46, 22, 11, 9), (42, 31, 6, 4), (56, 33.5, 7, 4.5),
                (64, 29, 7, 4), (62, 41.5, 10, 5), (84, 39.5, 10, 3.5), (104, 42.5, 13, 4.5), (72, 27, 4, 3.5),
                (133, -25, 15, 8), (22, -23, 7, 6), (-70, -22, 2, 9), (-68, -44, 4, 8), (-113, 34, 8, 7), (-105, 28, 5, 5),
                (47, 8, 6, 5)])
steppe = areas([(65, 48, 32, 5), (100, 47, 20, 5), (-101, 43, 7, 13), (2, 14, 22, 3.5), (25, -18, 14, 8), (52, 33, 10, 8),
                (35, 39, 9, 3), (-4, 40, 5, 4), (134, -20, 20, 12), (45, 45, 10, 5), (-64, -36, 7, 9), (77, 18, 6, 8)])
jungle = areas([(-63, -4, 17, 10), (-75, 3, 6, 7), (-84, 12, 8, 5), (20, 1, 13, 7), (-6, 7, 9, 3), (113, 0, 18, 8),
                (102, 16, 9, 9), (143, -6, 9, 5), (-45, -18, 6, 9), (80, 8, 4, 4), (92, 24, 5, 4)])
forest = areas([(30, 59, 22, 8), (60, 60, 28, 8), (100, 58, 38, 9), (135, 55, 18, 9), (-95, 54, 35, 8), (-125, 55, 8, 8),
                (-80, 40, 10, 8), (20, 50, 14, 5), (15, 63, 9, 7), (115, 30, 10, 7), (52, 36.8, 5, 1.0), (138, 37, 5, 6),
                (-122, 45, 4, 8), (26, 46, 6, 3)])

# رشته‌کوه‌ها: (خط [طول,عرض]، پهنا بر حسب درجه، بلندی ۰..۱)
RANGES = [
    ([(5, 44.2), (7, 45.8), (10, 46.8), (13, 47.2), (15.5, 47.5)], 1.3, .85),                         # آلپ
    ([(-2, 43), (2.5, 42.5)], .7, .65),                                                               # پیرنه
    ([(44.5, 38.5), (46.5, 35), (49.5, 32.8), (52.5, 30), (55.5, 28.3)], 1.8, .72),                   # زاگرس
    ([(46.5, 38), (49, 37.2), (51, 36.1), (53.5, 36.2), (57, 37.5), (59.5, 36.8)], .85, .8),          # البرز
    ([(38.5, 44), (42.5, 43.2), (46, 42), (49, 41)], .9, .92),                                        # قفقاز
    ([(29, 37), (33, 37.2), (36, 38), (40, 39), (44, 39.3)], 1.4, .65),                               # توروس
    ([(68, 34.5), (71.5, 36), (74.5, 36.3), (77, 35)], 2.0, .95),                                     # هندوکش
    ([(74, 34.5), (79, 31.5), (84, 28.7), (88, 27.8), (93, 28), (97, 29)], 1.7, 1.0),                 # هیمالیا
    ([(79, 34), (86, 33), (93, 33.5), (99, 32)], 4.5, .62),                                           # تبت
    ([(76, 37), (85, 36.3), (95, 36), (103, 34.5)], 1.3, .82),                                        # کون‌لون
    ([(69, 40.5), (75, 41.5), (80, 42), (87, 43.3), (93, 43)], 1.3, .85),                             # تیان‌شان
    ([(85, 50), (91, 48.5), (98, 46.5)], 1.6, .68),                                                   # آلتای
    ([(58, 51), (59.5, 56), (59.5, 61), (65, 67)], 1.0, .5),                                          # اورال
    ([(18, 49.5), (23, 48.5), (26, 46), (23, 45.2)], 1.0, .6),                                        # کارپات
    ([(6, 59), (10, 62), (15, 66), (21, 69)], 1.5, .65),                                              # اسکاندیناوی
    ([(-9, 30.5), (-4, 33), (3, 35.3), (9, 35.8)], 1.1, .6),                                          # اطلس
    ([(36, 14), (39, 10), (37, 5), (36, -3), (34, -10)], 2.0, .55),                                   # اتیوپی و شرق آفریقا
    ([(14, 41), (12, 43.3), (9, 44.3)], .7, .5),
    ([(17, 43.8), (20, 42.3), (22, 39.5)], .9, .55),
    ([(125, 56), (130, 63), (140, 66)], 2.0, .55),
    ([(132, 33.8), (138, 36), (141, 40.5), (143, 43.3)], .8, .6),
    ([(-150, 63), (-138, 61), (-128, 56), (-118, 51), (-112, 45), (-107, 39), (-106, 33)], 2.6, .85),  # راکی
    ([(-122, 48), (-121, 42), (-119, 37), (-116, 33)], 1.2, .68),
    ([(-106, 29), (-102, 22), (-97, 17), (-90, 15), (-84, 10)], 1.3, .55),
    ([(-84, 35), (-78, 40), (-71, 45)], 1.0, .35),
    ([(-73, 8), (-76, 3), (-79, -3), (-76, -12), (-70, -17), (-68, -23), (-70, -31), (-71, -40), (-73, -50)], 1.6, .95),  # آند
    ([(146, -18), (150, -28), (148, -37)], 1.0, .32),
    ([(46, -14), (47, -24)], 1.0, .4),
]
height = np.zeros((H, W), np.float32)
PX, PY = W / 360, H / 180
mwx = (fbm(W, H, 64, 32, 6, 0.65) - 0.5) * 5.0
mwy = (fbm(W, H, 64, 32, 6, 0.65) - 0.5) * 5.0
MLON, MLAT = LON + mwx, LAT + mwy
for pts, wid, hi in RANGES:
    wid *= 1.55
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        pad = wid * 2.5 + 3
        x0, x1 = int((min(ax, bx) - pad + 180) * PX), int((max(ax, bx) + pad + 180) * PX)
        y0, y1 = int((90 - max(ay, by) - pad) * PY), int((90 - min(ay, by) + pad) * PY)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        X, Y = MLON[y0:y1, x0:x1], MLAT[y0:y1, x0:x1]
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(X - ax - t * dx, Y - ay - t * dy)
        np.maximum(height[y0:y1, x0:x1], hi * np.exp(-(d / wid) ** 2), out=height[y0:y1, x0:x1])

# قله‌ها و دره‌ها: نویز تیغه‌ای
ridge = 0
amp = 1.0
tot = 0
for o in range(5):
    n = vnoise(W, H, 120 << o, 60 << o)
    if o < 3:   # تاب‌خوردن تا تیغه‌ها شاخه‌شاخه و طبیعی شوند
        n = n[np.clip(np.arange(H)[:, None] + (mwy * 9).astype(int), 0, H - 1), (np.arange(W)[None, :] + (mwx * 9).astype(int)) % W]
    ridge = ridge + amp * (1 - np.abs(n * 2 - 1)) ** 2
    tot += amp
    amp *= 0.55
ridge = ridge / tot
hills = fbm(W, H, 90, 45, 5)
elev = height * (0.30 + 1.30 * ridge ** 1.3) + (hills - 0.5) * 0.14

# ---------- رنگ ----------
def col(c):
    return np.array(c, np.float32) / 255


def mix(a, c, m):
    return a + (c - a) * m[..., None]


var = fbm(W, H, 64, 32, 6)
var2 = fbm(W, H, 220, 110, 4)
img = np.empty((H, W, 3), np.float32)
img[:] = col((112, 146, 64))                                                   # دشت سرسبز
img = mix(img, col((143, 164, 78)), smooth(0.45, 0.65, var))
img = mix(img, col((84, 126, 52)), smooth(0.5, 0.7, 1 - var))
img = mix(img, col((168, 152, 92)), steppe * (0.55 + 0.45 * smooth(0.35, 0.65, var)))
img = mix(img, col((52, 96, 46)), forest * smooth(0.25, 0.55, var2 + 0.1))
img = mix(img, col((34, 90, 40)), jungle * (0.75 + 0.25 * var2))
sand = mix(np.broadcast_to(col((213, 178, 118)), (H, W, 3)).copy(), col((190, 138, 84)), smooth(0.45, 0.68, var))
sand = mix(sand, col((231, 204, 150)), smooth(0.5, 0.7, var2))
sand = mix(sand, col((150, 112, 80)), smooth(0.62, 0.74, fbm(W, H, 110, 55, 4)) * 0.7)
dune = np.sin((WLON * 3.1 + WLAT * 5.3) * 2.2 + var2 * 14) * 0.5 + 0.5
sand = sand * (0.94 + 0.10 * dune)[..., None]
img = img + (sand - img) * desert[..., None]

# مزرعه‌ها: تکه‌های کوچک رنگارنگ در دشت‌های حاصلخیز و دره‌ی رودها
farm = areas([(2, 47, 6, 4), (10, 45.2, 3, 1.2), (32, 50, 12, 4.5), (-93, 41, 9, 5), (80, 26.5, 9, 2.8), (117, 35, 5, 6),
              (44.5, 33, 3, 3), (31, 30.3, 1.3, 2.5), (70, 29.5, 3, 4), (-61, -34, 4, 5), (20, 52, 7, 3), (41, 47, 6, 3),
              (50.5, 35.4, 2.2, 1.2), (48.8, 31.3, 1.6, 1.4), (-1, 52.5, 3, 2.5), (121, 31, 3, 4), (88, 24, 4, 3)])
farm *= 1 - smooth(0.12, 0.3, height)
CELL = 5
gy, gx = np.mgrid[0:H, 0:W]
jx = (gx + (vnoise(W, H, 200, 100) * 19).astype(int)) // CELL
jy = (gy + (vnoise(W, H, 170, 85) * 19).astype(int)) // (CELL - 1)
kind = ((jx * 73856093) ^ (jy * 19349663)) % 6
FIELDS = np.stack([col(c) for c in ((196, 176, 90), (124, 160, 58), (96, 138, 52), (170, 132, 82), (214, 196, 120), (140, 170, 80))])
img = mix(img, FIELDS[kind], farm * 0.48 * smooth(0.3, 0.55, fbm(W, H, 140, 70, 3)))

# توندرا و یخ
img = mix(img, col((132, 128, 104)), smooth(61, 68, WLAT) * 0.85)
ice = np.maximum(smooth(70, 78, WLAT), area(-42, 73, 17, 13, 0.2))
ice = np.maximum(ice, smooth(62, 70, -LAT))
img = mix(img, col((232, 238, 246)), ice * (0.85 + 0.15 * var2))
img = mix(img, col((238, 242, 250)), smooth(64, 76, WLAT) * smooth(0.45, 0.65, var2) * 0.8)

# کوه: دامنه‌ی سنگی و قله‌ی برف‌گیر
rock = mix(np.broadcast_to(col((128, 108, 84)), (H, W, 3)).copy(), col((102, 92, 82)), smooth(0.4, 0.65, var))
rock = mix(rock, col((168, 128, 88)), desert)
img = img + (rock - img) * (smooth(0.16, 0.55, elev) * 0.92)[..., None]
snowline = 0.66 - smooth(30, 62, np.abs(LAT)) * 0.24 + desert * 0.16
snow = smooth(-0.05, 0.07, elev - snowline + (var2 - 0.5) * 0.18)
img = mix(img, col((246, 249, 255)), snow)

# سایه‌روشن برجستگی: خورشید از شمال‌غرب
e = ndimage.gaussian_filter(elev, 0.7)
dzdx = ndimage.sobel(e, axis=1) / 8
dzdy = ndimage.sobel(e, axis=0) / 8
shade = np.clip((dzdx + dzdy) * 11.0, -1, 1)
lit = np.where(shade > 0, 1 + shade * 0.34, 1 + shade * 0.46).astype(np.float32)
img = img * lit[..., None]
img[..., 2] += np.clip(-shade, 0, 1) * 0.05                                    # سایه‌ی کمی آبی
img *= (0.95 + 0.10 * fbm(W, H, 512, 256, 3))[..., None]
# اشباع و گرمای بیشتر
lum = img @ np.array([0.3, 0.59, 0.11], np.float32)
img = lum[..., None] + (img - lum[..., None]) * 1.12
img = np.clip(img * np.array([1.03, 1.01, 0.97], np.float32), 0, 1)
Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, 'earth.jpg'), quality=84)

# ---------- دریا: نزدیکی به ساحل ----------
MAP_SX, MAP_SY, LON_MIN, LAT_MAX, R = 62, 73, -25.5, 84.0, 24.0
SW, SH = 2048, 1024
pts = np.array(json.load(open(land_json)), np.float32)
px = ((pts[:, 0] / MAP_SX + LON_MIN) + 180) / 360 * SW
py = (90 - (LAT_MAX - pts[:, 1] / MAP_SY)) / 180 * SH
mask = np.zeros((SH, SW), bool)
rx, ry = R * 1.0 / MAP_SX / 360 * SW, R * 1.0 / MAP_SY / 180 * SH
for ox in range(-4, 5):
    for oy in range(-3, 4):
        if (ox / rx) ** 2 + (oy / ry) ** 2 <= 1.0:
            x = np.clip((px + ox).astype(int), 0, SW - 1)
            y = np.clip((py + oy).astype(int), 0, SH - 1)
            mask[y, x] = True
dist = ndimage.distance_transform_edt(~mask).astype(np.float32) * 360 / SW      # درجه
foam = np.clip(1 - dist / 0.9, 0, 1)
shallow = np.exp(-ndimage.gaussian_filter(dist, 2) / 1.6)
bath = fbm(SW, SH, 96, 48, 5)
sea = np.stack([foam, np.clip(shallow, 0, 1), bath], -1)
Image.fromarray((sea * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, 'sea.png'), optimize=True)

# ---------- کاشی جزئیات: ابر (R)، دانه‌ی زمین (G)، کف (B) ----------
N = 512
cl = smooth(0.50, 0.72, fbm(N, N, 4, 4, 6, 0.6))
gr = fbm(N, N, 32, 32, 4, 0.7)
fo = smooth(0.42, 0.75, fbm(N, N, 40, 40, 3, 0.7))
det = np.stack([cl, gr, fo], -1)
Image.fromarray((det * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, 'detail.png'), optimize=True)
for f in ('earth.jpg', 'sea.png', 'detail.png'):
    print(f, os.path.getsize(os.path.join(out, f)) // 1024, 'KB')

# ---------- نقشهٔ پخش بافت‌های زمین: کدام بافت کجا دیده شود ----------
# یک تصویر 2048×1024 با چهار ربع (هر ربع کل جهان است):
#   بالا-چپ: ماسه/کویر، خاک سرخ، برگ جنگل   |  بالا-راست: خاک مزرعه، دامنهٔ صخره‌ای، سنگلاخِ قله
#   پایین-چپ: ساحل                          |  هر جا هیچ‌کدام نبود: چمن
weights = np.zeros((6, H, W), np.float32)  # sand, red, forest, farm, rocky, rocks


def layer(i, m):
    m = np.clip(m, 0, 1).astype(np.float32)
    weights[:] *= 1 - m
    weights[i] += m


layer(1, steppe)
layer(3, farm)
layer(2, np.maximum(forest, jungle))
layer(0, desert)
layer(4, smooth(61, 68, WLAT) * 0.85)
layer(4, smooth(0.14, 0.34, elev))
layer(5, smooth(0.40, 0.66, elev))


def quad(a):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((1024, 512), Image.BILINEAR))


inland = ndimage.distance_transform_edt(mask).astype(np.float32) * 360 / SW     # فاصلهٔ خشکی تا آب (درجه)
beach = 1 - smooth(0.20, 0.75, inland)
splat = np.zeros((1024, 2048, 3), np.uint8)
splat[:512, :1024] = np.stack([quad(weights[k]) for k in (0, 1, 2)], -1)
splat[:512, 1024:] = np.stack([quad(weights[k]) for k in (3, 4, 5)], -1)
splat[512:, :1024, 0] = quad(beach)
Image.fromarray(splat).save(os.path.join(out, 'splat.png'), optimize=True)
print('splat.png', os.path.getsize(os.path.join(out, 'splat.png')) // 1024, 'KB')
