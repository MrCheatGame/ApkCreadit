// API پنل ادمین — جدا از بازی؛ فقط با کلید ADMIN_KEY (Secret کلودفلر) باز می‌شود
import { ApiError, J, body, now, uidOf, idOfUid, sha256hex, safeEq, hashPassword, rand, b64, nameKey } from './util.js';
import { CFG, COUNTRY_LIST, COUNTRY_MAP, UNITS, COIN_PACKS } from './catalog.js';
import { rateLimit, validateNames } from './auth.js';
import { getFlags, setFlags, cleanStyle, ensureStyle, publicStyle, allStyles } from './style.js';
import { ensureGift, normCode, rewardsText, cleanRewards } from './gift.js';
import { adminSupport } from './support.js';
import { adminOrderRoute } from './orders.js';
import { getCatalog, saveCatalogItem, deleteCatalogItem, saveCatalogConfig } from './catalog-store.js';

const TOKEN_MS = 12 * 3600_000, enc = new TextEncoder();
export const ADMIN_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS server_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
];
let ready = false;
async function ensure(db) { if (ready) return; await db.batch(ADMIN_SCHEMA.map(q => db.prepare(q))); await ensureGift(db); await ensureStyle(db); ready = true; }

// ---- تنظیمات سرور (تعمیر/اعلان) ----
export async function getSettings(db) {
  await ensure(db);
  const rows = (await db.prepare('SELECT k,v FROM server_settings').all()).results, o = {}; for (const r of rows) o[r.k] = r.v;
  return { maintenance: o.maintenance === '1', maintenance_message: o.maintenance_message || 'سرور در حال بروزرسانی است؛ کمی بعد دوباره امتحان کنید', announcement: o.announcement || '' };
}
export async function assertNotMaintenance(db) { const s = await getSettings(db); if (s.maintenance) throw new ApiError(503, 'maintenance', s.maintenance_message); }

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

export async function adminRoute(req, env, url) {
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
  if (m === 'GET' && p === '/catalog') return J(await getCatalog(db, { fresh: true }));
  if (m === 'PUT' && p === '/catalog/cfg') { const b=await body(req), cfg=await saveCatalogConfig(db,b); await log(db,ip,'catalog_cfg','main',b); return J({ok:true,cfg}); }
  if ((mt=p.match(/^\/catalog\/(country|unit|pack)\/([A-Za-z0-9_-]+)$/)) && m === 'PUT') { const b=await body(req), v=await saveCatalogItem(db,mt[1],decodeURIComponent(mt[2]),b); await log(db,ip,'catalog_update',mt[1]+':'+mt[2],b); return J({ok:true,item:v}); }
  if ((mt=p.match(/^\/catalog\/(country|unit|pack)\/([A-Za-z0-9_-]+)$/)) && m === 'DELETE') { const kind=mt[1], id=decodeURIComponent(mt[2]); if(kind==='country' && COUNTRY_LIST.some(c=>c.id===id)) throw new ApiError(400,'base_country','کشورهای اصلی بازی قابل حذف نیستند'); await deleteCatalogItem(db,kind,id); await log(db,ip,'catalog_delete',kind+':'+id,''); return J({ok:true}); }
  if (m === 'POST' && p === '/catalog/unit') { const b=await body(req); const v=await saveCatalogItem(db,'unit',b.id,b); await log(db,ip,'catalog_create','unit:'+v.id,b); return J({ok:true,item:v},201); }
  if (m === 'POST' && p === '/catalog/pack') { const b=await body(req); const v=await saveCatalogItem(db,'pack',b.sku,b); await log(db,ip,'catalog_create','pack:'+v.sku,b); return J({ok:true,item:v},201); }

  // ---------- سفارش‌ها ----------
  if (p === '/orders' || p.startsWith('/orders/')) { const r = await adminOrderRoute(db, m, p, q, (await getCatalog(db)).packs); if (r) return r; }

  // ---------- پشتیبانی ----------
  if (p.startsWith('/support/')) return adminSupport(db, req, p, q, (a, t, d) => log(db, ip, a, t, d), cut);

  // ---------- کاربران ----------
  if (m === 'GET' && p === '/users') {
    const s = String(q.get('q') ?? '').trim(), page = Math.max(0, int(q.get('page'))), per = 30, sort = { new: 'id DESC', wins: 'wins DESC', coins: 'coins DESC', seen: 'last_seen DESC' }[q.get('sort')] || 'id DESC';
    const flt = q.get('filter'), where = [], bind = [];
    if (s) { if (/^\d+$/.test(s) && +s > 10_000_000) { where.push('id=?'); bind.push(idOfUid(s)); } else { where.push('(username_key LIKE ? OR display_key LIKE ?)'); const k = '%' + nameKey(s).replace(/[%_]/g, '') + '%'; bind.push(k, k); } }
    if (flt === 'banned') where.push('banned=1'); if (flt === 'verified') where.push('id IN (SELECT account_id FROM user_flags WHERE verified=1)'); if (flt === 'muted') { where.push('id IN (SELECT account_id FROM user_flags WHERE muted_until>?)'); bind.push(now()); } if (flt === 'online') { where.push('last_seen>?'); bind.push(cut); }
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const tot = (await db.prepare(`SELECT COUNT(*) n FROM accounts ${W}`).bind(...bind).first()).n;
    const rows = (await db.prepare(`SELECT * FROM accounts ${W} ORDER BY ${sort} LIMIT ${per} OFFSET ${page * per}`).bind(...bind).all()).results;
    return J({ total: tot, page, per, users: await allStyles(db).then(st => rows.map(a => ({ ...userRow(a, cut), style: st[uidOf(a.id)] || null }))) });
  }
  if ((mt = p.match(/^\/users\/(\d+)$/)) && m === 'GET') {
    const id = idOfUid(mt[1]), a = await db.prepare('SELECT * FROM accounts WHERE id=?').bind(id).first(); if (!a) throw new ApiError(404, 'not_found', 'کاربر پیدا نشد');
    const owned = (await db.prepare('SELECT item_id,acquired_at FROM owned_items WHERE account_id=? ORDER BY acquired_at DESC').bind(id).all()).results.map(r => ({ id: r.item_id, name: itemName(r.item_id), at: r.acquired_at }));
    const tx = (await db.prepare('SELECT kind,amount,balance_after,title,created_at FROM transactions WHERE account_id=? ORDER BY id DESC LIMIT 25').bind(id).all()).results;
    const ms = (await db.prepare("SELECT m.id,m.mode,m.finished_at,p.result,p.reward,p.country FROM match_players p JOIN matches m ON m.id=p.match_id WHERE p.account_id=? ORDER BY m.created_at DESC LIMIT 10").bind(id).all()).results;
    const al = await db.prepare('SELECT al.name,al.tag,m.role FROM alliance_members m JOIN alliances al ON al.id=m.alliance_id WHERE m.account_id=?').bind(id).first();
    const gifts = (await db.prepare('SELECT code,created_at FROM gift_redemptions WHERE account_id=? ORDER BY created_at DESC').bind(id).all()).results;
    const f = await getFlags(db, id);
    return J({ flags: { style: publicStyle(f), muted_until: f && f.muted_until > now() ? f.muted_until : 0, message: f?.message || '', note: f?.note || '' }, user: { ...userRow(a, cut), duel_wins: a.duel_wins, duel_losses: a.duel_losses, team_wins: a.team_wins, team_losses: a.team_losses }, owned, transactions: tx, matches: ms, alliance: al || null, gifts });
  }
  if ((mt = p.match(/^\/users\/(\d+)\/(\w+)$/)) && m === 'POST') {
    const id = idOfUid(mt[1]), act = mt[2], b = await body(req), a = await db.prepare('SELECT * FROM accounts WHERE id=?').bind(id).first(); if (!a) throw new ApiError(404, 'not_found', 'کاربر پیدا نشد');
    const T = `${a.display_name} (${mt[1]})`, t = now();
    if (act === 'style') { const s = cleanStyle(b); await setFlags(db, id, s); await log(db, ip, 'style', T, s); return J({ ok: true }); }
    if (act === 'mute') { const h = Math.min(8760, Math.max(0, int(b.hours))); await setFlags(db, id, { muted_until: h ? t + h * 3600_000 : 0 }); await log(db, ip, h ? 'mute' : 'unmute', T, { hours: h }); return J({ ok: true }); }
    if (act === 'message') { const text = String(b.text || '').trim().slice(0, 300); await setFlags(db, id, { message: text, message_id: text ? t : 0 }); await log(db, ip, 'message', T, { text }); return J({ ok: true }); }
    if (act === 'note') { await setFlags(db, id, { note: String(b.text || '').trim().slice(0, 300) }); await log(db, ip, 'note', T, ''); return J({ ok: true }); }
    if (act === 'coins') {
      const d = int(b.delta); if (!d || Math.abs(d) > 1_000_000_000) throw new ApiError(400, 'bad_amount', 'مقدار نامعتبر است');
      if (a.coins + d < 0) throw new ApiError(400, 'negative', 'موجودی نمی‌تواند منفی شود');
      await db.batch([
        db.prepare("INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,created_at) VALUES(?,?,?,?,?,?,?)").bind(id, 'admin', d, a.coins + d, String(b.note || 'تغییر توسط ادمین').slice(0, 80), '{}', t),
        db.prepare('UPDATE accounts SET coins=coins+? WHERE id=? AND coins+?>=0').bind(d, id, d)]);
      await log(db, ip, 'coins', T, { delta: d, note: b.note }); return J({ ok: true, coins: a.coins + d });
    }
    if (act === 'items') {
      const add = await cleanRewards(db, b.add || []), rem = await cleanRewards(db, b.remove || []);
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
    const coins = int(b.coins), rewards = await cleanRewards(db, b.rewards || []), maxU = int(b.max_uses), exp = int(b.expires_at);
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
    if ('coins' in b || 'rewards' in b) { const c = 'coins' in b ? int(b.coins) : g.coins, r = 'rewards' in b ? await cleanRewards(db, b.rewards) : JSON.parse(g.rewards || '[]'); if (c < 0 || (!c && !r.length)) throw new ApiError(400, 'empty', 'حداقل یک جایزه لازم است'); set.push('coins=?', 'rewards=?'); bind.push(c, JSON.stringify(r)); }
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
