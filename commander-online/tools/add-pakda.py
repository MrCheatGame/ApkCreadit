#!/usr/bin/env python3
"""PAK DA را داخل dist/index.html قرار می‌دهد (یا بخش قبلی‌اش را با tools/pakda-mod.js تازه می‌کند)."""
import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
p = 'dist/index.html'; h = open(p, encoding='utf-8').read(); mod = open('tools/pakda-mod.js', encoding='utf-8').read()
def rep(old, new):
    global h
    if new in h: return
    assert h.count(old) == 1, (h.count(old), old)
    h = h.replace(old, new)
if '<script id="pakda-mod">' in h:
    a = h.index('<script id="pakda-mod">'); b = h.index('</script>', a) + len('</script>\n'); h = h[:a] + mod + h[b:]
else:
    rep('<script id="s400-mod">', mod + '<script id="s400-mod">')
# بخش فناوری‌های روسیه
rep("const RUS_TECH_ORDER = ['rus_armor', 'rus_arty', 'rus_land', 'rus_ind'];", "const RUS_TECH_ORDER = ['rus_armor', 'rus_arty', 'rus_land', 'rus_ind', 'rus_air'];")
# قدرت PAK DA ثابت است: پاداش سطح فرودگاه روی آن اعمال نمی‌شود
rep("if (_b > 1) sDef = Object.assign({}, sDef,", "if (_b > 1 && sDef.id !== 'pakda') sDef = Object.assign({}, sDef,")
# نمایش برد کل کرهٔ زمین
rep("const rangeTxt = (s) => { try { return RSCH.air(s, fac.owner).range; } catch (e) { return s.range; } };",
    "const rangeTxt = (s) => { let r = s.range; try { r = RSCH.air(s, fac.owner).range; } catch (e) { } return r >= 9999 ? 'کل کرهٔ زمین 🌍' : r; };")
rep("از ${city.name} (برد ${sDef.range}) — هدف", "از ${city.name} (برد ${sDef.range >= 9999 ? 'کل کرهٔ زمین' : sDef.range}) — هدف")
# مدل سه‌بعدی و انیمیشن
rep("    } else if (isBomber && a.tu160 && window.TU160", "    } else if (a.pakda && window.PAKDA && window.PAKDA.tpl) {\n      window.PAKDA.build(g);\n    } else if (isBomber && a.tu160 && window.TU160")
rep("else if (a.kind === 'jet') a.weaponAudioId = GameAudio.startJetLoop(!!a.isBomberStrike);",
    "else if (a.pakda) a.pdSnd = window.PAKDA.engineSound();\n        else if (a.kind === 'jet') a.weaponAudioId = GameAudio.startJetLoop(!!a.isBomberStrike);")
rep("h20S = a.mesh.userData.h20 || jetS;", "pdS = a.mesh.userData.pakda, h20S = pdS || a.mesh.userData.h20 || jetS;")
rep("t = (b2S ? window.B2GLB : jetS ? window.J36GLB : window.H20GLB).flight(a, _p0, _p1);",
    "t = (pdS ? window.PAKDA : b2S ? window.B2GLB : jetS ? window.J36GLB : window.H20GLB).flight(a, _p0, _p1);\n      if (pdS && !a.pdBoom && t > 0.3) { a.pdBoom = true; window.PAKDA.sonic(); }")
rep("if (kind === 'jet') a.mesh.rotateZ(jetS ? jetS.roll :", "if (kind === 'jet') a.mesh.rotateZ(pdS ? pdS.roll : jetS ? jetS.roll :")
rep("      if (a.plane === 'bomber') {\n        animations.push({ type: 'strike', kind: 'bomb',",
    "      if (a.mesh.userData.pakda) {\n        window.PAKDA.drop(a, cb);\n      } else if (a.plane === 'bomber') {\n        animations.push({ type: 'strike', kind: 'bomb',")
rep("      if (kind === 'jet') {\n        animations.splice(i, 1);", "      if (a.pdSnd) { a.pdSnd.stop(); a.pdSnd = null; }\n      if (kind === 'jet') {\n        animations.splice(i, 1);")
# فروشگاه آفلاین
rep("  h20: () => window.H20GLB.make(true),\n", "  h20: () => window.H20GLB.make(true),\n  pakda: () => window.PAKDA.make(true),\n")
rep("  if (id === 'h20' && !(window.H20GLB && window.H20GLB.tpl)) return;\n", "  if (id === 'h20' && !(window.H20GLB && window.H20GLB.tpl)) return;\n  if (id === 'pakda' && !(window.PAKDA && window.PAKDA.tpl)) return;\n")
ITEM = """const SHOP_ITEMS = {
  pakda: { price: 4500, live: true, art: () => '<img alt="PAK DA" src="data:image/webp;base64,@@ART@@">', name: '🦅 بمب‌افکن نسل جدید PAK DA', tag: '🚀 نسل جدید',
    desc: 'بال‌پرندهٔ فوق‌پیشرفتهٔ روسیه با برد کل کرهٔ زمین. چهار بمب ۱۵۰تایی را روی هدف می‌ریزد و قارچی از آتش و دود به جا می‌گذارد. فقط یک فروند؛ بعد از هر حمله ۳ نوبت استراحت.',
    stats: () => shopStat('💥 قدرت', 600, 600, '') + shopStat('🏭 علیه تأسیسات', 325, 600, '') + shopStat('🎯 برد', 100, 100, '', 'کل کرهٔ زمین') + shopStat('👻 رادارگریزی', 85, 100, '', '۸۵٪'),
    req: ['🇷🇺 فقط روسیه', '🔬 تحقیق «پرنده‌های نسل جدید» مرحلهٔ ۴', '🛫 فرودگاه سطح ۳', '💰 ۲٬۵۰۰ سکه · ⚡ ۱۵۰', '✈️ حداکثر ۱ فروند', '⏳ ۳ نوبت استراحت'],
    where: 'بعد از تحقیق، در فرودگاه سطح ۳ بسازید' },
"""
if "  pakda: { price: 4500" not in h:
    art = base64.b64encode(open('tools/pakda-shop.webp', 'rb').read()).decode()
    rep("const SHOP_ITEMS = {\n", ITEM.replace('@@ART@@', art))
rep("  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:", "  pakda: { c: 'RUS', t: 'air', r: 'legend' },\n  h20: { c: 'CHN', t: 'air', r: 'legend' }, j36:")
rep("const SHOP_UNITS = ['tank_nuke',", "const SHOP_UNITS = ['pakda', 'tank_nuke',")
open(p, 'w', encoding='utf-8').write(h)
open('dist/models/pakda-data.js', 'w').write("window.MODEL3D_B64_PAKDA = '" + base64.b64encode(open('dist/models/pakda.glb', 'rb').read()).decode() + "';\n")
print('ok')
