#!/usr/bin/env python3
"""مدل تازهٔ Su-57 را در dist/index.html قرار می‌دهد (بخش su57-mod با tools/su57-mod.js جایگزین می‌شود)."""
import base64, os, re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/su57-mod.js', encoding='utf-8').read()
a = h.index('<script id="su57-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
ART = 'data:image/webp;base64,' + base64.b64encode(open('tools/su57-shop.webp', 'rb').read()).decode()
i = h.index("  su57: { price: 3000,"); j = h.index('\n  s', h.index('where:', i))
item = h[i:j]
item = re.sub(r'(<img alt="Su-57" src=")[^"]*(")', lambda m: m[1] + ART + m[2], item)
CREDIT = ' مدل سه‌بعدی: bohmerang (Sketchfab، CC BY-NC-SA 4.0).'
item = item.replace(CREDIT, '')   # نام سازنده روی کارت فروشگاه نیست؛ پایین صفحهٔ تنظیمات آمده است
h = h[:i] + item + h[j:]
NOTE = '<div id="modelCredits" dir="ltr" style="margin-top:10px;text-align:center;font-size:8px;color:#64748b;">Su-57 model: bohmerang (Sketchfab) · CC BY-NC-SA 4.0 · modified</div>'
if 'id="modelCredits"' not in h:
    tag = '<div id="settingsBody"></div>'
    assert h.count(tag) == 1
    h = h.replace(tag, tag + '\n      ' + NOTE)
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/su57-data.js', 'w').write("window.MODEL3D_B64_SU57 = '" + base64.b64encode(open('dist/models/su57.glb', 'rb').read()).decode() + "';\n")
print('ok')
