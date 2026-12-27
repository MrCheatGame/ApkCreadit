import { ApiError, J, body, now, nameKey, uidOf, idOfUid, UID_BASE } from './util.js';
import { CFG as BASE_CFG, CFG, ability, itemKey } from './catalog.js';
import * as auth from './auth.js';
import { credit, purchase } from './wallet.js';
import { verifyMyket } from './iap.js';
import { ensureOrders, newOrderCode, ensureCode, invoiceOf, userOrderRoute } from './orders.js';
import { allStyles, getFlags, mutedUntil, setFlags } from './style.js';
import { redeemGift } from './gift.js';
import { adminRoute, assertNotMaintenance, getSettings } from './admin.js';
import { getCatalog } from './catalog-store.js';
import { supportRoute, supportUnread } from './support.js';

function catalogView(catalog) {
  const COUNTRY_LIST = catalog.countries.filter(c => c.active !== false);
  const COUNTRY_MAP = Object.fromEntries(COUNTRY_LIST.map(c => [c.id, c]));
  const UNITS = Object.fromEntries(catalog.units.filter(u => u.active !== false).map(u => [u.id, u]));
  const COIN_PACKS = catalog.packs.filter(x => x.active !== false);
  const CFG = { ...BASE_CFG, START_COINS: catalog.cfg.start_coins ?? BASE_CFG.START_COINS, ALLIANCE_COST: catalog.cfg.alliance_cost ?? BASE_CFG.ALLIANCE_COST, REWARD: { ...BASE_CFG.REWARD, ...(catalog.cfg.reward || {}) } };
  return { COUNTRY_LIST, COUNTRY_MAP, UNITS, COIN_PACKS, CFG };
}
const onlineCut = () => now() - CFG.ONLINE_WINDOW_MS;
const int = (v, d = 0) => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? d : Math.trunc(+v);

export async function getProfile(db, id) {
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
export async function unlockedCountries(db, accId) {
  const catalog = await getCatalog(db);
  const own = (await db.prepare("SELECT item_id FROM owned_items WHERE account_id=? AND item_id LIKE 'country:%'").bind(accId).all()).results.map(r => r.item_id.slice(8));
  return new Set([...catalog.countries.filter(c => c.free && c.active !== false).map(c => c.id), ...own]);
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

export async function route(req, env, url, ctx) {
  const db = env.DB, m = req.method, p = url.pathname, ip = req.headers.get('cf-connecting-ip') || 'local';
  // کاتالوگ فقط وقتی لازم است خوانده می‌شود (بررسی خودکار، دوستان، چت و ... به آن دست نمی‌زنند)
  let _cat; const cat = async ({ fresh = false } = {}) => (!fresh && _cat) || (_cat = catalogView(await getCatalog(db, { fresh })));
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
    const f = await getFlags(db, me.id);
    return J({ coins: c.coins, notice: f && f.message ? { id: f.message_id, text: f.message } : null });
  }
  if (m === 'GET' && p === '/api/styles') return J({ styles: await allStyles(db) });
  if (m === 'POST' && p === '/api/notice/ack') {
    const f = await getFlags(db, me.id);
    if (f && f.message_id === int((await body(req)).id)) await setFlags(db, me.id, { message: '', message_id: 0 });
    return J({ ok: true });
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
    return J({ friend_requests: fr, lobby_invites: li, alliance_invites: ai, support_unread: await supportUnread(db, me.id) });
  }

  if (p.startsWith('/api/support/')) return supportRoute(req, env, url, me);

  // ---------- کاتالوگ و فروشگاه ----------
  if (m === 'GET' && p === '/api/catalog') {
    const { COUNTRY_LIST, UNITS, COIN_PACKS, CFG } = await cat();
    return J({
      countries: COUNTRY_LIST,
      units: Object.values(UNITS), packs: COIN_PACKS, iap_provider: env.IAP_PROVIDER || 'myket', iap_enabled: env.IAP_ENABLED === '1',
      cfg: { alliance_cost: CFG.ALLIANCE_COST, reward: CFG.REWARD, pick_seconds: CFG.PICK_SECONDS, turn_seconds: CFG.TURN_SECONDS, game_seconds: CFG.GAME_SECONDS },
    });
  }
  let mt;
  if (m === 'GET' && (mt = p.match(/^\/api\/shop\/country\/([A-Z]{3})$/))) {
    const { COUNTRY_MAP, UNITS } = await cat();
    const c = COUNTRY_MAP[mt[1]]; if (!c) throw new ApiError(404, 'not_found');
    return J({ country: c, abilities: ability(c), units: Object.values(UNITS).filter(u => u.only === c.id || u.countries?.includes(c.id)), general_units: Object.values(UNITS).filter(u => !u.only && !u.countries) });
  }
  if (m === 'POST' && p === '/api/shop/purchase') {
    const b = await body(req);
    const country = b.country ? String(b.country) : null;
    const unitIds = [...new Set(Array.isArray(b.units) ? b.units.map(String) : [])];
    const idem = String(b.idem || '').slice(0, 64); if (!idem) throw new ApiError(400, 'idem_required');
    const { COUNTRY_MAP, UNITS } = await cat({ fresh: true });   // خرید: قیمت همیشه مستقیم از دیتابیس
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
      if (u.countries && !u.countries.some(k => owned.has(itemKey('country', k)) || (ctry && ctry.id === k) || COUNTRY_MAP[k]?.free)) throw new ApiError(400, 'need_country', `برای ${u.name} ابتدا باید ${u.countries.map(k => COUNTRY_MAP[k]?.name || k).join(' یا ')} را داشته باشید`);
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
    const { COIN_PACKS } = await cat({ fresh: true });
    const pack = COIN_PACKS.find(x => x.sku === b.sku); if (!pack) throw new ApiError(400, 'bad_sku');
    const tokenStr = String(b.purchaseToken || '').slice(0, 300); if (!tokenStr) throw new ApiError(400, 'no_token');
    const provider = env.IAP_PROVIDER || 'myket';
    if (env.IAP_ENABLED !== '1') throw new ApiError(503, 'iap_disabled', 'خرید سکه هنوز فعال نشده است');
    await ensureOrders(db);
    const idem = `iap:${provider}:${tokenStr}`;
    const done = async (row, dup) => {   // اگر وسط کار قطع شده باشد، واریزِ هم‌کلید (idem) دوباره امن انجام می‌شود
      const code = await ensureCode(db, row);
      await credit(db, me.id, row.coins, 'iap', `خرید ${row.coins.toLocaleString('fa-IR')} سکه · ${code}`, idem, { sku: row.sku, order_code: code, price_toman: pack.priceToman, bonus: pack.bonus });
      return J({ ok: true, coins: dup ? 0 : row.coins, duplicate: dup, order_code: code, invoice: await invoiceOf(db, row, COIN_PACKS), profile: await getProfile(db, me.id) });
    };
    const ex = await db.prepare('SELECT * FROM iap_orders WHERE provider=? AND token=?').bind(provider, tokenStr).first();
    if (ex) { if (ex.account_id !== me.id) throw new ApiError(409, 'token_used'); return done(ex, true); }
    const v = await verifyMyket(env, pack.sku, tokenStr);   // با سرور مایکت راستی‌آزمایی می‌شود
    if (!v.valid) throw new ApiError(402, 'invalid_purchase', 'خرید معتبر نیست');
    const coins = pack.coins + pack.bonus, code = newOrderCode();
    try { await db.prepare('INSERT INTO iap_orders(account_id,provider,sku,token,coins,status,created_at,raw,order_code) VALUES(?,?,?,?,?,?,?,?,?)').bind(me.id, provider, pack.sku, tokenStr, coins, 'credited', now(), JSON.stringify(v.raw || {}).slice(0, 2000), code).run(); }
    catch (e) { const row = await db.prepare('SELECT * FROM iap_orders WHERE provider=? AND token=?').bind(provider, tokenStr).first(); if (row && row.account_id === me.id) return done(row, true); throw e; }
    const row = await db.prepare('SELECT * FROM iap_orders WHERE provider=? AND token=?').bind(provider, tokenStr).first();
    return done(row, false);
  }
  {  // فاکتور سفارش‌ها (فقط حساب خود کاربر)
    const o = p.startsWith('/api/orders/') ? await userOrderRoute(db, me, (await cat()).COIN_PACKS, p, q) : null; if (o) return o;
  }
  // فقط برای تست؛ در محیط واقعی DEV_GRANTS تنظیم نمی‌شود
  if (m === 'POST' && p === '/api/dev/grant' && env.DEV_GRANTS === '1') {
    const amt = Math.min(100000, Math.max(1, int((await body(req)).amount, 1000)));
    await credit(db, me.id, amt, 'dev', 'سکهٔ آزمایشی', null, {}); return J({ profile: await getProfile(db, me.id) });
  }
  if (m === 'GET' && p === '/api/transactions') {
    const before = int(q.get('before'), 9e15), lim = Math.min(50, Math.max(1, int(q.get('limit'), 30)));
    const rows = (await db.prepare('SELECT id,kind,amount,balance_after,title,created_at FROM transactions WHERE account_id=? AND id<? ORDER BY id DESC LIMIT ?').bind(me.id, before, lim).all()).results;
    for (const t of rows) if (t.kind === 'iap') { const m2 = /·\s*(MK-[A-Z0-9-]+)\s*$/.exec(t.title || ''); t.order_code = m2 ? m2[1] : null; t.invoice = true; }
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
    const r = await myAllianceRole(db, me.id), { CFG } = await cat();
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
    const t = now(), cost = (await cat({ fresh: true })).CFG.ALLIANCE_COST;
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
        const rows = (await db.prepare('SELECT g.id,g.text,g.created_at,g.account_id+10000000 uid,a.display_name FROM alliance_messages g JOIN accounts a ON a.id=g.account_id WHERE g.alliance_id=? AND g.id>? ORDER BY g.id DESC LIMIT 50').bind(aid, after).all()).results;
        return J({ messages: rows.reverse() });
      }
      const text = String((await body(req)).text ?? '').trim().slice(0, 300); if (!text) throw new ApiError(400, 'empty');
      if (await mutedUntil(db, me.id)) throw new ApiError(403, 'muted', 'چت شما توسط مدیریت موقتاً بسته شده است');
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
  // نسخهٔ قدیمی برنامه با قوانین نوبت تیمی سازگار نیست
  if ((p === '/api/mm/ws' || /^\/api\/(lobby|match)\/[\w-]+\/ws$/.test(p)) && !(Number(url.searchParams.get('v')) >= CFG.PROTO)) throw new ApiError(426, 'update_required', 'برای بازی آنلاین، برنامه را به‌روزرسانی کنید');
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
