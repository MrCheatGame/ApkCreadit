#!/usr/bin/env python3
"""سامانهٔ ۱۵ خرداد را در dist/index.html می‌گذارد (اجرای دوباره بی‌خطر است)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/khordad-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) >= 1, old
    h = h.replace(old, new, 1)
if '<script id="khordad-mod">' in h:
    a = h.index('<script id="khordad-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
UNIT = """  khordad15: {
    id: 'khordad15', name: 'سامانهٔ پدافندی ۱۵ خرداد', icon: '🚀', category: 'aa', tier: 2, reqCityLvl: 2, onlyCountry: 'IRN',
    cost: { money: 4000, gear: 400 }, moveEnergy: 18, moveRange: 3, attackRange: 2, aaRadius: 7, aaBlock: 0.75, antiStealth: true,
    maxHp: 185, atk: 45, def: 52, desc: 'سامانهٔ پدافند میان‌برد ارتش ایران؛ رهگیری ۷۵٪ حملات هوایی و موشکی (حتی رادارگریز) در شعاع ۷ خانه. فقط ایران · پایگاه نظامی سطح ۲ · سوخت ساخت و حرکت: ۴۰ گازوئیل'
  },
"""
if "\n  khordad15: {\n" not in h: rep("  thaad: {\n    id: 'thaad',", UNIT + "  thaad: {\n    id: 'thaad',")
rep("  bavar373: { type: 'diesel', amount: 60 },\n", "  bavar373: { type: 'diesel', amount: 60 },\n  khordad15: { type: 'diesel', amount: 40 },\n")
rep("unit.type === 'bavar373' ? 2900 / SETTINGS.animSpeed", "unit.type === 'bavar373' ? 2900 / SETTINGS.animSpeed : unit.type === 'khordad15' ? 2900 / SETTINGS.animSpeed")
rep("uid: u.type === 'bavar373' ||", "uid: u.type === 'khordad15' || u.type === 'bavar373' ||")
rep("unit.type !== 'bavar373' &&", "unit.type !== 'khordad15' && unit.type !== 'bavar373' &&")
rep("  if (unit.type === 'bavar373') { if (window.BAVAR3D)", "  if (unit.type === 'khordad15') { if (window.KHORDAD3D) { if (window.KHORDAD3D.tpl) return window.KHORDAD3D.build(root, anim, team); window.KHORDAD3D.load(); } return buildS400_3D(root, anim, team); }\n  if (unit.type === 'bavar373') { if (window.BAVAR3D)")
rep("(u.type === 'bavar373' && window.BAVAR3D && window.BAVAR3D.tpl) ||", "(u.type === 'khordad15' && window.KHORDAD3D && window.KHORDAD3D.tpl) || (u.type === 'bavar373' && window.BAVAR3D && window.BAVAR3D.tpl) ||")
rep("unit.type === 'bavar373' || unit.type === 's400'", "unit.type === 'khordad15' || unit.type === 'bavar373' || unit.type === 's400'")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/khordad-data.js', 'w').write("window.MODEL3D_B64_KHORDAD = '" + base64.b64encode(open('dist/models/khordad.glb', 'rb').read()).decode() + "';\n")
print('ok')
