#!/usr/bin/env python3
"""HQ-9B را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/hq9-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/hq9-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="hq9-mod">' in h:
    a = h.index('<script id="hq9-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
UNIT = """  hq9: {
    id: 'hq9', name: 'سامانهٔ پدافندی HQ-9B', icon: '🐉', category: 'aa', tier: 3, reqCityLvl: 3, special: 'shop', onlyCountry: 'CHN',
    cost: { money: 10000, gear: 1000 }, moveEnergy: 22, moveRange: 6, attackRange: 4, aaRadius: 12, aaBlock: 0.92, antiStealth: true,
    maxHp: 250, atk: 70, def: 76, desc: 'سامانهٔ پدافند فوق‌پیشرفتهٔ چین؛ رهگیری ۹۲٪ حملات هوایی و موشکی (حتی رادارگریز) در شعاع ۱۲ خانه. فقط چین · پایگاه نظامی سطح ۳ + خرید از فروشگاه · سوخت ساخت و حرکت: ۶۰ گازوئیل'
  },
"""
if "\n  hq9: {\n" not in h: rep("  thaad: {\n    id: 'thaad',", UNIT + "  thaad: {\n    id: 'thaad',")
rep("  s400: { type: 'diesel', amount: 60 },\n", "  s400: { type: 'diesel', amount: 60 },\n  hq9: { type: 'diesel', amount: 60 },\n")
# حرکت پس از جمع شدن لانچر، و شلیک هنگام رهگیری
rep("unit.type === 'thaad' || unit.type === 's400' ? 1350", "unit.type === 'thaad' || unit.type === 's400' ? 1350 / SETTINGS.animSpeed : unit.type === 'hq9' ? 2250")
rep("uid: u.type === 's400' ? u.id : null", "uid: u.type === 's400' || u.type === 'hq9' ? u.id : null")
rep("unit.type !== 's400' && typeof window.pgSkin", "unit.type !== 's400' && unit.type !== 'hq9' && typeof window.pgSkin")
rep("  if (unit.type === 's400') { if (window.S4003D)", "  if (unit.type === 'hq9') { if (window.HQ93D) { if (window.HQ93D.tpl) return window.HQ93D.build(root, anim, team); window.HQ93D.load(); } return buildS400_3D(root, anim, team); }\n  if (unit.type === 's400') { if (window.S4003D)")
rep("(u.type === 's400' && window.S4003D && window.S4003D.tpl)) ? '_glb'", "(u.type === 's400' && window.S4003D && window.S4003D.tpl) || (u.type === 'hq9' && window.HQ93D && window.HQ93D.tpl)) ? '_glb'")
rep("unit.type === 's400' || unit.type === 'thaad') return null;", "unit.type === 's400' || unit.type === 'thaad' || unit.type === 'hq9') return null;")
# فروشگاه آفلاین
rep("  s400: () => window.S4003D.makePreview(),\n", "  s400: () => window.S4003D.makePreview(),\n  hq9: () => window.HQ93D.makePreview(),\n")
rep("  if (id === 's400' && !(window.S4003D && window.S4003D.tpl)) return;\n", "  if (id === 's400' && !(window.S4003D && window.S4003D.tpl)) return;\n  if (id === 'hq9' && !(window.HQ93D && window.HQ93D.tpl)) return;\n")
ART = '<img alt="HQ-9B" src="data:image/webp;base64,' + base64.b64encode(open('tools/hq9-shop.webp', 'rb').read()).decode() + '">'
ITEM = """  hq9: { price: 3000, live: true, art: () => '@@ART@@', ico: '🐉', name: '🐉 سامانهٔ پدافندی HQ-9B', tag: '🇨🇳 ویژهٔ چین',
    desc: 'لانچر دوربرد چینی با ۵ لولهٔ پرتاب عمودی. حملات هوایی و موشکی را (حتی رادارگریز) در شعاع ۱۲ خانه رهگیری می‌کند. پیش از حرکت لانچر می‌خوابد و پس از توقف دوباره عمود می‌شود. فقط برای چین.',
    stats: () => shopStat('❤️ سلامتی', 250, 300, '') + shopStat('⚔️ حمله', 70, 120, '') + shopStat('🛡️ دفاع', 76, 100, '') + shopStat('📡 پوشش', 12, 14, '', '۱۲ خانه') + shopStat('👣 حرکت', 6, 12, '', '۶ خانه') + shopStat('🎯 برد شلیک', 4, 8, '', '۴ خانه'),
    req: ['🇨🇳 فقط چین', '🎖️ پایگاه نظامی سطح ۳', '💰 ۱۰٬۰۰۰ سکه', '⚙️ ۱٬۰۰۰ چرخ‌دنده', '⛽ ۶۰ گازوئیل (ساخت)', '⛽ هر حرکت: ۶۰ گازوئیل'],
    where: 'از پایگاه نظامی سطح ۳ (فقط چین) بسازید' },
""".replace('@@ART@@', ART)
if "  hq9: { price: 3000" not in h: rep("  s400: { price: 2800,", ITEM + "  s400: { price: 2800,")
rep("  s400: { c: 'RUS', t: 'def', r: 'epic' },", "  hq9: { c: 'CHN', t: 'def', r: 'epic' },\n  s400: { c: 'RUS', t: 'def', r: 'epic' },")
rep("'h20', 'j36', 'gcap'];", "'h20', 'j36', 'gcap', 'hq9'];")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/hq9-data.js', 'w').write("window.MODEL3D_B64_HQ9 = '" + base64.b64encode(open('dist/models/hq9.glb', 'rb').read()).decode() + "';\n")
print('ok')
