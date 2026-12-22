// سیستم پشتیبانی: تیکت + پیام + عکس. هم برای کاربر (api.js) و هم برای ادمین (admin.js)
import { ApiError, J, body, now, uidOf, idOfUid } from './util.js';
import { rateLimit } from './auth.js';

export const CATEGORIES = {
  finance: { label: 'مالی', icon: '💰', desc: 'سکه، موجودی، تراکنش یا مشکل مالی حساب' },
  bug: { label: 'گزارش باگ', icon: '🐞', desc: 'اشکال در بازی، قفل شدن یا رفتار عجیب' },
  payment: { label: 'خرید ناموفق', icon: '🧾', desc: 'پول کسر شد ولی سکه یا کشور نیامد' },
  password: { label: 'فراموشی رمز عبور', icon: '🔑', desc: 'درخواست بازیابی یا تغییر رمز حساب' },
};
export const STATUSES = {
  new: 'در انتظار بررسی', reviewing: 'در حال بررسی', waiting: 'منتظر پاسخ شما', answered: 'پاسخ داده شد', closed: 'بسته شده',
};
export const LIMITS = { TEXT_MSGS: 2, IMG_MSGS: 2, TEXT_LEN: 600, IMG_CHARS: 460_000, TICKETS_PER_DAY: 6 };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS support_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, category TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
    priority INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    last_user_at INTEGER NOT NULL DEFAULT 0, last_admin_at INTEGER NOT NULL DEFAULT 0, closed_at INTEGER NOT NULL DEFAULT 0,
    user_read INTEGER NOT NULL DEFAULT 0, admin_read INTEGER NOT NULL DEFAULT 0, rating INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS idx_st_acc ON support_tickets(account_id, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_st_status ON support_tickets(status, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS support_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL DEFAULT '',
    image TEXT, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sm_t ON support_messages(ticket_id, id)`,
];
let ready = false;
export async function ensureSupport(db) { if (ready) return; await db.batch(SCHEMA.map(q => db.prepare(q))); ready = true; }

const BAD = ['کیر', 'کون', 'جنده', 'گاییدم', 'گایید', 'کسکش', 'کصکش', 'کس ننه', 'کسننه', 'مادرجنده', 'حرومزاده', 'حرامزاده', 'بیناموس', 'پدرسگ', 'پدر سگ', 'عوضی', 'کصافت', 'fuck', 'shit', 'bitch', 'asshole'];
const norm = s => String(s).normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200d\u200e\u200f_\-.*]+/g, '').toLowerCase();
export const hasProfanity = t => { const n = norm(t); return BAD.some(w => n.includes(norm(w))); };

const VISIBLE_USER = "('user','admin','system')";
const ticketRow = (t, extra = {}) => ({
  id: t.id, category: t.category, category_label: (CATEGORIES[t.category] || {}).label || t.category, icon: (CATEGORIES[t.category] || {}).icon || '🎧',
  status: t.status, status_label: STATUSES[t.status] || t.status, priority: t.priority, created_at: t.created_at, updated_at: t.updated_at,
  closed_at: t.closed_at, rating: t.rating, ...extra,
});
async function roundQuota(db, tid) {
  const last = (await db.prepare("SELECT COALESCE(MAX(id),0) n FROM support_messages WHERE ticket_id=? AND sender='admin'").bind(tid).first()).n;
  const r = await db.prepare("SELECT COALESCE(SUM(CASE WHEN image IS NULL THEN 1 ELSE 0 END),0) t, COALESCE(SUM(CASE WHEN image IS NOT NULL THEN 1 ELSE 0 END),0) i FROM support_messages WHERE ticket_id=? AND sender='user' AND id>?").bind(tid, last).first();
  return { text_used: r.t, text_max: LIMITS.TEXT_MSGS, img_used: r.i, img_max: LIMITS.IMG_MSGS };
}
const msgRow = m => ({ id: m.id, sender: m.sender, text: m.text, image: m.image || null, at: m.created_at });
const validImage = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= LIMITS.IMG_CHARS;

async function getOwn(db, me, id) {
  const t = await db.prepare('SELECT * FROM support_tickets WHERE id=? AND account_id=?').bind(id, me).first();
  if (!t) throw new ApiError(404, 'not_found', 'گفتگو پیدا نشد');
  return t;
}
export async function supportUnread(db, me) {
  try { await ensureSupport(db); return (await db.prepare("SELECT COUNT(*) n FROM support_tickets t WHERE t.account_id=? AND EXISTS (SELECT 1 FROM support_messages m WHERE m.ticket_id=t.id AND m.sender='admin' AND m.id>t.user_read)").bind(me).first()).n; } catch { return 0; }
}

// ================= مسیرهای کاربر =================
export async function supportRoute(req, env, url, me) {
  const db = env.DB, m = req.method, p = url.pathname.replace(/^\/api\/support/, '') || '/', q = url.searchParams; let mt;
  await ensureSupport(db);
  if (m === 'GET' && p === '/overview') {
    const rows = (await db.prepare('SELECT * FROM support_tickets WHERE account_id=? ORDER BY id DESC LIMIT 60').bind(me.id).all()).results;
    const unread = async t => (await db.prepare("SELECT COUNT(*) n FROM support_messages WHERE ticket_id=? AND sender='admin' AND id>?").bind(t.id, t.user_read).first()).n;
    const act = rows.find(t => t.status !== 'closed') || null;
    const hist = rows.filter(t => t.status === 'closed');
    const histOut = []; for (const t of hist) histOut.push(ticketRow(t, { unread: await unread(t) }));
    return J({ categories: Object.entries(CATEGORIES).map(([id, c]) => ({ id, ...c })), statuses: STATUSES, limits: LIMITS,
      active: act ? ticketRow(act, { unread: await unread(act) }) : null, history: histOut });
  }
  if (m === 'POST' && p === '/tickets') {
    const b = await body(req), cat = String(b.category || '');
    if (!CATEGORIES[cat]) throw new ApiError(400, 'bad_category', 'موضوع نامعتبر است');
    if (b.accepted_rules !== true) throw new ApiError(400, 'rules', 'برای ادامه باید قوانین را بپذیرید');
    const act = await db.prepare("SELECT * FROM support_tickets WHERE account_id=? AND status<>'closed' ORDER BY id DESC LIMIT 1").bind(me.id).first();
    if (act) {
      const n = (await db.prepare("SELECT COUNT(*) n FROM support_messages WHERE ticket_id=? AND sender='user'").bind(act.id).first()).n;
      if (!n) { await db.prepare('UPDATE support_tickets SET category=?,updated_at=? WHERE id=?').bind(cat, now(), act.id).run(); return J({ ticket: ticketRow({ ...act, category: cat }), reused: true }); }
      throw new ApiError(409, 'active_exists', 'گفتگوی قبلی شما هنوز باز است؛ تا بسته نشود گفتگوی جدید نمی‌توانید بسازید');
    }
    await rateLimit(db, 'sup:' + me.id, LIMITS.TICKETS_PER_DAY, 86400_000);
    const t = now(), r = await db.prepare('INSERT INTO support_tickets(account_id,category,status,created_at,updated_at) VALUES(?,?,?,?,?)').bind(me.id, cat, 'new', t, t).run();
    const id = r.meta.last_row_id;
    await db.prepare("INSERT INTO support_messages(ticket_id,sender,text,created_at) VALUES(?,?,?,?)").bind(id, 'system', 'گفتگو با موضوع «' + CATEGORIES[cat].label + '» ایجاد شد. قوانین گفتگو پذیرفته شد.', t).run();
    return J({ ticket: ticketRow({ id, account_id: me.id, category: cat, status: 'new', priority: 0, created_at: t, updated_at: t, closed_at: 0, rating: 0 }) }, 201);
  }
  if ((mt = p.match(/^\/tickets\/(\d+)$/)) && m === 'GET') {
    const t = await getOwn(db, me.id, +mt[1]), after = Math.max(0, +q.get('after') || 0);
    const rows = (await db.prepare(`SELECT * FROM support_messages WHERE ticket_id=? AND sender IN ${VISIBLE_USER} AND id>? ORDER BY id LIMIT 200`).bind(t.id, after).all()).results;
    const lastAdmin = (await db.prepare("SELECT COALESCE(MAX(id),0) n FROM support_messages WHERE ticket_id=? AND sender='admin'").bind(t.id).first()).n;
    if (lastAdmin > t.user_read) await db.prepare('UPDATE support_tickets SET user_read=? WHERE id=?').bind(lastAdmin, t.id).run();
    return J({ ticket: ticketRow(t), messages: rows.map(msgRow), quota: await roundQuota(db, t.id), locked: t.status === 'closed' });
  }
  if ((mt = p.match(/^\/tickets\/(\d+)\/messages$/)) && m === 'POST') {
    const t = await getOwn(db, me.id, +mt[1]); if (t.status === 'closed') throw new ApiError(409, 'closed', 'این گفتگو بسته شده است');
    const b = await body(req, 600_000), qt = await roundQuota(db, t.id), text = String(b.text ?? '').replace(/\s+\n/g, '\n').trim();
    let image = null;
    if (b.image) {
      if (!validImage(b.image)) throw new ApiError(400, 'bad_image', 'عکس نامعتبر یا بزرگ‌تر از حد مجاز است');
      if (qt.img_used >= qt.img_max) throw new ApiError(429, 'img_limit', `فقط ${LIMITS.IMG_MSGS} عکس می‌توانید بفرستید؛ منتظر پاسخ پشتیبانی بمانید`);
      image = b.image;
    } else {
      if (text.length < 3) throw new ApiError(400, 'short', 'پیام خیلی کوتاه است'); if (text.length > LIMITS.TEXT_LEN) throw new ApiError(400, 'long', `پیام حداکثر ${LIMITS.TEXT_LEN} حرف باشد`);
      if (qt.text_used >= qt.text_max) throw new ApiError(429, 'msg_limit', `فقط ${LIMITS.TEXT_MSGS} پیام می‌توانید بفرستید؛ منتظر پاسخ پشتیبانی بمانید`);
    }
    if (text && hasProfanity(text)) throw new ApiError(400, 'profanity', 'استفاده از الفاظ نامناسب مجاز نیست؛ پیام را اصلاح کنید');
    const tt = now();
    await db.batch([
      db.prepare('INSERT INTO support_messages(ticket_id,sender,text,image,created_at) VALUES(?,?,?,?,?)').bind(t.id, 'user', image ? '' : text, image, tt),
      db.prepare("UPDATE support_tickets SET updated_at=?1,last_user_at=?1,status=CASE WHEN status IN ('answered','waiting') THEN 'new' ELSE status END WHERE id=?2").bind(tt, t.id),
    ]);
    return J({ ok: true, quota: await roundQuota(db, t.id) }, 201);
  }
  if ((mt = p.match(/^\/tickets\/(\d+)\/rate$/)) && m === 'POST') {
    const t = await getOwn(db, me.id, +mt[1]); if (t.status !== 'closed') throw new ApiError(409, 'not_closed', 'بعد از بسته شدن گفتگو می‌توانید امتیاز بدهید');
    const s = Math.min(5, Math.max(1, Math.trunc(+(await body(req)).stars) || 0)); if (!s) throw new ApiError(400, 'bad_stars');
    await db.prepare('UPDATE support_tickets SET rating=? WHERE id=?').bind(s, t.id).run(); return J({ ok: true, rating: s });
  }
  throw new ApiError(404, 'not_found');
}

// ================= مسیرهای ادمین =================
const userInfo = (a, cut) => a ? { uid: uidOf(a.id), display_name: a.display_name, username: a.username, coins: a.coins, games: a.games, wins: a.wins, banned: !!a.banned, created_at: a.created_at, last_seen: a.last_seen, online: a.last_seen > cut } : null;
export async function adminSupport(db, req, p, q, log, cut) {
  await ensureSupport(db); const m = req.method; let mt;
  if (m === 'GET' && p === '/support/stats') {
    const one = async (sql, ...a) => (await db.prepare(sql).bind(...a).first()).n;
    const byCat = (await db.prepare("SELECT category c, COUNT(*) n FROM support_tickets WHERE status<>'closed' GROUP BY category").all()).results;
    return J({
      waiting: await one("SELECT COUNT(*) n FROM support_tickets t WHERE status<>'closed' AND last_user_at>last_admin_at AND EXISTS (SELECT 1 FROM support_messages m WHERE m.ticket_id=t.id AND m.sender='user')"),
      open: await one("SELECT COUNT(*) n FROM support_tickets WHERE status<>'closed'"), closed: await one("SELECT COUNT(*) n FROM support_tickets WHERE status='closed'"),
      avg_rating: (await db.prepare('SELECT ROUND(AVG(rating),1) n FROM support_tickets WHERE rating>0').first()).n || 0, by_category: byCat,
    });
  }
  if (m === 'GET' && p === '/support/tickets') {
    const view = q.get('view') || 'open', cat = q.get('cat') || '', st = q.get('status') || '', s = String(q.get('q') || '').trim(), where = [], bind = [];
    where.push(view === 'closed' ? "t.status='closed'" : "t.status<>'closed'");
    if (view !== 'closed') where.push("EXISTS (SELECT 1 FROM support_messages m WHERE m.ticket_id=t.id AND m.sender='user')");   // گفتگوی خالی نمایش داده نمی‌شود
    if (CATEGORIES[cat]) { where.push('t.category=?'); bind.push(cat); }
    if (STATUSES[st]) { where.push('t.status=?'); bind.push(st); }
    if (s) { if (/^\d+$/.test(s) && +s > 10_000_000) { where.push('t.account_id=?'); bind.push(idOfUid(s)); } else { where.push('(a.username_key LIKE ? OR a.display_key LIKE ?)'); const k = '%' + s.toLowerCase().replace(/[%_]/g, '') + '%'; bind.push(k, k); } }
    const rows = (await db.prepare(`SELECT t.*,a.display_name,a.username,
        (SELECT text FROM support_messages m WHERE m.ticket_id=t.id AND m.sender IN ('user','admin') ORDER BY m.id DESC LIMIT 1) last_text,
        (SELECT image IS NOT NULL FROM support_messages m WHERE m.ticket_id=t.id AND m.sender IN ('user','admin') ORDER BY m.id DESC LIMIT 1) last_img,
        (SELECT sender FROM support_messages m WHERE m.ticket_id=t.id AND m.sender IN ('user','admin') ORDER BY m.id DESC LIMIT 1) last_sender,
        (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id=t.id AND m.sender='user') n_user
      FROM support_tickets t JOIN accounts a ON a.id=t.account_id WHERE ${where.join(' AND ')}
      ORDER BY ${view === 'closed' ? 't.closed_at DESC' : "(t.last_user_at>t.last_admin_at) DESC, t.priority DESC, t.last_user_at ASC"} LIMIT 120`).bind(...bind).all()).results;
    return J({ tickets: rows.map(t => ticketRow(t, { uid: uidOf(t.account_id), display_name: t.display_name, username: t.username, awaiting: t.last_user_at > t.last_admin_at, last_text: t.last_text || '', last_img: !!t.last_img, last_sender: t.last_sender, n_user: t.n_user })) });
  }
  if ((mt = p.match(/^\/support\/tickets\/(\d+)$/)) && m === 'GET') {
    const t = await db.prepare('SELECT * FROM support_tickets WHERE id=?').bind(+mt[1]).first(); if (!t) throw new ApiError(404, 'not_found', 'گفتگو پیدا نشد');
    const after = Math.max(0, +q.get('after') || 0);
    const msgs = (await db.prepare('SELECT * FROM support_messages WHERE ticket_id=? AND id>? ORDER BY id LIMIT 300').bind(t.id, after).all()).results;
    const lastUser = (await db.prepare("SELECT COALESCE(MAX(id),0) n FROM support_messages WHERE ticket_id=? AND sender='user'").bind(t.id).first()).n;
    if (lastUser > t.admin_read) await db.prepare('UPDATE support_tickets SET admin_read=? WHERE id=?').bind(lastUser, t.id).run();
    const a = await db.prepare('SELECT * FROM accounts WHERE id=?').bind(t.account_id).first();
    const prev = (await db.prepare('SELECT id,category,status,created_at,rating FROM support_tickets WHERE account_id=? AND id<>? ORDER BY id DESC LIMIT 8').bind(t.account_id, t.id).all()).results.map(x => ticketRow(x));
    const imgs = (await db.prepare("SELECT COUNT(*) n FROM support_messages WHERE ticket_id=? AND image IS NOT NULL").bind(t.id).first()).n;
    return J({ ticket: ticketRow(t, { awaiting: t.last_user_at > t.last_admin_at }), user: userInfo(a, cut), messages: msgs.map(x => ({ ...msgRow(x) })), quota: await roundQuota(db, t.id), previous: prev, images: imgs, statuses: STATUSES });
  }
  if ((mt = p.match(/^\/support\/tickets\/(\d+)\/(reply|status|note|priority|reopen)$/)) && m === 'POST') {
    const t = await db.prepare('SELECT * FROM support_tickets WHERE id=?').bind(+mt[1]).first(); if (!t) throw new ApiError(404, 'not_found', 'گفتگو پیدا نشد');
    const act = mt[2], b = await body(req), tt = now(), T = '#' + t.id;
    const sys = (txt) => db.prepare("INSERT INTO support_messages(ticket_id,sender,text,created_at) VALUES(?,?,?,?)").bind(t.id, 'system', txt, tt);
    if (act === 'reply') {
      if (t.status === 'closed') throw new ApiError(409, 'closed', 'گفتگو بسته است؛ ابتدا آن را باز کنید');
      const text = String(b.text ?? '').trim().slice(0, 1500); if (text.length < 1) throw new ApiError(400, 'empty', 'متن پاسخ خالی است');
      const ns = ['answered', 'waiting', 'reviewing'].includes(b.status) ? b.status : 'answered', stm = [
        db.prepare("INSERT INTO support_messages(ticket_id,sender,text,created_at) VALUES(?,?,?,?)").bind(t.id, 'admin', text, tt),
        db.prepare('UPDATE support_tickets SET status=?1,updated_at=?2,last_admin_at=?2 WHERE id=?3').bind(ns, tt, t.id)];
      await db.batch(stm); await log('support_reply', T, { status: ns }); return J({ ok: true, status: ns });
    }
    if (act === 'note') { const text = String(b.text ?? '').trim().slice(0, 500); if (!text) throw new ApiError(400, 'empty'); await db.prepare("INSERT INTO support_messages(ticket_id,sender,text,created_at) VALUES(?,?,?,?)").bind(t.id, 'note', text, tt).run(); return J({ ok: true }); }
    if (act === 'priority') { const v = Math.min(2, Math.max(0, Math.trunc(+b.priority) || 0)); await db.prepare('UPDATE support_tickets SET priority=? WHERE id=?').bind(v, t.id).run(); return J({ ok: true, priority: v }); }
    if (act === 'status') {
      const ns = String(b.status || ''); if (!STATUSES[ns] || ns === 'new') throw new ApiError(400, 'bad_status', 'وضعیت نامعتبر است');
      const stm = [db.prepare('UPDATE support_tickets SET status=?1,updated_at=?2,closed_at=?3 WHERE id=?4').bind(ns, tt, ns === 'closed' ? tt : 0, t.id),
        sys(ns === 'closed' ? 'پشتیبانی این گفتگو را بست و به تاریخچه منتقل شد. اگر مشکل دیگری دارید، گفتگوی جدید بسازید.' : 'وضعیت گفتگو: «' + STATUSES[ns] + '»')];
      await db.batch(stm); await log(ns === 'closed' ? 'support_close' : 'support_status', T, { status: ns }); return J({ ok: true, status: ns });
    }
    if (act === 'reopen') {
      if (t.status !== 'closed') throw new ApiError(409, 'not_closed');
      if (await db.prepare("SELECT 1 x FROM support_tickets WHERE account_id=? AND status<>'closed'").bind(t.account_id).first()) throw new ApiError(409, 'active_exists', 'این کاربر گفتگوی باز دیگری دارد');
      await db.batch([db.prepare("UPDATE support_tickets SET status='reviewing',updated_at=?,closed_at=0 WHERE id=?").bind(tt, t.id), sys('گفتگو دوباره باز شد.')]); await log('support_reopen', T, ''); return J({ ok: true });
    }
  }
  throw new ApiError(404, 'not_found');
}
