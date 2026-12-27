#!/usr/bin/env python3
"""Shahed-136 را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/shahed-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/shahed-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="shahed-mod">' in h:
    a = h.index('<script id="shahed-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
ITEM = """  drone_shahed: {
    id: 'drone_shahed', name: 'پهپاد انتحاری Shahed-136', icon: '🔻', weaponType: 'drone', tier: 2, reqCityLvl: 2, onlyCountry: 'IRN',
    cost: { money: 450, gear: 30, energy: 0 }, range: 46, dmg: 93, facDmg: 60,
    desc: 'پهپاد انتحاری دوربرد ایران؛ برد ۴۶ خانه و قدرت ۹۳. رادارگریز نیست و پدافند می‌تواند رهگیری‌اش کند. فقط ایران · پایگاه پهپادی سطح ۲'
  },
"""
if "\n  drone_shahed: {\n    id:" not in h: rep("  // ۲) موشک‌ها\n", ITEM + "  // ۲) موشک‌ها\n")
rep("  drone_ultra: { type: 'rocket', amount: 30 },\n", "  drone_ultra: { type: 'rocket', amount: 30 },\n  drone_shahed: { type: 'rocket', amount: 30 },\n")
# فقط ایران
rep("  const need = strikeNeedsBase(sDef);\n  if (need && !(src.kind",
    "  if (sDef.id === 'drone_shahed' && src.owner !== 'IRN') return { ok: false, reason: 'Shahed-136 فقط برای ایران است' };\n  const need = strikeNeedsBase(sDef);\n  if (need && !(src.kind")
rep("if (t.weaponType === cat && c.level >= t.reqCityLvl &&", "if (t.weaponType === cat && (!t.onlyCountry || t.onlyCountry === c.owner) && c.level >= t.reqCityLvl &&")
rep("filter(w => c.level >= w.reqCityLvl && me.money", "filter(w => (w.id !== 'drone_shahed' || c.owner === 'IRN') && c.level >= w.reqCityLvl && me.money")
# مدل و پرواز
rep("b2: sDef.id === 'bomber_b2', tu160:", "b2: sDef.id === 'bomber_b2', shahed: sDef.id === 'drone_shahed', tu160:")
rep("  } else if (a.kind === 'drone') {\n    const db = new MB();",
    "  } else if (a.shahed && window.SHAHED && window.SHAHED.tpl) {\n    window.SHAHED.build(g);\n  } else if (a.kind === 'drone') {\n    const db = new MB();")
rep("    if (h20S) {\n      t = (pdS", "    if (a.mesh.userData.shahed) t = window.SHAHED.flight(a, _p0, _p1);\n    if (h20S) {\n      t = (pdS")
rep("if (!a.inf && heavyFx && !h20S && Math.random()", "if (!a.inf && heavyFx && !h20S && !a.mesh.userData.shahed && Math.random()")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/shahed-data.js', 'w').write("window.MODEL3D_B64_SHAHED = '" + base64.b64encode(open('dist/models/shahed.glb', 'rb').read()).decode() + "';\n")
print('ok')
