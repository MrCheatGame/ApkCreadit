// worker.js — نسخهٔ تک‌فایلی (ساخته‌شده خودکار از backend/src)
const __m={};
__m['util'] = (() => {
const J = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
class ApiError extends Error { constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; } }
const now = () => Date.now();
const enc = new TextEncoder();
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
async function sha256hex(s) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))); return [...h].map(x => x.toString(16).padStart(2, '0')).join(''); }
// Workers: حداکثر ۱۰۰٬۰۰۰ دور PBKDF2
async function hashPassword(pw, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256)));
}
function safeEq(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
// کلید یکتایی نام‌ها: حروف کوچک + یکسان‌سازی ی/ک عربی-فارسی + حذف فاصله‌های اضافه
const nameKey = s => String(s).normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌‏‎]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const UID_BASE = 10_000_000;
const uidOf = id => id + UID_BASE;
const idOfUid = uid => Number(uid) - UID_BASE;
async function body(req) { try { const t = await req.text(); if (t.length > 200_000) throw 0; return t ? JSON.parse(t) : {}; } catch { throw new ApiError(400, 'bad_json'); } }

return {J,ApiError,now,b64,unb64,rand,sha256hex,hashPassword,safeEq,nameKey,UID_BASE,uidOf,idOfUid,body};
})();
__m['gamedata'] = (() => {
// تولید خودکار توسط tools/extract-catalog.mjs — دستی ویرایش نکنید
const COUNTRIES = {"IRN":{"id":"IRN","name":"ایران","flag":"🇮🇷","power":92,"cities":8,"alliance":"ARYA"},"TUR":{"id":"TUR","name":"ترکیه","flag":"🇹🇷","power":94,"cities":5,"alliance":"TURAN"},"SAU":{"id":"SAU","name":"عربستان","flag":"🇸🇦","power":90,"cities":4,"alliance":"ARAB"},"PAK":{"id":"PAK","name":"پاکستان","flag":"🇵🇰","power":82,"cities":4,"alliance":"ARYA"},"EGY":{"id":"EGY","name":"مصر","flag":"🇪🇬","power":84,"cities":2,"alliance":"ARAB"},"ISR":{"id":"ISR","name":"اسرائیل","flag":"🇮🇱","power":88,"cities":1,"alliance":"NONE"},"IRQ":{"id":"IRQ","name":"عراق","flag":"🇮🇶","power":72,"cities":4,"alliance":"ARAB"},"UAE":{"id":"UAE","name":"امارات","flag":"🇦🇪","power":76,"cities":2,"alliance":"ARAB"},"SYR":{"id":"SYR","name":"سوریه","flag":"🇸🇾","power":58,"cities":2,"alliance":"ARAB"},"AFG":{"id":"AFG","name":"افغانستان","flag":"🇦🇫","power":52,"cities":3,"alliance":"ARYA"},"AZE":{"id":"AZE","name":"آذربایجان","flag":"🇦🇿","power":68,"cities":2,"alliance":"TURAN"},"TKM":{"id":"TKM","name":"ترکمنستان","flag":"🇹🇲","power":60,"cities":3,"alliance":"TURAN"},"GEO":{"id":"GEO","name":"گرجستان","flag":"🇬🇪","power":54,"cities":2,"alliance":"NONE"},"ARM":{"id":"ARM","name":"ارمنستان","flag":"🇦🇲","power":50,"cities":1,"alliance":"NONE"},"JOR":{"id":"JOR","name":"اردن","flag":"🇯🇴","power":58,"cities":1,"alliance":"ARAB"},"LBN":{"id":"LBN","name":"لبنان","flag":"🇱🇧","power":48,"cities":1,"alliance":"ARAB"},"KWT":{"id":"KWT","name":"کویت","flag":"🇰🇼","power":62,"cities":1,"alliance":"ARAB"},"QAT":{"id":"QAT","name":"قطر","flag":"🇶🇦","power":64,"cities":1,"alliance":"ARAB"},"BHR":{"id":"BHR","name":"بحرین","flag":"🇧🇭","power":45,"cities":1,"alliance":"ARAB"},"OMN":{"id":"OMN","name":"عمان","flag":"🇴🇲","power":64,"cities":2,"alliance":"ARAB"},"YEM":{"id":"YEM","name":"یمن","flag":"🇾🇪","power":54,"cities":2,"alliance":"ARAB"},"MAR":{"id":"MAR","name":"مراکش","flag":"🇲🇦","power":74,"cities":3,"alliance":"ARAB"},"DZA":{"id":"DZA","name":"الجزایر","flag":"🇩🇿","power":76,"cities":4,"alliance":"ARAB"},"TUN":{"id":"TUN","name":"تونس","flag":"🇹🇳","power":58,"cities":1,"alliance":"ARAB"},"LBY":{"id":"LBY","name":"لیبی","flag":"🇱🇾","power":63,"cities":3,"alliance":"ARAB"},"MRT":{"id":"MRT","name":"موریتانی","flag":"🇲🇷","power":45,"cities":2,"alliance":"NONE"},"SDN":{"id":"SDN","name":"سودان","flag":"🇸🇩","power":60,"cities":3,"alliance":"ARAB"},"FRA":{"id":"FRA","name":"فرانسه","flag":"🇫🇷","power":95,"cities":5,"alliance":"EURO"},"GBR":{"id":"GBR","name":"بریتانیا","flag":"🇬🇧","power":94,"cities":4,"alliance":"EURO"},"DEU":{"id":"DEU","name":"آلمان","flag":"🇩🇪","power":93,"cities":4,"alliance":"EURO"},"ITA":{"id":"ITA","name":"ایتالیا","flag":"🇮🇹","power":89,"cities":4,"alliance":"EURO"},"ESP":{"id":"ESP","name":"اسپانیا","flag":"🇪🇸","power":85,"cities":4,"alliance":"EURO"},"PRT":{"id":"PRT","name":"پرتغال","flag":"🇵🇹","power":68,"cities":2,"alliance":"EURO"},"IRL":{"id":"IRL","name":"ایرلند","flag":"🇮🇪","power":59,"cities":1,"alliance":"NONE"},"BEL":{"id":"BEL","name":"بلژیک","flag":"🇧🇪","power":69,"cities":2,"alliance":"EURO"},"NLD":{"id":"NLD","name":"هلند","flag":"🇳🇱","power":78,"cities":2,"alliance":"EURO"},"LUX":{"id":"LUX","name":"لوکزامبورگ","flag":"🇱🇺","power":46,"cities":1,"alliance":"EURO"},"CHE":{"id":"CHE","name":"سوئیس","flag":"🇨🇭","power":70,"cities":2,"alliance":"NONE"},"AUT":{"id":"AUT","name":"اتریش","flag":"🇦🇹","power":67,"cities":2,"alliance":"NONE"},"AND":{"id":"AND","name":"آندورا","flag":"🇦🇩","power":35,"cities":1,"alliance":"NONE"},"MCO":{"id":"MCO","name":"موناکو","flag":"🇲🇨","power":36,"cities":1,"alliance":"NONE"},"SMR":{"id":"SMR","name":"سن مارینو","flag":"🇸🇲","power":34,"cities":1,"alliance":"NONE"},"VAT":{"id":"VAT","name":"واتیکان","flag":"🇻🇦","power":32,"cities":1,"alliance":"NONE"},"LIE":{"id":"LIE","name":"لیختن‌اشتاین","flag":"🇱🇮","power":35,"cities":1,"alliance":"NONE"},"MLT":{"id":"MLT","name":"مالت","flag":"🇲🇹","power":39,"cities":1,"alliance":"EURO"},"CYP":{"id":"CYP","name":"قبرس","flag":"🇨🇾","power":52,"cities":1,"alliance":"NONE"},"ISL":{"id":"ISL","name":"ایسلند","flag":"🇮🇸","power":44,"cities":1,"alliance":"NONE"},"NOR":{"id":"NOR","name":"نروژ","flag":"🇳🇴","power":73,"cities":2,"alliance":"EURO"},"SWE":{"id":"SWE","name":"سوئد","flag":"🇸🇪","power":77,"cities":2,"alliance":"EURO"},"FIN":{"id":"FIN","name":"فنلاند","flag":"🇫🇮","power":71,"cities":1,"alliance":"EURO"},"DNK":{"id":"DNK","name":"دانمارک","flag":"🇩🇰","power":66,"cities":1,"alliance":"EURO"},"EST":{"id":"EST","name":"استونی","flag":"🇪🇪","power":51,"cities":1,"alliance":"EURO"},"LVA":{"id":"LVA","name":"لتونی","flag":"🇱🇻","power":50,"cities":1,"alliance":"EURO"},"LTU":{"id":"LTU","name":"لیتوانی","flag":"🇱🇹","power":55,"cities":1,"alliance":"EURO"},"RUS":{"id":"RUS","name":"روسیه","flag":"🇷🇺","power":100,"cities":38,"alliance":"EAST"},"POL":{"id":"POL","name":"لهستان","flag":"🇵🇱","power":83,"cities":3,"alliance":"EURO"},"UKR":{"id":"UKR","name":"اوکراین","flag":"🇺🇦","power":81,"cities":4,"alliance":"NONE"},"CZE":{"id":"CZE","name":"جمهوری چک","flag":"🇨🇿","power":68,"cities":1,"alliance":"EURO"},"SVK":{"id":"SVK","name":"اسلواکی","flag":"🇸🇰","power":56,"cities":1,"alliance":"EURO"},"HUN":{"id":"HUN","name":"مجارستان","flag":"🇭🇺","power":65,"cities":1,"alliance":"EURO"},"BLR":{"id":"BLR","name":"بلاروس","flag":"🇧🇾","power":64,"cities":1,"alliance":"EAST"},"MDA":{"id":"MDA","name":"مولداوی","flag":"🇲🇩","power":42,"cities":1,"alliance":"NONE"},"ROU":{"id":"ROU","name":"رومانی","flag":"🇷🇴","power":72,"cities":2,"alliance":"EURO"},"BGR":{"id":"BGR","name":"بلغارستان","flag":"🇧🇬","power":61,"cities":1,"alliance":"EURO"},"GRC":{"id":"GRC","name":"یونان","flag":"🇬🇷","power":75,"cities":2,"alliance":"EURO"},"SVN":{"id":"SVN","name":"اسلوونی","flag":"🇸🇮","power":53,"cities":1,"alliance":"EURO"},"HRV":{"id":"HRV","name":"کرواسی","flag":"🇭🇷","power":57,"cities":1,"alliance":"EURO"},"BIH":{"id":"BIH","name":"بوسنی و هرزگوین","flag":"🇧🇦","power":48,"cities":1,"alliance":"NONE"},"SRB":{"id":"SRB","name":"صربستان","flag":"🇷🇸","power":64,"cities":1,"alliance":"NONE"},"MNE":{"id":"MNE","name":"مونته‌نگرو","flag":"🇲🇪","power":41,"cities":1,"alliance":"NONE"},"XKX":{"id":"XKX","name":"کوزوو","flag":"🇽🇰","power":40,"cities":1,"alliance":"NONE"},"ALB":{"id":"ALB","name":"آلبانی","flag":"🇦🇱","power":47,"cities":1,"alliance":"EURO"},"KGZ":{"id":"KGZ","name":"قرقیزستان","flag":"🇰🇬","power":46,"cities":1,"alliance":"TURAN"},"TJK":{"id":"TJK","name":"تاجیکستان","flag":"🇹🇯","power":46,"cities":1,"alliance":"ARYA"},"UZB":{"id":"UZB","name":"ازبکستان","flag":"🇺🇿","power":62,"cities":2,"alliance":"TURAN"},"MNG":{"id":"MNG","name":"مغولستان","flag":"🇲🇳","power":52,"cities":3,"alliance":"NONE"},"KAZ":{"id":"KAZ","name":"قزاقستان","flag":"🇰🇿","power":69,"cities":4,"alliance":"TURAN"},"PRK":{"id":"PRK","name":"کره شمالی","flag":"🇰🇵","power":76,"cities":1,"alliance":"EASIA"},"KOR":{"id":"KOR","name":"کره جنوبی","flag":"🇰🇷","power":87,"cities":2,"alliance":"PACIFIC"},"JPN":{"id":"JPN","name":"ژاپن","flag":"🇯🇵","power":91,"cities":4,"alliance":"PACIFIC"},"TWN":{"id":"TWN","name":"تایوان","flag":"🇹🇼","power":79,"cities":2,"alliance":"PACIFIC"},"PHL":{"id":"PHL","name":"فیلیپین","flag":"🇵🇭","power":68,"cities":2,"alliance":"PACIFIC"},"VNM":{"id":"VNM","name":"ویتنام","flag":"🇻🇳","power":78,"cities":3,"alliance":"EASIA"},"LAO":{"id":"LAO","name":"لائوس","flag":"🇱🇦","power":40,"cities":1,"alliance":"EASIA"},"KHM":{"id":"KHM","name":"کامبوج","flag":"🇰🇭","power":42,"cities":1,"alliance":"EASIA"},"MMR":{"id":"MMR","name":"میانمار","flag":"🇲🇲","power":62,"cities":2,"alliance":"EASIA"},"MYS":{"id":"MYS","name":"مالزی","flag":"🇲🇾","power":66,"cities":2,"alliance":"PACIFIC"},"THA":{"id":"THA","name":"تایلند","flag":"🇹🇭","power":73,"cities":2,"alliance":"PACIFIC"},"BTN":{"id":"BTN","name":"بوتان","flag":"🇧🇹","power":35,"cities":1,"alliance":"SASIA"},"NPL":{"id":"NPL","name":"نپال","flag":"🇳🇵","power":47,"cities":1,"alliance":"SASIA"},"BGD":{"id":"BGD","name":"بنگلادش","flag":"🇧🇩","power":66,"cities":2,"alliance":"SASIA"},"LKA":{"id":"LKA","name":"سری‌لانکا","flag":"🇱🇰","power":48,"cities":1,"alliance":"SASIA"},"IND":{"id":"IND","name":"هند","flag":"🇮🇳","power":96,"cities":8,"alliance":"SASIA"},"CHN":{"id":"CHN","name":"چین","flag":"🇨🇳","power":99,"cities":24,"alliance":"EASIA"},"IDN":{"id":"IDN","name":"اندونزی","flag":"🇮🇩","power":82,"cities":6,"alliance":"PACIFIC"},"MKD":{"id":"MKD","name":"مقدونیه شمالی","flag":"🇲🇰","power":43,"cities":1,"alliance":"NONE"},"USA":{"id":"USA","name":"آمریکا","flag":"🇺🇸","power":100,"cities":33,"alliance":"NONE"},"CAN":{"id":"CAN","name":"کانادا","flag":"🇨🇦","power":82,"cities":23,"alliance":"NONE"},"MEX":{"id":"MEX","name":"مکزیک","flag":"🇲🇽","power":78,"cities":5,"alliance":"NONE"},"GRL":{"id":"GRL","name":"گرینلند","flag":"🇬🇱","power":42,"cities":7,"alliance":"NONE"},"BLZ":{"id":"BLZ","name":"بلیز","flag":"🇧🇿","power":35,"cities":2,"alliance":"NONE"},"GTM":{"id":"GTM","name":"گواتمالا","flag":"🇬🇹","power":46,"cities":2,"alliance":"NONE"},"SLV":{"id":"SLV","name":"السالوادور","flag":"🇸🇻","power":42,"cities":2,"alliance":"NONE"},"HND":{"id":"HND","name":"هندوراس","flag":"🇭🇳","power":43,"cities":2,"alliance":"NONE"},"NIC":{"id":"NIC","name":"نیکاراگوئه","flag":"🇳🇮","power":41,"cities":2,"alliance":"NONE"},"CRI":{"id":"CRI","name":"کاستاریکا","flag":"🇨🇷","power":48,"cities":2,"alliance":"NONE"},"PAN":{"id":"PAN","name":"پاناما","flag":"🇵🇦","power":53,"cities":2,"alliance":"NONE"},"BHS":{"id":"BHS","name":"باهاما","flag":"🇧🇸","power":39,"cities":1,"alliance":"NONE"},"CUB":{"id":"CUB","name":"کوبا","flag":"🇨🇺","power":62,"cities":2,"alliance":"NONE"},"JAM":{"id":"JAM","name":"جامائیکا","flag":"🇯🇲","power":43,"cities":1,"alliance":"NONE"},"HTI":{"id":"HTI","name":"هائیتی","flag":"🇭🇹","power":39,"cities":1,"alliance":"NONE"},"DOM":{"id":"DOM","name":"جمهوری دومینیکن","flag":"🇩🇴","power":52,"cities":1,"alliance":"NONE"},"ATG":{"id":"ATG","name":"آنتیگوا و باربودا","flag":"🇦🇬","power":32,"cities":1,"alliance":"NONE"},"DMA":{"id":"DMA","name":"دومینیکا","flag":"🇩🇲","power":31,"cities":1,"alliance":"NONE"},"GRD":{"id":"GRD","name":"گرنادا","flag":"🇬🇩","power":30,"cities":1,"alliance":"NONE"},"KNA":{"id":"KNA","name":"سنت کیتس و نویس","flag":"🇰🇳","power":30,"cities":1,"alliance":"NONE"},"LCA":{"id":"LCA","name":"سنت لوسیا","flag":"🇱🇨","power":31,"cities":1,"alliance":"NONE"},"VCT":{"id":"VCT","name":"سنت وینسنت و گرنادین‌ها","flag":"🇻🇨","power":30,"cities":1,"alliance":"NONE"},"BRB":{"id":"BRB","name":"باربادوس","flag":"🇧🇧","power":36,"cities":1,"alliance":"NONE"},"TTO":{"id":"TTO","name":"ترینیداد و توباگو","flag":"🇹🇹","power":45,"cities":1,"alliance":"NONE"},"COL":{"id":"COL","name":"کلمبیا","flag":"🇨🇴","power":67,"cities":4,"alliance":"NONE"},"VEN":{"id":"VEN","name":"ونزوئلا","flag":"🇻🇪","power":61,"cities":3,"alliance":"NONE"},"GUY":{"id":"GUY","name":"گویان","flag":"🇬🇾","power":38,"cities":1,"alliance":"NONE"},"SUR":{"id":"SUR","name":"سورینام","flag":"🇸🇷","power":35,"cities":1,"alliance":"NONE"},"ECU":{"id":"ECU","name":"اکوادور","flag":"🇪🇨","power":49,"cities":2,"alliance":"NONE"},"PER":{"id":"PER","name":"پرو","flag":"🇵🇪","power":65,"cities":4,"alliance":"NONE"},"BRA":{"id":"BRA","name":"برزیل","flag":"🇧🇷","power":84,"cities":9,"alliance":"NONE"},"BOL":{"id":"BOL","name":"بولیوی","flag":"🇧🇴","power":47,"cities":2,"alliance":"NONE"},"CHL":{"id":"CHL","name":"شیلی","flag":"🇨🇱","power":58,"cities":4,"alliance":"NONE"},"ARG":{"id":"ARG","name":"آرژانتین","flag":"🇦🇷","power":68,"cities":5,"alliance":"NONE"},"PRY":{"id":"PRY","name":"پاراگوئه","flag":"🇵🇾","power":43,"cities":2,"alliance":"NONE"},"URY":{"id":"URY","name":"اروگوئه","flag":"🇺🇾","power":44,"cities":2,"alliance":"NONE"}};
const CITIES = {"c_thr":{"o":"IRN","l":3,"cap":1},"c_tbz":{"o":"IRN","l":2},"c_mhd":{"o":"IRN","l":2},"c_shz":{"o":"IRN","l":2},"c_ahw":{"o":"IRN","l":2},"c_isf":{"o":"IRN","l":2},"c_bnd":{"o":"IRN","l":2},"c_zah":{"o":"IRN","l":1},"c_bgd":{"o":"IRQ","l":2,"cap":1},"c_bsr":{"o":"IRQ","l":1},"c_msl":{"o":"IRQ","l":1},"c_ebl":{"o":"IRQ","l":1},"c_ank":{"o":"TUR","l":3,"cap":1},"c_ist":{"o":"TUR","l":3},"c_izm":{"o":"TUR","l":2},"c_dyb":{"o":"TUR","l":2},"c_trb":{"o":"TUR","l":1},"c_ruh":{"o":"SAU","l":3,"cap":1},"c_jed":{"o":"SAU","l":2},"c_dmm":{"o":"SAU","l":2},"c_med":{"o":"SAU","l":1},"c_isb":{"o":"PAK","l":2,"cap":1},"c_khi":{"o":"PAK","l":2},"c_lhe":{"o":"PAK","l":2},"c_uet":{"o":"PAK","l":1},"c_kbl":{"o":"AFG","l":2,"cap":1},"c_hea":{"o":"AFG","l":1},"c_kdh":{"o":"AFG","l":1},"c_asb":{"o":"TKM","l":2,"cap":1},"c_mrw":{"o":"TKM","l":1},"c_blk":{"o":"TKM","l":1},"c_bak":{"o":"AZE","l":2,"cap":1},"c_gnj":{"o":"AZE","l":1},"c_evn":{"o":"ARM","l":2,"cap":1},"c_tbs":{"o":"GEO","l":2,"cap":1},"c_btm":{"o":"GEO","l":1},"c_dam":{"o":"SYR","l":2,"cap":1},"c_alp":{"o":"SYR","l":1},"c_bey":{"o":"LBN","l":2,"cap":1},"c_amm":{"o":"JOR","l":2,"cap":1},"c_tlv":{"o":"ISR","l":3,"cap":1},"c_cai":{"o":"EGY","l":3,"cap":1},"c_aly":{"o":"EGY","l":2},"c_kwi":{"o":"KWT","l":2,"cap":1},"c_bah":{"o":"BHR","l":2,"cap":1},"c_doh":{"o":"QAT","l":2,"cap":1},"c_auh":{"o":"UAE","l":2,"cap":1},"c_dxb":{"o":"UAE","l":2},"c_mct":{"o":"OMN","l":2,"cap":1},"c_sll":{"o":"OMN","l":1},"c_sah":{"o":"YEM","l":2,"cap":1},"c_ade":{"o":"YEM","l":1},"c_rbt":{"o":"MAR","l":2,"cap":1},"c_cas":{"o":"MAR","l":3},"c_rak":{"o":"MAR","l":2},"c_alg":{"o":"DZA","l":3,"cap":1},"c_orn":{"o":"DZA","l":2},"c_tun":{"o":"TUN","l":2,"cap":1},"c_tip":{"o":"LBY","l":2,"cap":1},"c_ben":{"o":"LBY","l":2},"c_krt":{"o":"SDN","l":2,"cap":1},"c_pzu":{"o":"SDN","l":1},"c_nkc":{"o":"MRT","l":2,"cap":1},"c_par":{"o":"FRA","l":3,"cap":1},"c_mrs":{"o":"FRA","l":2},"c_pgf":{"o":"FRA","l":2},"c_lyn":{"o":"FRA","l":2},"c_lil":{"o":"FRA","l":1},"c_ber":{"o":"DEU","l":3,"cap":1},"c_muc":{"o":"DEU","l":2},"c_ham":{"o":"DEU","l":2},"c_fra":{"o":"DEU","l":2},"c_lon":{"o":"GBR","l":3,"cap":1},"c_man":{"o":"GBR","l":2},"c_bhx":{"o":"GBR","l":2},"c_edi":{"o":"GBR","l":2},"c_rom":{"o":"ITA","l":3,"cap":1},"c_mil":{"o":"ITA","l":2},"c_nap":{"o":"ITA","l":2},"c_ven":{"o":"ITA","l":2},"c_mad":{"o":"ESP","l":3,"cap":1},"c_bcn":{"o":"ESP","l":3},"c_vlc":{"o":"ESP","l":2},"c_svq":{"o":"ESP","l":1},"c_lis":{"o":"PRT","l":3,"cap":1},"c_opo":{"o":"PRT","l":2},"c_ams":{"o":"NLD","l":3,"cap":1},"c_rtm":{"o":"NLD","l":2},"c_bru":{"o":"BEL","l":3,"cap":1},"c_anr":{"o":"BEL","l":1},"c_brn":{"o":"CHE","l":2,"cap":1},"c_zrh":{"o":"CHE","l":2},"c_vie":{"o":"AUT","l":3,"cap":1},"c_grz":{"o":"AUT","l":1},"c_dub":{"o":"IRL","l":2,"cap":1},"c_sto":{"o":"SWE","l":3,"cap":1},"c_got":{"o":"SWE","l":2},"c_osl":{"o":"NOR","l":2,"cap":1},"c_bgo":{"o":"NOR","l":1},"c_hel":{"o":"FIN","l":2,"cap":1},"c_cph":{"o":"DNK","l":2,"cap":1},"c_rek":{"o":"ISL","l":2,"cap":1},"c_tll":{"o":"EST","l":2,"cap":1},"c_rix":{"o":"LVA","l":2,"cap":1},"c_vno":{"o":"LTU","l":2,"cap":1},"c_mow":{"o":"RUS","l":3,"cap":1},"c_spb":{"o":"RUS","l":3},"c_kzn":{"o":"RUS","l":2},"c_goj":{"o":"RUS","l":2},"c_rov":{"o":"RUS","l":2},"c_voz":{"o":"RUS","l":2},"c_vog":{"o":"RUS","l":2},"c_kuf":{"o":"RUS","l":2},"c_tya":{"o":"RUS","l":1},"c_iar":{"o":"RUS","l":1},"c_mmk":{"o":"RUS","l":2},"c_arh":{"o":"RUS","l":2},"c_scw":{"o":"RUS","l":1},"c_vkt":{"o":"RUS","l":1},"c_kyv":{"o":"UKR","l":3,"cap":1},"c_hrk":{"o":"UKR","l":2},"c_ods":{"o":"UKR","l":2},"c_dnk":{"o":"UKR","l":1},"c_waw":{"o":"POL","l":3,"cap":1},"c_krk":{"o":"POL","l":2},"c_gdn":{"o":"POL","l":1},"c_prg":{"o":"CZE","l":2,"cap":1},"c_bts":{"o":"SVK","l":2,"cap":1},"c_bud":{"o":"HUN","l":2,"cap":1},"c_msq":{"o":"BLR","l":2,"cap":1},"c_kiv":{"o":"MDA","l":2,"cap":1},"c_ath":{"o":"GRC","l":3,"cap":1},"c_skg":{"o":"GRC","l":2},"c_otp":{"o":"ROU","l":2,"cap":1},"c_clj":{"o":"ROU","l":1},"c_sof":{"o":"BGR","l":2,"cap":1},"c_beg":{"o":"SRB","l":2,"cap":1},"c_zag":{"o":"HRV","l":2,"cap":1},"c_sjj":{"o":"BIH","l":2,"cap":1},"c_lju":{"o":"SVN","l":2,"cap":1},"c_tia":{"o":"ALB","l":2,"cap":1},"c_skp":{"o":"MKD","l":2,"cap":1},"c_tgd":{"o":"MNE","l":2,"cap":1},"c_prn":{"o":"XKX","l":2,"cap":1},"c_nic":{"o":"CYP","l":2,"cap":1},"c_mla":{"o":"MLT","l":2,"cap":1},"c_lux":{"o":"LUX","l":2,"cap":1},"c_alv":{"o":"AND","l":2,"cap":1},"c_mco":{"o":"MCO","l":2,"cap":1},"c_smr":{"o":"SMR","l":2,"cap":1},"c_vat":{"o":"VAT","l":2,"cap":1},"c_bsk":{"o":"KGZ","l":1,"cap":1},"c_dyu":{"o":"TJK","l":1,"cap":1},"c_tas":{"o":"UZB","l":2,"cap":1},"c_skd":{"o":"UZB","l":1},"c_uln":{"o":"MNG","l":2,"cap":1},"c_ast":{"o":"KAZ","l":2,"cap":1},"c_alm":{"o":"KAZ","l":2},"c_shk":{"o":"KAZ","l":1},"c_pyo":{"o":"PRK","l":2,"cap":1},"c_seo":{"o":"KOR","l":3,"cap":1},"c_pus":{"o":"KOR","l":2},"c_tyo":{"o":"JPN","l":3,"cap":1},"c_osa":{"o":"JPN","l":2},"c_spk":{"o":"JPN","l":1},"c_fuk":{"o":"JPN","l":1},"c_tpe":{"o":"TWN","l":2,"cap":1},"c_khh":{"o":"TWN","l":1},"c_mnl":{"o":"PHL","l":2,"cap":1},"c_dvo":{"o":"PHL","l":1},"c_han":{"o":"VNM","l":2,"cap":1},"c_sgn":{"o":"VNM","l":2},"c_dad":{"o":"VNM","l":1},"c_vte":{"o":"LAO","l":1,"cap":1},"c_pnh":{"o":"KHM","l":1,"cap":1},"c_npt":{"o":"MMR","l":2,"cap":1},"c_rgn":{"o":"MMR","l":2},"c_kul":{"o":"MYS","l":2,"cap":1},"c_kch":{"o":"MYS","l":1},"c_bkk":{"o":"THA","l":2,"cap":1},"c_cnx":{"o":"THA","l":1},"c_thi":{"o":"BTN","l":1,"cap":1},"c_ktm":{"o":"NPL","l":1,"cap":1},"c_dac":{"o":"BGD","l":2,"cap":1},"c_cgp":{"o":"BGD","l":1},"c_cmb":{"o":"LKA","l":1,"cap":1},"c_del":{"o":"IND","l":3,"cap":1},"c_bom":{"o":"IND","l":3},"c_ccu":{"o":"IND","l":2},"c_maa":{"o":"IND","l":2},"c_blr":{"o":"IND","l":2},"c_hyd":{"o":"IND","l":2},"c_amd":{"o":"IND","l":2},"c_lko":{"o":"IND","l":1},"c_pek":{"o":"CHN","l":3,"cap":1},"c_sha":{"o":"CHN","l":3},"c_can":{"o":"CHN","l":2},"c_ctu":{"o":"CHN","l":2},"c_wuh":{"o":"CHN","l":2},"c_xiy":{"o":"CHN","l":2},"c_urc":{"o":"CHN","l":2},"c_lxa":{"o":"CHN","l":1},"c_hrb":{"o":"CHN","l":2},"c_she":{"o":"CHN","l":2},"c_hho":{"o":"CHN","l":1},"c_yin":{"o":"CHN","l":1},"c_kun":{"o":"CHN","l":2},"c_nan":{"o":"CHN","l":1},"c_fuz":{"o":"CHN","l":1},"c_gui":{"o":"CHN","l":1},"c_jkt":{"o":"IDN","l":3,"cap":1},"c_sub":{"o":"IDN","l":2},"c_mes":{"o":"IDN","l":2},"c_upg":{"o":"IDN","l":1},"c_bpn":{"o":"IDN","l":1},"c_djj":{"o":"IDN","l":1},"c_nsk":{"o":"RUS","l":2},"c_svx":{"o":"RUS","l":2},"c_oms":{"o":"RUS","l":1},"c_kja":{"o":"RUS","l":1},"c_ikt":{"o":"RUS","l":1},"c_yks":{"o":"RUS","l":1},"c_vvo":{"o":"RUS","l":2},"c_khv":{"o":"RUS","l":1},"c_srg":{"o":"RUS","l":1},"c_nrl":{"o":"RUS","l":1},"c_mjz":{"o":"RUS","l":1},"c_hot":{"o":"CHN","l":1},"c_lhw":{"o":"CHN","l":1},"c_okh":{"o":"RUS","l":1},"c_unr":{"o":"RUS","l":1},"c_ald":{"o":"RUS","l":1},"c_brk":{"o":"RUS","l":1},"c_cta":{"o":"RUS","l":1},"c_rus_grid_01":{"o":"RUS","l":1},"c_rus_grid_02":{"o":"RUS","l":1},"c_rus_grid_03":{"o":"RUS","l":1},"c_rus_grid_04":{"o":"RUS","l":1},"c_rus_grid_05":{"o":"RUS","l":1},"c_rus_grid_06":{"o":"RUS","l":1},"c_rus_grid_07":{"o":"RUS","l":1},"c_rus_grid_08":{"o":"RUS","l":1},"c_shg":{"o":"CHN","l":1},"c_nyi":{"o":"CHN","l":1},"c_nqu":{"o":"CHN","l":1},"c_tfn":{"o":"CHN","l":1},"c_kry":{"o":"CHN","l":1},"c_krl":{"o":"CHN","l":1},"c_khd":{"o":"MNG","l":1},"c_vad":{"o":"LIE","l":2,"cap":1},"c_wdc":{"o":"USA","l":3,"cap":1},"c_nyc":{"o":"USA","l":3},"c_lax":{"o":"USA","l":3},"c_chi":{"o":"USA","l":3},"c_hou":{"o":"USA","l":2},"c_dal":{"o":"USA","l":2},"c_sat":{"o":"USA","l":1},"c_phx":{"o":"USA","l":1},"c_sfo":{"o":"USA","l":2},"c_sea":{"o":"USA","l":2},"c_pdx":{"o":"USA","l":1},"c_san":{"o":"USA","l":1},"c_den":{"o":"USA","l":2},"c_slc":{"o":"USA","l":1},"c_abq":{"o":"USA","l":1},"c_boi":{"o":"USA","l":1},"c_bil":{"o":"USA","l":1},"c_bis":{"o":"USA","l":1},"c_msp":{"o":"USA","l":1},"c_oma":{"o":"USA","l":1},"c_mkc":{"o":"USA","l":1},"c_okc":{"o":"USA","l":1},"c_stl":{"o":"USA","l":1},"c_msy":{"o":"USA","l":1},"c_dtw":{"o":"USA","l":2},"c_atl":{"o":"USA","l":2},"c_clt":{"o":"USA","l":1},"c_mia":{"o":"USA","l":2},"c_orf":{"o":"USA","l":1},"c_phl":{"o":"USA","l":2},"c_bos":{"o":"USA","l":2},"c_anc":{"o":"USA","l":1},"c_fbk":{"o":"USA","l":1},"c_ott":{"o":"CAN","l":3,"cap":1},"c_tor":{"o":"CAN","l":3},"c_mtl":{"o":"CAN","l":2},"c_yqb":{"o":"CAN","l":1},"c_van":{"o":"CAN","l":2},"c_yyc":{"o":"CAN","l":2},"c_yeg":{"o":"CAN","l":2},"c_ywg":{"o":"CAN","l":1},"c_yqr":{"o":"CAN","l":1},"c_yxe":{"o":"CAN","l":1},"c_yxs":{"o":"CAN","l":1},"c_hfx":{"o":"CAN","l":1},"c_yyt":{"o":"CAN","l":1},"c_yqt":{"o":"CAN","l":1},"c_yts":{"o":"CAN","l":1},"c_yyq":{"o":"CAN","l":1},"c_yyr":{"o":"CAN","l":1},"c_ykl":{"o":"CAN","l":1},"c_yfb":{"o":"CAN","l":1},"c_yzf":{"o":"CAN","l":1},"c_yxy":{"o":"CAN","l":1},"c_yev":{"o":"CAN","l":1},"c_yrt":{"o":"CAN","l":1},"c_mex":{"o":"MEX","l":3,"cap":1},"c_gdl":{"o":"MEX","l":2},"c_mty":{"o":"MEX","l":2},"c_nuk":{"o":"GRL","l":2,"cap":1},"c_pue":{"o":"MEX","l":2},"c_tij":{"o":"MEX","l":2},"c_sis":{"o":"GRL","l":1},"c_ilu":{"o":"GRL","l":1},"c_qaq":{"o":"GRL","l":1},"c_aas":{"o":"GRL","l":1},"c_grl_man":{"o":"GRL","l":1},"c_grl_tas":{"o":"GRL","l":1},"c_amer_001":{"o":"BLZ","l":1,"cap":1},"c_amer_002":{"o":"BLZ","l":1},"c_amer_003":{"o":"GTM","l":2,"cap":1},"c_amer_004":{"o":"GTM","l":1},"c_amer_005":{"o":"SLV","l":2,"cap":1},"c_amer_006":{"o":"SLV","l":1},"c_amer_007":{"o":"HND","l":2,"cap":1},"c_amer_008":{"o":"HND","l":1},"c_amer_009":{"o":"NIC","l":2,"cap":1},"c_amer_010":{"o":"NIC","l":1},"c_amer_011":{"o":"CRI","l":2,"cap":1},"c_amer_012":{"o":"CRI","l":1},"c_amer_013":{"o":"PAN","l":2,"cap":1},"c_amer_014":{"o":"PAN","l":1},"c_amer_015":{"o":"BHS","l":1,"cap":1},"c_amer_016":{"o":"CUB","l":2,"cap":1},"c_amer_017":{"o":"CUB","l":1},"c_amer_018":{"o":"JAM","l":2,"cap":1},"c_amer_019":{"o":"HTI","l":2,"cap":1},"c_amer_020":{"o":"DOM","l":2,"cap":1},"c_amer_021":{"o":"ATG","l":1,"cap":1},"c_amer_022":{"o":"DMA","l":1,"cap":1},"c_amer_023":{"o":"GRD","l":1,"cap":1},"c_amer_024":{"o":"KNA","l":1,"cap":1},"c_amer_025":{"o":"LCA","l":1,"cap":1},"c_amer_026":{"o":"VCT","l":1,"cap":1},"c_amer_027":{"o":"BRB","l":1,"cap":1},"c_amer_028":{"o":"TTO","l":1,"cap":1},"c_amer_029":{"o":"COL","l":3,"cap":1},"c_amer_030":{"o":"COL","l":2},"c_amer_031":{"o":"VEN","l":2,"cap":1},"c_amer_032":{"o":"VEN","l":2},"c_amer_033":{"o":"GUY","l":1,"cap":1},"c_amer_034":{"o":"SUR","l":1,"cap":1},"c_amer_035":{"o":"ECU","l":2,"cap":1},"c_amer_036":{"o":"ECU","l":2},"c_amer_037":{"o":"PER","l":3,"cap":1},"c_amer_038":{"o":"PER","l":1},"c_amer_039":{"o":"BRA","l":2,"cap":1},"c_amer_040":{"o":"BRA","l":3},"c_amer_041":{"o":"BRA","l":3},"c_amer_042":{"o":"BOL","l":2,"cap":1},"c_amer_043":{"o":"BOL","l":1},"c_amer_044":{"o":"CHL","l":2,"cap":1},"c_amer_045":{"o":"CHL","l":1},"c_amer_046":{"o":"ARG","l":3,"cap":1},"c_amer_047":{"o":"ARG","l":2},"c_amer_048":{"o":"PRY","l":2,"cap":1},"c_amer_049":{"o":"PRY","l":1},"c_amer_050":{"o":"URY","l":2,"cap":1},"c_amer_051":{"o":"URY","l":1},"c_bal_001":{"o":"BRA","l":2},"c_bal_002":{"o":"BRA","l":2},"c_bal_003":{"o":"BRA","l":2},"c_bal_004":{"o":"BRA","l":2},"c_bal_005":{"o":"BRA","l":2},"c_bal_006":{"o":"BRA","l":2},"c_bal_007":{"o":"ARG","l":2},"c_bal_008":{"o":"ARG","l":2},"c_bal_009":{"o":"ARG","l":2},"c_bal_010":{"o":"PER","l":2},"c_bal_011":{"o":"PER","l":1},"c_bal_012":{"o":"COL","l":2},"c_bal_013":{"o":"COL","l":2},"c_bal_014":{"o":"VEN","l":2},"c_bal_015":{"o":"CHL","l":2},"c_bal_016":{"o":"CHL","l":2},"c_bal_017":{"o":"DZA","l":2},"c_bal_018":{"o":"DZA","l":2},"c_bal_019":{"o":"LBY","l":2},"c_bal_020":{"o":"SDN","l":2},"c_bal_021":{"o":"MNG","l":1},"c_bal_022":{"o":"KAZ","l":2},"c_bal_023":{"o":"MRT","l":1}};

return {COUNTRIES,CITIES};
})();
__m['catalog'] = (() => {
const { COUNTRIES } = __m['gamedata'];

// ===== تنظیمات اقتصاد (همه‌جا از همین فایل خوانده می‌شود) =====
const CFG = {
  START_COINS: 500,
  ALLIANCE_COST: 1000,
  REWARD: { duel: 100, team: 300 },
  PICK_SECONDS: 60, TURN_SECONDS: 180, GAME_SECONDS: 1800,
  RULES_SECONDS: 12, BUILD_MAX_SECONDS: 60,
  ONLINE_WINDOW_MS: 75_000,
  MAX_ALLIANCE_MEMBERS: 30,
};

// قیمت کشور (سکه) بر اساس قدرت
function countryPrice(c) {
  if (isFree(c)) return 0;
  const p = c.power;
  if (p <= 60) return 1500;
  if (p <= 70) return 3000;
  if (p <= 80) return 6000;
  if (p <= 90) return 12000;
  if (p <= 95) return 18000;
  return 25000;
}
// کشور رایگان: فقط یک شهر و قدرت ۳۰ تا ۵۰
const isFree = c => c.cities === 1 && c.power >= 30 && c.power <= 50;

const COUNTRY_LIST = Object.values(COUNTRIES)
  .map(c => ({ ...c, price: countryPrice(c), free: isFree(c) }))
  .sort((a, b) => b.power - a.power);
const COUNTRY_MAP = Object.fromEntries(COUNTRY_LIST.map(c => [c.id, c]));

// یگان‌های ویژهٔ فروشگاه (id همان id یگان در بازی است؛ pgOwns(id) با آن کار می‌کند)
const UNITS = {
  tank_nuke: { id: 'tank_nuke', name: 'تانک هسته‌ای اورانیومی', icon: '☢️', price: 3800, only: null, desc: 'دو حرکت ۱۰ خانه‌ای در هر نوبت؛ زرهٔ مرکب سنگین' },
  aa_nuke:   { id: 'aa_nuke', name: 'پدافند ضدموشک هسته‌ای', icon: '🛡️', price: 3500, only: null, desc: 'رهگیری ۸۵٪ موشک و بمب هسته‌ای در شعاع ۸ خانه' },
  sub_nuke:  { id: 'sub_nuke', name: 'زیردریایی هسته‌ای', icon: '🔱', price: 4200, only: null, desc: 'زیردریایی راهبردی با موشک هسته‌ای' },
  s400:      { id: 's400', name: 'پدافند S-400 تریومف', icon: '🎯', price: 4000, only: 'RUS', desc: 'رهگیری ۹۲٪ حملات هوایی و موشکی تا شعاع ۱۲ خانه' },
  bomber_b2: { id: 'bomber_b2', name: 'بمب‌افکن رادارگریز B-2', icon: '🦇', price: 4500, only: 'USA', desc: 'غیرقابل رهگیری؛ برد ۸۰ خانه (حداکثر ۳ فروند)' },
};

const ability = c => [
  `قدرت کلی ${c.power} از ۱۰۰`,
  `${c.cities} شهر در شروع بازی`,
  c.alliance && c.alliance !== 'NONE' ? `عضو بلوک ${c.alliance}` : 'کشور غیرمتحد',
  c.power >= 90 ? 'اقتصاد و صنعت نظامی بسیار قوی' : c.power >= 70 ? 'ارتش و اقتصاد متوسط‌رو‌به‌بالا' : c.power >= 51 ? 'قدرت منطقه‌ای متوسط' : 'کشور کوچک؛ مناسب شروع و بازی سخت‌تر',
];

// بسته‌های سکه (sku همان شناسهٔ محصول درون‌برنامه‌ای در مایکت است)
const COIN_PACKS = [
  { sku: 'coins_500',   coins: 500,   bonus: 0,    priceToman: 20000,  tag: '' },
  { sku: 'coins_1200',  coins: 1200,  bonus: 100,  priceToman: 45000,  tag: '' },
  { sku: 'coins_3000',  coins: 3000,  bonus: 400,  priceToman: 100000, tag: 'محبوب' },
  { sku: 'coins_7000',  coins: 7000,  bonus: 1200, priceToman: 210000, tag: '' },
  { sku: 'coins_16000', coins: 16000, bonus: 4000, priceToman: 450000, tag: 'بهترین ارزش' },
];

const itemKey = (kind, id) => `${kind}:${id}`;

return {CFG,countryPrice,isFree,COUNTRY_LIST,COUNTRY_MAP,UNITS,ability,COIN_PACKS,itemKey};
})();
__m['auth'] = (() => {
const { ApiError, now, rand, b64, unb64, hashPassword, sha256hex, safeEq, nameKey, uidOf } = __m['util'];
const { CFG } = __m['catalog'];

const SESSION_MS = 30 * 86400_000;
function validateNames({ display_name, username, password }, { needPass = true } = {}) {
  const d = String(display_name ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const u = String(username ?? '').trim();
  if (display_name !== undefined && !/^[\p{L}\p{N}\p{M}_ \u200c]{3,16}$/u.test(d)) throw new ApiError(400, 'bad_display', 'نام نمایشی باید ۳ تا ۱۶ حرف/عدد باشد');
  if (username !== undefined && !/^[A-Za-z0-9_]{4,20}$/.test(u)) throw new ApiError(400, 'bad_username', 'نام کاربری ۴ تا ۲۰ کاراکتر انگلیسی/عدد/_ باشد');
  if (needPass && (typeof password !== 'string' || password.length < 6 || password.length > 64)) throw new ApiError(400, 'bad_password', 'رمز عبور حداقل ۶ کاراکتر باشد');
  return { d, u };
}
async function rateLimit(db, key, max, windowMs) {
  const t = now();
  const r = await db.prepare('SELECT n,since FROM rate_limits WHERE k=?').bind(key).first();
  if (!r || t - r.since > windowMs) { await db.prepare('INSERT INTO rate_limits(k,n,since) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=1,since=excluded.since').bind(key, 1, t).run(); return; }
  if (r.n >= max) throw new ApiError(429, 'rate_limited', 'تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره امتحان کنید');
  await db.prepare('UPDATE rate_limits SET n=n+1 WHERE k=?').bind(key).run();
}
async function checkAvailable(db, kind, value) {
  if (kind === 'display') {
    const { d } = validateNames({ display_name: value }, { needPass: false });
    const r = await db.prepare('SELECT 1 x FROM accounts WHERE display_key=?').bind(nameKey(d)).first();
    return { available: !r, message: r ? 'این نام نمایشی قبلاً انتخاب شده است' : 'نام نمایشی آزاد است' };
  }
  if (kind === 'username') {
    const { u } = validateNames({ username: value }, { needPass: false });
    const r = await db.prepare('SELECT 1 x FROM accounts WHERE username_key=?').bind(nameKey(u)).first();
    return { available: !r, message: r ? 'این نام کاربری قبلاً انتخاب شده است' : 'نام کاربری آزاد است' };
  }
  throw new ApiError(400, 'bad_kind');
}
async function newSession(db, accId) {
  const token = b64(rand(32)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  const t = now();
  await db.prepare('INSERT INTO sessions(token_hash,account_id,created_at,expires_at) VALUES(?,?,?,?)').bind(await sha256hex(token), accId, t, t + SESSION_MS).run();
  return token;
}
async function register(db, ip, b) {
  const { d, u } = validateNames(b);
  await rateLimit(db, 'reg:' + ip, 10, 3600_000);
  const dk = nameKey(d), uk = nameKey(u);
  if (await db.prepare('SELECT 1 x FROM accounts WHERE display_key=?').bind(dk).first()) throw new ApiError(409, 'display_taken', 'این نام نمایشی قبلاً انتخاب شده است');
  if (await db.prepare('SELECT 1 x FROM accounts WHERE username_key=?').bind(uk).first()) throw new ApiError(409, 'username_taken', 'این نام کاربری قبلاً انتخاب شده است');
  const salt = rand(16), hash = await hashPassword(b.password, salt), t = now();
  let id;
  try {
    // حساب + سکهٔ اولیه + تراکنش، همه با هم
    const res = await db.batch([
      db.prepare('INSERT INTO accounts(username,username_key,display_name,display_key,pass_hash,pass_salt,coins,created_at,last_seen) VALUES(?,?,?,?,?,?,?,?,?)').bind(u, uk, d, dk, hash, b64(salt), CFG.START_COINS, t, t),
      db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,idem_key,created_at) VALUES(last_insert_rowid(),'bonus',?,?,?,?,?)`).bind(CFG.START_COINS, CFG.START_COINS, 'هدیهٔ ساخت حساب', null, t),
    ]);
    id = res[0].meta.last_row_id;
  } catch (e) { if (/UNIQUE/i.test(String(e.message))) throw new ApiError(409, 'taken', 'نام نمایشی یا نام کاربری قبلاً استفاده شده است'); throw e; }
  return { token: await newSession(db, id), uid: uidOf(id) };
}
async function login(db, ip, b) {
  const u = String(b.username ?? '').trim(), uk = nameKey(u);
  if (!u || typeof b.password !== 'string') throw new ApiError(400, 'bad_input', 'نام کاربری و رمز را وارد کنید');
  await rateLimit(db, `login:${ip}:${uk}`, 8, 600_000);
  const a = await db.prepare('SELECT id,pass_hash,pass_salt,banned FROM accounts WHERE username_key=?').bind(uk).first();
  const h = await hashPassword(b.password, a ? unb64(a.pass_salt) : new Uint8Array(16)); // زمان یکسان حتی برای کاربر ناموجود
  if (!a || !safeEq(h, a.pass_hash)) throw new ApiError(401, 'bad_credentials', 'نام کاربری یا رمز اشتباه است');
  if (a.banned) throw new ApiError(403, 'banned', 'این حساب مسدود شده است');
  return { token: await newSession(db, a.id), uid: uidOf(a.id) };
}
async function authenticate(db, token) {
  if (!token) return null;
  const r = await db.prepare(`SELECT a.id,a.display_name,a.banned FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?`).bind(await sha256hex(token), now()).first();
  if (!r || r.banned) return null;
  return { id: r.id, name: r.display_name };
}
const logout = async (db, token) => db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256hex(token)).run();

return {validateNames,rateLimit,checkAvailable,register,login,authenticate,logout};
})();
__m['wallet'] = (() => {
// همهٔ تغییرات سکه فقط از همین‌جا می‌گذرد (سمت سرور، اتمیک، با دفتر کل)
const { ApiError, now } = __m['util'];
const isUnique = e => /UNIQUE|constraint/i.test(String(e && (e.message || e)));

function creditStmts(db, accId, amount, kind, title, idem, meta = {}) {
  const t = now();
  return [
    db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,idem_key,created_at)
      SELECT id,?,?,coins+?,?,?,?,? FROM accounts WHERE id=?`).bind(kind, amount, amount, title, JSON.stringify(meta), idem || null, t, accId),
    db.prepare('UPDATE accounts SET coins=coins+? WHERE id=?').bind(amount, accId),
  ];
}
// واریز تکی؛ اگر idem تکراری باشد { dup:true } برمی‌گرداند و چیزی تغییر نمی‌کند
async function credit(db, accId, amount, kind, title, idem, meta) {
  if (!(amount > 0) || !Number.isInteger(amount)) throw new ApiError(400, 'bad_amount');
  try { await db.batch(creditStmts(db, accId, amount, kind, title, idem, meta)); return { dup: false }; }
  catch (e) { if (idem && isUnique(e)) return { dup: true }; throw e; }
}
// ‌خرید اتمیک: کسر سکه + ثبت تراکنش + ثبت آیتم‌ها در یک batch. بدون موجودی کافی هیچ چیز تغییر نمی‌کند.
async function purchase(db, accId, total, title, idem, items, meta = {}) {
  const t = now();
  const stmts = [
    db.prepare('UPDATE accounts SET coins=coins-?1 WHERE id=?2 AND coins>=?1 AND banned=0').bind(total, accId),
    db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,idem_key,created_at)
      SELECT id,'purchase',?,coins,?,?,?,? FROM accounts WHERE id=? AND changes()=1`).bind(-total, title, JSON.stringify(meta), idem, t, accId),
  ];
  for (const it of items) stmts.push(db.prepare('INSERT INTO owned_items(account_id,item_id,acquired_at) SELECT ?,?,? WHERE changes()=1').bind(accId, it, t));
  let res;
  try { res = await db.batch(stmts); }
  catch (e) { if (isUnique(e)) throw new ApiError(409, 'duplicate', 'این خرید قبلاً ثبت شده یا آیتم از قبل در اختیار شماست'); throw e; }
  if (!res[0].meta.changes) throw new ApiError(402, 'insufficient_coins', 'موجودی سکه کافی نیست');
}


return {creditStmts,credit,purchase,isUnique};
})();
__m['iap'] = (() => {
// اتصال به مایکت. تا زمانی که IAP_ENABLED=1 نباشد هیچ سکه‌ای از این مسیر واریز نمی‌شود.
// ⚠️ آدرس و هدر زیر را با مستندات رسمی مایکت (بخش «بررسی اعتبار خرید» / Developer API) تطبیق دهید؛
//    در این پروژه با سرور واقعی مایکت آزمایش نشده است.
async function verifyMyket(env, sku, purchaseToken) {
  if (env.IAP_MODE === 'sandbox') return { valid: purchaseToken.startsWith('TEST-'), raw: { sandbox: true } };
  if (!env.MYKET_PACKAGE || !env.MYKET_ACCESS_TOKEN) throw new Error('MYKET credentials missing');
  const url = `https://developer.myket.ir/api/applications/${encodeURIComponent(env.MYKET_PACKAGE)}/purchases/products/${encodeURIComponent(sku)}/tokens/${encodeURIComponent(purchaseToken)}`;
  const r = await fetch(url, { headers: { 'X-Access-Token': env.MYKET_ACCESS_TOKEN } });
  if (!r.ok) return { valid: false, raw: { status: r.status } };
  const j = await r.json().catch(() => ({}));
  // purchaseState: 0 = خرید موفق
  return { valid: j.purchaseState === 0, raw: j };
}

return {verifyMyket};
})();
__m['gift'] = (() => {
// کد هدیه — هیچ کدی در سورس/فایل بازی نیست؛ کدها و استفاده‌ها فقط در دیتابیس سرور (D1) نگهداری می‌شوند.
// افزودن کد: INSERT INTO gift_codes(code,coins,created_at) VALUES('CODE',1000,strftime('%s','now')*1000) روی D1
const { ApiError, now } = __m['util'];
const { COUNTRY_MAP, UNITS } = __m['catalog'];

const GIFT_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS gift_codes (
    code TEXT PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0,
    max_uses INTEGER NOT NULL DEFAULT 0,      -- 0 = نامحدود (هر حساب فقط یک‌بار)
    used INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
    expires_at INTEGER NOT NULL DEFAULT 0,    -- 0 = بدون انقضا
    created_at INTEGER NOT NULL,
    rewards TEXT NOT NULL DEFAULT '[]',       -- جایزه‌های آیتمی: [{kind:'country'|'unit'|'model', id}]
    note TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS gift_redemptions (
    code TEXT NOT NULL, account_id INTEGER NOT NULL, coins INTEGER NOT NULL, created_at INTEGER NOT NULL,
    PRIMARY KEY (code, account_id))`,
];
let ready = false;
async function ensureGift(db) {
  if (ready) return;
  await db.batch(GIFT_SCHEMA.map(q => db.prepare(q)));
  // مهاجرت جدول قدیمی (بدون rewards / با CHECK روی coins): بازسازی با حفظ داده‌ها
  const r = await db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='gift_codes'").first();
  if (r && (!/rewards/.test(r.sql) || /coins\s*>\s*0/.test(r.sql))) {
    await db.batch([
      db.prepare(`CREATE TABLE gift_codes_new (code TEXT PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0, max_uses INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, expires_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, rewards TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '')`),
      db.prepare('INSERT INTO gift_codes_new(code,coins,max_uses,used,active,expires_at,created_at) SELECT code,coins,max_uses,used,active,expires_at,created_at FROM gift_codes'),
      db.prepare('DROP TABLE gift_codes'), db.prepare('ALTER TABLE gift_codes_new RENAME TO gift_codes'),
    ]);
  }
  ready = true;
}
const normCode = s => String(s || '').normalize('NFKC').replace(/[\s\-_]/g, '').toUpperCase().slice(0, 32);

// جایزه‌های آیتمی: کشور و یگان باید در کاتالوگ باشند؛ مدل ویژه شناسهٔ آزاد (حروف انگلیسی/عدد/_/-) دارد
function cleanRewards(list) {
  if (!Array.isArray(list) || list.length > 12) throw new ApiError(400, 'bad_rewards', 'فهرست جایزه‌ها نامعتبر است');
  const seen = new Set(), out = [];
  for (const r of list) {
    const kind = String(r && r.kind), id = String((r && r.id) ?? '').trim();
    if (kind === 'country' && !COUNTRY_MAP[id]) throw new ApiError(400, 'bad_reward', 'کشور نامعتبر: ' + id);
    if (kind === 'unit' && !UNITS[id]) throw new ApiError(400, 'bad_reward', 'یگان نامعتبر: ' + id);
    if (kind === 'model' && !/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new ApiError(400, 'bad_reward', 'شناسهٔ مدل فقط حروف انگلیسی/عدد/_/- (حداکثر ۴۰)');
    if (!['country', 'unit', 'model'].includes(kind)) throw new ApiError(400, 'bad_reward', 'نوع جایزه نامعتبر است');
    if (!seen.has(kind + ':' + id)) { seen.add(kind + ':' + id); out.push({ kind, id }); }
  }
  return out;
}
const fa = n => Number(n).toLocaleString('fa-IR');
const rewardName = r => r.kind === 'country' ? (COUNTRY_MAP[r.id] ? 'کشور ' + COUNTRY_MAP[r.id].name : r.id) : r.kind === 'unit' ? (UNITS[r.id] ? UNITS[r.id].name : r.id) : 'مدل ویژه ' + r.id;
const rewardsText = (coins, rw) => [coins ? fa(coins) + ' سکه' : '', ...rw.map(rewardName)].filter(Boolean).join(' + ');

async function redeemGift(db, accId, raw) {
  const code = normCode(raw);
  if (!/^[A-Z0-9؀-ۿ]{3,32}$/.test(code)) throw new ApiError(400, 'bad_code', 'کد هدیه نامعتبر است');
  await ensureGift(db);
  const g = await db.prepare('SELECT * FROM gift_codes WHERE code=?').bind(code).first();
  if (!g || !g.active) throw new ApiError(404, 'invalid_code', 'این کد هدیه وجود ندارد یا غیرفعال است');
  const t = now();
  if (g.expires_at && g.expires_at < t) throw new ApiError(410, 'expired_code', 'مهلت استفاده از این کد تمام شده است');
  if (await db.prepare('SELECT 1 x FROM gift_redemptions WHERE code=? AND account_id=?').bind(code, accId).first()) throw new ApiError(409, 'already_used', 'شما قبلاً از این کد استفاده کرده‌اید');
  if (g.max_uses && g.used >= g.max_uses) throw new ApiError(410, 'exhausted_code', 'ظرفیت استفاده از این کد تمام شده است');
  // اتمیک: اگر هر مرحله رد شود هیچ‌چیز تغییر نمی‌کند (تکراری → UNIQUE کل batch را برمی‌گرداند)
  let rw = []; try { rw = cleanRewards(JSON.parse(g.rewards || '[]')); } catch {}
  let res;
  try {
    res = await db.batch([
      db.prepare('UPDATE gift_codes SET used=used+1 WHERE code=? AND active=1 AND (max_uses=0 OR used<max_uses) AND (expires_at=0 OR expires_at>=?)').bind(code, t),
      db.prepare('INSERT INTO gift_redemptions(code,account_id,coins,created_at) SELECT ?,?,?,? WHERE changes()=1').bind(code, accId, g.coins, t),
      db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,idem_key,created_at)
        SELECT id,'gift',?,coins+?,?,?,?,? FROM accounts WHERE id=? AND banned=0 AND changes()=1`).bind(g.coins, g.coins, 'کد هدیه ' + code, JSON.stringify({ code }), `gift:${code}:${accId}`, t, accId),
      db.prepare('UPDATE accounts SET coins=coins+? WHERE id=? AND banned=0 AND changes()=1').bind(g.coins, accId),
      ...rw.map(r => db.prepare('INSERT OR IGNORE INTO owned_items(account_id,item_id,acquired_at) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM gift_redemptions WHERE code=? AND account_id=?)').bind(accId, r.kind + ':' + r.id, t, code, accId)),
    ]);
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e && (e.message || e)))) throw new ApiError(409, 'already_used', 'شما قبلاً از این کد استفاده کرده‌اید');
    throw e;
  }
  if (!res[3].meta.changes) throw new ApiError(409, 'not_redeemed', 'کد قابل استفاده نیست؛ دوباره تلاش کنید');
  return { code, coins: g.coins, rewards: rw, summary: rewardsText(g.coins, rw) };
}

return {GIFT_SCHEMA,ensureGift,normCode,cleanRewards,rewardName,rewardsText,redeemGift};
})();
__m['admin'] = (() => {
// API پنل ادمین — جدا از بازی؛ فقط با کلید ADMIN_KEY (Secret کلودفلر) باز می‌شود
const { ApiError, J, body, now, uidOf, idOfUid, sha256hex, safeEq, hashPassword, rand, b64, nameKey } = __m['util'];
const { CFG, COUNTRY_LIST, COUNTRY_MAP, UNITS, COIN_PACKS } = __m['catalog'];
const { rateLimit, validateNames } = __m['auth'];
const { ensureGift, normCode, rewardsText, cleanRewards } = __m['gift'];

const TOKEN_MS = 12 * 3600_000, enc = new TextEncoder();
const ADMIN_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS server_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
];
let ready = false;
async function ensure(db) { if (ready) return; await db.batch(ADMIN_SCHEMA.map(q => db.prepare(q))); await ensureGift(db); ready = true; }

// ---- تنظیمات سرور (تعمیر/اعلان) ----
async function getSettings(db) {
  await ensure(db);
  const rows = (await db.prepare('SELECT k,v FROM server_settings').all()).results, o = {}; for (const r of rows) o[r.k] = r.v;
  return { maintenance: o.maintenance === '1', maintenance_message: o.maintenance_message || 'سرور در حال بروزرسانی است؛ کمی بعد دوباره امتحان کنید', announcement: o.announcement || '' };
}
async function assertNotMaintenance(db) { const s = await getSettings(db); if (s.maintenance) throw new ApiError(503, 'maintenance', s.maintenance_message); }

// ---- توکن بدون وضعیت (HMAC) ----
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode('admin-token:' + key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
const keyOk = env => typeof env.ADMIN_KEY === 'string' && env.ADMIN_KEY.length >= 12;
async function verifyToken(env, tok) {
  const [exp, sig] = String(tok || '').split('.'); if (!exp || !sig || !(+exp > now())) return false;
  return safeEq(await hmac(env.ADMIN_KEY, exp), sig);
}
const log = (db, ip, action, target, detail) => db.prepare('INSERT INTO admin_log(at,action,target,detail,ip) VALUES(?,?,?,?,?)').bind(now(), action, String(target ?? ''), typeof detail === 'string' ? detail : JSON.stringify(detail ?? {}), ip).run();
const int = (v, d = 0) => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? d : Math.trunc(+v);
const itemName = id => { const [k, x] = id.split(':'); return k === 'country' ? (COUNTRY_MAP[x] ? COUNTRY_MAP[x].name : x) : k === 'unit' ? (UNITS[x] ? UNITS[x].name : x) : x; };
const userRow = (a, cut) => ({ uid: uidOf(a.id), username: a.username, display_name: a.display_name, coins: a.coins, games: a.games, wins: a.wins, losses: a.losses, banned: !!a.banned, created_at: a.created_at, last_seen: a.last_seen, online: a.last_seen > cut });

async function adminRoute(req, env, url) {
  const db = env.DB, m = req.method, p = url.pathname.replace(/^\/api\/admin/, '') || '/', q = url.searchParams, ip = req.headers.get('cf-connecting-ip') || 'local';
  if (!keyOk(env)) throw new ApiError(503, 'admin_disabled', 'ADMIN_KEY روی سرور تنظیم نشده است (حداقل ۱۲ کاراکتر)');
  await ensure(db);
  if (m === 'POST' && p === '/login') {
    await rateLimit(db, 'admlogin:' + ip, 6, 10 * 60_000);
    const b = await body(req), ok = safeEq(await sha256hex('k:' + String(b.key ?? '')), await sha256hex('k:' + env.ADMIN_KEY));
    if (!ok) { await log(db, ip, 'login_failed', '', ''); throw new ApiError(401, 'bad_key', 'کلید ادمین اشتباه است'); }
    const exp = String(now() + TOKEN_MS); await log(db, ip, 'login', '', '');
    return J({ token: exp + '.' + await hmac(env.ADMIN_KEY, exp), expires_at: +exp });
  }
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!(await verifyToken(env, tok))) throw new ApiError(401, 'unauthorized', 'نشست ادمین منقضی شده؛ دوباره وارد شوید');
  const cut = now() - CFG.ONLINE_WINDOW_MS; let mt;

  // ---------- داشبورد ----------
  if (m === 'GET' && p === '/stats') {
    const one = async (sql, ...a) => (await db.prepare(sql).bind(...a).first()) || {};
    const t = now(), day = t - 86400_000;
    const [acc, news, onl, coins, mt1, mday, banned, codes, red, tx, top, daily] = await Promise.all([
      one('SELECT COUNT(*) n FROM accounts'), one('SELECT COUNT(*) n FROM accounts WHERE created_at>?', day), one('SELECT COUNT(*) n FROM accounts WHERE last_seen>?', cut),
      one('SELECT COALESCE(SUM(coins),0) n FROM accounts'), one("SELECT COUNT(*) n FROM matches WHERE status='finished'"), one("SELECT COUNT(*) n FROM matches WHERE status='finished' AND finished_at>?", day),
      one('SELECT COUNT(*) n FROM accounts WHERE banned=1'), one('SELECT COUNT(*) n FROM gift_codes WHERE active=1'), one('SELECT COUNT(*) n FROM gift_redemptions'),
      one("SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount END),0) inn, COALESCE(SUM(CASE WHEN amount<0 THEN -amount END),0) out FROM transactions WHERE created_at>?", day),
      db.prepare('SELECT id,display_name,wins,games,coins FROM accounts ORDER BY wins DESC, games DESC LIMIT 5').all(),
      db.prepare("SELECT strftime('%Y-%m-%d', created_at/1000, 'unixepoch') d, COUNT(*) n FROM accounts WHERE created_at>? GROUP BY d ORDER BY d").bind(t - 14 * 86400_000).all(),
    ]);
    return J({ accounts: acc.n, new_24h: news.n, online: onl.n, coins_total: coins.n, matches: mt1.n, matches_24h: mday.n, banned: banned.n, gift_active: codes.n, gift_redeemed: red.n, coins_in_24h: tx.inn, coins_out_24h: tx.out,
      top: top.results.map(r => ({ uid: uidOf(r.id), display_name: r.display_name, wins: r.wins, games: r.games, coins: r.coins })), signups: daily.results, settings: await getSettings(db) });
  }
  if (m === 'GET' && p === '/catalog') return J({
    countries: COUNTRY_LIST.map(c => ({ id: c.id, name: c.name, flag: c.flag, power: c.power, price: c.price, free: c.free })),
    units: Object.values(UNITS).map(u => ({ id: u.id, name: u.name, icon: u.icon, price: u.price, only: u.only })), packs: COIN_PACKS, cfg: { start_coins: CFG.START_COINS, reward: CFG.REWARD },
  });

  // ---------- کاربران ----------
  if (m === 'GET' && p === '/users') {
    const s = String(q.get('q') ?? '').trim(), page = Math.max(0, int(q.get('page'))), per = 30, sort = { new: 'id DESC', wins: 'wins DESC', coins: 'coins DESC', seen: 'last_seen DESC' }[q.get('sort')] || 'id DESC';
    const flt = q.get('filter'), where = [], bind = [];
    if (s) { if (/^\d+$/.test(s) && +s > 10_000_000) { where.push('id=?'); bind.push(idOfUid(s)); } else { where.push('(username_key LIKE ? OR display_key LIKE ?)'); const k = '%' + nameKey(s).replace(/[%_]/g, '') + '%'; bind.push(k, k); } }
    if (flt === 'banned') where.push('banned=1'); if (flt === 'online') { where.push('last_seen>?'); bind.push(cut); }
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const tot = (await db.prepare(`SELECT COUNT(*) n FROM accounts ${W}`).bind(...bind).first()).n;
    const rows = (await db.prepare(`SELECT * FROM accounts ${W} ORDER BY ${sort} LIMIT ${per} OFFSET ${page * per}`).bind(...bind).all()).results;
    return J({ total: tot, page, per, users: rows.map(a => userRow(a, cut)) });
  }
  if ((mt = p.match(/^\/users\/(\d+)$/)) && m === 'GET') {
    const id = idOfUid(mt[1]), a = await db.prepare('SELECT * FROM accounts WHERE id=?').bind(id).first(); if (!a) throw new ApiError(404, 'not_found', 'کاربر پیدا نشد');
    const owned = (await db.prepare('SELECT item_id,acquired_at FROM owned_items WHERE account_id=? ORDER BY acquired_at DESC').bind(id).all()).results.map(r => ({ id: r.item_id, name: itemName(r.item_id), at: r.acquired_at }));
    const tx = (await db.prepare('SELECT kind,amount,balance_after,title,created_at FROM transactions WHERE account_id=? ORDER BY id DESC LIMIT 25').bind(id).all()).results;
    const ms = (await db.prepare("SELECT m.id,m.mode,m.finished_at,p.result,p.reward,p.country FROM match_players p JOIN matches m ON m.id=p.match_id WHERE p.account_id=? ORDER BY m.created_at DESC LIMIT 10").bind(id).all()).results;
    const al = await db.prepare('SELECT al.name,al.tag,m.role FROM alliance_members m JOIN alliances al ON al.id=m.alliance_id WHERE m.account_id=?').bind(id).first();
    const gifts = (await db.prepare('SELECT code,created_at FROM gift_redemptions WHERE account_id=? ORDER BY created_at DESC').bind(id).all()).results;
    return J({ user: { ...userRow(a, cut), duel_wins: a.duel_wins, duel_losses: a.duel_losses, team_wins: a.team_wins, team_losses: a.team_losses }, owned, transactions: tx, matches: ms, alliance: al || null, gifts });
  }
  if ((mt = p.match(/^\/users\/(\d+)\/(\w+)$/)) && m === 'POST') {
    const id = idOfUid(mt[1]), act = mt[2], b = await body(req), a = await db.prepare('SELECT * FROM accounts WHERE id=?').bind(id).first(); if (!a) throw new ApiError(404, 'not_found', 'کاربر پیدا نشد');
    const T = `${a.display_name} (${mt[1]})`, t = now();
    if (act === 'coins') {
      const d = int(b.delta); if (!d || Math.abs(d) > 1_000_000_000) throw new ApiError(400, 'bad_amount', 'مقدار نامعتبر است');
      if (a.coins + d < 0) throw new ApiError(400, 'negative', 'موجودی نمی‌تواند منفی شود');
      await db.batch([
        db.prepare("INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,created_at) VALUES(?,?,?,?,?,?,?)").bind(id, 'admin', d, a.coins + d, String(b.note || 'تغییر توسط ادمین').slice(0, 80), '{}', t),
        db.prepare('UPDATE accounts SET coins=coins+? WHERE id=? AND coins+?>=0').bind(d, id, d)]);
      await log(db, ip, 'coins', T, { delta: d, note: b.note }); return J({ ok: true, coins: a.coins + d });
    }
    if (act === 'items') {
      const add = cleanRewards(b.add || []), rem = cleanRewards(b.remove || []);
      const st = [...add.map(r => db.prepare('INSERT OR IGNORE INTO owned_items(account_id,item_id,acquired_at) VALUES(?,?,?)').bind(id, r.kind + ':' + r.id, t)), ...rem.map(r => db.prepare('DELETE FROM owned_items WHERE account_id=? AND item_id=?').bind(id, r.kind + ':' + r.id))];
      if (st.length) await db.batch(st); await log(db, ip, 'items', T, { add, remove: rem }); return J({ ok: true });
    }
    if (act === 'ban') {
      const on = b.banned ? 1 : 0; await db.batch([db.prepare('UPDATE accounts SET banned=? WHERE id=?').bind(on, id), ...(on ? [db.prepare('DELETE FROM sessions WHERE account_id=?').bind(id)] : [])]);
      await log(db, ip, on ? 'ban' : 'unban', T, { reason: String(b.reason || '').slice(0, 120) }); return J({ ok: true, banned: !!on });
    }
    if (act === 'rename') {
      const { d } = validateNames({ display_name: b.display_name }, { needPass: false }), k = nameKey(d);
      if (await db.prepare('SELECT 1 x FROM accounts WHERE display_key=? AND id<>?').bind(k, id).first()) throw new ApiError(409, 'taken', 'این نام قبلاً استفاده شده است');
      await db.prepare('UPDATE accounts SET display_name=?,display_key=? WHERE id=?').bind(d, k, id).run(); await log(db, ip, 'rename', T, { to: d }); return J({ ok: true });
    }
    if (act === 'password') {
      const pw = String(b.password ?? ''); if (pw.length < 6 || pw.length > 64) throw new ApiError(400, 'bad_password', 'رمز باید ۶ تا ۶۴ کاراکتر باشد');
      const salt = rand(16); await db.batch([db.prepare('UPDATE accounts SET pass_hash=?,pass_salt=? WHERE id=?').bind(await hashPassword(pw, salt), b64(salt), id), db.prepare('DELETE FROM sessions WHERE account_id=?').bind(id)]);
      await log(db, ip, 'password', T, ''); return J({ ok: true });
    }
    if (act === 'logout') { await db.prepare('DELETE FROM sessions WHERE account_id=?').bind(id).run(); await log(db, ip, 'logout', T, ''); return J({ ok: true }); }
    if (act === 'reset_stats') { await db.prepare('UPDATE accounts SET games=0,wins=0,losses=0,duel_wins=0,duel_losses=0,team_wins=0,team_losses=0 WHERE id=?').bind(id).run(); await log(db, ip, 'reset_stats', T, ''); return J({ ok: true }); }
    throw new ApiError(404, 'bad_action');
  }
  if (m === 'POST' && p === '/bulk/coins') {   // هدیهٔ سکه به همهٔ حساب‌های فعال
    const b = await body(req), d = int(b.amount); if (d < 1 || d > 10_000_000) throw new ApiError(400, 'bad_amount', 'مقدار باید بین ۱ تا ۱۰٬۰۰۰٬۰۰۰ باشد');
    const note = String(b.note || 'هدیهٔ مدیریت').slice(0, 80), t = now(), r = await db.batch([
      db.prepare("INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,created_at) SELECT id,'admin',?,coins+?,?,'{}',? FROM accounts WHERE banned=0").bind(d, d, note, t),
      db.prepare('UPDATE accounts SET coins=coins+? WHERE banned=0').bind(d)]);
    await log(db, ip, 'bulk_coins', 'all', { amount: d, note, accounts: r[1].meta.changes }); return J({ ok: true, accounts: r[1].meta.changes });
  }

  // ---------- کدهای هدیه ----------
  if (m === 'GET' && p === '/gifts') {
    const rows = (await db.prepare('SELECT * FROM gift_codes ORDER BY created_at DESC').all()).results;
    return J({ codes: rows.map(g => { let rw = []; try { rw = JSON.parse(g.rewards || '[]'); } catch {} return { code: g.code, coins: g.coins, rewards: rw, rewards_text: rewardsText(g.coins, rw), max_uses: g.max_uses, used: g.used, active: !!g.active, expires_at: g.expires_at, created_at: g.created_at, note: g.note || '' }; }) });
  }
  if (m === 'POST' && p === '/gifts') {
    const b = await body(req); let code = normCode(b.code);
    if (!code) { const al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; code = [...rand(10)].map(x => al[x % al.length]).join(''); }
    if (!/^[A-Z0-9؀-ۿ]{3,32}$/.test(code)) throw new ApiError(400, 'bad_code', 'کد باید ۳ تا ۳۲ حرف/عدد باشد');
    const coins = int(b.coins), rewards = cleanRewards(b.rewards || []), maxU = int(b.max_uses), exp = int(b.expires_at);
    if (coins < 0 || coins > 1_000_000_000) throw new ApiError(400, 'bad_coins', 'مقدار سکه نامعتبر است'); if (!coins && !rewards.length) throw new ApiError(400, 'empty', 'حداقل یک جایزه (سکه یا آیتم) لازم است');
    if (maxU < 0) throw new ApiError(400, 'bad_max', 'تعداد استفاده نامعتبر است'); if (exp && exp < now()) throw new ApiError(400, 'bad_exp', 'تاریخ انقضا گذشته است');
    try { await db.prepare('INSERT INTO gift_codes(code,coins,max_uses,used,active,expires_at,created_at,rewards,note) VALUES(?,?,?,0,1,?,?,?,?)').bind(code, coins, maxU, exp, now(), JSON.stringify(rewards), String(b.note || '').slice(0, 100)).run(); }
    catch (e) { if (/UNIQUE|constraint/i.test(String(e.message))) throw new ApiError(409, 'exists', 'این کد قبلاً ساخته شده است'); throw e; }
    await log(db, ip, 'gift_create', code, { coins, rewards, max_uses: maxU, expires_at: exp }); return J({ ok: true, code }, 201);
  }
  if ((mt = p.match(/^\/gifts\/([^/]+)$/)) && (m === 'PUT' || m === 'DELETE')) {
    const code = normCode(decodeURIComponent(mt[1])), g = await db.prepare('SELECT * FROM gift_codes WHERE code=?').bind(code).first(); if (!g) throw new ApiError(404, 'not_found', 'کد پیدا نشد');
    if (m === 'DELETE') { await db.batch([db.prepare('DELETE FROM gift_codes WHERE code=?').bind(code), db.prepare('DELETE FROM gift_redemptions WHERE code=?').bind(code)]); await log(db, ip, 'gift_delete', code, ''); return J({ ok: true }); }
    const b = await body(req), set = [], bind = [];
    if ('active' in b) { set.push('active=?'); bind.push(b.active ? 1 : 0); }
    if ('max_uses' in b) { const v = int(b.max_uses); if (v < 0) throw new ApiError(400, 'bad_max'); set.push('max_uses=?'); bind.push(v); }
    if ('expires_at' in b) { set.push('expires_at=?'); bind.push(Math.max(0, int(b.expires_at))); }
    if ('note' in b) { set.push('note=?'); bind.push(String(b.note || '').slice(0, 100)); }
    if ('coins' in b || 'rewards' in b) { const c = 'coins' in b ? int(b.coins) : g.coins, r = 'rewards' in b ? cleanRewards(b.rewards) : JSON.parse(g.rewards || '[]'); if (c < 0 || (!c && !r.length)) throw new ApiError(400, 'empty', 'حداقل یک جایزه لازم است'); set.push('coins=?', 'rewards=?'); bind.push(c, JSON.stringify(r)); }
    if (!set.length) throw new ApiError(400, 'nothing', 'تغییری ارسال نشد');
    await db.prepare(`UPDATE gift_codes SET ${set.join(',')} WHERE code=?`).bind(...bind, code).run(); await log(db, ip, 'gift_update', code, b); return J({ ok: true });
  }
  if ((mt = p.match(/^\/gifts\/([^/]+)\/redemptions$/)) && m === 'GET') {
    const code = normCode(decodeURIComponent(mt[1]));
    const rows = (await db.prepare('SELECT r.account_id id,r.created_at,a.display_name FROM gift_redemptions r LEFT JOIN accounts a ON a.id=r.account_id WHERE r.code=? ORDER BY r.created_at DESC LIMIT 200').bind(code).all()).results;
    return J({ redemptions: rows.map(r => ({ uid: uidOf(r.id), display_name: r.display_name || '—', at: r.created_at })) });
  }

  // ---------- بازی‌ها / تنظیمات / لاگ ----------
  if (m === 'GET' && p === '/matches') {
    const rows = (await db.prepare("SELECT id,mode,status,created_at,finished_at,winner_side FROM matches ORDER BY created_at DESC LIMIT 40").all()).results, out = [];
    for (const r of rows) { const ps = (await db.prepare('SELECT p.account_id id,a.display_name,p.side,p.country,p.result,p.reward FROM match_players p LEFT JOIN accounts a ON a.id=p.account_id WHERE p.match_id=?').bind(r.id).all()).results; out.push({ ...r, players: ps.map(x => ({ uid: uidOf(x.id), name: x.display_name, side: x.side, country: x.country, result: x.result, reward: x.reward })) }); }
    return J({ matches: out });
  }
  if (m === 'GET' && p === '/settings') return J(await getSettings(db));
  if (m === 'PUT' && p === '/settings') {
    const b = await body(req), st = [];
    if ('maintenance' in b) st.push(['maintenance', b.maintenance ? '1' : '0']);
    if ('maintenance_message' in b) st.push(['maintenance_message', String(b.maintenance_message || '').slice(0, 200)]);
    if ('announcement' in b) st.push(['announcement', String(b.announcement || '').slice(0, 300)]);
    if (st.length) await db.batch(st.map(([k, v]) => db.prepare('INSERT INTO server_settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v)));
    await log(db, ip, 'settings', '', b); return J(await getSettings(db));
  }
  if (m === 'GET' && p === '/log') {
    const rows = (await db.prepare('SELECT * FROM admin_log ORDER BY id DESC LIMIT 100').all()).results; return J({ log: rows });
  }
  throw new ApiError(404, 'not_found');
}

return {ADMIN_SCHEMA,getSettings,assertNotMaintenance,adminRoute};
})();
__m['api'] = (() => {
const { ApiError, J, body, now, nameKey, uidOf, idOfUid, UID_BASE } = __m['util'];
const { CFG, COUNTRY_LIST, COUNTRY_MAP, UNITS, COIN_PACKS, ability, itemKey } = __m['catalog'];
const auth = __m['auth'];
const { credit, purchase } = __m['wallet'];
const { verifyMyket } = __m['iap'];
const { redeemGift } = __m['gift'];
const { adminRoute, assertNotMaintenance, getSettings } = __m['admin'];

const onlineCut = () => now() - CFG.ONLINE_WINDOW_MS;
const int = (v, d = 0) => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? d : Math.trunc(+v);

async function getProfile(db, id) {
  const a = await db.prepare('SELECT * FROM accounts WHERE id=?').bind(id).first();
  const owned = (await db.prepare('SELECT item_id FROM owned_items WHERE account_id=?').bind(id).all()).results.map(r => r.item_id);
  const al = await db.prepare('SELECT al.id,al.name,al.tag,m.role FROM alliance_members m JOIN alliances al ON al.id=m.alliance_id WHERE m.account_id=?').bind(id).first();
  let settings = {}; try { settings = JSON.parse(a.settings); } catch {}
  return {
    uid: uidOf(a.id), display_name: a.display_name, username: a.username, coins: a.coins,
    stats: { games: a.games, wins: a.wins, losses: a.losses, duel_wins: a.duel_wins, duel_losses: a.duel_losses, team_wins: a.team_wins, team_losses: a.team_losses },
    settings, owned, alliance: al || null, created_at: a.created_at,
  };
}
// کشورهایی که این بازیکن در آنلاین می‌تواند انتخاب کند (رایگان + خریداری‌شده) — توسط اتاق بازی هم استفاده می‌شود
async function unlockedCountries(db, accId) {
  const own = (await db.prepare("SELECT item_id FROM owned_items WHERE account_id=? AND item_id LIKE 'country:%'").bind(accId).all()).results.map(r => r.item_id.slice(8));
  return new Set([...COUNTRY_LIST.filter(c => c.free).map(c => c.id), ...own]);
}

const SETTING_KEYS = { quality: ['auto', 'low', 'medium', 'high', 'ultra'], shadows: ['auto', 'off', 'low', 'high'], renderScale: [0.5, 0.75, 1, 1.25, 1.5], advancedRender: [true, false], device: null, fpsCap: [0, 30, 45, 60, 90, 120], effects: [true, false], sound: [true, false], music: [true, false] };
function cleanSettings(s) {
  const out = {};
  for (const [k, allowed] of Object.entries(SETTING_KEYS)) {
    if (!(k in (s || {}))) continue; const v = s[k];
    if (allowed === null) { if (typeof v === 'string' && v.length <= 40) out[k] = v; }
    else if (allowed.includes(v)) out[k] = v;
  }
  return out;
}

async function listFriends(db, me) {
  const rows = (await db.prepare(`SELECT f.a_id,f.b_id,f.requester,f.status,
      a.id fid,a.display_name,a.last_seen FROM friends f JOIN accounts a ON a.id=CASE WHEN f.a_id=?1 THEN f.b_id ELSE f.a_id END
      WHERE f.a_id=?1 OR f.b_id=?1 ORDER BY a.display_name`).bind(me).all()).results;
  const cut = onlineCut(), mk = r => ({ uid: uidOf(r.fid), display_name: r.display_name, online: r.last_seen > cut });
  return {
    friends: rows.filter(r => r.status === 'accepted').map(mk).sort((x, y) => y.online - x.online),
    incoming: rows.filter(r => r.status === 'pending' && r.requester !== me).map(mk),
    outgoing: rows.filter(r => r.status === 'pending' && r.requester === me).map(mk),
  };
}
const pair = (x, y) => x < y ? [x, y] : [y, x];

async function allianceView(db, aid, me) {
  const al = await db.prepare('SELECT * FROM alliances WHERE id=?').bind(aid).first();
  if (!al) throw new ApiError(404, 'not_found');
  const cut = onlineCut();
  const mem = (await db.prepare(`SELECT m.account_id id,m.role,a.display_name,a.last_seen,a.wins FROM alliance_members m JOIN accounts a ON a.id=m.account_id WHERE m.alliance_id=? ORDER BY CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END,a.display_name`).bind(aid).all()).results;
  const mine = mem.find(m => m.id === me);
  return {
    id: al.id, name: al.name, tag: al.tag, description: al.description, join_mode: al.join_mode, created_at: al.created_at, capacity: CFG.MAX_ALLIANCE_MEMBERS,
    my_role: mine ? mine.role : null,
    members: mem.map(m => ({ uid: uidOf(m.id), display_name: m.display_name, role: m.role, online: m.last_seen > cut, wins: m.wins })),
  };
}
async function myAllianceRole(db, me) { return db.prepare('SELECT alliance_id,role FROM alliance_members WHERE account_id=?').bind(me).first(); }
const canManage = r => r && (r.role === 'leader' || r.role === 'officer');

async function route(req, env, url, ctx) {
  const db = env.DB, m = req.method, p = url.pathname, ip = req.headers.get('cf-connecting-ip') || 'local';
  const q = url.searchParams;

  // ---------- عمومی ----------
  if (m === 'GET' && p === '/api/health') return J({ ok: true, t: now() });
  if (m === 'GET' && p === '/api/check') return J(await auth.checkAvailable(db, q.get('kind'), q.get('value') ?? ''));
  if (p.startsWith('/api/admin/')) return adminRoute(req, env, url);
  if (m === 'GET' && p === '/api/config') { const s = await getSettings(db); return J({ maintenance: s.maintenance, message: s.maintenance ? s.maintenance_message : '', announcement: s.announcement }); }
  if ((m === 'POST' && (p === '/api/register' || p === '/api/login')) || p === '/api/mm/ws' || p === '/api/lobby/create' || /^\/api\/lobby\/[\w-]+\/ws$/.test(p)) await assertNotMaintenance(db);
  if (m === 'POST' && p === '/api/register') return J(await auth.register(db, ip, await body(req)), 201);
  if (m === 'POST' && p === '/api/login') return J(await auth.login(db, ip, await body(req)));

  // ---------- نیازمند ورود ----------
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '') || q.get('t') || '';
  const me = await auth.authenticate(db, token);
  if (!me) throw new ApiError(401, 'unauthorized', 'ابتدا وارد حساب شوید');
  req.me = me;

  if (m === 'POST' && p === '/api/logout') { await auth.logout(db, token); return J({ ok: true }); }
  if (m === 'GET' && p === '/api/me') { await db.prepare('UPDATE accounts SET last_seen=? WHERE id=?').bind(now(), me.id).run(); return J(await getProfile(db, me.id)); }
  if (m === 'POST' && p === '/api/heartbeat') {
    await db.prepare('UPDATE accounts SET last_seen=?1 WHERE id=?2 AND last_seen<?3').bind(now(), me.id, now() - 30_000).run();
    const c = await db.prepare('SELECT coins FROM accounts WHERE id=?').bind(me.id).first();
    return J({ coins: c.coins });
  }
  if (m === 'PUT' && p === '/api/me/settings') {
    const s = cleanSettings((await body(req)).settings);
    const cur = JSON.parse((await db.prepare('SELECT settings FROM accounts WHERE id=?').bind(me.id).first()).settings || '{}');
    const merged = { ...cur, ...s };
    await db.prepare('UPDATE accounts SET settings=? WHERE id=?').bind(JSON.stringify(merged), me.id).run();
    return J({ settings: merged });
  }
  if (m === 'GET' && p === '/api/notifications') {
    const fr = (await db.prepare("SELECT COUNT(*) n FROM friends WHERE (a_id=?1 OR b_id=?1) AND status='pending' AND requester<>?1").bind(me.id).first()).n;
    const li = (await db.prepare(`SELECT i.lobby_id,a.display_name from_name FROM lobby_invites i JOIN accounts a ON a.id=i.from_id WHERE i.to_id=? AND i.created_at>? ORDER BY i.created_at DESC LIMIT 10`).bind(me.id, now() - 300_000).all()).results;
    const ai = (await db.prepare(`SELECT r.alliance_id,al.name FROM alliance_requests r JOIN alliances al ON al.id=r.alliance_id WHERE r.account_id=? AND r.kind='invite'`).bind(me.id).all()).results;
    return J({ friend_requests: fr, lobby_invites: li, alliance_invites: ai });
  }

  // ---------- کاتالوگ و فروشگاه ----------
  if (m === 'GET' && p === '/api/catalog') {
    return J({
      countries: COUNTRY_LIST.map(c => ({ id: c.id, name: c.name, flag: c.flag, power: c.power, cities: c.cities, price: c.price, free: c.free })),
      units: Object.values(UNITS), packs: COIN_PACKS, iap_provider: env.IAP_PROVIDER || 'myket', iap_enabled: env.IAP_ENABLED === '1',
      cfg: { alliance_cost: CFG.ALLIANCE_COST, reward: CFG.REWARD, pick_seconds: CFG.PICK_SECONDS, turn_seconds: CFG.TURN_SECONDS, game_seconds: CFG.GAME_SECONDS },
    });
  }
  let mt;
  if (m === 'GET' && (mt = p.match(/^\/api\/shop\/country\/([A-Z]{3})$/))) {
    const c = COUNTRY_MAP[mt[1]]; if (!c) throw new ApiError(404, 'not_found');
    return J({ country: c, abilities: ability(c), units: Object.values(UNITS).filter(u => u.only === c.id), general_units: Object.values(UNITS).filter(u => !u.only) });
  }
  if (m === 'POST' && p === '/api/shop/purchase') {
    const b = await body(req);
    const country = b.country ? String(b.country) : null;
    const unitIds = [...new Set(Array.isArray(b.units) ? b.units.map(String) : [])];
    const idem = String(b.idem || '').slice(0, 64); if (!idem) throw new ApiError(400, 'idem_required');
    if (!country && !unitIds.length) throw new ApiError(400, 'empty_cart', 'سبد خرید خالی است');
    const owned = new Set((await db.prepare('SELECT item_id FROM owned_items WHERE account_id=?').bind(me.id).all()).results.map(r => r.item_id));
    const items = []; let total = 0; const lines = [];
    let ctry = null;
    if (country) {
      ctry = COUNTRY_MAP[country]; if (!ctry) throw new ApiError(400, 'bad_country');
      if (ctry.free) throw new ApiError(400, 'free_country', 'این کشور رایگان است');
      if (owned.has(itemKey('country', country))) throw new ApiError(409, 'already_owned', 'این کشور را قبلاً خریده‌اید');
      items.push(itemKey('country', country)); total += ctry.price; lines.push(`کشور ${ctry.name}`);
    }
    for (const uid of unitIds) {
      const u = UNITS[uid]; if (!u) throw new ApiError(400, 'bad_unit');
      if (owned.has(itemKey('unit', uid))) throw new ApiError(409, 'already_owned', `${u.name} را قبلاً خریده‌اید`);
      if (u.only) { const hasC = owned.has(itemKey('country', u.only)) || (ctry && ctry.id === u.only) || COUNTRY_MAP[u.only]?.free; if (!hasC) throw new ApiError(400, 'need_country', `برای ${u.name} ابتدا باید کشور ${COUNTRY_MAP[u.only].name} را داشته باشید`); }
      items.push(itemKey('unit', uid)); total += u.price; lines.push(u.name);
    }
    await purchase(db, me.id, total, 'خرید: ' + lines.join('، '), `buy:${me.id}:${idem}`, items, { items, total });
    return J({ ok: true, total, items, profile: await getProfile(db, me.id) });
  }
  // ---------- کد هدیه (بررسی و فعال‌سازی فقط در سرور) ----------
  if (m === 'POST' && p === '/api/gift/redeem') {
    await rateLimit2(db, 'gift:' + me.id, 8, 60_000);
    const b = await body(req);
    const r = await redeemGift(db, me.id, b.code);
    return J({ ok: true, code: r.code, coins: r.coins, rewards: r.rewards, summary: r.summary, profile: await getProfile(db, me.id) });
  }
  // ---------- خرید سکه (درون‌برنامه‌ای مایکت) ----------
  if (m === 'POST' && p === '/api/iap/verify') {
    const b = await body(req);
    const pack = COIN_PACKS.find(x => x.sku === b.sku); if (!pack) throw new ApiError(400, 'bad_sku');
    const tokenStr = String(b.purchaseToken || '').slice(0, 300); if (!tokenStr) throw new ApiError(400, 'no_token');
    const provider = env.IAP_PROVIDER || 'myket';
    if (env.IAP_ENABLED !== '1') throw new ApiError(503, 'iap_disabled', 'خرید سکه هنوز فعال نشده است');
    const ex = await db.prepare('SELECT account_id,status FROM iap_orders WHERE provider=? AND token=?').bind(provider, tokenStr).first();
    if (ex) { if (ex.account_id !== me.id) throw new ApiError(409, 'token_used'); return J({ ok: true, duplicate: true, profile: await getProfile(db, me.id) }); }
    const v = await verifyMyket(env, pack.sku, tokenStr);   // با سرور مایکت راستی‌آزمایی می‌شود
    if (!v.valid) throw new ApiError(402, 'invalid_purchase', 'خرید معتبر نیست');
    const coins = pack.coins + pack.bonus;
    try { await db.prepare('INSERT INTO iap_orders(account_id,provider,sku,token,coins,status,created_at,raw) VALUES(?,?,?,?,?,?,?,?)').bind(me.id, provider, pack.sku, tokenStr, coins, 'credited', now(), JSON.stringify(v.raw || {}).slice(0, 2000)).run(); }
    catch (e) { return J({ ok: true, duplicate: true, profile: await getProfile(db, me.id) }); }
    await credit(db, me.id, coins, 'iap', `خرید ${coins.toLocaleString('fa-IR')} سکه`, `iap:${provider}:${tokenStr}`, { sku: pack.sku });
    return J({ ok: true, coins, profile: await getProfile(db, me.id) });
  }
  // فقط برای تست؛ در محیط واقعی DEV_GRANTS تنظیم نمی‌شود
  if (m === 'POST' && p === '/api/dev/grant' && env.DEV_GRANTS === '1') {
    const amt = Math.min(100000, Math.max(1, int((await body(req)).amount, 1000)));
    await credit(db, me.id, amt, 'dev', 'سکهٔ آزمایشی', null, {}); return J({ profile: await getProfile(db, me.id) });
  }
  if (m === 'GET' && p === '/api/transactions') {
    const before = int(q.get('before'), 9e15), lim = Math.min(50, Math.max(1, int(q.get('limit'), 30)));
    const rows = (await db.prepare('SELECT id,kind,amount,balance_after,title,created_at FROM transactions WHERE account_id=? AND id<? ORDER BY id DESC LIMIT ?').bind(me.id, before, lim).all()).results;
    return J({ items: rows, next: rows.length === lim ? rows[rows.length - 1].id : null });
  }

  // ---------- بازیکنان و دوستان ----------
  if (m === 'GET' && p === '/api/players/search') {
    const s = (q.get('q') || '').trim(); if (s.length < 2) return J({ players: [] });
    let rows;
    if (/^\d{5,}$/.test(s)) rows = (await db.prepare('SELECT id,display_name,last_seen FROM accounts WHERE id=? LIMIT 1').bind(idOfUid(s)).all()).results;
    else rows = (await db.prepare("SELECT id,display_name,last_seen FROM accounts WHERE display_key LIKE ? ESCAPE '\\' ORDER BY display_name LIMIT 15").bind(nameKey(s).replace(/[%_\\]/g, '\\$&') + '%').all()).results;
    const rel = new Map((await db.prepare('SELECT a_id,b_id,status FROM friends WHERE a_id=?1 OR b_id=?1').bind(me.id).all()).results.map(r => [r.a_id === me.id ? r.b_id : r.a_id, r.status]));
    return J({ players: rows.filter(r => r.id !== me.id).map(r => ({ uid: uidOf(r.id), display_name: r.display_name, online: r.last_seen > onlineCut(), relation: rel.get(r.id) || null })) });
  }
  if (m === 'GET' && p === '/api/friends') return J(await listFriends(db, me.id));
  if (m === 'POST' && p === '/api/friends/request') {
    const b = await body(req), other = idOfUid(b.uid);
    if (!Number.isInteger(other) || other === me.id || !(await db.prepare('SELECT 1 x FROM accounts WHERE id=?').bind(other).first())) throw new ApiError(404, 'no_player', 'بازیکن پیدا نشد');
    const [x, y] = pair(me.id, other), ex = await db.prepare('SELECT requester,status FROM friends WHERE a_id=? AND b_id=?').bind(x, y).first();
    if (ex?.status === 'accepted') throw new ApiError(409, 'already_friends', 'از قبل دوست هستید');
    if (ex && ex.requester === me.id) throw new ApiError(409, 'already_sent', 'درخواست قبلاً ارسال شده');
    if (ex) await db.prepare("UPDATE friends SET status='accepted' WHERE a_id=? AND b_id=?").bind(x, y).run();
    else await db.prepare("INSERT INTO friends(a_id,b_id,requester,status,created_at) VALUES(?,?,?,'pending',?)").bind(x, y, me.id, now()).run();
    return J({ ok: true, accepted: !!ex });
  }
  if (m === 'POST' && p === '/api/friends/respond') {
    const b = await body(req), other = idOfUid(b.uid), [x, y] = pair(me.id, other);
    const ex = await db.prepare("SELECT requester FROM friends WHERE a_id=? AND b_id=? AND status='pending'").bind(x, y).first();
    if (!ex || ex.requester === me.id) throw new ApiError(404, 'no_request');
    if (b.accept) await db.prepare("UPDATE friends SET status='accepted' WHERE a_id=? AND b_id=?").bind(x, y).run();
    else await db.prepare('DELETE FROM friends WHERE a_id=? AND b_id=?').bind(x, y).run();
    return J({ ok: true });
  }
  if (m === 'DELETE' && (mt = p.match(/^\/api\/friends\/(\d+)$/))) {
    const [x, y] = pair(me.id, idOfUid(mt[1])); await db.prepare('DELETE FROM friends WHERE a_id=? AND b_id=?').bind(x, y).run(); return J({ ok: true });
  }

  // ---------- اتحاد ----------
  if (m === 'GET' && p === '/api/alliances') {
    const s = nameKey(q.get('q') || '');
    const rows = (await db.prepare(`SELECT al.id,al.name,al.tag,al.join_mode,(SELECT COUNT(*) FROM alliance_members WHERE alliance_id=al.id) n FROM alliances al WHERE al.name_key LIKE ? ESCAPE '\\' OR al.tag_key LIKE ? ESCAPE '\\' ORDER BY n DESC LIMIT 30`).bind('%' + s.replace(/[%_\\]/g, '\\$&') + '%', s.replace(/[%_\\]/g, '\\$&') + '%').all()).results;
    return J({ alliances: rows, capacity: CFG.MAX_ALLIANCE_MEMBERS });
  }
  if (m === 'GET' && p === '/api/alliances/mine') {
    const r = await myAllianceRole(db, me.id);
    const invites = (await db.prepare(`SELECT r.alliance_id id,al.name,al.tag FROM alliance_requests r JOIN alliances al ON al.id=r.alliance_id WHERE r.account_id=? AND r.kind='invite'`).bind(me.id).all()).results;
    return J({ alliance: r ? await allianceView(db, r.alliance_id, me.id) : null, invites, cost: CFG.ALLIANCE_COST });
  }
  if (m === 'POST' && p === '/api/alliances') {
    const b = await body(req);
    const name = String(b.name ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim(), tag = String(b.tag ?? '').trim().toUpperCase(), desc = String(b.description ?? '').trim().slice(0, 200);
    if (!/^[\p{L}\p{N}\p{M}_ \u200c]{3,20}$/u.test(name)) throw new ApiError(400, 'bad_name', 'نام اتحاد ۳ تا ۲۰ حرف/عدد باشد');
    if (!/^[A-Z0-9]{2,5}$/.test(tag)) throw new ApiError(400, 'bad_tag', 'برچسب ۲ تا ۵ حرف انگلیسی/عدد باشد');
    const mode = b.join_mode === 'request' ? 'request' : 'open';
    if (await myAllianceRole(db, me.id)) throw new ApiError(409, 'in_alliance', 'شما عضو یک اتحاد هستید');
    if (await db.prepare('SELECT 1 x FROM alliances WHERE name_key=?').bind(nameKey(name)).first()) throw new ApiError(409, 'name_taken', 'این نام اتحاد قبلاً انتخاب شده');
    if (await db.prepare('SELECT 1 x FROM alliances WHERE tag_key=?').bind(nameKey(tag)).first()) throw new ApiError(409, 'tag_taken', 'این برچسب قبلاً انتخاب شده');
    const t = now(), cost = CFG.ALLIANCE_COST;
    let res;
    try {
      res = await db.batch([
        db.prepare('UPDATE accounts SET coins=coins-?1 WHERE id=?2 AND coins>=?1 AND NOT EXISTS(SELECT 1 FROM alliance_members WHERE account_id=?2)').bind(cost, me.id),
        db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,created_at) SELECT id,'alliance',?,coins,?,? FROM accounts WHERE id=? AND changes()=1`).bind(-cost, `تشکیل اتحاد «${name}»`, t, me.id),
        db.prepare('INSERT INTO alliances(name,name_key,tag,tag_key,description,join_mode,leader_id,created_at) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1').bind(name, nameKey(name), tag, nameKey(tag), desc, mode, me.id, t),
        db.prepare("INSERT INTO alliance_members(account_id,alliance_id,role,joined_at) SELECT ?,last_insert_rowid(),'leader',? WHERE changes()=1").bind(me.id, t),
      ]);
    } catch (e) { if (/UNIQUE/i.test(String(e.message))) throw new ApiError(409, 'taken', 'نام یا برچسب تکراری است'); throw e; }
    if (!res[0].meta.changes) throw new ApiError(402, 'insufficient_coins', 'موجودی سکه کافی نیست');
    const r = await myAllianceRole(db, me.id);
    return J({ alliance: await allianceView(db, r.alliance_id, me.id), profile: await getProfile(db, me.id) }, 201);
  }
  if (m === 'GET' && (mt = p.match(/^\/api\/alliances\/(\d+)$/))) return J({ alliance: await allianceView(db, +mt[1], me.id) });
  if (m === 'POST' && (mt = p.match(/^\/api\/alliances\/(\d+)\/join$/))) {
    const aid = +mt[1]; if (await myAllianceRole(db, me.id)) throw new ApiError(409, 'in_alliance', 'ابتدا از اتحاد فعلی خارج شوید');
    const al = await db.prepare('SELECT join_mode FROM alliances WHERE id=?').bind(aid).first(); if (!al) throw new ApiError(404, 'not_found');
    const n = (await db.prepare('SELECT COUNT(*) n FROM alliance_members WHERE alliance_id=?').bind(aid).first()).n;
    if (n >= CFG.MAX_ALLIANCE_MEMBERS) throw new ApiError(409, 'full', 'ظرفیت اتحاد پر است');
    const inv = await db.prepare("SELECT 1 x FROM alliance_requests WHERE alliance_id=? AND account_id=? AND kind='invite'").bind(aid, me.id).first();
    if (al.join_mode === 'open' || inv) {
      await db.batch([db.prepare("INSERT INTO alliance_members(account_id,alliance_id,role,joined_at) VALUES(?,?,'member',?)").bind(me.id, aid, now()), db.prepare('DELETE FROM alliance_requests WHERE account_id=?').bind(me.id)]);
      return J({ joined: true });
    }
    await db.prepare("INSERT OR REPLACE INTO alliance_requests(alliance_id,account_id,kind,created_at) VALUES(?,?,'request',?)").bind(aid, me.id, now()).run();
    return J({ joined: false, requested: true });
  }
  if (m === 'POST' && p === '/api/alliances/invites/decline') { await db.prepare("DELETE FROM alliance_requests WHERE account_id=? AND kind='invite' AND alliance_id=?").bind(me.id, int((await body(req)).id)).run(); return J({ ok: true }); }
  if (m === 'POST' && p === '/api/alliances/leave') {
    const r = await myAllianceRole(db, me.id); if (!r) throw new ApiError(404, 'not_member');
    const n = (await db.prepare('SELECT COUNT(*) n FROM alliance_members WHERE alliance_id=?').bind(r.alliance_id).first()).n;
    if (r.role === 'leader' && n > 1) throw new ApiError(409, 'leader_cannot_leave', 'ابتدا رهبری را به عضو دیگری بدهید');
    const st = [db.prepare('DELETE FROM alliance_members WHERE account_id=?').bind(me.id)];
    if (n === 1) st.push(db.prepare('DELETE FROM alliance_requests WHERE alliance_id=?').bind(r.alliance_id), db.prepare('DELETE FROM alliance_messages WHERE alliance_id=?').bind(r.alliance_id), db.prepare('DELETE FROM alliances WHERE id=?').bind(r.alliance_id));
    await db.batch(st); return J({ ok: true });
  }
  // مدیریت: بقیهٔ مسیرها نیازمند عضویت در همان اتحاد است
  if ((mt = p.match(/^\/api\/alliances\/(\d+)\/(requests|respond|invite|kick|role|messages|edit)$/))) {
    const aid = +mt[1], act = mt[2], r = await myAllianceRole(db, me.id);
    if (!r || r.alliance_id !== aid) throw new ApiError(403, 'forbidden', 'عضو این اتحاد نیستید');
    if (act === 'messages') {
      if (m === 'GET') {
        const after = int(q.get('after'), 0);
        const rows = (await db.prepare('SELECT g.id,g.text,g.created_at,a.display_name FROM alliance_messages g JOIN accounts a ON a.id=g.account_id WHERE g.alliance_id=? AND g.id>? ORDER BY g.id DESC LIMIT 50').bind(aid, after).all()).results;
        return J({ messages: rows.reverse() });
      }
      const text = String((await body(req)).text ?? '').trim().slice(0, 300); if (!text) throw new ApiError(400, 'empty');
      await rateLimit2(db, 'msg:' + me.id, 20, 30_000);
      await db.prepare('INSERT INTO alliance_messages(alliance_id,account_id,text,created_at) VALUES(?,?,?,?)').bind(aid, me.id, text, now()).run(); return J({ ok: true });
    }
    if (!canManage(r)) throw new ApiError(403, 'forbidden', 'دسترسی ندارید');
    const b = m === 'GET' ? {} : await body(req);
    if (act === 'requests') {
      const rows = (await db.prepare("SELECT r.account_id id,a.display_name FROM alliance_requests r JOIN accounts a ON a.id=r.account_id WHERE r.alliance_id=? AND r.kind='request'").bind(aid).all()).results;
      return J({ requests: rows.map(x => ({ uid: uidOf(x.id), display_name: x.display_name })) });
    }
    if (act === 'respond') {
      const target = idOfUid(b.uid);
      const rq = await db.prepare("SELECT 1 x FROM alliance_requests WHERE alliance_id=? AND account_id=? AND kind='request'").bind(aid, target).first(); if (!rq) throw new ApiError(404, 'no_request');
      if (b.accept) {
        if (await myAllianceRole(db, target)) { await db.prepare('DELETE FROM alliance_requests WHERE account_id=?').bind(target).run(); throw new ApiError(409, 'in_alliance', 'این بازیکن عضو اتحاد دیگری شده'); }
        const n = (await db.prepare('SELECT COUNT(*) n FROM alliance_members WHERE alliance_id=?').bind(aid).first()).n; if (n >= CFG.MAX_ALLIANCE_MEMBERS) throw new ApiError(409, 'full', 'ظرفیت پر است');
        await db.batch([db.prepare("INSERT INTO alliance_members(account_id,alliance_id,role,joined_at) VALUES(?,?,'member',?)").bind(target, aid, now()), db.prepare('DELETE FROM alliance_requests WHERE account_id=?').bind(target)]);
      } else await db.prepare('DELETE FROM alliance_requests WHERE alliance_id=? AND account_id=?').bind(aid, target).run();
      return J({ ok: true });
    }
    if (act === 'invite') {
      const target = idOfUid(b.uid); if (!(await db.prepare('SELECT 1 x FROM accounts WHERE id=?').bind(target).first())) throw new ApiError(404, 'no_player');
      if (await myAllianceRole(db, target)) throw new ApiError(409, 'in_alliance', 'این بازیکن عضو یک اتحاد است');
      await db.prepare("INSERT OR REPLACE INTO alliance_requests(alliance_id,account_id,kind,created_at) VALUES(?,?,'invite',?)").bind(aid, target, now()).run(); return J({ ok: true });
    }
    if (act === 'edit') {
      if (r.role !== 'leader') throw new ApiError(403, 'forbidden');
      await db.prepare('UPDATE alliances SET description=?,join_mode=? WHERE id=?').bind(String(b.description ?? '').slice(0, 200), b.join_mode === 'request' ? 'request' : 'open', aid).run(); return J({ ok: true });
    }
    const target = idOfUid(b.uid), tr = await db.prepare('SELECT role FROM alliance_members WHERE account_id=? AND alliance_id=?').bind(target, aid).first();
    if (!tr || target === me.id) throw new ApiError(404, 'no_member');
    if (act === 'kick') {
      if (tr.role === 'leader' || (tr.role === 'officer' && r.role !== 'leader')) throw new ApiError(403, 'forbidden');
      await db.prepare('DELETE FROM alliance_members WHERE account_id=?').bind(target).run(); return J({ ok: true });
    }
    if (act === 'role') {
      if (r.role !== 'leader') throw new ApiError(403, 'forbidden', 'فقط رهبر');
      if (b.role === 'leader') await db.batch([db.prepare("UPDATE alliance_members SET role='officer' WHERE account_id=?").bind(me.id), db.prepare("UPDATE alliance_members SET role='leader' WHERE account_id=?").bind(target), db.prepare('UPDATE alliances SET leader_id=? WHERE id=?').bind(target, aid)]);
      else if (b.role === 'officer' || b.role === 'member') await db.prepare('UPDATE alliance_members SET role=? WHERE account_id=?').bind(b.role, target).run();
      else throw new ApiError(400, 'bad_role');
      return J({ ok: true });
    }
  }

  // ---------- لابی چهار به چهار و سرورهای بازی (Durable Objects) ----------
  if (m === 'POST' && p === '/api/lobby/create') {
    const id = crypto.randomUUID().slice(0, 12);
    const stub = env.LOBBY.get(env.LOBBY.idFromName(id));
    await stub.fetch('https://do/init', { method: 'POST', body: JSON.stringify({ id, leader: { id: me.id, name: me.name } }) });
    return J({ lobby_id: id });
  }
  if (m === 'POST' && (mt = p.match(/^\/api\/lobby\/([\w-]{6,20})\/invite$/))) {
    const lid = mt[1], b = await body(req), targets = [];
    if (b.alliance) { const r = await myAllianceRole(db, me.id); if (r) targets.push(...(await db.prepare('SELECT account_id id FROM alliance_members m JOIN accounts a ON a.id=m.account_id WHERE m.alliance_id=? AND m.account_id<>? AND a.last_seen>?').bind(r.alliance_id, me.id, onlineCut()).all()).results.map(x => x.id)); }
    else targets.push(idOfUid(b.uid));
    const t = now();
    if (targets.length) await db.batch(targets.map(x => db.prepare('INSERT OR REPLACE INTO lobby_invites(lobby_id,to_id,from_id,created_at) VALUES(?,?,?,?)').bind(lid, x, me.id, t)));
    return J({ invited: targets.length });
  }
  if (p.startsWith('/api/lobby/') && (mt = p.match(/^\/api\/lobby\/([\w-]{6,20})\/ws$/))) {
    if (req.headers.get('upgrade') !== 'websocket') throw new ApiError(426, 'upgrade_required');
    const lid = mt[1];
    const invited = await db.prepare('SELECT 1 x FROM lobby_invites WHERE lobby_id=? AND to_id=? AND created_at>?').bind(lid, me.id, now() - 900_000).first();
    const h = new Headers(req.headers); h.set('x-acc', String(me.id)); h.set('x-name', encodeURIComponent(me.name)); h.set('x-invited', invited ? '1' : '0');
    return env.LOBBY.get(env.LOBBY.idFromName(lid)).fetch(new Request('https://do/ws', { headers: h }));
  }
  if (p === '/api/mm/ws') {
    const h = new Headers(req.headers); h.set('x-acc', String(me.id)); h.set('x-name', encodeURIComponent(me.name));
    return env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).fetch(new Request('https://do/ws?mode=duel', { headers: h }));
  }
  if ((mt = p.match(/^\/api\/match\/([\w-]{6,40})\/ws$/))) {
    const row = await db.prepare('SELECT 1 x FROM match_players WHERE match_id=? AND account_id=?').bind(mt[1], me.id).first();
    if (!row) throw new ApiError(403, 'not_in_match');
    const h = new Headers(req.headers); h.set('x-acc', String(me.id)); h.set('x-name', encodeURIComponent(me.name));
    return env.MATCHROOM.get(env.MATCHROOM.idFromName(mt[1])).fetch(new Request('https://do/ws', { headers: h }));
  }
  if (m === 'GET' && p === '/api/matches/recent') {
    const rows = (await db.prepare('SELECT m.id,m.mode,m.finished_at,p.result,p.reward,p.country FROM match_players p JOIN matches m ON m.id=p.match_id WHERE p.account_id=? AND m.status=\'finished\' ORDER BY m.finished_at DESC LIMIT 20').bind(me.id).all()).results;
    return J({ matches: rows });
  }
  throw new ApiError(404, 'not_found');
}
async function rateLimit2(db, k, max, win) { return auth.rateLimit(db, k, max, win); }

return {getProfile,unlockedCountries,route};
})();
__m['matchmaker'] = (() => {
// Matchmaker (یک نمونهٔ سراسری): صف دوئل و صف تیمی. Lobby: اتاق انتظار چهار نفره.
const { now, uidOf } = __m['util'];
const { CFG } = __m['catalog'];

const wsPair = () => { const p = new WebSocketPair(); return Object.values(p); };
const teamSize = env => Math.max(1, Math.min(4, Number(env.TEAM_SIZE) || 4));
const BOT_NAMES = ['گدرت', 'گویم', 'F.B.I', 'C.I.A', 'gameover', 'آذرخش', 'سایه', 'آرتمیس', 'نوا', 'شبح'];
const botId = () => 2_000_000_000 + Math.floor(Math.random() * 1_000_000_000);
async function makeBot(env, humanIds = [], mode = 'duel') {
  let wins = 0, losses = 0;
  if (humanIds.length) {
    const rows = await env.DB.prepare(`SELECT wins,losses FROM accounts WHERE id IN (${humanIds.map(() => '?').join(',')})`).bind(...humanIds).all();
    for (const r of rows.results || []) { wins += r.wins || 0; losses += r.losses || 0; }
  }
  const experience = wins / Math.max(1, wins + losses);
  const skill = Math.max(0.25, Math.min(0.82, 0.42 + (wins - losses) * 0.012 + (experience - 0.5) * 0.18 + (Math.random() - 0.5) * 0.16));
  return { id: botId(), name: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)], bot: true, skill, botMode: mode };
}
const addBots = async (env, side, count, humanIds, mode) => {
  const out = [...side]; for (let i = 0; i < count; i++) out.push(await makeBot(env, humanIds, mode)); return out;
}

async function createMatch(env, mode, sides) {
  const usedNames = new Set(sides.flat().filter(m => !m.bot).map(m => m.name));
  for (const m of sides.flat().filter(x => x.bot)) { if (usedNames.has(m.name)) m.name = BOT_NAMES.find(n => !usedNames.has(n)) || `${m.name}${Math.floor(Math.random() * 90 + 10)}`; usedNames.add(m.name); }
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20), t = now();
  const stmts = [env.DB.prepare("INSERT INTO matches(id,mode,status,created_at) VALUES(?,?,'active',?)").bind(id, mode, t)];
  sides.forEach((side, s) => side.filter(m => !m.bot).forEach(m => stmts.push(env.DB.prepare('INSERT INTO match_players(match_id,account_id,side) VALUES(?,?,?)').bind(id, m.id, s))));
  await env.DB.batch(stmts);
  await env.MATCHROOM.get(env.MATCHROOM.idFromName(id)).fetch('https://do/init', { method: 'POST', body: JSON.stringify({ id, mode, sides }) });
  return id;
}

class Matchmaker {
  constructor(state, env) { this.env = env; this.st = state; this.duel = []; this.parties = []; this.alarmAt = 0; }
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/ws') {
      const acc = Number(req.headers.get('x-acc')), name = decodeURIComponent(req.headers.get('x-name') || '');
      const [client, server] = wsPair(); server.accept();
      this.duel = this.duel.filter(e => e.acc !== acc);                 // هر بازیکن یک جایگاه
      const e = { acc, name, ws: server, t: now() }; this.duel.push(e);
      if (!this.alarmAt) { this.alarmAt = now() + 12000; this.st?.storage?.setAlarm?.(this.alarmAt).catch?.(() => {}); }
      server.send(JSON.stringify({ type: 'queued', mode: 'duel' }));
      const leave = () => { this.duel = this.duel.filter(x => x !== e); };
      server.addEventListener('close', leave); server.addEventListener('error', leave);
      server.addEventListener('message', ev => { try { if (JSON.parse(ev.data).type === 'cancel') { leave(); server.close(1000, 'cancel'); } } catch {} });
      this.tryDuel().catch(console.error);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (u.pathname === '/enqueue-party') {
      const b = await req.json();
      this.parties = this.parties.filter(p => p.lobbyId !== b.lobbyId); this.parties.push({ ...b, t: now() });
      await this.tryTeam(); if (this.parties.length && !this.alarmAt) { this.alarmAt = now() + 15000; this.st?.storage?.setAlarm?.(this.alarmAt).catch?.(() => {}); } return new Response('ok');
    }
    if (u.pathname === '/dequeue-party') { const b = await req.json(); this.parties = this.parties.filter(p => p.lobbyId !== b.lobbyId); return new Response('ok'); }
    return new Response('nf', { status: 404 });
  }
  async alarm() {
    this.alarmAt = 0;
    this.duel = this.duel.filter(x => x.ws && x.ws.readyState !== 3);
    if (this.duel.length === 1) {
      const h = this.duel.shift();
      try {
        const bot = await makeBot(this.env, [h.acc], 'duel');
        const id = await createMatch(this.env, 'duel', [[{ id: h.acc, name: h.name }], [bot]]);
        h.ws.send(JSON.stringify({ type: 'matched', matchId: id, opponent: { uid: uidOf(bot.id), name: bot.name } }));
        h.ws.close(1000, 'matched');
      } catch (e) { console.error('bot duel fallback', e); try { h.ws.send(JSON.stringify({ type: 'error', code: 'match_failed' })); h.ws.close(); } catch {} }
    } else if (this.duel.length) await this.tryDuel();
    if (this.parties.length) {
      const N = teamSize(this.env), queued = this.parties.splice(0, 16), remaining = [], assigned = [];
      const sides = [[], []], ids = queued.flatMap(p => (p.members || []).map(m => m.id));
      for (const p of queued) {
        const members = p.members || [];
        const pick = sides[0].length <= sides[1].length ? 0 : 1;
        const target = sides[pick].length + members.length <= N ? pick : (sides[1 - pick].length + members.length <= N ? 1 - pick : -1);
        if (target < 0) remaining.push(p);
        else { sides[target].push(...members); assigned.push(p); }
      }
      this.parties.push(...remaining);
      if (sides[0].length || sides[1].length) {
        const hasTwoSides = sides[0].length > 0 && sides[1].length > 0;
        const humansA = sides[0].length ? sides[0] : [];
        const humansB = sides[1].length ? sides[1] : [];
        const full = hasTwoSides
          ? await Promise.all([0, 1].map(async side => addBots(this.env, sides[side], Math.max(0, N - sides[side].length), ids, 'team')))
          : [await addBots(this.env, humansA.length ? humansA : humansB, N - (humansA.length || humansB.length), ids, 'team'), await addBots(this.env, [], N, ids, 'team')];
        try {
          const id = await createMatch(this.env, 'team', full);
          for (const p of assigned) await this.env.LOBBY.get(this.env.LOBBY.idFromName(p.lobbyId)).fetch('https://do/matched', { method: 'POST', body: JSON.stringify({ matchId: id }) }).catch(() => {});
        } catch (e) { console.error('bot team fallback', e); this.parties.unshift(...assigned); }
      }
    }
    if (this.duel.length || this.parties.length) { this.alarmAt = now() + 12000; await this.st.storage.setAlarm(this.alarmAt); }
  }
  async tryDuel() {
    while (this.duel.length >= 2) {
      const [a, b] = this.duel.splice(0, 2);
      let id;
      try { id = await createMatch(this.env, 'duel', [[{ id: a.acc, name: a.name }], [{ id: b.acc, name: b.name }]]); }
      catch (e) { console.error('createMatch', e); for (const x of [a, b]) { try { x.ws.send(JSON.stringify({ type: 'error', code: 'match_failed' })); x.ws.close(1011, 'fail'); } catch {} } continue; }
      for (const [x, o] of [[a, b], [b, a]]) { try { x.ws.send(JSON.stringify({ type: 'matched', matchId: id, opponent: { uid: uidOf(o.acc), name: o.name } })); x.ws.close(1000, 'matched'); } catch {} }
    }
  }
  // تقسیم گروه‌ها به دو تیم هم‌اندازه (با backtracking)؛ گروه‌های ۳ نفره با تک‌نفرها تکمیل می‌شوند
  async tryTeam() {
    const N = teamSize(this.env), q = [...this.parties].sort((a, b) => a.t - b.t).slice(0, 16);
    const total = q.reduce((s, p) => s + p.members.length, 0); if (total < 2 * N) return;
    let best = null;
    const rec = (i, a, b, A, B) => {
      if (best) return;
      if (a === N && b === N) { best = [A, B]; return; }
      if (i >= q.length) return;
      const p = q[i], n = p.members.length;
      if (a + n <= N) rec(i + 1, a + n, b, [...A, p], B);
      if (b + n <= N) rec(i + 1, a, b + n, A, [...B, p]);
      rec(i + 1, a, b, A, B);
    };
    rec(0, 0, 0, [], []);
    if (!best) return;
    const sides = best.map(g => g.flatMap(p => p.members));
    this.parties = this.parties.filter(p => !best[0].includes(p) && !best[1].includes(p));
    let id;
    try { id = await createMatch(this.env, 'team', sides); } catch (e) { console.error(e); return; }
    for (const p of [...best[0], ...best[1]]) await this.env.LOBBY.get(this.env.LOBBY.idFromName(p.lobbyId)).fetch('https://do/matched', { method: 'POST', body: JSON.stringify({ matchId: id }) }).catch(() => {});
  }
}

class Lobby {
  constructor(state, env) { this.env = env; this.L = null; this.socks = new Map(); this.st = state; this.ready = state.blockConcurrencyWhile(async () => { this.L = (await state.storage.get('L')) || null; }); }
  save() { return this.st.storage.put('L', this.L); }
  view() { const L = this.L; return { id: L.id, leader: uidOf(L.leader), size: teamSize(this.env), status: L.status, members: L.members.map(m => ({ uid: uidOf(m.id), name: m.name, online: this.socks.has(m.id) })) }; }
  bcast(msg = { type: 'lobby', lobby: this.view() }) { const d = JSON.stringify(msg); for (const set of this.socks.values()) for (const w of set) try { w.send(d); } catch {} }
  async fetch(req) {
    await this.ready; const u = new URL(req.url);
    if (u.pathname === '/init') { const b = await req.json(); if (!this.L) { this.L = { id: b.id, leader: b.leader.id, members: [b.leader], status: 'idle' }; await this.save(); } return new Response('ok'); }
    if (!this.L) return new Response('nf', { status: 404 });
    if (u.pathname === '/matched') {
      const b = await req.json(); this.L.status = 'idle'; await this.save();
      this.bcast({ type: 'matched', matchId: b.matchId }); return new Response('ok');
    }
    if (u.pathname === '/ws') {
      const acc = Number(req.headers.get('x-acc')), name = decodeURIComponent(req.headers.get('x-name') || ''), invited = req.headers.get('x-invited') === '1';
      const isMember = this.L.members.some(m => m.id === acc);
      const [client, server] = wsPair(); server.accept();
      if (!isMember) {
        if (!invited) { server.send(JSON.stringify({ type: 'error', code: 'not_invited' })); server.close(1008, 'not invited'); return new Response(null, { status: 101, webSocket: client }); }
        if (this.L.members.length >= teamSize(this.env) || this.L.status !== 'idle') { server.send(JSON.stringify({ type: 'error', code: 'full' })); server.close(1008, 'full'); return new Response(null, { status: 101, webSocket: client }); }
        this.L.members.push({ id: acc, name }); await this.save();
      }
      if (!this.socks.has(acc)) this.socks.set(acc, new Set()); this.socks.get(acc).add(server);
      server.addEventListener('message', ev => this.onMsg(acc, ev).catch(console.error));
      const gone = () => { const s = this.socks.get(acc); s && s.delete(server); if (s && !s.size) { this.socks.delete(acc); this.onGone(acc).catch(console.error); } };
      server.addEventListener('close', gone); server.addEventListener('error', gone);
      server.send(JSON.stringify({ type: 'lobby', lobby: this.view(), me: uidOf(acc) })); this.bcast();
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('nf', { status: 404 });
  }
  async dequeue() { await this.env.MATCHMAKER.get(this.env.MATCHMAKER.idFromName('global')).fetch('https://do/dequeue-party', { method: 'POST', body: JSON.stringify({ lobbyId: this.L.id }) }).catch(() => {}); }
  async onGone(acc) {
    const L = this.L;
    if (L.status === 'searching') { L.status = 'idle'; await this.dequeue(); }
    L.members = L.members.filter(m => m.id !== acc);
    if (L.leader === acc && L.members.length) L.leader = L.members[0].id;
    await this.save(); this.bcast();
  }
  async onMsg(acc, ev) {
    let m; try { m = JSON.parse(ev.data); } catch { return; } const L = this.L;
    if (m.type === 'start' && acc === L.leader && L.status === 'idle') {
      L.status = 'searching'; await this.save(); this.bcast();
      await this.env.MATCHMAKER.get(this.env.MATCHMAKER.idFromName('global')).fetch('https://do/enqueue-party', { method: 'POST', body: JSON.stringify({ lobbyId: L.id, members: L.members }) });
    } else if (m.type === 'cancel' && acc === L.leader && L.status === 'searching') { L.status = 'idle'; await this.save(); await this.dequeue(); this.bcast(); }
    else if (m.type === 'kick' && acc === L.leader && L.status === 'idle') {
      const id = Number(m.uid) - 10_000_000; if (id === acc) return;
      L.members = L.members.filter(x => x.id !== id); await this.save();
      const s = this.socks.get(id); if (s) { for (const w of s) try { w.send(JSON.stringify({ type: 'kicked' })); w.close(1000, 'kicked'); } catch {} this.socks.delete(id); }
      this.bcast();
    }
  }
}

return {Matchmaker,Lobby};
})();
__m['matchroom'] = (() => {
// اتاق بازی آنلاین: انتخاب کشور (۶۰ ثانیه) → ساخت جهان → قوانین → بازی (نوبت ۳ دقیقه، کل ۳۰ دقیقه)
// سرور مرجع زمان، نوبت، یکتایی کشورها، امتیاز و پاداش است. وضعیت بازی (snapshot) فقط بین بازیکنان رله می‌شود.
const { CFG, COUNTRY_MAP, COUNTRY_LIST } = __m['catalog'];
const { CITIES } = __m['gamedata'];
const { unlockedCountries } = __m['api'];
const { now, uidOf } = __m['util'];

const MAX_CHUNKS = 80, MAX_CHUNK_LEN = 140_000, MAX_CITY_CHANGES = 60, GRACE_MS = 10_000, DISCONNECT_FORFEIT_MS = 120_000;

async function settleMatch(db, S, winnerSide) {
  const t = now(); const stmts = [];
  for (const [accId, p] of Object.entries(S.players)) {
    if (p.bot) continue; // حساب‌های بات مصنوعی‌اند و در آمار/دفترکل کاربران ثبت نمی‌شوند
    const res = winnerSide === null ? 'draw' : (p.side === winnerSide && !p.forfeited) ? 'win' : 'loss';
    const reward = res === 'win' ? CFG.REWARD[S.mode] : 0, a = +accId;
    const w = res === 'win' ? 1 : 0, l = res === 'loss' ? 1 : 0, k = S.mode === 'duel' ? 'duel' : 'team';
    stmts.push(db.prepare('UPDATE match_players SET result=?,reward=?,country=? WHERE match_id=? AND account_id=? AND result IS NULL').bind(res, reward, p.country, S.id, a));
    stmts.push(db.prepare(`UPDATE accounts SET games=games+1,wins=wins+?,losses=losses+?,${k}_wins=${k}_wins+?,${k}_losses=${k}_losses+? WHERE id=? AND changes()=1`).bind(w, l, w, l, a));
    if (reward > 0) {
      stmts.push(db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,idem_key,created_at) SELECT id,'match_win',?,coins+?,?,?,?,? FROM accounts WHERE id=? AND changes()=1`).bind(reward, reward, S.mode === 'duel' ? 'جایزهٔ پیروزی در دوئل' : 'جایزهٔ پیروزی در نبرد تیمی', JSON.stringify({ match: S.id }), `match:${S.id}:${a}`, t, a));
      stmts.push(db.prepare('UPDATE accounts SET coins=coins+? WHERE id=? AND changes()=1').bind(reward, a));
    }
  }
  stmts.push(db.prepare("UPDATE matches SET status='finished',finished_at=?,winner_side=?,summary=? WHERE id=?").bind(t, winnerSide, JSON.stringify({ scores: S.scores }), S.id));
  await db.batch(stmts);
}

const CAPITAL_OF = {}; for (const [cid, c] of Object.entries(CITIES)) if (c.cap) CAPITAL_OF[c.o] = cid;
class MatchRoom {
  constructor(state, env) {
    this.st = state; this.env = env; this.S = null; this.socks = new Map();
    this.ready = state.blockConcurrencyWhile(async () => { this.S = (await state.storage.get('S')) || null; });
  }
  async fetch(req) {
    await this.ready;
    const u = new URL(req.url);
    if (u.pathname === '/init') { if (!this.S) await this.init(await req.json()); return new Response('ok'); }
    if (!this.S) return new Response('no match', { status: 404 });
    const acc = Number(req.headers.get('x-acc'));
    if (!this.S.players[acc]) return new Response('forbidden', { status: 403 });
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    server.accept();
    if (!this.socks.has(acc)) this.socks.set(acc, new Set());
    this.socks.get(acc).add(server);
    const p = this.S.players[acc]; p.connected = true; p.lastSeen = now();
    server.addEventListener('message', ev => this.onMsg(acc, server, ev).catch(e => console.error('ws', e)));
    const close = () => { const set = this.socks.get(acc); set && set.delete(server); if (!set || !set.size) { p.connected = false; p.lastSeen = now(); this.save(); this.bcast({ type: 'presence', uid: uidOf(acc), connected: false }); this.schedule(); } };
    server.addEventListener('close', close); server.addEventListener('error', close);
    this.sendTo(acc, { type: 'state', state: this.view(acc) });
    if (this.S.phase === 'playing') await this.pushSnapshotIfNeeded(acc);
    this.bcast({ type: 'presence', uid: uidOf(acc), connected: true }, acc);
    await this.save(); this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  async init({ id, mode, sides }) {
    const players = {}, unlocked = {};
    for (let s = 0; s < 2; s++) for (const m of sides[s]) {
      players[m.id] = { name: m.name, side: s, country: null, loaded: !!m.bot, ack: !!m.bot, connected: false, lastSeen: now(), forfeited: false, haveVer: 0, bot: !!m.bot, skill: m.skill || 0.5 };
      unlocked[m.id] = m.bot ? COUNTRY_LIST.map(c => c.id) : [...await unlockedCountries(this.env.DB, m.id)];
    }
    const cities = {}; for (const [cid, c] of Object.entries(CITIES)) cities[cid] = c.o;
    this.S = { id, mode, phase: 'pick', deadline: now() + CFG.PICK_SECONDS * 1000, seed: Math.floor(Math.random() * 2 ** 31), players, unlocked, taken: {}, order: [], turnIdx: 0, turnNo: 0, turnDeadline: 0, endsAt: 0, cities, snapVer: 0, pending: null, scores: [null, null], finished: false };
    this.S.scores = this.scores();
    await this.save(); this.schedule();
  }
  save() { return this.st.storage.put('S', this.S); }
  schedule() {
    const S = this.S; if (!S || S.phase === 'finished') return;
    let t = S.deadline;
    if (S.phase === 'playing') t = S.players[S.order[S.turnIdx]]?.bot ? Math.min(S.endsAt, now() + 2500 + Math.floor(Math.random() * 1800)) : Math.min(S.endsAt, S.turnDeadline + GRACE_MS, now() + 5000);
    return this.st.storage.setAlarm(Math.max(now() + 200, t));
  }
  sendTo(acc, msg) { const s = this.socks.get(acc); if (s) { const d = JSON.stringify(msg); for (const w of s) try { w.send(d); } catch {} } }
  bcast(msg, except) { for (const acc of this.socks.keys()) if (acc !== except) this.sendTo(acc, msg); }
  view(acc) {
    const S = this.S, me = S.players[acc];
    return {
      id: S.id, mode: S.mode, phase: S.phase, deadline: S.deadline, seed: S.seed, now: now(),
      me: { uid: uidOf(acc), side: me.side, country: me.country },
      players: Object.entries(S.players).map(([id, p]) => ({ uid: uidOf(+id), name: p.name, side: p.side, country: p.country, connected: p.connected, forfeited: p.forfeited, bot: !!p.bot, skill: p.bot ? p.skill : undefined })),
      unlocked: S.unlocked[acc], taken: S.taken,
      order: S.order.map(uidOf), turn: S.phase === 'playing' ? { uid: uidOf(S.order[S.turnIdx]), n: S.turnNo, deadline: S.turnDeadline } : null,
      endsAt: S.endsAt, scores: S.scores, snapVer: S.snapVer, cities: S.cities, chat: (S.chat || []).slice(-40), cfg: { turn: CFG.TURN_SECONDS, game: CFG.GAME_SECONDS },
    };
  }
  pubPlayers() { return Object.entries(this.S.players).map(([id, p]) => ({ uid: uidOf(+id), name: p.name, side: p.side, country: p.country, connected: p.connected, forfeited: p.forfeited, bot: !!p.bot, skill: p.bot ? p.skill : undefined })); }
  sideOfCountry() { const m = {}; for (const p of Object.values(this.S.players)) if (p.country) m[p.country] = p.side; return m; }
  scores() {
    const sc = this.sideOfCountry(), r = [{ cities: 0, levels: 0 }, { cities: 0, levels: 0 }];
    for (const [cid, o] of Object.entries(this.S.cities)) { const s = sc[o]; if (s !== undefined) { r[s].cities++; r[s].levels += CITIES[cid].l; } }
    return r;
  }

  async onMsg(acc, ws, ev) {
    await this.ready;
    const S = this.S; let m; try { m = JSON.parse(ev.data); } catch { return; }
    const p = S.players[acc]; p.lastSeen = now();
    switch (m.type) {
      case 'ping': return this.sendTo(acc, { type: 'pong', now: now() });
      case 'pick': {
        if (S.phase !== 'pick' || p.country) return;
        const c = String(m.country);
        if (!COUNTRY_MAP[c]) return this.sendTo(acc, { type: 'pick_error', code: 'bad_country' });
        if (!S.unlocked[acc].includes(c)) return this.sendTo(acc, { type: 'pick_error', code: 'locked', message: 'این کشور برای شما باز نیست' });
        if (S.taken[c]) return this.sendTo(acc, { type: 'pick_error', code: 'taken', message: 'این کشور قبلاً انتخاب شده' });
        p.country = c; S.taken[c] = uidOf(acc); this.assignBotCountries(); await this.save();
        this.bcast({ type: 'picked', uid: uidOf(acc), country: c });
        if (Object.values(S.players).every(x => x.country)) await this.toBuild();
        return;
      }
      case 'loaded': if (S.phase === 'build') { p.loaded = true; await this.save(); this.bcast({ type: 'loaded', uid: uidOf(acc) }); if (Object.values(S.players).every(x => x.bot || x.loaded || x.forfeited)) await this.toRules(); } return;
      case 'ack': if (S.phase === 'rules') { p.ack = true; await this.save(); if (Object.values(S.players).every(x => x.bot || x.ack || x.forfeited)) await this.startPlaying(); } return;
      case 'snap_begin': {
        if (S.phase !== 'playing' || S.order[S.turnIdx] !== acc) return;
        const total = Math.trunc(+m.total); if (!(total >= 1 && total <= MAX_CHUNKS)) return;
        S.pending = { by: acc, total, got: 0, ver: S.snapVer + 1 }; return;
      }
      case 'snap_chunk': {
        const pd = S.pending; if (!pd || pd.by !== acc || typeof m.data !== 'string' || m.data.length > MAX_CHUNK_LEN) return;
        const i = Math.trunc(+m.i); if (!(i >= 0 && i < pd.total)) return;
        await this.st.storage.put(`snap:${pd.ver}:${i}`, m.data); pd.got = Math.max(pd.got, 0) + 1; return;
      }
      case 'chat': {
        if (S.phase === 'finished') return;
        const text = String(m.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
        if (!text) return;
        const t = now();
        p.chatTimes = (p.chatTimes || []).filter(x => t - x < 1e4);
        if (p.chatTimes.length >= 12 || (p.chatTimes.length && t - p.chatTimes[p.chatTimes.length - 1] < 500)) return;
        p.chatTimes.push(t);
        const msg = { type: 'chat', id: `${t}-${Math.random().toString(36).slice(2, 8)}`, uid: uidOf(acc), name: p.name, country: p.country, side: p.side, text, ts: t };
        S.chat = (S.chat || []).concat(msg).slice(-50);
        await this.save();
        this.bcast(msg);
        return;
      }
      case 'turn_end': return this.onTurnEnd(acc, m);
      case 'surrender': if (S.phase === 'playing') { p.forfeited = true; await this.afterForfeit(); } return;
    }
  }
  async onTurnEnd(acc, m) {
    const S = this.S; if (S.phase !== 'playing' || S.order[S.turnIdx] !== acc) return;
    const pd = S.pending;
    if (pd && pd.by === acc && pd.got >= pd.total) {
      const old = S.snapVer; S.snapVer = pd.ver; S.players[acc].haveVer = pd.ver;
      const dels = []; for (let i = 0; i < MAX_CHUNKS; i++) dels.push(`snap:${old}:${i}`); if (old) await this.st.storage.delete(dels);
      this.applyCities(acc, m.cities);
    }
    S.pending = null;
    if (await this.checkEnd()) return;
    await this.advanceTurn();
  }
  applyCities(acc, rep) {
    if (!rep || typeof rep !== 'object') return;
    const S = this.S, mine = S.players[acc].side, sc = this.sideOfCountry(); let n = 0;
    for (const [cid, old] of Object.entries(S.cities)) {
      const nw = rep[cid]; if (typeof nw !== 'string' || nw === old || !COUNTRY_MAP[nw]) continue;
      const so = sc[old], sn = sc[nw]; let ok = false;
      const botSide = Object.values(S.players).find(p => p.bot && p.country === nw)?.side;
      if (so === undefined) ok = sn === mine || sn === undefined || botSide !== undefined;
      else if (so === mine) ok = sn === undefined || sn === mine || botSide !== undefined;
      else ok = sn === mine || botSide !== undefined;
      if (ok && n < MAX_CITY_CHANGES) { S.cities[cid] = nw; n++; }
    }
    S.scores = this.scores();
  }
  // ضربهٔ فنی: کشوری «تصرف‌شده» است که پایتختش به دست کشوری از تیم مقابل افتاده باشد؛ تیمی می‌بازد که همهٔ کشورهایش تصرف شده باشند
  conqueredSides() {
    const S = this.S, sc = this.sideOfCountry(), n = [0, 0], lost = [0, 0];
    for (const p of Object.values(S.players)) {
      if (!p.country) continue; n[p.side]++;
      const cap = CAPITAL_OF[p.country], owner = cap && S.cities[cap];
      if (owner && owner !== p.country && sc[owner] !== undefined && sc[owner] !== p.side) lost[p.side]++;
    }
    return [n[0] > 0 && lost[0] === n[0], n[1] > 0 && lost[1] === n[1]];
  }
  async checkEnd() {
    const S = this.S, sc = S.scores;
    if (sc[0].cities === 0 || sc[1].cities === 0) { await this.finish(sc[0].cities === 0 ? 1 : 0, 'conquered'); return true; }
    const [l0, l1] = this.conqueredSides();
    if (l0 || l1) {
      const mover = S.players[S.order[S.turnIdx]], winner = l0 && l1 ? (mover ? mover.side : 0) : l0 ? 1 : 0;
      await this.finish(winner, 'conquered'); return true;
    }
    return false;
  }
  async afterForfeit() {
    const S = this.S;
    for (const s of [0, 1]) if (Object.values(S.players).filter(p => p.side === s).every(p => p.forfeited)) { await this.finish(1 - s, 'forfeit'); return; }
    if (S.order[S.turnIdx] && S.players[S.order[S.turnIdx]].forfeited) await this.advanceTurn(); else { await this.save(); this.bcast({ type: 'state', state: null, refresh: true }); }
  }
  async advanceTurn() {
    const S = this.S; let guard = 0;
    do { S.turnIdx = (S.turnIdx + 1) % S.order.length; S.turnNo++; guard++; } while (S.players[S.order[S.turnIdx]].forfeited && guard <= S.order.length);
    const next = S.order[S.turnIdx], np = S.players[next];
    S.turnDeadline = now() + (np.connected ? CFG.TURN_SECONDS * 1000 : 6000);
    await this.save();
    this.bcast({ type: 'turn', turn: { uid: uidOf(next), n: S.turnNo, deadline: S.turnDeadline }, scores: S.scores, snapVer: S.snapVer, cities: S.cities, now: now() });
    await this.pushSnapshotIfNeeded(next); this.schedule();
  }
  async pushSnapshotIfNeeded(acc) {
    const S = this.S, p = S.players[acc]; if (!S.snapVer || p.haveVer === S.snapVer) return;
    if (S.order[S.turnIdx] !== acc) return;           // فقط بازیکنِ نوبت‌دار وضعیت جدید را لازم دارد
    const keys = []; for (let i = 0; i < MAX_CHUNKS; i++) keys.push(`snap:${S.snapVer}:${i}`);
    const got = await this.st.storage.get(keys), parts = []; for (const k of keys) { if (got.has(k)) parts.push(got.get(k)); else break; }
    this.sendTo(acc, { type: 'snap_begin', ver: S.snapVer, total: parts.length });
    parts.forEach((d, i) => this.sendTo(acc, { type: 'snap_chunk', ver: S.snapVer, i, data: d }));
    p.haveVer = S.snapVer; await this.save();
  }

  assignBotCountries() {
    const S = this.S;
    for (const [acc, p] of Object.entries(S.players)) {
      if (!p.bot || p.country) continue;
      const free = (S.unlocked[acc] || []).filter(c => !S.taken[c]);
      if (!free.length) continue;
      const target = 35 + p.skill * 65;
      const ranked = free.slice().sort((a, b) => Math.abs((COUNTRY_MAP[a]?.power || 50) - target) - Math.abs((COUNTRY_MAP[b]?.power || 50) - target));
      const c = ranked[Math.floor(Math.random() * Math.min(4, ranked.length))] || ranked[0];
      p.country = c; p.auto = true; S.taken[c] = uidOf(+acc);
      this.bcast({ type: 'picked', uid: uidOf(+acc), country: c });
    }
    S.scores = this.scores();
  }
  async toBuild() {
    const S = this.S; if (S.phase !== 'pick') return;
    this.assignBotCountries();
    for (const [acc, p] of Object.entries(S.players)) if (!p.country) {      // انتخاب خودکار و تصادفی از کشورهای باز برای آن بازیکن
      const free = S.unlocked[acc].filter(c => !S.taken[c]);
      const c = p.bot ? (free.slice().sort((a, b) => Math.abs((COUNTRY_MAP[a]?.power || 50) - (35 + p.skill * 65)) - Math.abs((COUNTRY_MAP[b]?.power || 50) - (35 + p.skill * 65)))[Math.floor(Math.random() * Math.min(4, free.length))] || free[0]) : free[Math.floor(Math.random() * free.length)]; p.country = c; S.taken[c] = uidOf(+acc); p.auto = true;
    }
    S.scores = this.scores(); S.phase = 'build'; S.deadline = now() + CFG.BUILD_MAX_SECONDS * 1000; await this.save();
    this.bcast({ type: 'phase', phase: 'build', deadline: S.deadline, seed: S.seed, players: this.pubPlayers(), scores: S.scores, cities: S.cities });
    this.schedule();
  }
  async toRules() {
    const S = this.S; if (S.phase !== 'build') return;
    for (const p of Object.values(S.players)) if (!p.bot && !p.loaded && !p.connected) p.forfeited = true;
    S.phase = 'rules'; S.deadline = now() + CFG.RULES_SECONDS * 1000; await this.save();
    this.bcast({ type: 'phase', phase: 'rules', deadline: S.deadline }); this.schedule();
  }
  async startPlaying() {
    const S = this.S; if (S.phase !== 'rules') return;
    if (await this.checkAllGone()) return;
    const sides = [0, 1].map(s => Object.entries(S.players).filter(([, p]) => p.side === s).map(([id]) => +id));
    const order = []; for (let i = 0; i < Math.max(sides[0].length, sides[1].length); i++) for (const s of [0, 1]) if (sides[s][i] !== undefined) order.push(sides[s][i]);
    S.order = order; S.turnIdx = 0; S.turnNo = 1; S.phase = 'playing';
    while (S.players[order[S.turnIdx]].forfeited) S.turnIdx = (S.turnIdx + 1) % order.length;
    S.endsAt = now() + CFG.GAME_SECONDS * 1000; S.turnDeadline = now() + CFG.TURN_SECONDS * 1000; await this.save();
    this.bcast({ type: 'phase', phase: 'playing', order: order.map(uidOf), turn: { uid: uidOf(order[S.turnIdx]), n: 1, deadline: S.turnDeadline }, endsAt: S.endsAt, scores: S.scores, cities: S.cities, now: now() });
    this.schedule();
  }
  async checkAllGone() {
    const S = this.S;
    for (const s of [0, 1]) if (Object.values(S.players).filter(p => p.side === s).every(p => p.forfeited)) { await this.finish(1 - s, 'forfeit'); return true; }
    return false;
  }
  async finish(winner, reason) {
    const S = this.S; if (S.phase === 'finished') return;
    S.phase = 'finished'; S.scores = this.scores();
    if (winner === undefined) {
      const [a, b] = S.scores; winner = a.cities !== b.cities ? (a.cities > b.cities ? 0 : 1) : a.levels !== b.levels ? (a.levels > b.levels ? 0 : 1) : null;
    }
    S.winner = winner; await this.save();
    await settleMatch(this.env.DB, S, winner);
    this.bcast({ type: 'result', winner, reason, scores: S.scores, reward: CFG.REWARD[S.mode] });
    const keys = []; for (let i = 0; i < MAX_CHUNKS; i++) keys.push(`snap:${S.snapVer}:${i}`); await this.st.storage.delete(keys);
    await this.st.storage.deleteAlarm();
  }
  async runBotTurn(acc) {
    const S = this.S, bot = S.players[acc];
    if (!bot?.bot || S.phase !== 'playing' || S.order[S.turnIdx] !== acc) return;
    if (now() >= S.endsAt) return this.finish(undefined, 'time');
    // کشور بات در موتور بازی توسط runCountryAI اداره شده است؛ این نوبت فقط نوبت‌بندی سرور را جلو می‌برد.
    if (await this.checkEnd()) return;
    await this.advanceTurn();
  }
  async alarm() {
    await this.ready; const S = this.S; if (!S) return; const t = now();
    if (S.phase === 'pick' && t >= S.deadline) await this.toBuild();
    else if (S.phase === 'build' && t >= S.deadline) await this.toRules();
    else if (S.phase === 'rules' && t >= S.deadline) await this.startPlaying();
    else if (S.phase === 'playing') {
      const currentId = S.order[S.turnIdx];
      if (S.players[currentId]?.bot) { await this.runBotTurn(currentId); return; }
      for (const p of Object.values(S.players)) if (!p.connected && !p.forfeited && t - p.lastSeen > DISCONNECT_FORFEIT_MS) p.forfeited = true;
      if (await this.checkAllGone()) return;
      if (t >= S.endsAt) return this.finish(undefined, 'time');
      const cur = S.players[S.order[S.turnIdx]];
      if (cur.forfeited || t >= S.turnDeadline + GRACE_MS) { S.pending = null; return this.advanceTurn(); }
      await this.save();
    }
    this.schedule();
  }
}

return {settleMatch,MatchRoom};
})();
const { route } = __m['api'];
const { J, ApiError } = __m['util'];
const { Matchmaker, Lobby } = __m['matchmaker'];
const { MatchRoom } = __m['matchroom'];

const CORS = (env, req) => ({ 'access-control-allow-origin': env.ALLOWED_ORIGIN || req.headers.get('origin') || '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-max-age': '86400', vary: 'origin' });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS(env, req) });
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
    try {
      const res = await route(req, env, url, ctx);
      if (res.status === 101) return res;
      const h = new Headers(res.headers); for (const [k, v] of Object.entries(CORS(env, req))) h.set(k, v);
      return new Response(res.body, { status: res.status, headers: h });
    } catch (e) {
      if (e instanceof ApiError) return J({ error: e.code, message: e.message }, e.status, CORS(env, req));
      console.error('unhandled', e && e.stack || e);
      return J({ error: 'server_error', message: 'خطای سرور؛ دوباره تلاش کنید' }, 500, CORS(env, req));
    }
  },
};

export { Matchmaker, Lobby, MatchRoom };
