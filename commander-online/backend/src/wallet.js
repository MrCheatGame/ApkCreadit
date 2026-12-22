// همهٔ تغییرات سکه فقط از همین‌جا می‌گذرد (سمت سرور، اتمیک، با دفتر کل)
import { ApiError, now } from './util.js';
const isUnique = e => /UNIQUE|constraint/i.test(String(e && (e.message || e)));

export function creditStmts(db, accId, amount, kind, title, idem, meta = {}) {
  const t = now();
  return [
    db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,idem_key,created_at)
      SELECT id,?,?,coins+?,?,?,?,? FROM accounts WHERE id=?`).bind(kind, amount, amount, title, JSON.stringify(meta), idem || null, t, accId),
    db.prepare('UPDATE accounts SET coins=coins+? WHERE id=?').bind(amount, accId),
  ];
}
// واریز تکی؛ اگر idem تکراری باشد { dup:true } برمی‌گرداند و چیزی تغییر نمی‌کند
export async function credit(db, accId, amount, kind, title, idem, meta) {
  if (!(amount > 0) || !Number.isInteger(amount)) throw new ApiError(400, 'bad_amount');
  try { await db.batch(creditStmts(db, accId, amount, kind, title, idem, meta)); return { dup: false }; }
  catch (e) { if (idem && isUnique(e)) return { dup: true }; throw e; }
}
// ‌خرید اتمیک: کسر سکه + ثبت تراکنش + ثبت آیتم‌ها در یک batch. بدون موجودی کافی هیچ چیز تغییر نمی‌کند.
export async function purchase(db, accId, total, title, idem, items, meta = {}) {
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
export { isUnique };
