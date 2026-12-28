#!/usr/bin/env python3
"""اطلس بافت‌های زمین (Poly Haven، مجوز CC0): ۸ بافت در یک تصویر 2048×1024.
اجرا:  python3 -I make-ground.py <پوشهٔ بافت‌ها> ../dist/textures
هر کاشی ۵۱۲ پیکسل است: ۴۴۸ پیکسل محتوا + ۳۲ پیکسل حاشیهٔ تکرارشونده (تا درز دیده نشود)."""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
# ترتیب مهم است: شیدر بازی با همین شماره‌ها کار می‌کند
NAMES = ['aerial_beach_01', 'farm_soil', 'forest_leaves_02', 'grass_ground',
         'red_dirt_mud_01', 'rocks_ground_02', 'rocky_terrain_03', 'sandy_gravel_02']
CELL, PAD = 512, 32
atlas = Image.new('RGB', (CELL * 4, CELL * 2))
for i, n in enumerate(NAMES):
    f = [p for p in glob.glob(os.path.join(src, '**', n + '*.jpg'), recursive=True) if '_diff' in p or '_col' in p][0]
    a = np.asarray(Image.open(f).convert('RGB').resize((CELL - 2 * PAD,) * 2, Image.LANCZOS)).astype(np.float32) / 255
    # بافت‌های یک‌دست (ماسه، چمن، ساحل) را پررنگ‌تر کن تا روی نقشه دیده شوند
    mu = a.mean((0, 1))
    k = float(np.clip(0.12 / max((a @ np.array([0.3, 0.59, 0.11], np.float32)).std(), 1e-3), 1.0, 3.2))
    a = np.clip(mu + (a - mu) * k, 0, 1)
    # لکه‌های میان‌اندازه را تقویت کن: ریزدانه‌ها از ارتفاع دوربین محو می‌شوند، این‌ها دیده می‌مانند
    L = a @ np.array([0.3, 0.59, 0.11], np.float32)
    band = ndimage.gaussian_filter(L, 5, mode='wrap') - ndimage.gaussian_filter(L, 40, mode='wrap')
    g = float(np.clip(0.065 / max(band.std(), 1e-3), 0.0, 4.0))
    a = np.clip(a * (1 + band * g / max(float(L.mean()), 0.1))[..., None], 0, 1)
    m = a.mean((0, 1))
    print('vec3(%.3f, %.3f, %.3f),  // %s' % (*m, n))
    t = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='wrap')
    atlas.paste(Image.fromarray((t * 255 + 0.5).astype(np.uint8)), ((i % 4) * CELL, (i // 4) * CELL))
atlas.save(os.path.join(out, 'ground.jpg'), quality=86)
print('ground.jpg', os.path.getsize(os.path.join(out, 'ground.jpg')) // 1024, 'KB')
