import { COUNTRIES } from './gamedata.js';

// ===== تنظیمات اقتصاد (همه‌جا از همین فایل خوانده می‌شود) =====
export const CFG = {
  START_COINS: 500,
  ALLIANCE_COST: 1000,
  REWARD: { duel: 100, team: 300 },
  PICK_SECONDS: 60, TURN_SECONDS: 180, GAME_SECONDS: 1800,
  RULES_SECONDS: 25, BUILD_MAX_SECONDS: 60,
  ONLINE_WINDOW_MS: 75_000,
  PROTO: 2, // کلاینت‌های قدیمی‌تر وارد صف و اتاق بازی نمی‌شوند
  MAX_ALLIANCE_MEMBERS: 30,
};

// قیمت کشور (سکه) بر اساس قدرت
export function countryPrice(c) {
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
export const isFree = c => c.cities === 1 && c.power >= 30 && c.power <= 50;

export const COUNTRY_LIST = Object.values(COUNTRIES)
  .map(c => ({ ...c, price: countryPrice(c), free: isFree(c) }))
  .sort((a, b) => b.power - a.power);
export const COUNTRY_MAP = Object.fromEntries(COUNTRY_LIST.map(c => [c.id, c]));

// یگان‌های ویژهٔ فروشگاه (id همان id یگان در بازی است؛ pgOwns(id) با آن کار می‌کند)
export const UNITS = {
  tank_nuke: { id: 'tank_nuke', name: 'تانک هسته‌ای اورانیومی', icon: '☢️', price: 3800, only: null, desc: 'دو حرکت ۱۰ خانه‌ای در هر نوبت؛ زرهٔ مرکب سنگین' },
  aa_nuke:   { id: 'aa_nuke', name: 'پدافند ضدموشک هسته‌ای', icon: '🛡️', price: 3500, only: null, desc: 'رهگیری ۸۵٪ موشک و بمب هسته‌ای در شعاع ۸ خانه' },
  sub_nuke:  { id: 'sub_nuke', name: 'زیردریایی هسته‌ای', icon: '🔱', price: 4200, only: null, desc: 'زیردریایی راهبردی با موشک هسته‌ای' },
  hq9:       { id: 'hq9', name: 'پدافند HQ-9B', icon: '🐉', price: 1700, only: 'CHN', desc: 'رهگیری ۹۲٪ حملات هوایی و موشکی تا شعاع ۱۲ خانه — سلامتی ۲۵۰، حمله ۷۰، دفاع ۷۶' },
  bavar373:  { id: 'bavar373', name: 'پدافند باور ۳۷۳', icon: '🦅', price: 1300, only: 'IRN', desc: 'رهگیری ۹۰٪ حملات هوایی و موشکی تا شعاع ۱۲ خانه — حرکت ۸، برد شلیک ۴؛ فقط ایران' },
  s400:      { id: 's400', name: 'پدافند S-400 تریومف', icon: '🎯', price: 4000, only: 'RUS', desc: 'رهگیری ۹۲٪ حملات هوایی و موشکی تا شعاع ۱۲ خانه' },
  su57:      { id: 'su57', name: 'جنگندهٔ رادارگریز Su-57 فلون', icon: '🛩️', price: 1500, only: 'RUS', desc: 'رادارگریز؛ برد و قدرت هم‌تراز F-35 — از فرودگاه و ناو هواپیمابر (حملهٔ هوایی)' },
  tu160:     { id: 'tu160', name: 'بمب‌افکن رادارگریز Tu-160 سوان سفید', icon: '✈️', price: 1700, only: 'RUS', desc: 'رادارگریز؛ قدرت ۲۶۷ و برد پرواز ۹۳ خانه — از فرودگاه سطح ۳ (حملهٔ هوایی، حداکثر ۴ فروند)' },
  thaad:     { id: 'thaad', name: 'سامانهٔ پدافندی THAAD', icon: '🛰️', price: 1700, only: 'USA', desc: 'پوشش ۱۳ خانه، رهگیری ۷۰٪ رادارگریزها؛ برد شلیک ۶۰ خانه — لوله‌های لانچر پیش از حرکت بسته و پس از توقف باز می‌شوند' },
  h20:       { id: 'h20', name: 'بمب‌افکن رادارگریز H-20 شیان', icon: '🦇', price: 1700, only: 'CHN', desc: 'رادارگریزی ۸۰٪؛ قدرت ۲۴۳ و برد ۹۳ خانه — پدافند پیشرفته فقط ۵۵٪ رهگیری می‌کند (فرودگاه سطح ۳، حداکثر ۴ فروند)' },
  j36:       { id: 'j36', name: 'جنگندهٔ رادارگریز J-36', icon: '🛩️', price: 1300, only: 'CHN', desc: 'قدرت ۱۱۰، برد ۷۰ خانه؛ پدافند معمولی ۲۰٪ و پیشرفته ۵۵٪ رهگیری می‌کند — از فرودگاه سطح ۲ (حملهٔ هوایی)' },
  pakda:     { id: 'pakda', name: 'بمب‌افکن نسل جدید PAK DA', icon: '🦅', price: 2700, only: 'RUS', desc: 'قدرت ۶۰۰ (۴ بمب)، علیه تأسیسات ۳۲۵، برد کل کرهٔ زمین؛ فرودگاه سطح ۳، فقط ۱ فروند، ۳ نوبت استراحت؛ نیازمند تحقیق «پرنده‌های نسل جدید»' },
  gcap:      { id: 'gcap', name: 'جنگندهٔ نسل ششم GCAP', icon: '🛩️', price: 1300, only: null, countries: ['GBR', 'ITA', 'JPN'], desc: 'قدرت ۱۲۰، برد ۶۷ خانه — از فرودگاه سطح ۳ و ناو هواپیمابر · بریتانیا، ایتالیا، ژاپن' },
  su35:      { id: 'su35', name: 'جنگندهٔ Su-35', icon: '🛩️', price: 1000, only: 'IRN', desc: 'قدرت ۱۲۵، علیه تأسیسات ۱۰۰، برد ۵۰ خانه — از فرودگاه سطح ۳' },
  drone_shahed238: { id: 'drone_shahed238', name: 'پهپاد جت Shahed-238', icon: '🦇', price: 1000, only: 'IRN', desc: 'قدرت ۱۵۰، برد ۷۰ خانه، ۸۰٪ رادارگریزی — ساخت و پرتاب از پایگاه پهپادی سطح ۲' },
  bomber_b2: { id: 'bomber_b2', name: 'بمب‌افکن رادارگریز B-2', icon: '🦇', price: 4500, only: 'USA', desc: 'غیرقابل رهگیری؛ برد ۸۰ خانه (حداکثر ۳ فروند)' },
};

export const ability = c => [
  `قدرت کلی ${c.power} از ۱۰۰`,
  `${c.cities} شهر در شروع بازی`,
  c.alliance && c.alliance !== 'NONE' ? `عضو بلوک ${c.alliance}` : 'کشور غیرمتحد',
  c.power >= 90 ? 'اقتصاد و صنعت نظامی بسیار قوی' : c.power >= 70 ? 'ارتش و اقتصاد متوسط‌رو‌به‌بالا' : c.power >= 51 ? 'قدرت منطقه‌ای متوسط' : 'کشور کوچک؛ مناسب شروع و بازی سخت‌تر',
];

// بسته‌های سکه (sku دقیقاً همان «شناسه محصول» در پنل مایکت است؛ عنوان محصول در مایکت: «خرید سکه»)
export const COIN_PACKS = [
  { sku: '500COIN',    coins: 500,   bonus: 0,    priceToman: 20000,  tag: '' },
  { sku: '1200COIN',   coins: 1200,  bonus: 100,  priceToman: 45000,  tag: '' },
  { sku: '3000COIN',   coins: 3000,  bonus: 400,  priceToman: 100000, tag: 'محبوب' },
  { sku: '7000COIN',   coins: 7000,  bonus: 1200, priceToman: 210000, tag: '' },
  { sku: '16000COIN',  coins: 16000, bonus: 4000, priceToman: 450000, tag: 'بهترین ارزش' },
];

export const itemKey = (kind, id) => `${kind}:${id}`;
