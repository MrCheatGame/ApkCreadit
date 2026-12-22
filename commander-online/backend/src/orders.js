// سفارش‌ها و فاکتور خرید سکه (مایکت): هر خرید موفق یک «کد سفارش» یکتا دارد.
import { ApiError, J, now, uidOf, idOfUid } from './util.js';

let ready = false;
export async function ensureOrders(db) {
  if (ready) return;
  try { await db.prepare('ALTER TABLE iap_orders ADD COLUMN order_code TEXT').run(); } catch { /* ستون از قبل هست */ }
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS ux_iap_order_code ON iap_orders(order_code)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS ix_iap_acc ON iap_orders(account_id, id)').run();
  ready = true;
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // بدون حروف/ارقام شبیه هم (O/0، I/1)
export function newOrderCode() {
  const b = crypto.getRandomValues(new Uint8Array(10)); let s = '';
  for (let i = 0; i < 10; i++) s += ALPHA[b[i] % ALPHA.length];
  return `MK-${s.slice(0, 5)}-${s.slice(5)}`;
}
/** کد سفارشِ یکتا برای یک ردیف iap_orders (برای سفارش‌های قدیمیِ بدون کد هم ساخته می‌شود) */
export async function ensureCode(db, row) {
  if (row.order_code) return row.order_code;
  for (let i = 0; i < 5; i++) {
    const code = newOrderCode();
    try { await db.prepare('UPDATE iap_orders SET order_code=? WHERE id=? AND order_code IS NULL').bind(code, row.id).run(); }
    catch { continue; }
    const r = await db.prepare('SELECT order_code FROM iap_orders WHERE id=?').bind(row.id).first();
    if (r && r.order_code) { row.order_code = r.order_code; return r.order_code; }
  }
  throw new ApiError(500, 'order_code_failed');
}

const parse = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };
const mask = t => { t = String(t || ''); return t.length > 8 ? '…' + t.slice(-6) : t; };

/** فاکتور آمادهٔ نمایش (کاربر و ادمین) */
export async function invoiceOf(db, row, packs, withToken = false) {
  const code = await ensureCode(db, row);
  const pack = (packs || []).find(p => p.sku === row.sku) || {};
  const tx = await db.prepare('SELECT id,balance_after FROM transactions WHERE account_id=? AND idem_key=?').bind(row.account_id, `iap:${row.provider}:${row.token}`).first();
  const raw = parse(row.raw);
  return {
    order_code: code, provider: row.provider, provider_name: row.provider === 'myket' ? 'مایکت' : row.provider,
    title: 'خرید سکه', sku: row.sku, coins: row.coins, base: pack.coins ?? row.coins, bonus: pack.bonus ?? 0,
    price_toman: pack.priceToman ?? null, status: row.status, created_at: row.created_at,
    balance_after: tx ? tx.balance_after : null, tx_id: tx ? tx.id : null,
    token_hint: mask(row.token), ...(withToken ? { token: row.token, raw } : {}),
  };
}

export async function userOrderRoute(db, me, packs, p, q) {
  await ensureOrders(db);
  let mt;
  if ((mt = p.match(/^\/api\/orders\/([A-Za-z0-9-]{6,32})$/))) {
    const row = await db.prepare('SELECT * FROM iap_orders WHERE account_id=? AND order_code=?').bind(me.id, mt[1].toUpperCase()).first();
    if (!row) throw new ApiError(404, 'order_not_found', 'سفارش پیدا نشد');
    return J({ invoice: await invoiceOf(db, row, packs) });
  }
  if ((mt = p.match(/^\/api\/orders\/tx\/(\d+)$/))) {    // فاکتورِ یک تراکنش (برای تراکنش‌های قدیمی بدون کد)
    const tx = await db.prepare("SELECT idem_key FROM transactions WHERE id=? AND account_id=? AND kind='iap'").bind(+mt[1], me.id).first();
    const m2 = tx && /^iap:([^:]+):(.+)$/.exec(tx.idem_key || ''); if (!m2) throw new ApiError(404, 'order_not_found', 'فاکتوری برای این تراکنش نیست');
    const row = await db.prepare('SELECT * FROM iap_orders WHERE account_id=? AND provider=? AND token=?').bind(me.id, m2[1], m2[2]).first();
    if (!row) throw new ApiError(404, 'order_not_found', 'سفارش پیدا نشد');
    return J({ invoice: await invoiceOf(db, row, packs) });
  }
  return null;
}

export async function adminOrderRoute(db, method, p, q, packs) {
  await ensureOrders(db); let mt;
  if (method === 'GET' && p === '/orders') {
    const s = String(q.get('q') || '').trim(), lim = 30, page = Math.max(0, parseInt(q.get('page') || '0', 10) || 0);
    const where = [], bind = [];
    if (s) {
      const num = /^\d{1,12}$/.test(s) ? idOfUid(+s) : null;
      where.push("(o.order_code LIKE ? ESCAPE '\\' OR o.token LIKE ? ESCAPE '\\' OR a.username LIKE ? ESCAPE '\\' OR a.display_name LIKE ? ESCAPE '\\'" + (num ? ' OR o.account_id=?' : '') + ')');
      const like = `%${s.replace(/[\\%_]/g, c => '\\' + c)}%`; bind.push(like.toUpperCase(), like, like.toLowerCase(), like); if (num) bind.push(num);
    }
    const from = 'FROM iap_orders o JOIN accounts a ON a.id=o.account_id' + (where.length ? ' WHERE ' + where.join(' AND ') : '');
    const total = (await db.prepare(`SELECT COUNT(*) n ${from}`).bind(...bind).first()).n;
    const rows = (await db.prepare(`SELECT o.*, a.username, a.display_name ${from} ORDER BY o.id DESC LIMIT ${lim} OFFSET ${page * lim}`).bind(...bind).all()).results;
    const sum = await db.prepare("SELECT COUNT(*) n, COALESCE(SUM(coins),0) c FROM iap_orders WHERE status='credited'").first();
    const items = [];
    for (const r of rows) { const code = await ensureCode(db, r); const pk = packs.find(x => x.sku === r.sku) || {};
      items.push({ id: r.id, order_code: code, uid: uidOf(r.account_id), username: r.username, display_name: r.display_name, sku: r.sku, coins: r.coins, price_toman: pk.priceToman ?? null, status: r.status, provider: r.provider, created_at: r.created_at, token_hint: mask(r.token) }); }
    return J({ items, total, page, pages: Math.ceil(total / lim), stats: { orders: sum.n, coins: sum.c } });
  }
  if ((mt = p.match(/^\/orders\/(\d+)$/)) && method === 'GET') {
    const row = await db.prepare('SELECT o.*, a.username, a.display_name, a.coins AS acc_coins, a.banned FROM iap_orders o JOIN accounts a ON a.id=o.account_id WHERE o.id=?').bind(+mt[1]).first();
    if (!row) throw new ApiError(404, 'not_found');
    const inv = await invoiceOf(db, row, packs, true);
    const others = (await db.prepare('SELECT id,order_code,sku,coins,created_at FROM iap_orders WHERE account_id=? AND id<>? ORDER BY id DESC LIMIT 10').bind(row.account_id, row.id).all()).results;
    return J({ invoice: inv, account: { uid: uidOf(row.account_id), username: row.username, display_name: row.display_name, coins: row.acc_coins, banned: !!row.banned }, others });
  }
  return null;
}
