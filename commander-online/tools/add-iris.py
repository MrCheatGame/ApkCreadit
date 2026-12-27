#!/usr/bin/env python3
"""IRIS-T SLM را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/iris-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/iris-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="iris-mod">' in h:
    a = h.index('<script id="iris-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
UNIT = """  iris: {
    id: 'iris', name: 'سامانهٔ پدافندی IRIS-T SLM', icon: '🌀', category: 'aa', tier: 3, reqCityLvl: 3, onlyCountry: 'DEU',
    cost: { money: 10000, gear: 1000 }, moveEnergy: 22, moveRange: 3, attackRange: 3, aaRadius: 8, aaBlock: 0.85,
    maxHp: 200, atk: 65, def: 65, desc: 'سامانهٔ پدافند میان‌برد آلمان؛ رهگیری ۸۵٪ حملات هوایی و موشکی در شعاع ۸ خانه. فقط آلمان · پایگاه نظامی سطح ۳ · سوخت ساخت و حرکت: ۶۰ گازوئیل'
  },
"""
if "\n  iris: {\n    id:" not in h: rep("  thaad: {\n    id: 'thaad',", UNIT + "  thaad: {\n    id: 'thaad',")
rep("  s400: { type: 'diesel', amount: 60 },\n", "  s400: { type: 'diesel', amount: 60 },\n  iris: { type: 'diesel', amount: 60 },\n")
# حرکت پس از جمع شدن، شلیک هنگام رهگیری، و مدل
rep(": unit.type === 'hq9' ? 2250", ": unit.type === 'iris' ? 3250 / SETTINGS.animSpeed : unit.type === 'hq9' ? 2250")
rep("u.type === 'sampt' ? u.id : null", "u.type === 'sampt' || u.type === 'iris' ? u.id : null")
rep("unit.type !== 'sampt' && typeof window.pgSkin", "unit.type !== 'sampt' && unit.type !== 'iris' && typeof window.pgSkin")
rep("  if (unit.type === 'hq9') { if (window.HQ93D)", "  if (unit.type === 'iris') { if (window.IRIS3D) { if (window.IRIS3D.tpl) return window.IRIS3D.build(root, anim, team); window.IRIS3D.load(); } return buildS400_3D(root, anim, team); }\n  if (unit.type === 'hq9') { if (window.HQ93D)")
rep("(u.type === 'sampt' && window.SAMPT3D && window.SAMPT3D.tpl)) ? '_glb'", "(u.type === 'sampt' && window.SAMPT3D && window.SAMPT3D.tpl) || (u.type === 'iris' && window.IRIS3D && window.IRIS3D.tpl)) ? '_glb'")
rep("unit.type === 'sampt') return null;", "unit.type === 'sampt' || unit.type === 'iris') return null;")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/iris-data.js', 'w').write("window.MODEL3D_B64_IRIS = '" + base64.b64encode(open('dist/models/iris.glb', 'rb').read()).decode() + "';\n")
print('ok')
