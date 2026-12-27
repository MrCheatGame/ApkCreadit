#!/usr/bin/env python3
"""Shahed-238 را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/shahed238-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/shahed238-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="shahed238-mod">' in h:
    a = h.index('<script id="shahed238-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
ITEM = """  drone_shahed238: {
    id: 'drone_shahed238', name: 'پهپاد جت Shahed-238', icon: '🦇', weaponType: 'drone', tier: 3, reqCityLvl: 2, onlyCountry: 'IRN', special: 'shop', stealth: 0.8,
    cost: { money: 800, gear: 60, energy: 0 }, range: 70, dmg: 150, facDmg: 95,
    desc: 'پهپاد انتحاری جت و رادارگریز ایران؛ برد ۷۰ خانه، قدرت ۱۵۰ و ۸۰٪ رادارگریزی. فقط ایران · پایگاه پهپادی سطح ۲ · ابتدا از فروشگاه بخرید'
  },
"""
if "\n  drone_shahed238: {\n    id:" not in h: rep("  // ۲) موشک‌ها\n", ITEM + "  // ۲) موشک‌ها\n")
rep("  drone_ultra: { type: 'rocket', amount: 30 },\n", "  drone_ultra: { type: 'rocket', amount: 30 },\n  drone_shahed238: { type: 'rocket', amount: 40 },\n")
# فقط ایران
rep("  const need = strikeNeedsBase(sDef);\n  if (need && !(src.kind",
    "  if (sDef.id === 'drone_shahed238' && src.owner !== 'IRN') return { ok: false, reason: 'Shahed-238 فقط برای ایران است' };\n  const need = strikeNeedsBase(sDef);\n  if (need && !(src.kind")
rep("filter(w => (w.id !== 'drone_shahed' ||", "filter(w => w.id !== 'drone_shahed238' && (w.id !== 'drone_shahed' ||")
# مدل و پرواز
rep("shahed: sDef.id === 'drone_shahed', ", "shahed: sDef.id === 'drone_shahed', shahed238: sDef.id === 'drone_shahed238', ")
rep("  } else if (a.shahed && window.SHAHED", "  } else if (a.shahed238 && window.SHAHED238 && window.SHAHED238.tpl) {\n    window.SHAHED238.build(g);\n  } else if (a.shahed && window.SHAHED")
rep("    if (a.mesh.userData.shahed) t = window.SHAHED.flight(a, _p0, _p1);\n", "    if (a.mesh.userData.shahed) t = window.SHAHED.flight(a, _p0, _p1);\n    if (a.mesh.userData.shahed238) t = window.SHAHED238.flight(a, _p0, _p1);\n")
rep("!a.mesh.userData.shahed && Math.random()", "!a.mesh.userData.shahed && !a.mesh.userData.shahed238 && Math.random()")
# فروشگاه آفلاین
rep("  j36: () => window.J36GLB.make(true),\n", "  j36: () => window.J36GLB.make(true),\n  drone_shahed238: () => window.SHAHED238.make(),\n")
rep("  if (id === 'su57' && !(window.SU57 && window.SU57.tpl)) return;\n", "  if (id === 'su57' && !(window.SU57 && window.SU57.tpl)) return;\n  if (id === 'drone_shahed238' && !(window.SHAHED238 && window.SHAHED238.tpl)) return;\n")
if os.path.exists('tools/shahed238-shop.webp') and "  drone_shahed238: { price: 2000" not in h:
    ART = '<img alt="Shahed-238" src="data:image/webp;base64,' + base64.b64encode(open('tools/shahed238-shop.webp', 'rb').read()).decode() + '">'
    SHOP = """  drone_shahed238: { price: 2000, live: true, art: () => '@@ART@@', name: '🦇 پهپاد جت Shahed-238', tag: '🆕 جدید',
    desc: 'پهپاد انتحاری جت ایران؛ قدرت ۱۵۰، برد ۷۰ خانه و ۸۰٪ رادارگریزی. در پایگاه پهپادی ساخته و از همان‌جا پرتاب می‌شود.',
    stats: () => shopStat('💥 قدرت', 150, 160, '') + shopStat('🏭 قدرت علیه تأسیسات', 95, 160, '') + shopStat('🎯 برد پرواز', 70, 100, '', '۷۰ خانه') + shopStat('👻 رادارگریزی', 80, 100, '', '۸۰٪'),
    req: ['🇮🇷 ایران', '🛰️ پایگاه پهپادی سطح ۲', '💰 ۸۰۰ پول', '⚙️ ۶۰ تجهیزات', '⛽ ۴۰ سوخت موشک'],
    where: 'در پایگاه پهپادی سطح ۲ ایران بسازید' },
""".replace('@@ART@@', ART)
    rep("  sub_nuke: { price: 3200,", SHOP + "  sub_nuke: { price: 3200,")
rep("  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:", "  drone_shahed238: { c: 'IRN', t: 'air', r: 'epic' },\n  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:")
rep("'gcap', 'hq9'];", "'gcap', 'hq9', 'drone_shahed238'];")
rep("GCP: ['🇬🇧🇮🇹🇯🇵', 'GCAP'] };", "GCP: ['🇬🇧🇮🇹🇯🇵', 'GCAP'], IRN: ['🇮🇷', 'ایران'] };")
rep("const cnts = ['all', 'RUS', 'USA', 'CHN', 'GCP', 'ALL']", "const cnts = ['all', 'IRN', 'RUS', 'USA', 'CHN', 'GCP', 'ALL']")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/shahed238-data.js', 'w').write("window.MODEL3D_B64_SHAHED238 = '" + base64.b64encode(open('dist/models/shahed238.glb', 'rb').read()).decode() + "';\n")
print('ok')
