#!/usr/bin/env python3
"""GCAP را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/gcap-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/gcap-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="gcap-mod">' in h:
    a = h.index('<script id="gcap-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
# ناو هواپیمابر
rep("sDef.id === 'su57') && src.ship", "sDef.id === 'su57' || sDef.id === 'gcap') && src.ship")
rep("baseStockOf(f, 'su57') > 0) { fac", "baseStockOf(f, 'su57') > 0 || baseStockOf(f, 'gcap') > 0) { fac")
# منوی حمله به کشتی
rep("  for (const t of Object.values(AIR_STRIKE_TYPES)) {\n    let best = null;\n    for (const c of strikeSourcesFor(t, pid)) {",
    "  for (const t of Object.values(AIR_STRIKE_TYPES).concat(AIR_STRIKE_TYPES.gcap || [])) {\n    let best = null;\n    for (const c of strikeSourcesFor(t, pid)) {")
# مدل هنگام حمله
rep("    } else if (a.j36 && window.J36GLB", "    } else if (a.gcap && window.GCAPJET && window.GCAPJET.tpl) {\n      window.GCAPJET.build(g);\n    } else if (a.j36 && window.J36GLB")
# فروشگاه آفلاین
rep("  j36: () => window.J36GLB.make(true),\n", "  j36: () => window.J36GLB.make(true),\n  gcap: () => window.GCAPJET.make(true),\n")
ART = '<img alt="GCAP" src="data:image/webp;base64,' + base64.b64encode(open('tools/gcap-shop.webp', 'rb').read()).decode() + '">'
ITEM = """  gcap: { price: 3500, live: true, art: () => '@@ART@@', name: '🛩️ جنگندهٔ نسل ششم GCAP', tag: '🆕 جدید',
    desc: 'جنگندهٔ مشترک بریتانیا، ایتالیا و ژاپن؛ قدرت ۱۲۰ و برد پرواز ۶۷ خانه. از فرودگاه سطح ۳ و ناو هواپیمابر پرواز می‌کند.',
    stats: () => shopStat('💥 قدرت', 120, 160, '') + shopStat('🏭 قدرت علیه تأسیسات', 55, 160, '') + shopStat('❤️ سلامتی', 140, 300, '') + shopStat('🎯 برد پرواز', 67, 100, '', '۶۷ خانه') + shopStat('👻 رادارگریزی', 75, 100, '', '۷۵٪'),
    req: ['🇬🇧🇮🇹🇯🇵 بریتانیا، ایتالیا، ژاپن', '🎖️ فرودگاه سطح ۳', '🛳️ ناو هواپیمابر', '💰 ۵۰۰ پول', '⚡ ۵۵ انرژی', '⛽ ۵۵ سوخت جت'],
    where: 'از فرودگاه سطح ۳ (بریتانیا، ایتالیا، ژاپن) بسازید' },
""".replace('@@ART@@', ART)
if "  gcap: { price: 3500" not in h:
    rep("  sub_nuke: { price: 3200,", ITEM + "  sub_nuke: { price: 3200,")
rep("  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:", "  gcap: { c: 'GCP', t: 'air', r: 'legend' },\n  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:")
rep("'h20', 'j36'];", "'h20', 'j36', 'gcap'];")
rep("CHN: ['🇨🇳', 'چین'] };", "CHN: ['🇨🇳', 'چین'], GCP: ['🇬🇧🇮🇹🇯🇵', 'GCAP'] };")
rep("const cnts = ['all', 'RUS', 'USA', 'CHN', 'ALL']", "const cnts = ['all', 'RUS', 'USA', 'CHN', 'GCP', 'ALL']")
# فروشگاه آنلاین: برچسب اختصاصی
rep("${u.only ? ' <span class=\"badge b-gold\">اختصاصی</span>' : ''}", "${u.only || u.countries ? ' <span class=\"badge b-gold\">اختصاصی</span>' : ''}")
open(p, 'w', encoding='utf-8').write(h)
if os.path.exists('dist/models/gcap.glb'):
    open('dist/models/gcap-data.js', 'w').write("window.MODEL3D_B64_GCAP = '" + base64.b64encode(open('dist/models/gcap.glb', 'rb').read()).decode() + "';\n")
print('ok')
