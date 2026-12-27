#!/usr/bin/env python3
"""Su-35 را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/su35-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/su35-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="su35-mod">' in h:
    a = h.index('<script id="su35-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
rep("    } else if (a.gcap && window.GCAPJET", "    } else if (a.su35 && window.SU35 && window.SU35.tpl) {\n      window.SU35.build(g);\n    } else if (a.gcap && window.GCAPJET")
rep(".concat(AIR_STRIKE_TYPES.gcap || [])", ".concat(AIR_STRIKE_TYPES.gcap || [], AIR_STRIKE_TYPES.su35 || [])")
rep("  j36: () => window.J36GLB.make(true),\n", "  j36: () => window.J36GLB.make(true),\n  su35: () => window.SU35.make(true),\n")
rep("  if (id === 'su57' && !(window.SU57 && window.SU57.tpl)) return;\n", "  if (id === 'su57' && !(window.SU57 && window.SU57.tpl)) return;\n  if (id === 'su35' && !(window.SU35 && window.SU35.tpl)) return;\n")
if os.path.exists('tools/su35-shop.webp') and "  su35: { price: 1200" not in h:
    ART = '<img alt="Su-35" src="data:image/webp;base64,' + base64.b64encode(open('tools/su35-shop.webp', 'rb').read()).decode() + '">'
    SHOP = """  su35: { price: 1200, live: true, art: () => '@@ART@@', name: '🛩️ جنگندهٔ Su-35', tag: '🆕 جدید',
    desc: 'جنگندهٔ برتری هوایی ایران؛ قدرت ۱۲۵، علیه تأسیسات ۱۰۰ و برد ۵۰ خانه. از فرودگاه سطح ۳ پرواز می‌کند.',
    stats: () => shopStat('💥 قدرت', 125, 160, '') + shopStat('🏭 قدرت علیه تأسیسات', 100, 160, '') + shopStat('❤️ سلامتی', 140, 300, '') + shopStat('🎯 برد پرواز', 50, 100, '', '۵۰ خانه'),
    req: ['🇮🇷 ایران', '🎖️ فرودگاه سطح ۳', '💰 ۵۰۰ پول', '⚡ ۵۵ انرژی', '⛽ ۵۵ سوخت جت'],
    where: 'از فرودگاه سطح ۳ ایران بسازید' },
""".replace('@@ART@@', ART)
    rep("  sub_nuke: { price: 3200,", SHOP + "  sub_nuke: { price: 3200,")
rep("  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:", "  su35: { c: 'IRN', t: 'air', r: 'epic' },\n  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:")
rep("'hq9', 'drone_shahed238'];", "'hq9', 'drone_shahed238', 'su35'];")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/su35-data.js', 'w').write("window.MODEL3D_B64_SU35 = '" + base64.b64encode(open('dist/models/su35.glb', 'rb').read()).decode() + "';\n")
print('ok')
