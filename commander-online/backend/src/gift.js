// کد هدیه — هیچ کدی در سورس/فایل بازی نیست؛ کدها و استفاده‌ها فقط در دیتابیس سرور (D1) نگهداری می‌شوند.
// افزودن کد: INSERT INTO gift_codes(code,coins,created_at) VALUES('CODE',1000,strftime('%s','now')*1000) روی D1
import { ApiError, now } from './util.js';
import { COUNTRY_MAP, UNITS } from './catalog.js';
import { getCatalog } from './catalog-store.js';

export const GIFT_SCHEMA = [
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
export async function ensureGift(db) {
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
export const normCode = s => String(s || '').normalize('NFKC').replace(/[\s\-_]/g, '').toUpperCase().slice(0, 32);

// جایزه‌های آیتمی: کشور و یگان باید در کاتالوگ باشند؛ مدل ویژه شناسهٔ آزاد (حروف انگلیسی/عدد/_/-) دارد
export async function cleanRewards(db, list) {
  const catalog=await getCatalog(db), countries=new Set(catalog.countries.map(x=>x.id)), units=new Set(catalog.units.map(x=>x.id));
  if (!Array.isArray(list) || list.length > 12) throw new ApiError(400, 'bad_rewards', 'فهرست جایزه‌ها نامعتبر است');
  const seen = new Set(), out = [];
  for (const r of list) {
    const kind = String(r && r.kind), id = String((r && r.id) ?? '').trim();
    if (kind === 'country' && !countries.has(id)) throw new ApiError(400, 'bad_reward', 'کشور نامعتبر: ' + id);
    if (kind === 'unit' && !units.has(id)) throw new ApiError(400, 'bad_reward', 'یگان نامعتبر: ' + id);
    if (kind === 'model' && !/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new ApiError(400, 'bad_reward', 'شناسهٔ مدل فقط حروف انگلیسی/عدد/_/- (حداکثر ۴۰)');
    if (!['country', 'unit', 'model'].includes(kind)) throw new ApiError(400, 'bad_reward', 'نوع جایزه نامعتبر است');
    if (!seen.has(kind + ':' + id)) { seen.add(kind + ':' + id); out.push({ kind, id }); }
  }
  return out;
}
const fa = n => Number(n).toLocaleString('fa-IR');
export const rewardName = r => r.kind === 'country' ? (COUNTRY_MAP[r.id] ? 'کشور ' + COUNTRY_MAP[r.id].name : r.id) : r.kind === 'unit' ? (UNITS[r.id] ? UNITS[r.id].name : r.id) : 'مدل ویژه ' + r.id;
export const rewardsText = (coins, rw) => [coins ? fa(coins) + ' سکه' : '', ...rw.map(rewardName)].filter(Boolean).join(' + ');

export async function redeemGift(db, accId, raw) {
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
  let rw = []; try { rw = await cleanRewards(db, JSON.parse(g.rewards || '[]')); } catch {}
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
