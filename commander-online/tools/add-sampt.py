#!/usr/bin/env python3
"""SAMP/T NG را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/sampt-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/sampt-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="sampt-mod">' in h:
    a = h.index('<script id="sampt-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
UNIT = """  sampt: {
    id: 'sampt', name: 'سامانهٔ پدافندی SAMP/T NG', icon: '🦅', category: 'aa', tier: 3, reqCityLvl: 3, special: 'shop', countries: ['FRA', 'ITA'], unlockLvl: 15,
    cost: { money: 10000, gear: 1000 }, moveEnergy: 22, moveRange: 6, attackRange: 4, aaRadius: 12, aaBlock: 0.9, antiStealth: true,
    maxHp: 230, atk: 65, def: 69, desc: 'سامانهٔ پدافند دوربرد فرانسه و ایتالیا؛ رهگیری ۹۰٪ حملات هوایی و موشکی (حتی رادارگریز) در شعاع ۱۲ خانه. فقط فرانسه و ایتالیا · پایگاه نظامی سطح ۳ · از سطح ۱۵ بازیکن · سوخت ساخت و حرکت: ۶۰ گازوئیل'
  },
"""
if "\n  sampt: {\n    id:" not in h: rep("  thaad: {\n    id: 'thaad',", UNIT + "  thaad: {\n    id: 'thaad',")
rep("  s400: { type: 'diesel', amount: 60 },\n", "  s400: { type: 'diesel', amount: 60 },\n  sampt: { type: 'diesel', amount: 60 },\n")
# فقط فرانسه و ایتالیا
rep("          if (u.onlyCountry && u.onlyCountry !== fac.owner) continue;\n",
    "          if (u.onlyCountry && u.onlyCountry !== fac.owner) continue;\n          if (u.countries && !u.countries.includes(fac.owner)) continue;\n")
rep("  if (uDef.onlyCountry && fac.owner !== uDef.onlyCountry) {",
    "  if (uDef.countries && !uDef.countries.includes(fac.owner)) { showToast('🔒 این یگان فقط برای فرانسه و ایتالیا است'); return; }\n  if (uDef.onlyCountry && fac.owner !== uDef.onlyCountry) {")
# قفل سطح
rep("${shopLocked ? '🔒 از فروشگاه بخرید' : (locked ?", "${shopLocked ? (u.unlockLvl ? '🔒 در سطح ۱۵ (بازی آفلاین) باز می‌شود' : '🔒 از فروشگاه بخرید') : (locked ?")
rep("showToast('🔒 این یگان را باید از «فروشگاه» (صفحهٔ انتخاب کشور) بخرید'); return; }\n  if (uDef.special",
    "showToast(uDef.unlockLvl ? '🔒 این یگان در سطح ۱۵ (بازی آفلاین) باز می‌شود' : '🔒 این یگان را باید از «فروشگاه» (صفحهٔ انتخاب کشور) بخرید'); return; }\n  if (uDef.special")
# جایزهٔ سطح ۱۵ (بدون خرید)
rep("14: { country: 'FRA' }, 16:", "14: { country: 'FRA' }, 15: { unit: 'sampt' }, 16:")
rep("window.pgOwns = id => !!P.owned[id];", "window.pgOwns = id => !!P.owned[id] || (id === 'sampt' && curLvl() >= 15);")
rep("  if (r.wh) parts.push(WHN[r.wh][1]);\n  const ic = r.country ? cName(r.country).flag : (r.wh ? WHN[r.wh][0] : '💵');",
    "  if (r.wh) parts.push(WHN[r.wh][1]);\n  if (r.unit) parts.push('SAMP/T NG');\n  const ic = r.unit ? '🦅' : r.country ? cName(r.country).flag : (r.wh ? WHN[r.wh][0] : '💵');")
rep("if (r.wh) bits.push(WHN[r.wh][0] + ' ' + WHN[r.wh][1] + ' باز شد'); }",
    "if (r.wh) bits.push(WHN[r.wh][0] + ' ' + WHN[r.wh][1] + ' باز شد'); if (r.unit) bits.push('🦅 پدافند SAMP/T NG (فرانسه و ایتالیا) باز شد'); }")
# حرکت پس از جمع شدن لانچر، شلیک هنگام رهگیری، و مدل
rep(": unit.type === 'hq9' ? 2250", ": unit.type === 'sampt' ? 2650 / SETTINGS.animSpeed : unit.type === 'hq9' ? 2250")
rep("u.type === 'hq9' ? u.id : null", "u.type === 'hq9' || u.type === 'sampt' ? u.id : null")
rep("unit.type !== 'hq9' && typeof window.pgSkin", "unit.type !== 'hq9' && unit.type !== 'sampt' && typeof window.pgSkin")
rep("  if (unit.type === 'hq9') { if (window.HQ93D)", "  if (unit.type === 'sampt') { if (window.SAMPT3D) { if (window.SAMPT3D.tpl) return window.SAMPT3D.build(root, anim, team); window.SAMPT3D.load(); } return buildS400_3D(root, anim, team); }\n  if (unit.type === 'hq9') { if (window.HQ93D)")
rep("(u.type === 'hq9' && window.HQ93D && window.HQ93D.tpl)) ? '_glb'", "(u.type === 'hq9' && window.HQ93D && window.HQ93D.tpl) || (u.type === 'sampt' && window.SAMPT3D && window.SAMPT3D.tpl)) ? '_glb'")
rep("unit.type === 'hq9') return null;", "unit.type === 'hq9' || unit.type === 'sampt') return null;")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/sampt-data.js', 'w').write("window.MODEL3D_B64_SAMPT = '" + base64.b64encode(open('dist/models/sampt.glb', 'rb').read()).decode() + "';\n")
print('ok')
