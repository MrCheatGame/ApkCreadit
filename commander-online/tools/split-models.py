#!/usr/bin/env python3
"""مدل‌های سه‌بعدی Base64 داخل dist/index.html را به فایل‌های .glb جدا تبدیل می‌کند.
خروجی: dist/models/<name>.glb  +  dist/models/models-data.js (پشتیبان برای WebViewهایی که fetch فایل محلی را مسدود می‌کنند)
اجرا: python3 tools/split-models.py            (روی همین dist/index.html)"""
import re, base64, os, sys, hashlib
root = os.path.join(os.path.dirname(__file__), '..', 'dist'); idx = os.path.join(root, 'index.html')
h = open(idx, encoding='utf-8').read()
a = h.find('const MODEL3D_DATA = {')
if a < 0: sys.exit('MODEL3D_DATA داخل index.html نیست (قبلاً جدا شده؟)')
b = h.index('};', h.index('const DRACO_DECODER_SRC') - 40 if False else a) if False else None
end = h.index('const DRACO_DECODER_SRC', a); blk = h[a:end]; close = blk.rindex('};'); blk_inner = blk[len('const MODEL3D_DATA = {'):close]
models = {}
for m in re.finditer(r"([A-Za-z0-9_]+):\s*((?:'[A-Za-z0-9+/=]*'\s*\+?\s*)+)", blk_inner):
    models[m.group(1)] = ''.join(re.findall(r"'([A-Za-z0-9+/=]*)'", m.group(2)))
assert models, 'مدلی پیدا نشد'
os.makedirs(os.path.join(root, 'models'), exist_ok=True); fb = []
for k, b64 in models.items():
    raw = base64.b64decode(b64); assert raw[:4] == b'glTF', k
    open(os.path.join(root, 'models', k + '.glb'), 'wb').write(raw)
    fb.append(f"  {k}: '{b64}'"); print(k, round(len(raw) / 1e6, 2), 'MB')
open(os.path.join(root, 'models', 'models-data.js'), 'w', encoding='utf-8').write('/* پشتیبان: همان مدل‌ها به‌صورت Base64؛ فقط وقتی بارگذاری می‌شود که fetch فایل‌های .glb شکست بخورد */\nwindow.MODEL3D_B64 = {\n' + ',\n'.join(fb) + '\n};\n')
V = hashlib.md5(b''.join(open(os.path.join(root, 'models', k + '.glb'), 'rb').read() for k in models)).hexdigest()[:8]
new = ("const MODEL3D_DATA = {" + ", ".join(f"{k}: 'models/{k}.glb?v={V}'" for k in models) + "};\n"
 "// مدل‌ها از فایل‌های جدا (models/*.glb) خوانده می‌شوند؛ دانلود هم‌زمان با بقیهٔ بازی شروع می‌شود. اگر fetch شکست خورد (WebView با file://)، models/models-data.js بارگذاری می‌شود.\n"
 "const MODEL3D_PRE = {};\n"
 "for (const k of Object.keys(MODEL3D_DATA)) MODEL3D_PRE[k] = fetch(MODEL3D_DATA[k]).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => null);\n"
 "let MODEL3D_FB = null;\n"
 "function model3dFallback() { return MODEL3D_FB || (MODEL3D_FB = new Promise((ok, no) => { if (window.MODEL3D_B64) return ok(window.MODEL3D_B64); const s = document.createElement('script'); s.src = 'models/models-data.js?v=" + V + "'; s.onload = () => ok(window.MODEL3D_B64); s.onerror = () => no(new Error('models-data.js')); document.head.appendChild(s); })); }\n"
 "function model3dBuffer(k) { return MODEL3D_PRE[k].then(buf => buf || model3dFallback().then(d => b64ToArrayBuffer(d[k]))); }\n")
h = h[:a] + new + h[end:]
old = "      loader.parse(b64ToArrayBuffer(MODEL3D_DATA[k]), '', gltf => {\n        try { MODEL3D.templates[k] = prepModel3D(gltf.scene, k); } catch (e) { console.error('prepModel3D', k, e); }\n        step();\n      }, err => { console.error('parseModel3D', k, err); step(); });"
assert old in h
h = h.replace(old, "      model3dBuffer(k).then(buf => loader.parse(buf, '', gltf => {\n        try { MODEL3D.templates[k] = prepModel3D(gltf.scene, k); } catch (e) { console.error('prepModel3D', k, e); }\n        step();\n      }, err => { console.error('parseModel3D', k, err); step(); })).catch(err => { console.error('loadModel3D', k, err); step(); });")
open(idx, 'w', encoding='utf-8').write(h); print('index.html:', round(len(h.encode()) / 1e6, 2), 'MB')
