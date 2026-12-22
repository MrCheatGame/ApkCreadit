import { ApiError, now, rand, b64, unb64, hashPassword, sha256hex, safeEq, nameKey, uidOf } from './util.js';
import { CFG } from './catalog.js';
import { getCatalog } from './catalog-store.js';

const SESSION_MS = 30 * 86400_000;
export function validateNames({ display_name, username, password }, { needPass = true } = {}) {
  const d = String(display_name ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const u = String(username ?? '').trim();
  if (display_name !== undefined && !/^[\p{L}\p{N}\p{M}_ \u200c]{3,16}$/u.test(d)) throw new ApiError(400, 'bad_display', 'نام نمایشی باید ۳ تا ۱۶ حرف/عدد باشد');
  if (username !== undefined && !/^[A-Za-z0-9_]{4,20}$/.test(u)) throw new ApiError(400, 'bad_username', 'نام کاربری ۴ تا ۲۰ کاراکتر انگلیسی/عدد/_ باشد');
  if (needPass && (typeof password !== 'string' || password.length < 6 || password.length > 64)) throw new ApiError(400, 'bad_password', 'رمز عبور حداقل ۶ کاراکتر باشد');
  return { d, u };
}
export async function rateLimit(db, key, max, windowMs) {
  const t = now();
  const r = await db.prepare('SELECT n,since FROM rate_limits WHERE k=?').bind(key).first();
  if (!r || t - r.since > windowMs) { await db.prepare('INSERT INTO rate_limits(k,n,since) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=1,since=excluded.since').bind(key, 1, t).run(); return; }
  if (r.n >= max) throw new ApiError(429, 'rate_limited', 'تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره امتحان کنید');
  await db.prepare('UPDATE rate_limits SET n=n+1 WHERE k=?').bind(key).run();
}
export async function checkAvailable(db, kind, value) {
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
export async function register(db, ip, b) {
  const { d, u } = validateNames(b);
  await rateLimit(db, 'reg:' + ip, 10, 3600_000);
  const dk = nameKey(d), uk = nameKey(u);
  if (await db.prepare('SELECT 1 x FROM accounts WHERE display_key=?').bind(dk).first()) throw new ApiError(409, 'display_taken', 'این نام نمایشی قبلاً انتخاب شده است');
  if (await db.prepare('SELECT 1 x FROM accounts WHERE username_key=?').bind(uk).first()) throw new ApiError(409, 'username_taken', 'این نام کاربری قبلاً انتخاب شده است');
  const salt = rand(16), hash = await hashPassword(b.password, salt), t = now(), startCoins = (await getCatalog(db)).cfg.start_coins ?? CFG.START_COINS;
  let id;
  try {
    // حساب + سکهٔ اولیه + تراکنش، همه با هم
    const res = await db.batch([
      db.prepare('INSERT INTO accounts(username,username_key,display_name,display_key,pass_hash,pass_salt,coins,created_at,last_seen) VALUES(?,?,?,?,?,?,?,?,?)').bind(u, uk, d, dk, hash, b64(salt), startCoins, t, t),
      db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,idem_key,created_at) VALUES(last_insert_rowid(),'bonus',?,?,?,?,?)`).bind(startCoins, startCoins, 'هدیهٔ ساخت حساب', null, t),
    ]);
    id = res[0].meta.last_row_id;
  } catch (e) { if (/UNIQUE/i.test(String(e.message))) throw new ApiError(409, 'taken', 'نام نمایشی یا نام کاربری قبلاً استفاده شده است'); throw e; }
  return { token: await newSession(db, id), uid: uidOf(id) };
}
export async function login(db, ip, b) {
  const u = String(b.username ?? '').trim(), uk = nameKey(u);
  if (!u || typeof b.password !== 'string') throw new ApiError(400, 'bad_input', 'نام کاربری و رمز را وارد کنید');
  await rateLimit(db, `login:${ip}:${uk}`, 8, 600_000);
  const a = await db.prepare('SELECT id,pass_hash,pass_salt,banned FROM accounts WHERE username_key=?').bind(uk).first();
  const h = await hashPassword(b.password, a ? unb64(a.pass_salt) : new Uint8Array(16)); // زمان یکسان حتی برای کاربر ناموجود
  if (!a || !safeEq(h, a.pass_hash)) throw new ApiError(401, 'bad_credentials', 'نام کاربری یا رمز اشتباه است');
  if (a.banned) throw new ApiError(403, 'banned', 'این حساب مسدود شده است');
  return { token: await newSession(db, a.id), uid: uidOf(a.id) };
}
export async function authenticate(db, token) {
  if (!token) return null;
  const r = await db.prepare(`SELECT a.id,a.display_name,a.banned FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?`).bind(await sha256hex(token), now()).first();
  if (!r || r.banned) return null;
  return { id: r.id, name: r.display_name };
}
export const logout = async (db, token) => db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256hex(token)).run();
