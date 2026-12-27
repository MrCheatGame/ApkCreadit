#!/usr/bin/env python3
"""باور ۳۷۳ را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/bavar-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/bavar-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="bavar-mod">' in h:
    a = h.index('<script id="bavar-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
UNIT = """  bavar373: {
    id: 'bavar373', name: 'سامانهٔ پدافندی باور ۳۷۳', icon: '🦅', category: 'aa', tier: 3, reqCityLvl: 3, special: 'shop', onlyCountry: 'IRN',
    cost: { money: 9000, gear: 900 }, moveEnergy: 22, moveRange: 8, attackRange: 4, aaRadius: 12, aaBlock: 0.9, antiStealth: true,
    maxHp: 230, atk: 53, def: 63, desc: 'سامانهٔ پدافند دوربرد ارتش ایران؛ رهگیری ۹۰٪ حملات هوایی و موشکی (حتی رادارگریز) در شعاع ۱۲ خانه. فقط ایران · پایگاه نظامی سطح ۳ + خرید از فروشگاه · سوخت ساخت و حرکت: ۶۰ گازوئیل'
  },
"""
if "\n  bavar373: {\n" not in h: rep("  thaad: {\n    id: 'thaad',", UNIT + "  thaad: {\n    id: 'thaad',")
rep("  s400: { type: 'diesel', amount: 60 },\n", "  s400: { type: 'diesel', amount: 60 },\n  bavar373: { type: 'diesel', amount: 60 },\n")
# حرکت پس از جمع شدن لانچر و رادار، و شلیک هنگام رهگیری (رشته‌ها پس از قطعه‌های قبلی افزوده می‌شوند)
rep("unit.type === 'hq9' ? 2250 / SETTINGS.animSpeed", "unit.type === 'hq9' ? 2250 / SETTINGS.animSpeed : unit.type === 'bavar373' ? 2900 / SETTINGS.animSpeed")
rep("uid: u.type === 's400' ||", "uid: u.type === 'bavar373' || u.type === 's400' ||")
rep("unit.type !== 's400' && unit.type !== 'hq9'", "unit.type !== 'bavar373' && unit.type !== 's400' && unit.type !== 'hq9'")
rep("  if (unit.type === 'sampt') { if (window.SAMPT3D)", "  if (unit.type === 'bavar373') { if (window.BAVAR3D) { if (window.BAVAR3D.tpl) return window.BAVAR3D.build(root, anim, team); window.BAVAR3D.load(); } return buildS400_3D(root, anim, team); }\n  if (unit.type === 'sampt') { if (window.SAMPT3D)")
rep("(u.type === 's400' && window.S4003D && window.S4003D.tpl) ||", "(u.type === 'bavar373' && window.BAVAR3D && window.BAVAR3D.tpl) || (u.type === 's400' && window.S4003D && window.S4003D.tpl) ||")
rep("unit.type === 'aa_nuke' || unit.type === 's400'", "unit.type === 'aa_nuke' || unit.type === 'bavar373' || unit.type === 's400'")
# فروشگاه آفلاین
rep("  j36: () => window.J36GLB.make(true),\n", "  j36: () => window.J36GLB.make(true),\n  bavar373: () => window.BAVAR3D.makePreview(),\n")
rep("  if (id === 'su57' && !(window.SU57 && window.SU57.tpl)) return;\n", "  if (id === 'su57' && !(window.SU57 && window.SU57.tpl)) return;\n  if (id === 'bavar373' && !(window.BAVAR3D && window.BAVAR3D.tpl)) return;\n")
ART = '<img alt="Bavar-373" src="data:image/webp;base64,' + base64.b64encode(open('tools/bavar-shop.webp', 'rb').read()).decode() + '">'
ITEM = """  bavar373: { price: 2500, live: true, art: () => '@@ART@@', ico: '🦅', name: '🦅 سامانهٔ پدافندی باور ۳۷۳', tag: '🇮🇷 ویژهٔ ایران',
    desc: 'پدافند دوربرد ساخت ایران با ۴ قوطی پرتاب عمودی موشک صیاد و رادار آرایه‌فازی. حملات هوایی و موشکی را (حتی رادارگریز) در شعاع ۱۲ خانه رهگیری می‌کند. پیش از حرکت لانچر و رادار جمع می‌شوند و پس از توقف دوباره باز می‌شوند. فقط برای ایران.',
    stats: () => shopStat('❤️ سلامتی', 230, 300, '') + shopStat('⚔️ حمله', 53, 120, '') + shopStat('🛡️ دفاع', 63, 100, '') + shopStat('📡 پوشش', 12, 14, '', '۱۲ خانه') + shopStat('👣 حرکت', 8, 12, '', '۸ خانه') + shopStat('🎯 برد شلیک', 4, 8, '', '۴ خانه'),
    req: ['🇮🇷 فقط ایران', '🎖️ پایگاه نظامی سطح ۳', '💰 ۹٬۰۰۰ سکه', '⚙️ ۹۰۰ چرخ‌دنده', '⛽ ۶۰ گازوئیل (ساخت)', '⛽ هر حرکت: ۶۰ گازوئیل'],
    where: 'از پایگاه نظامی سطح ۳ (فقط ایران) بسازید' },
""".replace('@@ART@@', ART)
if "  bavar373: { price: 2500" not in h: rep("  sub_nuke: { price: 3200,", ITEM + "  sub_nuke: { price: 3200,")
rep("  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:", "  bavar373: { c: 'IRN', t: 'def', r: 'epic' },\n  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:")
rep("'drone_shahed238', 'su35'];", "'drone_shahed238', 'su35', 'bavar373'];")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/bavar-data.js', 'w').write("window.MODEL3D_B64_BAVAR = '" + base64.b64encode(open('dist/models/bavar.glb', 'rb').read()).decode() + "';\n")
print('ok')
