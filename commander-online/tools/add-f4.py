#!/usr/bin/env python3
"""F-4 را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/f4-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/f4-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="f4-mod">' in h:
    a = h.index('<script id="f4-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
rep("    } else if (a.su35 && window.SU35", "    } else if (a.f4 && window.F4 && window.F4.tpl) {\n      window.F4.build(g);\n    } else if (a.su35 && window.SU35")
rep(".concat(AIR_STRIKE_TYPES.gcap || [], AIR_STRIKE_TYPES.su35 || [])", ".concat(AIR_STRIKE_TYPES.gcap || [], AIR_STRIKE_TYPES.su35 || []).concat(AIR_STRIKE_TYPES.f4 || [])")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/f4-data.js', 'w').write("window.MODEL3D_B64_F4 = '" + base64.b64encode(open('dist/models/f4.glb', 'rb').read()).decode() + "';\n")
print('ok')
