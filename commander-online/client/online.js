/* ===== فرمانده جهان — بخش آنلاین (کلاینت) =====
   تنظیمات قابل تغییر قبل از بارگذاری: window.ONLINE_API_BASE ، window.ONLINE_RATE_URL
   پل پرداخت (برنامهٔ اندروید/مایکت): window.CommanderPay.purchase(sku) → Promise<{purchaseToken}>        */
(function () {
'use strict';
if (window.__onl) return; window.__onl = 1;
const API = (window.ONLINE_API_BASE || 'https://test-server.invalid' /* نسخهٔ تست: به سرور اصلی وصل نمی‌شود */).replace(/\/$/, '');
const RATE_PKG = window.ONLINE_APP_PACKAGE || 'ir.farmande_word';   // شناسهٔ بستهٔ برنامه در مایکت
const RATE_URL = window.ONLINE_RATE_URL || '';
// باز کردن لینک myket:// از داخل iframe پنهان: اگر WebView لینک را نشناخت، صفحهٔ بازی با خطا عوض نمی‌شود
function openMyket(path) {
  try { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none'; f.src = 'myket://' + path; document.body.appendChild(f); setTimeout(() => f.remove(), 2500); } catch {}
}
// پل پرداخت مایکت: برنامهٔ اندروید یک شیء MyketBilling (JavascriptInterface) می‌دهد؛ این‌جا به CommanderPay تبدیل می‌شود.
// هر تابع بومی آخرین آرگومانش callbackId است و نتیجه را با window.__myketCb(id, jsonString) برمی‌گرداند.
(function () {
  if (window.CommanderPay || !window.MyketBilling) return;
  const cbs = {}; let n = 0;
  window.__myketCb = (id, json) => { const f = cbs[id]; if (!f) return; delete cbs[id]; let r; try { r = JSON.parse(json); } catch { r = { ok: false, error: 'bad_response' }; } f(r); };
  const call = (fn, ...args) => new Promise((res, rej) => {
    const id = 'c' + (++n), t = setTimeout(() => { delete cbs[id]; rej(new Error('پاسخی از مایکت دریافت نشد')); }, 600000);
    cbs[id] = r => { clearTimeout(t); res(r); };
    try { window.MyketBilling[fn](...args, id); } catch (e) { clearTimeout(t); delete cbs[id]; rej(e); }
  });
  window.CommanderPay = {
    purchase: sku => call('purchase', String(sku)).then(r => { if (r.ok) return r; if (r.cancelled) return null; throw new Error(r.message || 'پرداخت انجام نشد'); }),
    setSkus: list => { try { window.MyketBilling.setSkus((list || []).join(',')); } catch (e) {} },
    consume: token => call('consume', String(token)),
    pending: () => call('pending').then(r => (r.ok && r.items) || []),
  };
})();
let _updChecked = false;
function checkMyketUpdate() {   // مایکت ۹.۸.۹ به بعد: اگر نسخهٔ جدید باشد خودش دیالوگ به‌روزرسانی نشان می‌دهد
  if (_updChecked || !/Android/i.test(navigator.userAgent || '')) return; _updChecked = true;
  setTimeout(() => openMyket('check-update?id=' + encodeURIComponent(RATE_PKG)), 2500);
}
const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const fa = n => Math.round(Number(n) || 0).toLocaleString('fa-IR');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());

const S = { token: LS.get('cmdr_token') || '', me: null, cat: null, stack: [], notif: null, timers: [] };
window.__onlState = S;
let root, drawerOpen = false;

/* ---------- شبکه ---------- */
async function api(method, path, body) {
  let r;
  try { r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(S.token ? { authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw Object.assign(new Error('ارتباط با سرور برقرار نشد؛ اینترنت را بررسی کنید'), { code: 'network' }); }
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) { if (r.status === 401 && S.me) { logoutLocal(); } throw Object.assign(new Error(j.message || 'خطا'), { code: j.error || 'error', status: r.status }); }
  return j;
}
const wsUrl = path => { const base = API || location.origin; return base.replace(/^http/, 'ws') + path + (path.includes('?') ? '&' : '?') + 't=' + encodeURIComponent(S.token); };
function toast(msg, kind = '') { if (!root) return; const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; root.appendChild(t); setTimeout(() => t.remove(), 3200); }
const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message || 'خطا', 'bad'); } };

/* ---------- ریشه و ناوبری ---------- */
function ensureRoot() {
  if (root) return;
  root = document.createElement('div'); root.id = 'onl'; document.body.appendChild(root);
  root.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && A[el.dataset.a]) guard(A[el.dataset.a])(el.dataset, el, e); });
}
function show() { ensureRoot(); root.classList.add('on'); }
function hide() { if (root) { root.classList.remove('on'); } }
const SCR_CACHE = new Map();   // آخرین HTML هر صفحه؛ با «بازگشت» فوراً نشان داده می‌شود و بعد تازه می‌شود
function scrKey() { const c = S.stack[S.stack.length - 1]; if (!c) return ''; let a = ''; try { a = c.arg == null ? '' : JSON.stringify(c.arg).slice(0, 80); } catch {} return c.name + ':' + a; }
function setScr(html) { ensureRoot(); try { const k = scrKey(); if (k && html.length < 120000) { SCR_CACHE.set(k, html); if (SCR_CACHE.size > 14) SCR_CACHE.delete(SCR_CACHE.keys().next().value); } } catch {} const keep = [...root.querySelectorAll('.toast')]; root.innerHTML = html; keep.forEach(k => root.appendChild(k)); }
function go(name, arg) { S.stack.push({ name, arg }); draw(); }
function back() { if (S.stack.length > 1) { S.stack.pop(); const c = SCR_CACHE.get(scrKey()); if (c && root) { clearTimers(); const keep = [...root.querySelectorAll('.toast')]; root.innerHTML = c; keep.forEach(k => root.appendChild(k)); } draw(); } else home(); }
function home() { S.stack = [{ name: 'home' }]; draw(); }
function clearTimers() { S.timers.forEach(clearInterval); S.timers = []; if (S.pageCleanup) { try { S.pageCleanup(); } catch {} S.pageCleanup = null; } }
function every(ms, fn) { const id = setInterval(fn, ms); S.timers.push(id); return id; }
async function draw() {
  clearTimers(); drawerOpen = false; if (root) root.classList.remove('drawer-open');
  const cur = S.stack[S.stack.length - 1]; const fn = V[cur.name]; if (!fn) return;
  await guard(fn)(cur.arg);
}
const header = (title, right = '') => `<div class="head"><button class="back" data-a="back">→</button><h2>${title}</h2><span style="margin-right:auto">${right}</span></div>`;
const topbar = () => `<div class="top">
  <button class="burger" data-a="drawer">☰${S.notif && (S.notif.friend_requests || S.notif.alliance_invites?.length || S.notif.support_unread) ? '<span class="dot"></span>' : ''}</button>
  <div class="pname">${nm(S.me.uid, S.me.display_name)}<small>UID ${S.me.uid}</small></div>
  <div class="coin" id="coinBox" data-a="shopCoins"><i>●</i><span id="coinVal">${fa(S.me.coins)}</span><i class="plus">+</i></div></div>`;
const drawerHtml = () => `<div class="drawer-bg" data-a="drawerClose"></div><div class="drawer"><h4>☰ منو</h4>
  <button class="mi" data-a="nav" data-to="account"><span class="ic">👤</span>حساب کاربری</button>
  <button class="mi" data-a="nav" data-to="settings"><span class="ic">⚙️</span>تنظیمات</button>
  <button class="mi" data-a="nav" data-to="shop"><span class="ic">🛒</span>فروشگاه</button>
  <button class="mi" data-a="nav" data-to="tx"><span class="ic">🧾</span>تراکنش‌ها</button>
  <button class="mi" data-a="nav" data-to="support"><span class="ic">🎧</span>پشتیبانی${S.notif && S.notif.support_unread ? `<span class="tag hot">${fa(S.notif.support_unread)} پیام جدید</span>` : ""}</button>
  <button class="mi" data-a="rate"><span class="ic">⭐</span>امتیاز دهی</button>
  <div style="flex:1"></div>
  <button class="mi" data-a="logout" style="color:#fca5a5"><span class="ic">🚪</span>خروج از حساب</button>
  <button class="mi" data-a="exit"><span class="ic">⬅️</span>بازگشت به انتخاب حالت</button></div>`;
function setCoins(n, bump) { if (!S.me) return; S.me.coins = n; const v = document.getElementById('coinVal'); if (v) v.textContent = fa(n); if (bump) { const b = document.getElementById('coinBox'); if (b) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } } }
/* ---------- ظاهر اسم‌ها (تنظیم‌شده از پنل ادمین) ---------- */
let STYLES = {};
const TICK = '<span class="nm-tick" role="img" aria-label="تأیید شده"></span>';
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.nm-tick'); if (!t) return; t.classList.remove('burst'); void t.offsetWidth; t.classList.add('burst'); setTimeout(() => t.classList.remove('burst'), 850); }, true);
function nm(uid, name) {
  const s = STYLES[uid]; if (!s) return esc(name);
  const color = /^#[0-9a-f]{6}$/.test(s.c) ? s.c : '';
  return `${s.b ? esc(s.b) + ' ' : ''}<span class="nm ${s.e ? 'nm-' + esc(s.e) : ''}" style="${color ? 'color:' + color : ''}">${esc(name)}</span>${s.v ? TICK : ''}${s.t ? `<span class="nm-title">${esc(s.t)}</span>` : ''}`;
}
let noticeOpen = false, syncTimer = 0;
function showNotice(n) {
  if (!n || noticeOpen) return; noticeOpen = true;
  const d = document.createElement('div'); d.className = 'nm-notice';
  d.innerHTML = `<div><b>📩 پیام مدیریت</b><p>${esc(n.text)}</p><button>متوجه شدم</button></div>`;
  d.querySelector('button').onclick = () => { d.remove(); noticeOpen = false; api('POST', '/api/notice/ack', { id: n.id }).catch(() => {}); };
  document.body.appendChild(d);
}
async function syncMe() {
  const [hb, st] = await Promise.all([api('POST', '/api/heartbeat'), api('GET', '/api/styles').catch(() => null)]);
  if (st) STYLES = st.styles || {};
  setCoins(hb.coins); showNotice(hb.notice);
}
async function refreshMe() { S.me = await api('GET', '/api/me'); applyServerSettings(); setCoins(S.me.coins); return S.me; }
function logoutLocal() { S.token = ''; S.me = null; LS.del('cmdr_token'); clearTimers(); leaveMatchUi(); V.auth(); }

/* ---------- ورود / ساخت حساب ---------- */
const V = {};
V.auth = function (tab = 'create') {
  S.stack = []; clearTimers(); show();
  setScr(`<div class="scr"><div class="scroll" style="padding-top:28px"><div style="text-align:center;margin-bottom:18px"><div style="font-size:46px;filter:drop-shadow(0 0 18px rgba(251,191,36,.5))">🌍</div><div class="ttl" style="font-size:28px">فرمانده جهان</div><div class="sub">بازی آنلاین</div></div>
  <div class="tabs"><button class="tab ${tab === 'create' ? 'on' : ''}" data-a="authTab" data-t="create">ساخت حساب</button><button class="tab ${tab === 'login' ? 'on' : ''}" data-a="authTab" data-t="login">ورود</button></div>
  <div class="card">${tab === 'create' ? `
    <div class="field"><label>نام نمایشی (در بازی دیده می‌شود)</label><input class="inp rtl" id="fDisplay" maxlength="16" autocomplete="off"><div class="hint" id="hDisplay"></div></div>
    <div class="field"><label>نام کاربری (برای ورود)</label><input class="inp" id="fUser" maxlength="20" autocomplete="username" autocapitalize="off"><div class="hint" id="hUser"></div></div>
    <div class="field"><label>رمز عبور</label><input class="inp" id="fPass" type="password" maxlength="64" autocomplete="new-password"><div class="hint" id="hPass">حداقل ۶ کاراکتر</div></div>
    <button class="btn wide" id="bCreate" data-a="doCreate" disabled>ساخت حساب</button>` : `
    <div class="field"><label>نام کاربری</label><input class="inp" id="fUser" autocomplete="username" autocapitalize="off"></div>
    <div class="field"><label>رمز عبور</label><input class="inp" id="fPass" type="password" autocomplete="current-password"></div>
    <div class="hint bad" id="hLogin"></div><button class="btn wide" data-a="doLogin">ورود</button>`}</div></div></div>`);
  if (tab === 'create') bindCreate(); else { const p = document.getElementById('fPass'); p && p.addEventListener('keydown', e => e.key === 'Enter' && A.doLogin()); }
};
function bindCreate() {
  const st = { d: false, u: false, p: false }, tm = {}, seq = { d: 0, u: 0 };
  const upd = () => { document.getElementById('bCreate').disabled = !(st.d && st.u && st.p); };
  const mark = (inp, hint, ok, msg) => { inp.classList.toggle('ok', ok === true); inp.classList.toggle('bad', ok === false); hint.className = 'hint ' + (ok === true ? 'ok' : ok === false ? 'bad' : ''); hint.textContent = msg || ''; };
  const wire = (id, hid, key, kind, localRe, localMsg) => {
    const inp = document.getElementById(id), hint = document.getElementById(hid);
    inp.addEventListener('input', () => {
      st[key] = false; upd(); clearTimeout(tm[key]); const v = inp.value;
      if (!v) return mark(inp, hint, null, '');
      if (!localRe.test(v.normalize('NFKC').replace(/\s+/g, ' ').trim())) return mark(inp, hint, false, localMsg);
      mark(inp, hint, null, 'در حال بررسی…'); const my = ++seq[key];
      tm[key] = setTimeout(async () => { try { const r = await api('GET', `/api/check?kind=${kind}&value=${encodeURIComponent(v)}`); if (my !== seq[key]) return; st[key] = r.available; mark(inp, hint, r.available, r.message); upd(); } catch (e) { if (my === seq[key]) mark(inp, hint, false, e.message); } }, 350);
    });
  };
  wire('fDisplay', 'hDisplay', 'd', 'display', /^[\p{L}\p{N}\p{M}_ ‌]{3,16}$/u, 'نام نمایشی ۳ تا ۱۶ حرف یا عدد باشد');
  wire('fUser', 'hUser', 'u', 'username', /^[A-Za-z0-9_]{4,20}$/, 'نام کاربری ۴ تا ۲۰ حرف انگلیسی/عدد/_ باشد');
  const pi = document.getElementById('fPass'), ph = document.getElementById('hPass');
  pi.addEventListener('input', () => { st.p = pi.value.length >= 6; mark(pi, ph, pi.value ? st.p : null, st.p ? 'رمز مناسب است' : 'حداقل ۶ کاراکتر'); upd(); });
}

/* ---------- صفحهٔ اصلی آنلاین ---------- */
V.home = async function () {
  show();
  S.notif = await api('GET', '/api/notifications').catch(() => S.notif);
  const [fr, al] = await Promise.all([api('GET', '/api/friends'), api('GET', '/api/alliances/mine')]);
  S.friends = fr; S.alliance = al;
  const dot = on => `<span class="dot ${on ? 'on' : ''}"></span>`;
  setScr(`<div class="scr">${topbar()}<div class="scroll">
    ${(() => { const st = S.me.stats || {}, g = st.games || 0, wr = g ? Math.round(st.wins * 100 / g) : 0; return `<div class="pbanner"><div class="av">🎖️</div><div class="pi"><b>${nm(S.me.uid, S.me.display_name)}</b><div class="bar2"><i style="width:${wr}%"></i></div><small>${fa(st.wins || 0)} برد از ${fa(g)} بازی</small></div><div class="wr"><b>${fa(wr)}٪</b><span>نرخ برد</span></div></div>`; })()}
    <div class="card"><h3>⚔️ حالت‌های بازی آنلاین</h3><div class="modes">
      <button class="mode" data-a="playDuel"><div class="e">🗡️</div><b>دوئل</b><div class="sub">تک به تک</div><span class="rw">🏆 ${fa(S.cat.cfg.reward.duel)} سکه</span></button>
      <button class="mode team" data-a="playTeam"><div class="e">🛡️</div><b>نبرد تیمی</b><div class="sub">چهار به چهار</div><span class="rw">🏆 ${fa(S.cat.cfg.reward.team)} سکه برای هر نفر</span></button></div></div>
    <div class="card"><h3>🔍 جستجوی بازیکن</h3><div class="row"><input class="inp rtl grow" id="fSearch" placeholder="نام نمایشی یا UID"><button class="btn sm" data-a="search">جستجو</button></div><div id="sRes" style="margin-top:8px"></div></div>
    <div class="card"><h3>👥 دوستان<small>${fa(fr.friends.filter(f => f.online).length)} آنلاین</small></h3>
      ${fr.incoming.map(f => `<div class="item"><span class="grow">📨 درخواست از <b>${nm(f.uid, f.display_name)}</b></span><button class="btn grn sm" data-a="frAccept" data-uid="${f.uid}">قبول</button><button class="btn sec sm" data-a="frDecline" data-uid="${f.uid}">رد</button></div>`).join('')}
      ${fr.friends.length ? fr.friends.map(f => `<div class="item">${dot(f.online)}<span class="grow">${nm(f.uid, f.display_name)}<div class="sub">${f.online ? 'آنلاین' : 'آفلاین'}</div></span><button class="btn sec sm" data-a="frRemove" data-uid="${f.uid}">حذف</button></div>`).join('') : '<div class="sub">هنوز دوستی ندارید؛ از بخش جستجو درخواست دوستی بفرستید.</div>'}
      ${fr.outgoing.length ? `<div class="sub" style="margin-top:8px">در انتظار پذیرش: ${fr.outgoing.map(f => esc(f.display_name)).join('، ')}</div>` : ''}</div>
    <div class="card"><h3>🏰 اتحاد</h3>${al.alliance ? `<div class="row"><div class="grow"><b>${esc(al.alliance.name)}</b> <span class="badge b-gold">${esc(al.alliance.tag)}</span><div class="sub">${fa(al.alliance.members.length)} عضو · نقش شما: ${roleFa(al.alliance.my_role)}</div></div><button class="btn sm" data-a="allianceOpen">ورود</button></div>` :
      `<div class="sub" style="margin-bottom:10px">با پرداخت ${fa(al.cost)} سکه اتحاد بسازید یا به اتحادی بپیوندید.</div><div class="row"><button class="btn grow" data-a="allianceOpen">ساخت / پیوستن به اتحاد</button></div>`}</div>
    </div>${drawerHtml()}</div>`);
  const si = document.getElementById('fSearch'); si && si.addEventListener('keydown', e => e.key === 'Enter' && A.search());
  every(15000, async () => { try { const n = await api('GET', '/api/notifications'); const had = JSON.stringify(S.notif); S.notif = n; n.lobby_invites.forEach(i => offerLobby(i)); if (JSON.stringify(n) !== had && (n.friend_requests || 0) !== 0) {/* نشانگر */} await syncMe(); } catch {} });
  S.notif.lobby_invites.forEach(i => offerLobby(i));
};
const roleFa = r => ({ leader: 'رهبر', officer: 'افسر', member: 'عضو' }[r] || r);
const offered = new Set();
function offerLobby(i) {
  if (offered.has(i.lobby_id) || !root) return; offered.add(i.lobby_id);
  const t = document.createElement('div'); t.className = 'toast good'; t.style.pointerEvents = 'auto';
  t.innerHTML = `🎮 ${esc(i.from_name)} شما را به لابی دعوت کرد <button class="btn sm grn" style="margin-right:8px">پیوستن</button>`;
  t.querySelector('button').onclick = () => { t.remove(); go('lobby', { id: i.lobby_id }); }; root.appendChild(t); setTimeout(() => t.remove(), 12000);
}

/* ---------- حساب کاربری ---------- */
V.account = async function () {
  await refreshMe(); const st = S.me.stats, wr = st.games ? Math.round(st.wins * 100 / st.games) : 0;
  setScr(`<div class="scr">${header('👤 حساب کاربری')}<div class="scroll">
    <div class="hero"><div class="fl">🎖️</div><div class="ttl" style="font-size:24px;margin-top:6px">${nm(S.me.uid, S.me.display_name)}</div><div class="sub">نام کاربری: ${esc(S.me.username)}</div></div>
    <div class="card"><div class="sub" style="margin-bottom:6px">شناسهٔ عددی (UID)</div><div class="uidbox"><span id="uidTxt">${S.me.uid}</span><button class="btn sm sec" data-a="copyUid">📋 کپی</button></div></div>
    <div class="statg"><div class="stat"><span class="sub">موجودی سکه</span><b style="color:#fde68a"><i class="cn"></i> ${fa(S.me.coins)}</b></div><div class="stat"><span class="sub">بازی‌ها</span><b>${fa(st.games)}</b></div>
      <div class="stat"><span class="sub">تعداد برد</span><b style="color:#4ade80">${fa(st.wins)}</b></div><div class="stat"><span class="sub">تعداد باخت</span><b style="color:#f87171">${fa(st.losses)}</b></div></div>
    <div class="card" style="margin-top:12px"><h3>📊 جزئیات</h3><div class="item"><span class="grow">درصد برد</span><b>${fa(wr)}٪</b></div><div class="item"><span class="grow">دوئل (برد / باخت)</span><b>${fa(st.duel_wins)} / ${fa(st.duel_losses)}</b></div><div class="item"><span class="grow">تیمی (برد / باخت)</span><b>${fa(st.team_wins)} / ${fa(st.team_losses)}</b></div><div class="item"><span class="grow">کشورها/یگان‌های خریداری‌شده</span><b>${fa(S.me.owned.length)}</b></div></div></div></div>`);
};

/* ---------- تنظیمات ---------- */
const DEF_SET = { quality: 'auto', shadows: 'auto', renderScale: 1, advancedRender: false, fpsCap: 0, effects: true, sound: true };
function deviceProfile() {
  const tier = window.__gfx ? window.__gfx.detect() : 'medium';
  return { quality: 'auto', shadows: 'auto', renderScale: 1, advancedRender: false, fpsCap: 0, effects: true, device: { low: 'ضعیف', medium: 'متوسط', high: 'قوی', ultra: 'خیلی قوی' }[tier] };
}
function applyServerSettings() {
  try {
    if (typeof setSetting !== 'function' || !(S.me && S.me.settings && Object.keys(S.me.settings).length)) return;
    const s = { ...DEF_SET, ...S.me.settings };
    // فقط وقتی چیزی عوض شده اعمال شود تا کاهش خودکار کیفیت در حین بازی از بین نرود
    const sig = JSON.stringify([s.quality, s.shadows, s.renderScale, s.advancedRender, s.fpsCap]);
    if (localStorage.getItem('gfx_srv_sig') === sig) return;
    localStorage.setItem('gfx_srv_sig', sig);
    applyPresetGfx(s.quality);
    if (s.shadows !== 'auto') setSetting('shadowQuality', s.shadows);
    setSetting('renderScale', s.renderScale);
    if (s.advancedRender) setSetting('heavyFx', true);
    setSetting('fpsLimit', s.fpsCap);
  } catch (e) { console.warn('[onl] apply settings', e); }
}
V.settings = async function () {
  const s = { ...DEF_SET, ...(S.me.settings || {}) };
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="setOpt" data-k="${k}" data-v="${v}" class="${String(s[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const tg = (k, l, d) => `<div class="sw"><div><div>${l}</div>${d ? `<div class="sub">${d}</div>` : ''}</div><button class="tg ${s[k] ? 'on' : ''}" data-a="setTog" data-k="${k}"></button></div>`;
  setScr(`<div class="scr">${header('⚙️ تنظیمات')}<div class="scroll">
    <div class="card"><h3>🎨 تنظیمات گرافیکی</h3>${seg('quality', [['auto', 'خودکار'], ['low', 'کم'], ['medium', 'متوسط'], ['high', 'زیاد'], ['ultra', 'حداکثر']])}</div>
    <div class="card"><h3>🌑 سایه‌ها</h3>${seg('shadows', [['auto', 'خودکار'], ['off', 'خاموش'], ['low', 'ساده'], ['high', 'کامل']])}</div>
    <div class="card"><h3>📱 تنظیم مناسب برای این گوشی</h3><div class="sub" style="margin-bottom:10px">بر اساس حافظه و پردازندهٔ دستگاه، بهترین ترکیب انتخاب می‌شود.</div><button class="btn wide" data-a="autoDevice">⚡ تنظیم خودکار</button></div>
    <div class="card"><h3>🔬 تنظیمات پیشرفتهٔ رندر</h3>
      <div class="sub" style="margin-bottom:6px">وضوح تصویر</div>${seg('renderScale', [[0.5, '۵۰٪'], [0.75, '۷۵٪'], [1, '۱۰۰٪'], [1.25, '۱۲۵٪'], [1.5, '۱۵۰٪']])}
      <div class="sub" style="margin:12px 0 6px">محدودیت فریم</div>${seg('fpsCap', [[0, 'خودکار'], [30, '۳۰'], [45, '۴۵'], [60, '۶۰'], [90, '۹۰'], [120, '۱۲۰']])}
      ${tg('advancedRender', 'رندر پیشرفته', 'نورپردازی و جلوه‌های سنگین')}${tg('effects', 'جلوه‌های ویژه')}${tg('sound', 'صدا')}</div>
    <div class="sub" style="text-align:center">تنظیمات در حساب شما ذخیره می‌شود و روی هر دستگاه بازیابی می‌شود.</div></div></div>`);
};
async function saveSettings(patch) { const r = await api('PUT', '/api/me/settings', { settings: patch }); S.me.settings = r.settings; applyServerSettings(); V.settings(); toast('ذخیره شد', 'good'); }

/* ---------- تراکنش‌ها ---------- */
V.tx = async function () {
  const r = await api('GET', '/api/transactions?limit=30'); let next = r.next; const kindIc = { purchase: '🛒', iap: '💳', bonus: '🎁', match_win: '🏆', alliance: '🏰', gift: '🎁', dev: '🧪' };
  const row = t => t.kind === 'iap' && t.invoice ? `<button class="tx tx-inv" data-a="invoice" data-tx="${t.id}" data-code="${esc(t.order_code || '')}"><span style="font-size:22px">${kindIc.iap}</span><div class="grow"><div style="font-weight:700;font-size:13.5px">${esc((t.title || '').replace(/\s*·\s*MK-[A-Z0-9-]+\s*$/, ''))}</div><div class="sub">${new Date(t.created_at).toLocaleString('fa-IR')} · موجودی بعد: ${fa(t.balance_after)}</div><div class="invchip"><span>🧾 فاکتور مایکت</span>${t.order_code ? `<code>${esc(t.order_code)}</code>` : ''}</div></div><span class="amt p">+${fa(t.amount)}</span></button>` : `<div class="tx"><span style="font-size:22px">${kindIc[t.kind] || '<i class="cn"></i>'}</span><div class="grow"><div style="font-weight:700;font-size:13.5px">${esc(t.title)}</div><div class="sub">${new Date(t.created_at).toLocaleString('fa-IR')} · موجودی بعد: ${fa(t.balance_after)}</div></div><span class="amt ${t.amount > 0 ? 'p' : 'n'}">${t.amount > 0 ? '+' : ''}${fa(t.amount)}</span></div>`;
  setScr(`<div class="scr">${header('🧾 تراکنش‌ها')}<div class="scroll"><div class="card" id="txList">${r.items.length ? r.items.map(row).join('') : '<div class="sub">هنوز تراکنشی ثبت نشده.</div>'}</div><button class="btn sec wide" id="txMore" data-a="txMore" ${next ? '' : 'style="display:none"'}>نمایش بیشتر</button></div></div>`);
  S.txNext = next; S.txRow = row;
};

/* ---------- فاکتور خرید مایکت ---------- */
V.invoice = async function (d) {
  const r = await api('GET', d.code ? '/api/orders/' + encodeURIComponent(d.code) : '/api/orders/tx/' + d.tx); const v = r.invoice;
  const row = (k, val, cls = '') => `<div class="inv-row"><span>${k}</span><b class="${cls}">${val}</b></div>`;
  setScr(`<div class="scr">${header('🧾 فاکتور خرید')}<div class="scroll"><div class="inv">
    <div class="inv-top"><div class="inv-logo">مایکت</div><div class="inv-ok">✓ پرداخت موفق</div></div>
    <div class="inv-amt"><i class="cn" style="width:46px;height:46px"></i><b>${fa(v.coins)}</b><span>سکه</span></div>
    <div class="inv-code"><small>کد سفارش</small><code id="invCode">${esc(v.order_code)}</code><button class="btn sec sm" data-a="copyOrder" data-code="${esc(v.order_code)}">📋 کپی</button></div>
    <div class="inv-sep"></div>
    ${row('محصول', esc(v.title) + ' · ' + esc(v.sku))}
    ${row('درگاه پرداخت', esc(v.provider_name))}
    ${row('سکهٔ بسته', fa(v.base))}${v.bonus ? row('هدیهٔ بسته', '+' + fa(v.bonus), 'g') : ''}
    ${row('جمع سکهٔ واریزی', fa(v.coins), 'g')}
    ${v.price_toman != null ? row('مبلغ', fa(v.price_toman) + ' تومان') : ''}
    ${row('تاریخ و ساعت', new Date(v.created_at).toLocaleString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }))}
    ${v.balance_after != null ? row('موجودی بعد از خرید', fa(v.balance_after)) : ''}
    ${row('وضعیت', v.status === 'credited' ? '<span class="badge b-free">واریز شد</span>' : esc(v.status))}
    ${row('شناسهٔ پرداخت', '<code style="direction:ltr;unicode-bidi:isolate">' + esc(v.token_hint) + '</code>')}
    <div class="inv-note">برای پیگیری، پشتیبانی کد سفارش را از شما می‌خواهد.</div>
    <button class="btn wide" data-a="invSupport">🎧 مشکل در این خرید؟ پیام به پشتیبانی</button>
  </div></div></div>`);
};

/* ---------- فروشگاه ---------- */
const owns = id => S.me.owned.includes(id);
const countryOpen = c => c.free || owns('country:' + c.id);
// تأیید خرید در سرور؛ فقط بعد از موفقیت سرور، خرید در مایکت «مصرف» می‌شود تا دوباره قابل خرید باشد.
async function creditPurchase(sku, token) {
  const r = await api('POST', '/api/iap/verify', { sku, purchaseToken: token });
  S.me = r.profile; setCoins(S.me.coins, true);
  try { if (window.CommanderPay && window.CommanderPay.consume) await window.CommanderPay.consume(token); } catch (e) { console.warn('[iap] consume', e); }
  return r;
}
// خریدهای پرداخت‌شده‌ای که (به‌خاطر قطع اینترنت یا بسته‌شدن برنامه) واریز نشده‌اند را دوباره تأیید می‌کند
let _recovering = false;
async function recoverPurchases() {
  const pay = window.CommanderPay;
  if (_recovering || !pay || typeof pay.pending !== 'function' || !S.token || !S.cat || !S.cat.iap_enabled) return;
  _recovering = true;
  try {
    let total = 0; if (pay.setSkus) pay.setSkus((S.cat.packs || []).map(p => p.sku));
    for (const it of await pay.pending()) { try { const r = await creditPurchase(it.sku, it.purchaseToken); total += r.coins || 0; } catch (e) { console.warn('[iap] recover', e); } }
    if (total) successFx('سکه‌ها واریز شد', `${fa(total)} سکهٔ خرید قبلی به حساب شما اضافه شد`);
  } catch (e) { console.warn('[iap] pending', e); } finally { _recovering = false; }
}
V.shop = async function (arg) {
  const tab = (arg && arg.tab) || S.shopTab || 'coins'; S.shopTab = tab; await refreshMe(); if (tab === 'coins') recoverPurchases();
  let body = '';
  if (tab === 'gift') {
    body = `<div class="gift-hero"><div class="gift-box">🎁</div><h3>کد هدیه دارید؟</h3><p>کد را وارد کنید تا سکهٔ هدیه به حساب شما واریز شود</p></div>
    <div class="gift-form"><input class="inp gift-inp" id="giftCode" maxlength="32" placeholder="• • • • •" autocomplete="off" autocapitalize="characters" spellcheck="false"><div class="gift-msg" id="giftMsg"></div><button class="btn grn wide" id="giftBtn" data-a="giftRedeem">🎉 فعال‌سازی کد</button></div>
    <div class="gift-perks"><div><b>🔒</b>بررسی امن در سرور</div><div><b>⚡</b>واریز فوری سکه</div><div><b>1️⃣</b>هر کد، یک‌بار برای هر حساب</div></div>`;
  } else if (tab === 'coins') {
    const on = S.cat.iap_enabled;
    body = `${on ? '' : '<div class="err" style="border-color:rgba(251,191,36,.5);background:rgba(251,191,36,.1);color:#fde68a">💳 پرداخت درون‌برنامه‌ای مایکت هنوز متصل نشده است؛ این صفحه پیش‌نمایش طرح نهایی است.</div>'}
    <div class="packs">${S.cat.packs.map(p => `<div class="pack">${p.tag ? `<span class="ribbon">${esc(p.tag)}</span>` : ''}<div class="big"></div><b>${fa(p.coins)}</b>${p.bonus ? `<div class="badge b-free">+${fa(p.bonus)} هدیه</div>` : '<div style="height:20px"></div>'}<div class="sub" style="margin:8px 0">${fa(p.priceToman)} تومان</div><button class="btn wide sm" data-a="buyCoins" data-sku="${p.sku}">خرید</button></div>`).join('')}</div>`;
  } else {
    body = `<div class="sub" style="margin-bottom:10px">کشورها بر اساس قدرت مرتب شده‌اند. در بازی آنلاین فقط کشورهای رایگان و خریداری‌شده قابل استفاده‌اند.</div><div class="clist">${S.cat.countries.map(c => `<button class="crow" data-a="openCountry" data-id="${c.id}"><span class="fl">${c.flag}</span><div class="grow"><b>${esc(c.name)}</b><div class="sub">قدرت ${fa(c.power)} · ${fa(c.cities)} شهر</div><div class="pbar"><i style="width:${c.power}%"></i></div></div>${c.free ? '<span class="badge b-free">رایگان</span>' : owns('country:' + c.id) ? '<span class="badge b-own">✔ دارید</span>' : `<span class="badge b-gold"><i class="cn"></i> ${fa(c.price)}</span>`}</button>`).join('')}</div>`;
  }
  setScr(`<div class="scr">${header('🛒 فروشگاه', `<span class="coin" data-a="shopCoins" style="padding:5px 12px;font-size:13px"><i>●</i>${fa(S.me.coins)}</span>`)}<div class="scroll"><div class="tabs"><button class="tab ${tab === 'coins' ? 'on' : ''}" data-a="shopTab" data-t="coins"><i class="cn"></i> خرید سکه</button><button class="tab ${tab === 'countries' ? 'on' : ''}" data-a="shopTab" data-t="countries">🌍 خرید کشورها</button><button class="tab ${tab === 'gift' ? 'on' : ''}" data-a="shopTab" data-t="gift">🎁 کد هدیه</button></div>${body}</div></div>`);
  const gi = document.getElementById('giftCode'); if (gi) { gi.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') A.giftRedeem(); }); gi.addEventListener('input', () => { gi.value = gi.value.toUpperCase(); }); }
};
V.country = async function ({ id, tab = 'cart', units = null }) {
  const d = await api('GET', '/api/shop/country/' + id), c = d.country; S.cart = S.cart && S.cart.id === id ? S.cart : { id, units: [] };
  const cart = S.cart, buyC = !countryOpen(c);
  const unitsAll = [...d.units, ...d.general_units], sel = u => cart.units.includes(u.id);
  const total = (buyC ? c.price : 0) + unitsAll.filter(sel).reduce((s, u) => s + u.price, 0);
  const canBuyUnit = u => !owns('unit:' + u.id);
  const unitCard = u => `<div class="card" style="margin-bottom:9px"><div class="row"><span style="font-size:30px">${u.icon}</span><div class="grow"><b>${esc(u.name)}</b>${u.only ? ' <span class="badge b-gold">اختصاصی</span>' : ''}<div class="sub">${esc(u.desc)}</div></div></div><div class="row" style="margin-top:9px"><span class="badge b-gold"><i class="cn"></i> ${fa(u.price)}</span><span class="grow"></span>${owns('unit:' + u.id) ? '<span class="badge b-own">✔ دارید</span>' : `<button class="btn sm ${sel(u) ? 'red' : ''}" data-a="cartUnit" data-u="${u.id}">${sel(u) ? 'حذف از سبد' : '➕ افزودن به سبد'}</button>`}</div></div>`;
  let body = '';
  if (tab === 'cart') {
    const lines = []; if (buyC) lines.push(`<div class="item"><span>${c.flag}</span><span class="grow">کشور ${esc(c.name)}<div class="sub">قدرت ${fa(c.power)}</div></span><b><i class="cn"></i> ${fa(c.price)}</b></div>`);
    unitsAll.filter(sel).forEach(u => lines.push(`<div class="item"><span>${u.icon}</span><span class="grow">${esc(u.name)}</span><b><i class="cn"></i> ${fa(u.price)}</b><button class="btn sm sec" data-a="cartUnit" data-u="${u.id}">✕</button></div>`));
    body = `<div class="card"><h3>🧺 سبد خرید</h3>${lines.length ? lines.join('') : `<div class="sub">${buyC ? '' : 'این کشور را از قبل دارید. یگان ویژه‌ای انتخاب نکرده‌اید.'}</div>`}${lines.length ? `<div class="item" style="border-top:1px solid rgba(251,191,36,.4);margin-top:6px"><b class="grow">جمع نهایی</b><b style="color:#fde68a;font-size:18px"><i class="cn"></i> ${fa(total)}</b></div>` : ''}</div>
      <div class="card"><div class="item"><span class="grow">موجودی شما</span><b><i class="cn"></i> ${fa(S.me.coins)}</b></div>${total > S.me.coins ? `<div class="err" style="margin:8px 0 0">موجودی ناکافی؛ ${fa(total - S.me.coins)} سکه کم دارید. <button class="btn sm" data-a="shopCoins">خرید سکه</button></div>` : ''}</div>`;
  } else if (tab === 'units') {
    body = (d.units.length ? `<div class="sub" style="margin:0 2px 8px">یگان‌های اختصاصی ${esc(c.name)}</div>${d.units.map(unitCard).join('')}` : `<div class="sub" style="margin-bottom:8px">یگان اختصاصی برای این کشور وجود ندارد.</div>`) + `<div class="sub" style="margin:10px 2px 8px">یگان‌های پیشرفتهٔ عمومی</div>${d.general_units.map(unitCard).join('')}`;
  } else body = `<div class="card"><h3>ℹ️ قابلیت‌های ${esc(c.name)}</h3>${d.abilities.map(a => `<div class="item">✅ <span class="grow">${esc(a)}</span></div>`).join('')}</div>`;
  const nothing = total === 0;
  setScr(`<div class="scr">${header(`${c.flag} ${esc(c.name)}`)}<div class="scroll" style="padding-bottom:110px">
    <div class="hero"><div class="fl">${c.flag}</div><div class="ttl" style="margin-top:6px">${esc(c.name)}</div><div class="row" style="justify-content:center;margin-top:8px"><span class="badge b-gold">${c.free ? 'رایگان' : '<i class="cn"></i> ' + fa(c.price)}</span><span class="badge b-own">قدرت ${fa(c.power)}</span><span class="badge b-lock">${fa(c.cities)} شهر</span></div><div class="pbar" style="max-width:240px;margin:10px auto 0"><i style="width:${c.power}%"></i></div></div>
    <div class="tabs"><button class="tab ${tab === 'cart' ? 'on' : ''}" data-a="cTab" data-t="cart" data-id="${id}">🧺 سبد خرید</button><button class="tab ${tab === 'units' ? 'on' : ''}" data-a="cTab" data-t="units" data-id="${id}">🎖️ یگان‌های ویژه</button><button class="tab ${tab === 'info' ? 'on' : ''}" data-a="cTab" data-t="info" data-id="${id}">ℹ️ قابلیت‌ها</button></div>${body}</div>
    <div class="cartbar"><div class="grow"><div class="sub">جمع سبد</div><b style="font-size:18px;color:#fde68a"><i class="cn"></i> ${fa(total)}</b></div><button class="btn grn" style="min-width:140px" data-a="checkout" data-id="${id}" ${nothing ? 'disabled' : ''}>${nothing && !buyC ? '✔ در اختیار شماست' : 'خرید'}</button></div></div>`);
  S.cartView = { tab, id };
};
function successFx(title, sub) {
  const o = document.createElement('div'); o.style.cssText = 'position:absolute;inset:0;z-index:60;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,rgba(34,197,94,.25),rgba(2,6,14,.96));animation:onlToast .3s both;text-align:center';
  o.innerHTML = `<div><div style="font-size:84px;filter:drop-shadow(0 0 22px rgba(74,222,128,.9))">✅</div><div class="ttl" style="margin:8px 0">${esc(title)}</div><div class="sub" style="margin-bottom:16px">${esc(sub || '')}</div><button class="btn grn">باشه</button></div>`;
  o.querySelector('button').onclick = () => o.remove(); root.appendChild(o);
}

/* ---------- اتحاد ---------- */
V.alliance = async function (arg) {
  const r = await api('GET', '/api/alliances/mine'); S.alliance = r; await refreshMe();
  if (!r.alliance) {
    const q = (arg && arg.q) || ''; const list = (await api('GET', '/api/alliances?q=' + encodeURIComponent(q))).alliances;
    setScr(`<div class="scr">${header('🏰 اتحاد')}<div class="scroll">
      ${r.invites.length ? `<div class="card"><h3>📨 دعوت‌ها</h3>${r.invites.map(i => `<div class="item"><span class="grow"><b>${esc(i.name)}</b> <span class="badge b-gold">${esc(i.tag)}</span></span><button class="btn grn sm" data-a="alJoin" data-id="${i.id}">قبول</button><button class="btn sec sm" data-a="alDecline" data-id="${i.id}">رد</button></div>`).join('')}</div>` : ''}
      <div class="card"><h3>➕ تشکیل اتحاد<small><i class="cn"></i> ${fa(r.cost)}</small></h3>
        <div class="field"><input class="inp rtl" id="aName" maxlength="20" placeholder="نام اتحاد"></div><div class="field"><input class="inp" id="aTag" maxlength="5" placeholder="برچسب (۲ تا ۵ حرف انگلیسی) مثل EGL"></div>
        <div class="field"><input class="inp rtl" id="aDesc" maxlength="200" placeholder="توضیحات (اختیاری)"></div>
        <div class="seg" style="margin-bottom:10px"><button class="on" data-a="alMode" data-m="open" id="mOpen">عضویت آزاد</button><button data-a="alMode" data-m="request" id="mReq">با درخواست</button></div>
        <button class="btn wide" data-a="alCreate" ${S.me.coins < r.cost ? 'disabled' : ''}>تشکیل اتحاد با ${fa(r.cost)} سکه</button>${S.me.coins < r.cost ? `<div class="hint bad">موجودی سکه کافی نیست</div>` : ''}</div>
      <div class="card"><h3>🔎 جستجوی اتحاد</h3><div class="row"><input class="inp rtl grow" id="aQ" value="${esc(q)}" placeholder="نام یا برچسب"><button class="btn sm" data-a="alSearch">جستجو</button></div>
        ${list.map(a => `<div class="item"><span class="grow"><b>${esc(a.name)}</b> <span class="badge b-gold">${esc(a.tag)}</span><div class="sub">${fa(a.n)} / ${fa(r.cost && S.cat ? 30 : 30)} عضو · ${a.join_mode === 'open' ? 'آزاد' : 'با درخواست'}</div></span><button class="btn sm" data-a="alJoin" data-id="${a.id}">${a.join_mode === 'open' ? 'پیوستن' : 'درخواست'}</button></div>`).join('') || '<div class="sub" style="margin-top:8px">اتحادی پیدا نشد.</div>'}</div></div></div>`);
    S.alMode = 'open'; return;
  }
  const al = r.alliance, mg = al.my_role === 'leader' || al.my_role === 'officer';
  const reqs = mg ? (await api('GET', `/api/alliances/${al.id}/requests`)).requests : [];
  S.chatLast = 0;
  setScr(`<div class="scr">${header(`🏰 ${esc(al.name)}`, `<span class="badge b-gold">${esc(al.tag)}</span>`)}<div class="scroll">
    ${al.description ? `<div class="card sub" style="font-size:13px">${esc(al.description)}</div>` : ''}
    ${reqs.length ? `<div class="card"><h3>📥 درخواست عضویت</h3>${reqs.map(x => `<div class="item"><span class="grow">${nm(x.uid, x.display_name)}</span><button class="btn grn sm" data-a="alResp" data-u="${x.uid}" data-ok="1">قبول</button><button class="btn sec sm" data-a="alResp" data-u="${x.uid}" data-ok="0">رد</button></div>`).join('')}</div>` : ''}
    <div class="card"><h3>👥 اعضا<small>${fa(al.members.length)} / ${fa(al.capacity)}</small></h3>${al.members.map(m => `<div class="item"><span class="dot ${m.online ? 'on' : ''}"></span><span class="grow">${nm(m.uid, m.display_name)} <span class="badge ${m.role === 'leader' ? 'b-gold' : m.role === 'officer' ? 'b-own' : 'b-lock'}">${roleFa(m.role)}</span><div class="sub">${fa(m.wins)} برد</div></span>
      ${al.my_role === 'leader' && m.role !== 'leader' ? `<button class="btn sm sec" data-a="alRole" data-u="${m.uid}" data-r="${m.role === 'officer' ? 'member' : 'officer'}">${m.role === 'officer' ? 'عزل' : 'ارتقا'}</button><button class="btn sm sec" data-a="alRole" data-u="${m.uid}" data-r="leader">رهبری</button>` : ''}
      ${mg && m.role !== 'leader' && !(m.role === 'officer' && al.my_role !== 'leader') ? `<button class="btn sm red" data-a="alKick" data-u="${m.uid}">اخراج</button>` : ''}</div>`).join('')}</div>
    ${mg ? `<div class="card"><h3>📨 دعوت بازیکن</h3><div class="row"><input class="inp rtl grow" id="aInv" placeholder="UID بازیکن"><button class="btn sm" data-a="alInvite">دعوت</button></div></div>` : ''}
    <div class="card"><h3>💬 چت اتحاد</h3><div class="chat" id="aChat"></div><div class="row"><input class="inp rtl grow" id="aMsg" maxlength="300" placeholder="پیام…"><button class="btn sm" data-a="alSend">ارسال</button></div></div>
    <button class="btn red wide" data-a="alLeave">${al.my_role === 'leader' && al.members.length === 1 ? 'انحلال اتحاد' : 'خروج از اتحاد'}</button></div></div>`);
  const pull = async () => { const m = (await api('GET', `/api/alliances/${al.id}/messages?after=${S.chatLast}`)).messages; const box = document.getElementById('aChat'); if (!box) return; m.forEach(x => { S.chatLast = Math.max(S.chatLast, x.id); const d = document.createElement('div'); d.className = 'msg'; d.innerHTML = `<b>${nm(x.uid, x.display_name)}</b>${esc(x.text)}`; box.appendChild(d); }); if (m.length) box.scrollTop = box.scrollHeight; };
  await pull().catch(() => {}); every(4000, () => pull().catch(() => {}));
};


/* ===================== پشتیبانی ===================== */
const SUP_RULES = [
  ['🤬', 'از الفاظ رکیک و توهین استفاده نکنید.', 'پیام‌های دارای الفاظ نامناسب ارسال نمی‌شوند.'],
  ['✉️', 'فقط ۲ پیام و ۲ عکس می‌توانید بفرستید.', 'بعد از پاسخ پشتیبانی دوباره می‌توانید پیام و عکس بفرستید.'],
  ['🆘', 'فقط اگر واقعاً مشکل دارید پیام بدهید.', 'پیام‌های الکی یا تکراری ممکن است به محدود شدن حساب منجر شود.'],
  ['🗂️', 'تا بسته نشدن گفتگو، گفتگوی جدید نمی‌سازید.', 'بعد از اینکه پشتیبانی گفتگو را بست، می‌توانید موضوع تازه‌ای باز کنید.'],
  ['🔒', 'رمز عبور و اطلاعات بانکی را در پیام ننویسید.', 'پشتیبانی هرگز رمز شما را نمی‌پرسد.'],
];
const SUP_FAQ = [
  ['سکه‌هایم بعد از خرید نیامد، چه کنم؟', 'گزینهٔ «خرید ناموفق» را انتخاب کنید و زمان خرید و کد پیگیری پرداخت را بنویسید. عکس رسید هم کمک می‌کند.'],
  ['رمز عبورم را فراموش کرده‌ام.', 'گزینهٔ «فراموشی رمز عبور» را بزنید و نام کاربری و نام نمایشی حسابتان را بنویسید تا پشتیبانی رمز جدید تنظیم کند.'],
  ['بازی وسط مسابقه قطع شد.', 'گزینهٔ «گزارش باگ» را بزنید و ساعت تقریبی و حالت بازی (دوئل یا تیمی) را بنویسید.'],
  ['چقدر برای پاسخ باید صبر کنم؟', 'معمولاً در اولین فرصت پاسخ می‌دهیم. وضعیت گفتگو همیشه بالای صفحه نشان داده می‌شود.'],
];
const SUP_COL = { finance: '#fbbf24', bug: '#f87171', payment: '#38bdf8', password: '#a78bfa' };
const SUP_STEP = { new: 1, reviewing: 2, waiting: 3, answered: 3, closed: 4 };
const fdate = t => t ? new Date(t).toLocaleString('fa-IR-u-ca-persian', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const fday = t => t ? new Date(t).toLocaleDateString('fa-IR-u-ca-persian', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
const supChip = t => `<span class="sup-st st-${t.status}">${esc(t.status_label)}</span>`;
V.support = async function () {
  const ov = await api('GET', '/api/support/overview'); S.sup = ov; const act = ov.active;
  S.notif = await api('GET', '/api/notifications').catch(() => S.notif);
  setScr(`<div class="scr">${header('🎧 پشتیبانی')}<div class="scroll">
    <div class="sup-hero"><div class="ic">🎧</div><div><b>مرکز پشتیبانی</b><span>مشکل خود را انتخاب کنید؛ در اولین فرصت پاسخ می‌دهیم.</span></div></div>
    ${act ? `<div class="card sup-act" data-a="scOpen" data-id="${act.id}"><div class="row"><span class="sup-ic" style="--c:${SUP_COL[act.category]}">${act.icon}</span><div class="grow"><b>${esc(act.category_label)}</b><div class="sub">گفتگوی فعال شما · ${fdate(act.updated_at)}</div></div>${act.unread ? `<span class="sup-new">${fa(act.unread)} جدید</span>` : ''}</div>
      <div class="row" style="margin-top:10px">${supChip(act)}<span style="margin-right:auto" class="btn sm">ادامهٔ گفتگو ←</span></div></div>
      <div class="sup-lock">🔒 تا زمانی که این گفتگو توسط پشتیبانی بسته نشود، گفتگوی جدید با موضوع دیگر نمی‌توانید بسازید.</div>` : ''}
    <div class="card"><h3>📂 موضوع مشکل شما چیست؟</h3><div class="sup-cats">${ov.categories.map(c => `<button class="sup-cat" style="--c:${SUP_COL[c.id]}" data-a="scPick" data-c="${c.id}" ${act ? 'disabled' : ''}><span class="e">${c.icon}</span><b>${esc(c.label)}</b><small>${esc(c.desc)}</small></button>`).join('')}</div></div>
    <div class="card"><h3>🗂️ تاریخچهٔ گفتگوها<small>${fa(ov.history.length)}</small></h3>${ov.history.length ? ov.history.map(t => `<div class="item sup-h" data-a="scOpen" data-id="${t.id}"><span class="sup-ic sm" style="--c:${SUP_COL[t.category]}">${t.icon}</span><span class="grow"><b>${esc(t.category_label)}</b><div class="sub">${fday(t.closed_at || t.updated_at)}${t.rating ? ' · ' + '★'.repeat(t.rating) : ''}</div></span>${t.unread ? '<span class="sup-new">جدید</span>' : ''}<span class="sup-st st-closed">بسته شده</span></div>`).join('') : '<div class="sub" style="padding:8px 2px">هنوز گفتگوی بسته‌شده‌ای ندارید.</div>'}</div>
    <div class="card"><h3>💡 پرسش‌های پرتکرار</h3>${SUP_FAQ.map(([q, a]) => `<details class="sup-faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div></div>`);
};
V.supportRules = function ({ cat }) {
  const c = (S.sup && S.sup.categories.find(x => x.id === cat)) || { icon: '🎧', label: '' };
  setScr(`<div class="scr">${header('📜 قوانین گفتگو')}<div class="scroll">
    <div class="sup-hero" style="--c:${SUP_COL[cat]}"><div class="ic">${c.icon}</div><div><b>موضوع: ${esc(c.label)}</b><span>قبل از شروع گفتگو، قوانین را بخوانید.</span></div></div>
    <div class="card sup-rules">${SUP_RULES.map(([e, t, d], i) => `<div class="rl" style="animation-delay:${i * 70}ms"><span>${e}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>
    <label class="sup-agree"><input type="checkbox" id="scAgree"><span>قوانین را خوانده‌ام و می‌پذیرم</span></label>
    <div class="row" style="margin-top:12px;gap:10px"><button class="btn grn grow" id="scAccept" data-a="scAccept" data-c="${cat}" disabled>می‌پذیرم و ادامه</button><button class="btn red" data-a="scReject">نمی‌پذیرم</button></div>
    <div class="sub" style="text-align:center;margin-top:10px">با نپذیرفتن قوانین از بخش پشتیبانی خارج می‌شوید.</div></div></div>`);
  const cb = document.getElementById('scAgree'), bt = document.getElementById('scAccept'); cb.onchange = () => { bt.disabled = !cb.checked; };
};
const SC = { id: 0, last: 0, ticket: null, quota: null, locked: false, mode: 'text', draft: '', img: null, busy: false, imgs: {} };
V.supportChat = async function ({ id }) {
  Object.assign(SC, { id, last: 0, ticket: null, quota: null, mode: 'text', draft: '', img: null, busy: false, imgs: {}, msgs: [] });
  setScr(`<div class="scr sup-chat">${header('🎧 پشتیبانی', '')}<div id="scHead"></div><div class="sup-msgs" id="scMsgs"></div><div id="scComp"></div></div>`);
  await scPull(true); every(5000, () => scPull(false).catch(() => {}));
};
async function scPull(first) {
  const r = await api('GET', `/api/support/tickets/${SC.id}?after=${SC.last}`); const was = SC.ticket;
  r.messages.forEach(m => { SC.msgs.push(m); SC.last = Math.max(SC.last, m.id); if (m.image) SC.imgs[m.id] = m.image; });
  const changed = !was || was.status !== r.ticket.status || r.messages.length || JSON.stringify(SC.quota) !== JSON.stringify(r.quota);
  const newAdmin = !first && r.messages.some(m => m.sender === 'admin'), stChanged = !first && was && was.status !== r.ticket.status;
  SC.ticket = r.ticket; SC.quota = r.quota; SC.locked = r.locked;
  if (!document.getElementById('scMsgs')) return;
  if (changed) { scHead(); scMsgs(); scComp(); }
  if (newAdmin) toast('💬 پشتیبانی به شما پاسخ داد', 'good'); else if (stChanged) toast('وضعیت گفتگو: ' + r.ticket.status_label, 'good');
}
function scHead() {
  const t = SC.ticket, step = SUP_STEP[t.status] || 1, steps = ['ثبت شد', 'در حال بررسی', 'پاسخ', 'بسته شد'];
  document.getElementById('scHead').innerHTML = `<div class="sup-top" style="--c:${SUP_COL[t.category]}"><span class="sup-ic" style="--c:${SUP_COL[t.category]}">${t.icon}</span><div class="grow"><b>${esc(t.category_label)}</b><div class="sub">شمارهٔ گفتگو ${fa(t.id)} · ${fday(t.created_at)}</div></div>${supChip(t)}</div>
  <div class="sup-steps">${steps.map((x, i) => `<div class="${i + 1 < step ? 'done' : i + 1 === step ? 'cur' : ''}"><i>${i + 1 < step ? '✓' : fa(i + 1)}</i><span>${x}</span></div>`).join('')}</div>`;
}
function scMsgs() {
  const box = document.getElementById('scMsgs'); const near = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  box.innerHTML = SC.msgs.map(m => m.sender === 'system' ? `<div class="sup-sys">${esc(m.text)}</div>` :
    `<div class="sup-m ${m.sender === 'user' ? 'me' : 'ad'}">${m.sender === 'admin' ? '<em>🎧 پشتیبانی</em>' : ''}${m.image ? `<img class="sc-img" src="${m.image}" data-a="scZoom" data-id="${m.id}" alt="">` : ''}${m.text ? `<p>${esc(m.text)}</p>` : ''}<small>${fdate(m.at)}</small></div>`).join('') || '<div class="sup-empty">🗨️<br>پیام خود را بنویسید تا پشتیبانی بررسی کند.</div>';
  if (near || SC.msgs.length < 6) box.scrollTop = box.scrollHeight;
}
function scComp() {
  const t = SC.ticket, q = SC.quota, el = document.getElementById('scComp'); if (!el) return;
  if (SC.locked) {
    el.innerHTML = `<div class="sup-closed"><b>🔒 این گفتگو بسته شده است</b>
      <div class="sup-rate">${t.rating ? `امتیاز شما: <span class="stars">${'★'.repeat(t.rating)}${'☆'.repeat(5 - t.rating)}</span>` : `<span>از پشتیبانی راضی بودید؟</span><span class="stars">${[1, 2, 3, 4, 5].map(i => `<button data-a="scRate" data-s="${i}">☆</button>`).join('')}</span>`}</div>
      <button class="btn wide" data-a="scNew">➕ گفتگوی جدید</button></div>`; return;
  }
  const tl = q.text_max - q.text_used, il = q.img_max - q.img_used, out = tl <= 0 && il <= 0;
  const pills = `<div class="sup-q"><span class="${tl ? '' : 'z'}">✍️ پیام: ${fa(tl)} از ${fa(q.text_max)}</span><span class="${il ? '' : 'z'}">🖼️ عکس: ${fa(il)} از ${fa(q.img_max)}</span></div>`;
  const wait = `<div class="sup-wait">⏳ ${t.status === 'waiting' ? 'پشتیبانی اطلاعات بیشتری از شما خواسته؛ پس از پاسخ ادمین می‌توانید پیام بفرستید.' : 'سهمیهٔ شما تمام شد؛ منتظر پاسخ پشتیبانی بمانید.'}</div>`;
  const textPane = tl > 0 ? `<textarea class="inp rtl" id="scText" rows="3" maxlength="600" placeholder="مشکل خود را کامل و واضح بنویسید…">${esc(SC.draft)}</textarea><div class="row"><small class="sub" id="scCnt">${fa(SC.draft.length)} / ۶۰۰</small><button class="btn grn" style="margin-right:auto" data-a="scSendText" ${SC.busy ? 'disabled' : ''}>ارسال پیام ➤</button></div>` : wait;
  const imgPane = il > 0 ? `<label class="sup-drop ${SC.img ? 'has' : ''}" for="scFile">${SC.img ? `<img src="${SC.img}" alt="">` : '<span>📷</span><b>انتخاب یا انداختن عکس</b><small>رسید پرداخت، اسکرین‌شات خطا و …</small>'}</label><input type="file" id="scFile" accept="image/*" hidden>
    <div class="row" style="margin-top:8px">${SC.img ? '<button class="btn sm sec" data-a="scImgClear">حذف عکس</button>' : '<small class="sub">حداکثر ۱ عکس در هر بار ارسال</small>'}<button class="btn grn" style="margin-right:auto" data-a="scSendImg" ${SC.img && !SC.busy ? '' : 'disabled'}>ارسال عکس ➤</button></div>` : wait;
  el.innerHTML = `<div class="sup-comp">${pills}<div class="tabs"><button class="tab ${SC.mode === 'text' ? 'on' : ''}" data-a="scMode" data-m="text">✍️ گفتگو</button><button class="tab ${SC.mode === 'img' ? 'on' : ''}" data-a="scMode" data-m="img">🖼️ ثبت عکس</button></div>
    ${out ? wait : SC.mode === 'text' ? textPane : imgPane}</div>`;
  const ta = document.getElementById('scText'); if (ta) ta.oninput = () => { SC.draft = ta.value; const c = document.getElementById('scCnt'); if (c) c.textContent = fa(ta.value.length) + ' / ۶۰۰'; };
  const fi = document.getElementById('scFile'); if (fi) fi.onchange = async () => { const f = fi.files && fi.files[0]; if (f) try { SC.img = await shrinkImage(f); scComp(); } catch (e) { toast(e.message, 'bad'); } };
}
async function shrinkImage(file) {
  if (!/^image\//.test(file.type)) throw new Error('فقط فایل عکس مجاز است');
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('عکس خوانده نشد')); i.src = url; });
    let w = im.naturalWidth, h = im.naturalHeight, sc = Math.min(1, 1280 / Math.max(w, h)); w = Math.round(w * sc); h = Math.round(h * sc);
    for (let tries = 0; tries < 7; tries++) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
      for (const q of [0.8, 0.68, 0.56, 0.45]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 440000) return d; }
      w = Math.round(w * .78); h = Math.round(h * .78);
    }
    throw new Error('عکس خیلی بزرگ است؛ عکس دیگری انتخاب کنید');
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- اکشن‌ها ---------- */
const A = {
  back, nav: d => go(d.to),
  drawer() { root.classList.toggle('drawer-open'); }, drawerClose() { root.classList.remove('drawer-open'); },
  /* پشتیبانی */
  scPick: d => go('supportRules', { cat: d.c }),
  scReject() { toast('برای استفاده از پشتیبانی باید قوانین را بپذیرید'); home(); },
  async scAccept(d, el) {
    el.disabled = true;
    try { const r = await api('POST', '/api/support/tickets', { category: d.c, accepted_rules: true }); S.stack.pop(); go('supportChat', { id: r.ticket.id }); }
    catch (e) { el.disabled = false; throw e; }
  },
  scOpen: d => go('supportChat', { id: +d.id }),
  scMode(d) { SC.mode = d.m; scComp(); },
  async scSendText() {
    const text = SC.draft.trim(); if (text.length < 3) return toast('پیام خیلی کوتاه است', 'bad');
    SC.busy = true; scComp();
    try { await api('POST', `/api/support/tickets/${SC.id}/messages`, { text }); SC.draft = ''; toast('✅ پیام ارسال شد', 'good'); } finally { SC.busy = false; await scPull(false); }
  },
  async scSendImg() {
    if (!SC.img) return; SC.busy = true; scComp();
    try { await api('POST', `/api/support/tickets/${SC.id}/messages`, { image: SC.img }); SC.img = null; SC.mode = 'text'; toast('✅ عکس ارسال شد', 'good'); } finally { SC.busy = false; await scPull(false); }
  },
  scImgClear() { SC.img = null; scComp(); },
  scZoom(d) { const src = SC.imgs[d.id]; if (!src) return; const z = document.createElement('div'); z.className = 'sup-zoom'; z.innerHTML = `<img src="${src}" alt=""><button>✕</button>`; z.onclick = () => z.remove(); root.appendChild(z); },
  async scRate(d) { await api('POST', `/api/support/tickets/${SC.id}/rate`, { stars: +d.s }); toast('🙏 ممنون از امتیاز شما', 'good'); await scPull(false); SC.ticket.rating = +d.s; scComp(); },
  scNew() { S.stack = [{ name: 'home' }, { name: 'support' }]; draw(); },
  rate() {   // باز کردن صفحهٔ نظر/امتیاز برنامه در مایکت؛ اگر مایکت نصب نبود یا WebView لینک را نبست، صفحهٔ وب مایکت باز می‌شود
    const web = RATE_URL || ('https://myket.ir/app/' + RATE_PKG);
    let left = false; const onHide = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', onHide);
    openMyket('comment?id=' + encodeURIComponent(RATE_PKG));
    setTimeout(() => { document.removeEventListener('visibilitychange', onHide); if (!left) window.open(web, '_blank'); }, 1600);
  },
  async logout() { try { await api('POST', '/api/logout'); } catch {} logoutLocal(); },
  exit() { leaveMatchUi(); clearTimers(); hide(); if (S.played) location.reload(); },
  authTab: d => V.auth(d.t),
  async doCreate() {
    const b = document.getElementById('bCreate'); b.disabled = true;
    try { const r = await api('POST', '/api/register', { display_name: document.getElementById('fDisplay').value, username: document.getElementById('fUser').value, password: document.getElementById('fPass').value }); S.token = r.token; LS.set('cmdr_token', r.token); await bootAfterAuth(); toast('حساب ساخته شد 🎉 ۵۰۰ سکه هدیه گرفتید', 'good'); }
    catch (e) { b.disabled = false; toast(e.message, 'bad'); }
  },
  async doLogin() { const r = await api('POST', '/api/login', { username: document.getElementById('fUser').value, password: document.getElementById('fPass').value }).catch(e => { const h = document.getElementById('hLogin'); if (h) h.textContent = e.message; throw e; }); S.token = r.token; LS.set('cmdr_token', r.token); await bootAfterAuth(); },
  copyUid() { const t = String(S.me.uid); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('UID کپی شد', 'good')).catch(() => { const i = document.createElement('input'); i.value = t; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); toast('UID کپی شد', 'good'); } catch { toast(t); } i.remove(); }); },
  setOpt: d => saveSettings({ [d.k]: isNaN(+d.v) ? d.v : +d.v }),
  setTog: d => saveSettings({ [d.k]: !({ ...DEF_SET, ...S.me.settings })[d.k] }),
  autoDevice() { const p = deviceProfile(); const dev = p.device; delete p.device; return saveSettings({ ...p, device: dev }).then(() => toast('تنظیم مناسب دستگاه (' + dev + ') اعمال شد', 'good')); },
  async txMore() { const r = await api('GET', '/api/transactions?limit=30&before=' + S.txNext); document.getElementById('txList').insertAdjacentHTML('beforeend', r.items.map(S.txRow).join('')); S.txNext = r.next; if (!r.next) document.getElementById('txMore').style.display = 'none'; },
  // فروشگاه
  async giftRedeem() {
    const inp = document.getElementById('giftCode'), msg = document.getElementById('giftMsg'), btn = document.getElementById('giftBtn');
    const code = (inp.value || '').trim(); const say = (t, k) => { msg.textContent = t; msg.className = 'gift-msg ' + (k || ''); };
    if (!code) { say('لطفاً کد هدیه را وارد کنید', 'bad'); inp.focus(); return; }
    btn.disabled = true; say('در حال بررسی کد در سرور…');
    try {
      const r = await api('POST', '/api/gift/redeem', { code });
      S.me = r.profile; setCoins(S.me.coins, true);
      const o = document.createElement('div'); o.className = 'gift-win';
      o.innerHTML = `<div style="position:relative"><div style="font-size:86px;filter:drop-shadow(0 0 24px rgba(251,191,36,.9))">🎁</div><div class="ttl">کد هدیه فعال شد!</div><div class="amt">${r.coins ? '<i class="cn"></i> ' + fa(r.coins) : '🎁 هدیهٔ ویژه'}</div><div class="sub" style="margin-bottom:16px">${r.rewards && r.rewards.length ? esc(r.summary) + ' به حساب شما اضافه شد' : 'سکه به حساب شما اضافه شد'} · موجودی: ${fa(S.me.coins)}</div><button class="btn grn">عالیه!</button></div>`;
      for (let i = 0; i < 18; i++) { const c = document.createElement('i'); c.className = 'rain'; c.innerHTML = '<i class="cn"></i>'; c.style.cssText = `left:${Math.random() * 96}%;animation-delay:${Math.random() * 1.2}s`; o.appendChild(c); }
      o.querySelector('button').onclick = () => { o.remove(); V.shop({ tab: 'gift' }); }; root.appendChild(o);
    } catch (e) { say(e.message || 'خطا', 'bad'); btn.disabled = false; inp.select(); }
  },
  shopCoins: () => { S.shopTab = 'coins'; go('shop', { tab: 'coins' }); }, shopTab: d => { S.shopTab = d.t; V.shop({ tab: d.t }); },
  openCountry: d => { S.cart = null; go('country', { id: d.id }); },
  cTab: d => { S.stack[S.stack.length - 1].arg = { id: d.id, tab: d.t }; V.country({ id: d.id, tab: d.t }); },
  cartUnit(d) { const c = S.cart; const i = c.units.indexOf(d.u); i >= 0 ? c.units.splice(i, 1) : c.units.push(d.u); c.idem = null; V.country({ id: c.id, tab: S.cartView.tab }); },
  async checkout(d) {
    const c = S.cart || { id: d.id, units: [] }; const cty = S.cat.countries.find(x => x.id === d.id); c.idem = c.idem || uuid();
    const body = { units: c.units, idem: c.idem }; if (!countryOpen(cty)) body.country = d.id;
    let r; try { r = await api('POST', '/api/shop/purchase', body); }
    catch (e) { if (e.code === 'insufficient_coins') { toast('❌ موجودی سکه کافی نیست', 'bad'); V.country({ id: d.id, tab: 'cart' }); return; } throw e; }
    S.me = r.profile; setCoins(S.me.coins, true); S.cart = null; await V.country({ id: d.id, tab: 'cart' }); successFx('خرید انجام شد', 'موارد خریداری‌شده فعال شدند و در تراکنش‌ها ثبت شد');
  },
  invoice(d) { if (!d.code && !d.tx) return; go('invoice', d.code ? { code: d.code } : { tx: d.tx }); },
  copyOrder(d) { const t = String(d.code || ''); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('کد سفارش کپی شد', 'good')).catch(() => toast('کد سفارش: ' + t)); },
  invSupport() { go('support'); },
  async buyCoins(d) {
    const pay = window.CommanderPay;
    if (!S.cat.iap_enabled) return toast('💳 خرید سکه هنوز فعال نشده است');
    if (!pay || typeof pay.purchase !== 'function') return toast('💳 خرید سکه فقط در نسخهٔ نصب‌شده از مایکت ممکن است');
    if (S.buying) return; S.buying = true;
    if (pay.setSkus) pay.setSkus((S.cat.packs || []).map(p => p.sku));
    try {
      const res = await pay.purchase(d.sku); if (!res || !res.purchaseToken) return toast('خرید لغو شد');
      const r = await creditPurchase(res.sku || d.sku, res.purchaseToken);
      await V.shop({ tab: 'coins' });
      successFx('سکه‌ها واریز شد', (r.coins ? `${fa(r.coins)} سکه به حساب شما اضافه شد` : 'این خرید قبلاً در حساب شما ثبت شده بود') + (r.order_code ? ` · کد سفارش ${r.order_code} (فاکتور در «تراکنش‌ها»)` : ''));
    } catch (e) { toast('❌ ' + (e.message || 'خطا در پرداخت') + ' — اگر مبلغ کسر شده، سکه‌ها تا چند لحظهٔ دیگر خودکار واریز می‌شود', 'bad'); }
    finally { S.buying = false; }
  },
  // جستجو و دوستان
  async search() { const q = document.getElementById('fSearch').value.trim(); if (q.length < 2) return toast('حداقل ۲ حرف وارد کنید'); const r = await api('GET', '/api/players/search?q=' + encodeURIComponent(q)); document.getElementById('sRes').innerHTML = r.players.length ? r.players.map(p => `<div class="item"><span class="dot ${p.online ? 'on' : ''}"></span><span class="grow">${nm(p.uid, p.display_name)}<div class="sub">UID ${p.uid}</div></span>${p.relation === 'accepted' ? '<span class="badge b-own">دوست</span>' : p.relation === 'pending' ? '<span class="badge b-lock">در انتظار</span>' : `<button class="btn sm" data-a="frAdd" data-uid="${p.uid}">➕ درخواست دوستی</button>`}</div>`).join('') : '<div class="sub">بازیکنی پیدا نشد.</div>'; },
  async frAdd(d, el) { const r = await api('POST', '/api/friends/request', { uid: +d.uid }); el.outerHTML = `<span class="badge b-lock">${r.accepted ? 'دوست شدید' : 'ارسال شد'}</span>`; if (r.accepted) V.home(); },
  async frAccept(d) { await api('POST', '/api/friends/respond', { uid: +d.uid, accept: true }); V.home(); }, async frDecline(d) { await api('POST', '/api/friends/respond', { uid: +d.uid, accept: false }); V.home(); },
  async frRemove(d) { if (!confirm('این دوست حذف شود؟')) return; await api('DELETE', '/api/friends/' + d.uid); V.home(); },
  // اتحاد
  allianceOpen: () => go('alliance'), alMode(d) { S.alMode = d.m; document.getElementById('mOpen').classList.toggle('on', d.m === 'open'); document.getElementById('mReq').classList.toggle('on', d.m === 'request'); },
  async alCreate() { const r = await api('POST', '/api/alliances', { name: document.getElementById('aName').value, tag: document.getElementById('aTag').value, description: document.getElementById('aDesc').value, join_mode: S.alMode }); S.me = r.profile; setCoins(S.me.coins, true); toast('اتحاد ساخته شد', 'good'); V.alliance(); },
  alSearch: () => V.alliance({ q: document.getElementById('aQ').value }),
  async alJoin(d) { const r = await api('POST', `/api/alliances/${d.id}/join`); toast(r.joined ? 'به اتحاد پیوستید' : 'درخواست ارسال شد', 'good'); V.alliance(); },
  async alDecline(d) { await api('POST', '/api/alliances/invites/decline', { id: +d.id }); V.alliance(); },
  async alResp(d) { await api('POST', `/api/alliances/${S.alliance.alliance.id}/respond`, { uid: +d.u, accept: d.ok === '1' }); V.alliance(); },
  async alKick(d) { if (confirm('این عضو اخراج شود؟')) { await api('POST', `/api/alliances/${S.alliance.alliance.id}/kick`, { uid: +d.u }); V.alliance(); } },
  async alRole(d) { if (d.r === 'leader' && !confirm('رهبری به این عضو منتقل شود؟')) return; await api('POST', `/api/alliances/${S.alliance.alliance.id}/role`, { uid: +d.u, role: d.r }); V.alliance(); },
  async alInvite() { const v = document.getElementById('aInv').value.trim(); await api('POST', `/api/alliances/${S.alliance.alliance.id}/invite`, { uid: +v }); toast('دعوت ارسال شد', 'good'); document.getElementById('aInv').value = ''; },
  async alSend() { const i = document.getElementById('aMsg'); if (!i.value.trim()) return; await api('POST', `/api/alliances/${S.alliance.alliance.id}/messages`, { text: i.value }); i.value = ''; },
  async alLeave() { if (!confirm('مطمئنید؟')) return; await api('POST', '/api/alliances/leave'); V.alliance(); },
  // بازی
  playDuel: () => startDuelQueue(),
  async playTeam() { const r = await api('POST', '/api/lobby/create'); go('lobby', { id: r.lobby_id }); },
};

/* ---------- لابی چهار به چهار ---------- */
V.lobby = async function ({ id }) {
  const fr = await api('GET', '/api/friends'); let L = null, ws = null, myUid = S.me.uid, closed = false;
  const draw2 = () => {
    if (!L) return setScr(`<div class="scr">${header('🛡️ لابی')}<div class="center"><div class="radar"><i></i><i></i><i></i><div class="ctr">🛡️</div></div><div>در حال اتصال به لابی…</div></div></div>`);
    const lead = L.leader === myUid, search = L.status === 'searching', slots = [];
    for (let i = 0; i < L.size; i++) { const m = L.members[i]; slots.push(m ? `<div class="slot f"><span style="font-size:26px">🪖</span>${nm(m.uid, m.name)}${m.uid === L.leader ? '<span class="badge b-gold">سرپرست</span>' : lead ? `<button class="btn sm red" data-a="lbKick" data-u="${m.uid}">اخراج</button>` : ''}</div>` : `<div class="slot"><span style="font-size:26px;opacity:.5">➕</span><span class="sub">خالی</span></div>`); }
    const need = (L.size * 2) - L.members.length;
    setScr(`<div class="scr">${header('🛡️ لابی نبرد تیمی', `<span class="badge b-gold">🏆 ${fa(S.cat.cfg.reward.team)} سکه</span>`)}<div class="scroll">
      ${search ? `<div class="card" style="text-align:center"><div class="radar" style="margin:0 auto;width:140px;height:140px"><i></i><i></i><i></i><div class="sweep"></div><div class="ctr" style="font-size:38px">⚔️</div></div><div class="ttl" style="margin-top:10px">در حال جستجوی ${fa(need)} بازیکن دیگر…</div><div class="sub">${L.members.length === L.size ? 'برای تیم مقابل' : 'برای تکمیل تیم شما و تیم مقابل'}</div>${lead ? '<button class="btn sec" style="margin-top:12px" data-a="lbCancel">لغو جستجو</button>' : ''}</div>` : ''}
      <div class="card"><h3>👥 تیم شما<small>${fa(L.members.length)} / ${fa(L.size)}</small></h3><div class="slots">${slots.join('')}</div></div>
      ${lead && !search ? `<div class="card"><h3>📨 دعوت دوستان</h3>${fr.friends.length ? fr.friends.map(f => `<div class="item"><span class="dot ${f.online ? 'on' : ''}"></span><span class="grow">${nm(f.uid, f.display_name)}</span>${L.members.some(m => m.uid === f.uid) ? '<span class="badge b-own">در لابی</span>' : `<button class="btn sm" data-a="lbInvite" data-u="${f.uid}" ${f.online ? '' : 'disabled'}>دعوت</button>`}</div>`).join('') : '<div class="sub">دوستی ندارید.</div>'}
        ${S.alliance && S.alliance.alliance ? '<button class="btn sec wide" style="margin-top:10px" data-a="lbInviteAl">📣 ارسال دعوت در اتحاد</button>' : ''}</div>
      <button class="btn grn wide" data-a="lbStart">${L.members.length < L.size ? `شروع (جستجوی ${fa(need)} نفر دیگر)` : 'شروع بازی'}</button>` : ''}
      ${!lead && !search ? '<div class="sub" style="text-align:center">منتظر شروع توسط سرپرست…</div>' : ''}</div></div>`);
  };
  draw2();
  const connect = () => {
    ws = new WebSocket(wsUrl(`/api/lobby/${id}/ws`)); S.lobbyWs = ws;
    ws.onmessage = ev => { const m = JSON.parse(ev.data);
      if (m.type === 'lobby') { L = m.lobby; if (m.me) myUid = m.me; draw2(); }
      else if (m.type === 'matched') { closed = true; ws.close(); connectMatch(m.matchId, 'team'); }
      else if (m.type === 'kicked') { closed = true; toast('از لابی اخراج شدید', 'bad'); home(); }
      else if (m.type === 'error') { closed = true; toast(m.code === 'full' ? 'لابی پر است' : 'دعوت معتبر نیست', 'bad'); home(); } };
    ws.onclose = () => { if (!closed && S.stack.length && S.stack[S.stack.length - 1].name === 'lobby') setTimeout(() => !closed && connect(), 1500); };
  };
  connect();
  A.lbStart = () => ws.send(JSON.stringify({ type: 'start' })); A.lbCancel = () => ws.send(JSON.stringify({ type: 'cancel' }));
  A.lbKick = d => ws.send(JSON.stringify({ type: 'kick', uid: +d.u }));
  A.lbInvite = guard(async d => { await api('POST', `/api/lobby/${id}/invite`, { uid: +d.u }); toast('دعوت ارسال شد', 'good'); });
  A.lbInviteAl = guard(async () => { const r = await api('POST', `/api/lobby/${id}/invite`, { alliance: true }); toast(`دعوت برای ${fa(r.invited)} عضو آنلاین اتحاد ارسال شد`, 'good'); });
  S.pageCleanup = () => { closed = true; try { ws.close(); } catch {} };
};

/* ---------- جستجوی حریف (دوئل) ---------- */
function startDuelQueue() {
  show(); clearTimers(); let t0 = Date.now(), done = false;
  setScr(`<div class="scr"><div class="center"><div class="radar"><i></i><i></i><i></i><div class="sweep"></div><div class="ctr">🌐</div></div>
    <div class="ttl">در حال جستجوی حریف در سرور…</div><div class="sub">دوئل تک‌به‌تک · جایزهٔ برد ${fa(S.cat.cfg.reward.duel)} سکه</div><div class="timer" id="qT">00:00</div><button class="btn sec" data-a="qCancel">لغو جستجو</button></div></div>`);
  every(500, () => { const el = document.getElementById('qT'); if (el) { const s = Math.floor((Date.now() - t0) / 1000); el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); } });
  const ws = new WebSocket(wsUrl('/api/mm/ws')); S.qWs = ws;
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.type === 'matched') { done = true; matchFound(m.opponent.name, () => connectMatch(m.matchId, 'duel'), m.opponent.uid); } else if (m.type === 'error') { toast('خطا در یافتن حریف', 'bad'); home(); } };
  ws.onclose = () => { if (!done && S.qWs === ws) { toast('ارتباط با سرور قطع شد', 'bad'); home(); } };
  A.qCancel = () => { done = true; try { ws.send(JSON.stringify({ type: 'cancel' })); ws.close(); } catch {} home(); };
}
function matchFound(opp, next, oppUid) {
  clearTimers();
  setScr(`<div class="scr"><div class="center"><div class="ttl" style="font-size:26px">⚔️ حریف پیدا شد!</div><div class="vs"><div class="p">${nm(S.me.uid, S.me.display_name)}</div><div class="x">VS</div><div class="p">${nm(oppUid, opp)}</div></div><div class="sub">آماده‌سازی نبرد…</div></div></div>`);
  setTimeout(next, 2600);
}

/* ===================== اتاق بازی ===================== */
const M = { id: null, mode: null, ws: null, v: null, off: 0, tries: 0, haveVer: 0, snap: null, finished: false, myTurn: false, built: false, ending: false };
window.__onlM = M;
const nowS = () => Date.now() + M.off;
function leaveMatchUi() { clearInterval(OM.koT); try { M.finished = true; chatSync(); M.ws && M.ws.close(); } catch {} M.ws = null; OM.active = false; const h = document.getElementById('onlHud'); h && h.classList.remove('on'); const b = document.getElementById('onlBlock'); b && b.classList.remove('on'); clearInterval(M.tick); }
function connectMatch(id, mode) {
  Object.assign(M, { id, mode, v: null, tries: 0, haveVer: 0, snap: null, finished: false, myTurn: false, built: false, ending: false }); S.played = true; chReset(); open();
  function open() {
    const ws = new WebSocket(wsUrl(`/api/match/${id}/ws`)); M.ws = ws;
    ws.onopen = () => { M.tries = 0; };
    ws.onmessage = ev => { try { onMatchMsg(JSON.parse(ev.data)); } catch (e) { console.error('[onl] msg', e); } };
    ws.onclose = () => { if (!M.finished && M.ws === ws && M.tries++ < 40) setTimeout(open, 1500); else if (!M.finished && M.ws === ws) { toast('ارتباط با اتاق بازی قطع شد', 'bad'); home(); } };
  }
  clearInterval(M.tick); M.tick = setInterval(matchTick, 250);
}
const send = o => { if (M.ws && M.ws.readyState === 1) M.ws.send(JSON.stringify(o)); };
function applyOnlineCities(cities) {
  if (!cities || typeof gameState === 'undefined' || !gameState || !gameState.cities) return;
  for (const [id, owner] of Object.entries(cities)) if (gameState.cities[id]) gameState.cities[id].owner = owner;
  try { for (const h of Object.values(gameState.hexes || {})) if (h.cityId && gameState.cities[h.cityId]) h.owner = gameState.cities[h.cityId].owner; markMapDirty && markMapDirty(); updateHUD && updateHUD(); } catch {}
}
function onMatchMsg(m) {
  switch (m.type) {
    case 'state': if (!m.state) return; M.v = m.state; applyOnlineCities(m.state.cities); M.off = m.state.now - Date.now(); M.myUid = m.state.me.uid; M.myCountry = m.state.me.country; (m.state.chat || []).forEach(x => chatAdd(x, true)); routePhase(); break;
    case 'picked': M.v.taken[m.country] = m.uid; const p = M.v.players.find(x => x.uid === m.uid); if (p) p.country = m.country; if (m.uid === M.myUid) M.myCountry = m.country; if (M.v.phase === 'pick') renderPick(); break;
    case 'pick_error': toast(m.message || 'انتخاب ممکن نیست', 'bad'); renderPick(); break;
    case 'presence': { const p = M.v && M.v.players.find(x => x.uid === m.uid); if (p) p.connected = m.connected; break; }
    case 'phase': Object.assign(M.v, { phase: m.phase, deadline: m.deadline || M.v.deadline }); if (m.scores) M.v.scores = m.scores; if (m.cities) { M.v.cities = m.cities; applyOnlineCities(m.cities); } if (m.seed) M.v.seed = m.seed; if (m.players) { M.v.players = m.players; const me = m.players.find(x => x.uid === M.myUid); M.myCountry = me.country; }
      if (m.phase === 'playing') { M.v.order = m.order; M.v.turn = m.turn; M.v.endsAt = m.endsAt; M.off = m.now - Date.now(); } routePhase(); break;
    case 'turn': M.v.turn = m.turn; M.v.scores = m.scores; M.v.snapVer = m.snapVer; M.v.cities = m.cities || M.v.cities; M.off = m.now - Date.now(); applyOnlineCities(m.cities); onTurn(); break;
    case 'snap_begin': M.snap = { ver: m.ver, total: m.total, parts: [] }; break;
    case 'snap_chunk': if (M.snap && M.snap.ver === m.ver) { M.snap.parts[m.i] = m.data; if (M.snap.parts.filter(Boolean).length === M.snap.total) { const s = M.snap; M.snap = null; applySnapshot(s).then(() => { M.haveVer = s.ver; if (M.myTurn === 'waiting') beginMyTurn(); }).catch(e => { console.error('[onl] snapshot', e); toast('خطا در دریافت وضعیت بازی', 'bad'); }); } } break;
    case 'chat': chatAdd(m); break;
    case 'muted': toast('🔇 چت شما توسط مدیریت موقتاً بسته شده است', 'bad'); break;
    case 'result': M.finished = true; showResult(m); break;
  }
}
function matchTick() {
  const v = M.v; if (!v) return; const t = nowS();
  const set = (id, txt, low) => { const el = document.getElementById(id); if (el) { el.textContent = txt; el.classList.toggle('low', !!low); } };
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  if (v.phase === 'pick') set('mTimer', mmss(v.deadline - t), v.deadline - t < 10000);
  if (v.phase === 'rules') set('mTimer', mmss(v.deadline - t));
  if (v.phase === 'playing' && v.turn) {
    const tl = v.turn.deadline - t, gl = v.endsAt - t; set('hGame', mmss(gl)); set('hTurn', mmss(tl), tl < 20000);
    if (M.myTurn === true && tl <= 0 && !M.ending) { toast('زمان نوبت تمام شد'); window.endPlayerTurn && window.endPlayerTurn(); }
  }
}
function routePhase() {
  const v = M.v; if (!v) return; chatSync();
  if (v.phase === 'pick') { show(); renderPick(); }
  else if (v.phase === 'build') { show(); renderBuild(); }
  else if (v.phase === 'rules') { show(); renderRules(); }
  else if (v.phase === 'playing') { startPlaying(); }
  else if (v.phase === 'finished') { M.finished = true; showResult({ winner: v.winner ?? null, scores: v.scores, reward: v.cfg ? 0 : 0, reason: 'done' }); }
}
const pname = u => (M.v.players.find(p => p.uid === u) || {}).name || '؟';
function renderPick() {
  const v = M.v; if (!v || v.phase !== 'pick') return; const q = (document.getElementById('cQ') || {}).value || ''; const me = v.players.find(p => p.uid === M.myUid); const mine = me && me.country;
  const un = new Set(v.unlocked), takenBy = c => v.taken[c];
  const list = S.cat.countries.filter(c => !q || c.name.includes(q) || c.id.toLowerCase().includes(q.toLowerCase()));
  const teams = [0, 1].map(s => `<div class="sub" style="flex:1"><b style="color:${s === me.side ? '#7dd3fc' : '#fca5a5'}">${s === me.side ? 'تیم شما' : 'تیم مقابل'}</b><br>${v.players.filter(p => p.side === s).map(p => `${nm(p.uid, p.name)} ${p.country ? S.cat.countries.find(c => c.id === p.country).flag : '⏳'}`).join('<br>')}</div>`).join('');
  setScr(`<div class="scr"><div class="head"><h2 style="font-size:16px">🌍 انتخاب کشور</h2><span style="margin-right:auto" class="timer" id="mTimer" style="font-size:22px">01:00</span></div><div class="scroll">
    <div class="card" style="display:flex;gap:10px">${teams}</div>
    <div class="sub" style="margin-bottom:8px">${mine ? `✅ کشور شما: <b>${S.cat.countries.find(c => c.id === mine).flag} ${esc(S.cat.countries.find(c => c.id === mine).name)}</b> — منتظر بقیه بازیکنان…` : 'کشور خود را انتخاب کنید. اگر تا پایان زمان انتخاب نکنید، یکی از کشورهای بازِ شما به‌صورت تصادفی انتخاب می‌شود.'}</div>
    <input class="inp rtl" id="cQ" placeholder="🔍 جستجوی کشور" value="${esc(q)}" style="margin-bottom:10px">
    <div class="cgrid">${list.map(c => { const tk = takenBy(c.id), isMine = mine === c.id, lock = !un.has(c.id); return `<button class="ccard ${isMine ? 'mine' : tk ? 'taken' : lock ? 'lock' : ''}" data-a="pick" data-c="${c.id}"><div class="fl">${c.flag}</div><b>${esc(c.name)}</b><small>${tk ? '✖ ' + esc(pname(tk)) : isMine ? '✔ شما' : lock ? 'قفل' : 'قدرت ' + fa(c.power)}</small></button>`; }).join('')}</div></div></div>`);
  const qi = document.getElementById('cQ'); qi.addEventListener('input', () => { const pos = qi.selectionStart; renderPick(); const n = document.getElementById('cQ'); n.focus(); n.setSelectionRange(pos, pos); });
}
A.pick = d => { const v = M.v, me = v.players.find(p => p.uid === M.myUid); if (me.country) return toast('کشور خود را قبلاً انتخاب کرده‌اید'); if (v.taken[d.c]) return toast('این کشور قبلاً انتخاب شده است', 'bad'); if (!v.unlocked.includes(d.c)) return toast('🔒 این کشور برای شما قفل است؛ از فروشگاه بخرید', 'bad'); send({ type: 'pick', country: d.c }); };
const BUILD_STEPS = ['ساخت قاره‌ها و اقیانوس‌ها…', 'قرار دادن کشورها و مرزها…', 'ساخت شهرها و پایگاه‌ها…', 'بیدار کردن هوش مصنوعی کشورها…', 'آماده‌سازی نبرد…'];
function renderBuild() {
  setScr(`<div class="scr"><div class="center"><div class="globe"></div><div class="ttl">دنیا در حال ساخته شدن است</div><div class="sub" id="bStep">${BUILD_STEPS[0]}</div><div class="bar"><i id="bBar"></i></div><div class="sub">همهٔ بازیکنان هم‌زمان وارد می‌شوند</div></div></div>`);
  if (M.built) return; M.built = true; let i = 0;
  const adv = () => { const b = document.getElementById('bBar'), s = document.getElementById('bStep'); if (b) b.style.width = Math.min(92, 12 + i * 20) + '%'; if (s) s.textContent = BUILD_STEPS[Math.min(i, BUILD_STEPS.length - 1)]; i++; };
  adv(); const iv = setInterval(adv, 1400);
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    try { OM.startWorld(M); } catch (e) { console.error('[onl] startWorld', e); toast('خطا در ساخت جهان بازی', 'bad'); }
    clearInterval(iv); const b = document.getElementById('bBar'); if (b) b.style.width = '100%'; await sleep(500); send({ type: 'loaded' });
  }));
}
function renderRules() {
  const R = [['⏱️', 'مدت کل بازی ۳۰ دقیقه است.'], ['🎯', `هر بازیکن در نوبت خود ${fa(M.v.cfg.turn / 60)} دقیقه وقت دارد؛ سپس نوبت حریف می‌شود.`], ['⏭️', 'اگر کارتان زودتر تمام شد، می‌توانید نوبت را رد کنید.'], ['🏙️', 'در پایان ۳۰ دقیقه، هر کس شهرهای بیشتری را تصرف کرده و خاک خود را گسترش داده باشد برنده است.'], ['🤖', 'بقیهٔ کشورها را هوش مصنوعیِ بسیار هوشمند و قدرتمند کنترل می‌کند.'], ['🏆', `جایزهٔ برد: ${fa(S.cat.cfg.reward[M.mode === 'team' ? 'team' : 'duel'])} سکه${M.mode === 'team' ? ' برای هر نفر' : ''}`]];
  setScr(`<div class="scr"><div class="head"><h2>📜 قوانین بازی</h2><span style="margin-right:auto" class="timer" id="mTimer">00:12</span></div><div class="scroll"><div class="clist">${R.map(r => `<div class="rule"><i>${r[0]}</i><span>${r[1]}</span></div>`).join('')}</div><button class="btn grn wide" style="margin-top:16px" data-a="ack">متوجه شدم ✔</button></div></div>`);
}
A.ack = d => { send({ type: 'ack' }); const b = document.querySelector('[data-a=ack]'); if (b) { b.disabled = true; b.textContent = 'منتظر بقیه بازیکنان…'; } };

/* ===================== چت آنلاین (نام نمایشی + کشور انتخابی) ===================== */
const CH = { msgs: [], seen: new Set(), open: false, unread: 0, last: 0 };
function chReset() { CH.msgs = []; CH.seen = new Set(); CH.unread = 0; CH.open = false; const l = document.getElementById('chList'); if (l) l.innerHTML = ''; chBadge(); const p = document.getElementById('chPanel'); p && p.classList.remove('on'); }
function chCountry(id) { return (id && S.cat && S.cat.countries) ? S.cat.countries.find(c => c.id === id) || null : null; }
function chBadge() { const b = document.getElementById('chBadge'); if (!b) return; b.textContent = CH.unread > 9 ? '۹+' : fa(CH.unread); b.style.display = CH.unread ? 'grid' : 'none'; }
function ensureChat() {
  if (document.getElementById('onlChat')) return;
  const st = document.createElement('style');
  st.textContent = `#onlChat{position:fixed;left:10px;bottom:84px;z-index:2147483000;direction:rtl;font-family:inherit;display:none}
#onlChat.on{display:block}
#chFab{width:48px;height:48px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(15,23,42,.92);color:#fff;font-size:22px;position:relative;box-shadow:0 4px 14px rgba(0,0,0,.5)}
#chBadge{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;border-radius:10px;background:#ef4444;color:#fff;font-size:11px;font-style:normal;display:none;place-items:center;padding:0 4px}
#chPanel{display:none;position:absolute;left:0;bottom:58px;width:min(86vw,330px);height:min(52vh,380px);background:rgba(10,16,30,.96);border:1px solid rgba(255,255,255,.2);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.6);flex-direction:column;overflow:hidden}
#chPanel.on{display:flex}
#chPanel .chh{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:rgba(255,255,255,.07);color:#fff;font-size:14px}
#chPanel .chh button{background:none;border:0;color:#fff;font-size:16px}
#chPl{display:flex;flex-direction:column;gap:5px;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.18)}
.chp{display:flex;align-items:center;gap:7px;padding:6px 9px;border-radius:10px;font-size:13px;color:#fff;background:rgba(255,255,255,.07)}
.chp.en{background:rgba(239,68,68,.16);border:1px solid rgba(248,113,113,.35)}.chp.al{background:rgba(59,130,246,.16);border:1px solid rgba(96,165,250,.3)}.chp.me{background:rgba(34,197,94,.16);border:1px solid rgba(74,222,128,.3)}
.chp .fl{font-size:22px}.chp b{font-size:13.5px}.chp small{opacity:.75;font-size:12px}.chp em{margin-right:auto;font-style:normal;font-size:11px;opacity:.85}
.chp .dot{width:8px;height:8px;border-radius:50%;background:#64748b}.chp .dot.on{background:#22c55e;box-shadow:0 0 6px #22c55e}
#chList{flex:1;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
.chm{max-width:88%;padding:6px 9px;border-radius:10px;background:rgba(255,255,255,.08);color:#fff;font-size:13px;line-height:1.5;word-break:break-word}
.chm.me{align-self:flex-start;background:rgba(34,197,94,.22)}
.chm.al{align-self:flex-start;background:rgba(59,130,246,.22)}
.chm.en{align-self:flex-end;background:rgba(239,68,68,.22)}
.chm .chw{display:flex;align-items:center;gap:5px;font-size:12px;opacity:.9;margin-bottom:2px}
.chm .chw small{opacity:.7}
#chForm{display:flex;gap:6px;padding:8px;border-top:1px solid rgba(255,255,255,.12)}
#chInp{flex:1;min-width:0;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;padding:8px 10px;font-size:14px;direction:rtl;font-family:inherit}
#chForm button{border:0;border-radius:10px;background:#22c55e;color:#fff;padding:0 14px;font-size:16px}`;
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'onlChat';
  d.innerHTML = '<button id="chFab" type="button" aria-label="چت">💬<i id="chBadge"></i></button><div id="chPanel"><div class="chh"><b>💬 چت بازی</b><button id="chX" type="button">✕</button></div><div id="chPl"></div><div id="chList"></div><form id="chForm" autocomplete="off"><input id="chInp" maxlength="200" placeholder="پیام برای بازیکنان…"><button type="submit">➤</button></form></div>';
  document.body.appendChild(d);
  const toggle = on => { CH.open = on; document.getElementById('chPanel').classList.toggle('on', on); if (!on) clearInterval(CH.plT); if (on) { CH.unread = 0; chBadge(); chRender(); clearInterval(CH.plT); CH.plT = setInterval(chPlayers, 1500); setTimeout(() => { const i = document.getElementById('chInp'); i && i.focus(); }, 50); } };
  document.getElementById('chFab').onclick = () => toggle(!CH.open);
  document.getElementById('chX').onclick = () => toggle(false);
  const inp = document.getElementById('chInp');
  ['keydown', 'keyup', 'keypress'].forEach(ev => inp.addEventListener(ev, e => e.stopPropagation()));
  document.getElementById('chForm').onsubmit = e => {
    e.preventDefault(); const t = inp.value.trim(); if (!t) return;
    if (Date.now() - CH.last < 700) return toast('کمی آهسته‌تر', 'bad');
    CH.last = Date.now(); send({ type: 'chat', text: t.slice(0, 200) }); inp.value = '';
  };
}
function chatSync() {
  ensureChat(); const el = document.getElementById('onlChat');
  const on = !!(M.v && M.ws && !M.finished && ['pick', 'build', 'rules', 'playing'].includes(M.v.phase));
  el.classList.toggle('on', on);
  if (!on) { const p = document.getElementById('chPanel'); p && p.classList.remove('on'); CH.open = false; }
}
function chPlayers() {
  const el = document.getElementById('chPl'); if (!el || !M.v) return; const me = M.v.players.find(p => p.uid === M.myUid); if (!me) return;
  const rank = p => p.uid === M.myUid ? 1 : p.side !== me.side ? 0 : 2;
  el.innerHTML = [...M.v.players].sort((a, b) => rank(a) - rank(b)).map(p => {
    const c = chCountry(p.country), rel = p.uid === M.myUid ? 'me' : p.side === me.side ? 'al' : 'en', tag = rel === 'me' ? 'شما' : rel === 'al' ? '🛡️ هم‌تیمی' : '⚔️ حریف';
    return `<div class="chp ${rel}"><span class="fl">${c ? c.flag : '🏳️'}</span><b>${nm(p.uid, p.name)}</b><small>${c ? esc(c.name) : 'در حال انتخاب کشور…'}</small><em>${tag}</em><span class="dot ${p.connected || p.bot ? 'on' : ''}"></span></div>`;
  }).join('');
}
function chRender() {
  chPlayers();
  const l = document.getElementById('chList'); if (!l) return;
  const me = M.v && M.v.players.find(p => p.uid === M.myUid);
  l.innerHTML = CH.msgs.map(m => {
    const c = chCountry(m.country), mine = m.uid === M.myUid, ally = me && m.side === me.side;
    return `<div class="chm ${mine ? 'me' : ally ? 'al' : 'en'}"><div class="chw"><span>${c ? c.flag : '🏳️'}</span><b>${nm(m.uid, m.name)}</b><small>${c ? esc(c.name) : ''}</small></div><div>${esc(m.text)}</div></div>`;
  }).join('');
  l.scrollTop = l.scrollHeight;
}
function chatAdd(m, quiet) {
  if (!m || !m.id || CH.seen.has(m.id)) return; CH.seen.add(m.id); CH.msgs.push(m); if (CH.msgs.length > 80) CH.msgs.shift();
  ensureChat();
  if (CH.open) chRender();
  else if (!quiet && m.uid !== M.myUid) { CH.unread++; chBadge(); const c = chCountry(m.country); toast(`${c ? c.flag : '💬'} ${m.name}: ${String(m.text).slice(0, 40)}`); }
}

/* ===================== پل اتصال به موتور بازی ===================== */
const OM = { active: false, humans: new Set(), myTurn: false };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hasEngine = () => typeof startNewGameCore === 'function' && typeof generateWorldMap === 'function';
OM.startWorld = function (m) {
  if (!hasEngine()) { console.warn('[onl] engine missing (test mode)'); return; }
  const v = m.v, rnd = Math.random;
  OM.active = true; OM.humans = new Set(v.players.filter(p => !p.bot).map(p => p.country)); OM.me = m.myCountry;
  const sel = (id, val) => { const e = document.getElementById(id); if (e) e.value = val; };
  sel('allianceModeSelect', 'none'); sel('victoryModeSelect', 'endless'); sel('difficultySelect', 'hard');
  try { chosenStartCountry = m.myCountry; } catch (e) { console.warn(e); }
  try { chosenDifficulty = 'hard'; } catch {}
  Math.random = mulberry(v.seed);
  try { startNewGameCore(); } finally { Math.random = rnd; }
  gameState.gid = 'online_' + m.id;
  gameState.online = { match: m.id, humans: [...OM.humans] };
  OM.tagTeams();
  OM.capOf = {}; try { for (const [k, c] of Object.entries(gameState.cities)) if (c.capital) OM.capOf[c.owner] = c.id || k; } catch {}
  clearInterval(OM.koT); M.ko = false;
  OM.koT = setInterval(() => {   // ضربهٔ فنی: به‌محض تصرف همهٔ شهرهای حریف، نوبت خودکار تمام می‌شود تا سرور بازی را ببندد
    try {
      if (!OM.active || OM.myTurn !== true || M.ending || M.ko || !M.v) return;
      const me = M.v.players.find(p => p.uid === M.myUid); if (!me) return;
      const foes = new Set(M.v.players.filter(p => p.side !== me.side && p.country).map(p => p.country));
      if (foes.size && !Object.values(gameState.cities).some(c => foes.has(c.owner))) {
        M.ko = true; toast('💥 همهٔ شهرهای حریف تصرف شد — ضربهٔ فنی!', 'good'); setTimeout(() => { try { endPlayerTurn(); } catch (e) { console.error(e); } }, 900);
      }
    } catch {}
  }, 800);
  for (const p of v.players.filter(x => x.bot)) { const co = gameState.countries[p.country]; if (co) co.aiType = p.skill >= 0.66 ? 'aggressive' : p.skill >= 0.44 ? 'opportunist' : 'defensive'; }
  try { closeModal('setupModal'); } catch {}
  const ms = document.getElementById('modeSelect'); if (ms) ms.classList.add('gone');
};
OM.tagTeams = function () {         // هم‌تیمی‌ها متحد هستند
  const v = M.v; if (!v || !gameState) return;
  for (const p of v.players) { const c = gameState.countries[p.country]; if (c) c.alliance = 'ONL_TEAM_' + p.side; }
};
// هوش مصنوعی فقط کشورهای غیرانسانی را اداره می‌کند
['runCountryAI', 'stepAIWarships', 'stepAllyWarSupport'].forEach(n => { const f = window[n]; if (typeof f === 'function') window[n] = function (cid) { if (OM.active && OM.humans.has(cid)) return; return f.apply(this, arguments); }; });
/* ---------- دیپلماسی انسان با انسان: آتش‌بس و پایان جنگ را خود بازیکنِ آن کشور تصمیم می‌گیرد، نه هوش مصنوعی ---------- */
// پیشنهاد در وضعیت بازی (gameState.onlineOffers) ذخیره و همراه عکس‌برداری به حریف می‌رسد؛
// حریف در شروع نوبت خودش پنجرهٔ پذیرش/رد/پیشنهاد متقابل را می‌بیند و جواب برای فرستنده اعلام می‌شود.
const humanC = cid => OM.active && OM.humans.has(cid);
const fmtTerms = g => g ? [g.money && fa(g.money) + ' 💰', g.oil && fa(g.oil) + ' بشکه نفت', g.fuelAmt && fa(g.fuelAmt) + ' واحد ' + ((typeof FUEL_TYPES !== 'undefined' && FUEL_TYPES[g.fuelType]) || 'سوخت'), g.gear && fa(g.gear) + ' ⚙️', ...(g.cities || []).map(c => 'شهر ' + ((gameState.cities[c] && gameState.cities[c].name) || c))].filter(Boolean).join(' + ') : '';
function addNote(toCid, text, good) { const g = gameState; g.onlineNotes = g.onlineNotes || {}; (g.onlineNotes[toCid] = g.onlineNotes[toCid] || []).push({ text, good: !!good }); }
function queueHumanOffer(pid, cid, kind, gives, wants, truceTurns) {
  const g = gameState, me = g.countries[pid], they = g.countries[cid];
  g.onlineOffers = g.onlineOffers || {};
  if (g.onlineOffers[pid] && g.onlineOffers[pid].from === cid) delete g.onlineOffers[pid];   // پیشنهاد متقابل جای پیشنهاد قبلی را می‌گیرد
  g.onlineOffers[cid] = { from: pid, kind, turn: g.turn, truceTurns: truceTurns || 0, aiGives: gives, aiWants: wants, fromAI: true,
    summary: fmtTerms(gives) || 'بدون پرداخت',
    message: `${me.flag} ${me.name}: «${kind === 'ceasefire' ? 'پیشنهاد آتش‌بس ' + fa(truceTurns || 5) + ' نوبتی' : 'پیشنهاد پایان دائمی جنگ'} می‌دهیم.»` };
  try { getWarDip(cid).pendingAI = null; } catch {}
  addEventLog(`📨 ${kind === 'ceasefire' ? 'پیشنهاد آتش‌بس' : 'پیشنهاد پایان جنگ'} برای ${they.flag} ${they.name} ارسال شد؛ در نوبت خودش پاسخ می‌دهد.`, 'dip');
  toast(`📨 پیشنهاد برای ${they.name} ارسال شد — بازیکن مقابل در نوبت خودش جواب می‌دهد`, 'good');
}
{
  const f = window.sendPlayerWarOffer;
  if (typeof f === 'function') window.sendPlayerWarOffer = function (cid) {
    if (!humanC(cid)) return f.apply(this, arguments);
    const d = warNegDraft; if (!d || d.cid !== cid) return;
    const pid = gameState.playerCountry;
    if (getRelation(pid, cid).status !== 'WAR') { showToast('جنگی در جریان نیست.'); closeWarNegotiation(); return; }
    const offer = _readWarOfferInputs(cid, d.kind); if (!_validateWarOffer(cid, offer)) return;
    queueHumanOffer(pid, cid, d.kind, offer.gives, offer.wants, offer.truceTurns); closeWarNegotiation();
  };
  const t = window.proposeTruceTo;
  if (typeof t === 'function') window.proposeTruceTo = function (cid) {
    if (!humanC(cid)) return t.apply(this, arguments);
    const pid = gameState.playerCountry; if (getRelation(pid, cid).status !== 'WAR') { toast('با این کشور جنگ ندارید', 'bad'); return; }
    const z = () => ({ money: 0, oil: 0, fuelType: null, fuelAmt: 0, gear: 0, cities: [] });
    queueHumanOffer(pid, cid, 'ceasefire', z(), z(), 5); try { renderDiplomacyList(); } catch {}
  };
  const a = window.acceptAIWarOffer;
  if (typeof a === 'function') window.acceptAIWarOffer = function (cid) {
    if (!humanC(cid)) return a.apply(this, arguments);
    const wd = getWarDip(cid), terms = wd.pendingAI, me = gameState.playerCountry; if (!terms) return;
    if (!_validateWarOffer(cid, { gives: terms.aiWants })) return;
    const rel = getRelation(me, cid); if (rel.status !== 'WAR') { closeWarNegotiation(); return; }
    a.apply(this, arguments);
    if (gameState.onlineOffers) delete gameState.onlineOffers[me];
    addNote(cid, `✅ ${gameState.countries[me].flag} ${gameState.countries[me].name} پیشنهاد شما را پذیرفت؛ ${terms.kind === 'ceasefire' ? 'آتش‌بس برقرار شد' : 'جنگ پایان یافت'}.`, true);
  };
  const r = window.rejectAIWarOffer;
  if (typeof r === 'function') window.rejectAIWarOffer = function (cid) {
    if (!humanC(cid)) return r.apply(this, arguments);
    const me = gameState.playerCountry; r.apply(this, arguments);
    if (gameState.onlineOffers) delete gameState.onlineOffers[me];
    addNote(cid, `❌ ${gameState.countries[me].flag} ${gameState.countries[me].name} پیشنهاد شما را رد کرد.`, false);
  };
  // هوش مصنوعی از طرف کشورهای انسانی پیشنهاد صلح نمی‌دهد و پیشنهاد پرداخت برای رفع تحریم/محاصره نمی‌سازد
  const sp = window.stepAIPeaceOffers;
  if (typeof sp === 'function') window.stepAIPeaceOffers = function () {
    if (!OM.active || !gameState) return sp.apply(this, arguments);
    const pid = gameState.playerCountry, saved = [];
    try {
      for (const h of OM.humans) {
        if (h === pid || !gameState.countries[h]) continue;
        const wd = getWarDip(h); saved.push([wd, 'blockedUntil', wd.blockedUntil]); wd.blockedUntil = 1e9;
        for (const o of Object.keys(gameState.countries)) { if (o === h) continue; const rel = getRelation(h, o); if (rel && rel.status === 'WAR' && (rel.warTurns || 0) >= 16) { saved.push([rel, 'warTurns', rel.warTurns]); rel.warTurns = 0; } }
      }
      return sp.apply(this, arguments);
    } finally { for (const [o, k, v] of saved) o[k] = v; }
  };
  const mo = window.makeDiploOffer;
  if (typeof mo === 'function') window.makeDiploOffer = function (tid) { if (humanC(tid)) return; return mo.apply(this, arguments); };
}
OM.deliver = function () {      // شروع نوبت من: اعلان جواب‌ها و نمایش پیشنهادهای رسیده
  const g = gameState; if (!g || !hasEngine()) return;
  const me = M.myCountry, notes = (g.onlineNotes && g.onlineNotes[me]) || [];
  if (g.onlineNotes) delete g.onlineNotes[me];
  for (const n of notes) { toast(n.text, n.good ? 'good' : 'bad'); try { addEventLog(n.text, 'dip'); } catch {} }
  const off = g.onlineOffers && g.onlineOffers[me]; if (!off) return;
  const rel = getRelation(me, off.from);
  if (!rel || rel.status !== 'WAR' || g.countries[off.from].eliminated || g.turn - off.turn > 10) { delete g.onlineOffers[me]; return; }
  getWarDip(off.from).pendingAI = off;
  toast(`🕊️ ${g.countries[off.from].name} پیشنهاد ${off.kind === 'ceasefire' ? 'آتش‌بس' : 'پایان جنگ'} داده است`, 'good');
  setTimeout(() => { try { if (OM.myTurn === true) openWarNegotiation(off.from, off.kind); } catch (e) { console.warn(e); } }, 700);
};
OM.cleanup = function () {      // پیشنهاد معلق انسانی فقط در onlineOffers می‌ماند تا برای حریف دیگر کارت اشتباه نشان داده نشود
  try { for (const h of OM.humans) if (h !== gameState.playerCountry && gameState.countries[h]) getWarDip(h).pendingAI = null; } catch {}
};
// فقط یگان‌های خریداری‌شدهٔ حساب آنلاین در بازی آنلاین فعال‌اند
// ⚠️ اسکریپت فروشگاه (pg-system) بعد از این فایل اجرا می‌شود و window.pgOwns را بازنویسی می‌کرد؛ پس wrapper آنلاین از بین می‌رفت
//    و یگان‌های خریداری‌شده (مثل su57) در بازی آنلاین قفل می‌ماندند. با getter/setter، هر مقداردهی بعدی هم wrap می‌شود.
{ let base = window.pgOwns;
  const wrapped = function (id) { return OM.active ? !!(S.me && S.me.owned.includes('unit:' + id)) : (base ? base(id) : false); };
  Object.defineProperty(window, 'pgOwns', { configurable: true, enumerable: true, get() { return wrapped; }, set(v) { base = v; } }); }
// پایان نوبت: اجرای نوبت موتور و سپس ارسال وضعیت به سرور
{
  const f = window.endPlayerTurn;
  if (typeof f === 'function') window.endPlayerTurn = async function () {
    if (!OM.active) return f.apply(this, arguments);
    if (OM.myTurn !== true || M.ending) return;
    M.ending = true; setBlock(true, 'در حال پایان نوبت و ارسال وضعیت…');
    try { await f.apply(this, arguments); OM.cleanup(); await uploadState(); } catch (e) { console.error('[onl] endTurn', e); toast('خطا در پایان نوبت', 'bad'); }
    finally { OM.myTurn = false; M.myTurn = false; M.ending = false; }
  };
}
const gz = async (str, dec) => { const s = dec ? new Blob([str]).stream().pipeThrough(new DecompressionStream('gzip')) : new Blob([str]).stream().pipeThrough(new CompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); };
const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
async function uploadState() {
  const cities = {}; if (typeof gameState !== 'undefined' && gameState && gameState.cities) for (const [k, c] of Object.entries(gameState.cities)) cities[c.id || k] = c.owner;
  let data = ''; if (typeof gameState !== 'undefined' && gameState) data = toB64(await gz(JSON.stringify(gameState)));
  const CH = 120000, parts = []; for (let i = 0; i < data.length; i += CH) parts.push(data.slice(i, i + CH));
  if (parts.length) { send({ type: 'snap_begin', total: parts.length }); parts.forEach((p, i) => send({ type: 'snap_chunk', i, data: p })); M.haveVer = (M.v.snapVer || 0) + 1; }
  await sleep(150); send({ type: 'turn_end', cities });
}
async function applySnapshot(s) {
  const bin = await gz(new Blob([fromB64(s.parts.join(''))]), true); const obj = JSON.parse(new TextDecoder().decode(bin));
  if (!hasEngine()) return;
  gameState = migrateSaveState ? migrateSaveState(obj) : obj;
  applyOnlineCities(M.v && M.v.cities);
  try { ensureStartingBases(gameState); } catch {} try { initOilFields && initOilFields(); seedAIOilFields && seedAIOilFields(); } catch {}
  try { invalidateWarCache(); invalidateSeaRoutingCache && invalidateSeaRoutingCache(); ensureNavalState(); markMapDirty(); updateNewsBadge && updateNewsBadge(); } catch (e) { console.warn(e); }
  selectedHexKey = null; try { validMoveHexes.clear(); validAttackHexes.clear(); closeBottomPanel(); } catch {}
  gameState.playerCountry = M.myCountry; gameState.online = { match: M.id, humans: [...OM.humans] };
  try { updateHUD(); } catch {}
}

/* ---------- نوبت‌ها و HUD ---------- */
function ensureHud() {
  if (!document.getElementById('onlHud')) { const h = document.createElement('div'); h.id = 'onlHud'; document.body.appendChild(h); const b = document.createElement('div'); b.id = 'onlBlock'; b.innerHTML = '<div class="m" id="onlBlockMsg"></div>'; document.body.appendChild(b); h.addEventListener('click', e => { if (e.target.dataset.a === 'skip') { if (window.endPlayerTurn) window.endPlayerTurn(); } else if (e.target.dataset.a === 'surrender' && confirm('تسلیم می‌شوید و بازی را می‌بازید. مطمئنید؟')) send({ type: 'surrender' }); }); }
}
function setBlock(on, msg) { ensureHud(); const b = document.getElementById('onlBlock'); b.classList.toggle('on', !!on); if (msg) document.getElementById('onlBlockMsg').textContent = msg; }
function drawHud() {
  const v = M.v; if (!v || !v.turn) return; ensureHud(); const h = document.getElementById('onlHud'), mine = v.turn.uid === M.myUid, me = v.players.find(p => p.uid === M.myUid), sc = v.scores || [{ cities: 0 }, { cities: 0 }];
  h.classList.add('on');
  h.innerHTML = `<span>⏱ <span class="t" id="hGame">--:--</span></span><span>${mine ? '🟢 نوبت شما' : '⏳ نوبت ' + nm(v.turn.uid, pname(v.turn.uid))}</span><span class="t" id="hTurn">--:--</span><span class="sc">🏙 ${fa(sc[me.side].cities)} : ${fa(sc[1 - me.side].cities)}</span>${mine ? '<button data-a="skip">⏭ رد کردن نوبت</button>' : ''}<button data-a="surrender" style="background:#ef4444;color:#fff">🏳</button>`;
}
function startPlaying() { hide(); S.played = true; OM.active = true; OM.humans = new Set(M.v.players.filter(p => !p.bot).map(p => p.country)); ensureHud(); onTurn(); }
function onTurn() {
  const v = M.v; if (!v || !v.turn) return; drawHud(); OM.tagTeams && OM.tagTeams();
  if (v.turn.uid === M.myUid) {
    OM.myTurn = M.myTurn = 'waiting'; setBlock(true, 'در حال دریافت وضعیت بازی…');
    if (!v.snapVer || M.haveVer >= v.snapVer) beginMyTurn();
  } else { OM.myTurn = M.myTurn = false; setBlock(true, `نوبت ${pname(v.turn.uid)} است — منتظر بمانید…`); }
}
function beginMyTurn() {
  if (M.myTurn !== 'waiting') return; OM.myTurn = M.myTurn = true; M.ending = false;
  if (hasEngine() && gameState) { gameState.playerCountry = M.myCountry; try { window._turnBusy = false; document.body.classList.remove('turn-busy'); updateHUD(); markMapDirty(); centerOnCapital(); } catch {} }
  setBlock(false); drawHud(); toast('🟢 نوبت شماست', 'good'); try { OM.deliver(); } catch (e) { console.warn(e); }
}
function showResult(m) {
  chatSync(); hide(); show(); OM.active = false; setBlock(false); const h = document.getElementById('onlHud'); h && h.classList.remove('on');
  const me = M.v && M.v.players.find(p => p.uid === M.myUid), win = m.winner !== null && me && me.side === m.winner, draw = m.winner === null;
  const sc = m.scores || [{ cities: 0 }, { cities: 0 }]; const mySide = me ? me.side : 0;
  setScr(`<div class="scr"><div class="center"><div style="font-size:84px">${draw ? '🤝' : win ? '🏆' : '💔'}</div><div class="ttl" style="font-size:28px">${draw ? 'مساوی' : win ? 'پیروزی!' : 'شکست'}</div>${m.reason === 'conquered' ? `<div class="sub" style="font-size:15px;color:${win ? '#fde68a' : '#fca5a5'}">💥 ${win ? 'ضربهٔ فنی! همهٔ شهرهای حریف تصرف شد' : 'ضربهٔ فنی؛ همهٔ شهرهای شما تصرف شد'}</div>` : ''}
    <div class="card" style="width:min(90vw,340px)"><div class="item"><span class="grow">شهرهای شما</span><b>${fa(sc[mySide].cities)}</b></div><div class="item"><span class="grow">شهرهای حریف</span><b>${fa(sc[1 - mySide].cities)}</b></div>${win ? `<div class="item"><span class="grow">جایزه</span><b style="color:#fde68a"><i class="cn"></i> ${fa(S.cat.cfg.reward[M.mode === 'team' ? 'team' : 'duel'])}</b></div>` : ''}</div>
    <button class="btn wide" style="max-width:300px" data-a="afterMatch">بازگشت به صفحهٔ اصلی</button></div></div>`);
  api('GET', '/api/me').then(r => { S.me = r; }).catch(() => {});
}
A.afterMatch = async () => { leaveMatchUi(); try { await refreshMe(); } catch {} home(); };

/* ---------- راه‌اندازی ---------- */
function loadingScr(msg) {
  setScr(`<div class="scr"><div class="ldg"><div class="ldg-orb"><i class="r1"></i><i class="r2"></i><i class="r3"></i><span>🌐</span></div><div class="ldg-t" id="ldgT">${msg}</div><div class="ldg-bar"><b></b></div><div class="ldg-s" id="ldgS">اتصال امن به سرور</div></div></div>`);
  const t0 = Date.now(), steps = [[1800, 'دریافت اطلاعات حساب'], [4200, 'آماده‌سازی فروشگاه و کشورها'], [8000, 'اتصال کمی کند است؛ لطفاً صبر کنید…']];
  const id = setInterval(() => { const el = document.getElementById('ldgS'); if (!el) return clearInterval(id); const st = steps.filter(x => Date.now() - t0 >= x[0]).pop(); if (st) el.textContent = st[1]; }, 400);
}
async function bootAfterAuth(skipLoading) {
  if (!skipLoading) loadingScr('در حال ورود به حساب…');
  await refreshMe(); S.cat = await api('GET', '/api/catalog'); await syncMe().catch(() => {}); ensureHud(); home(); recoverPurchases();
  // تایمر مستقل: با عوض شدن صفحه پاک نمی‌شود تا رنگ و تیک بازیکنان همیشه تازه بماند
  clearInterval(syncTimer); syncTimer = setInterval(() => { if (S.token) syncMe().catch(() => {}); }, 20000);
}
async function enter() {
  show();
  if (!S.token) return V.auth('create');
  loadingScr('در حال بررسی نشست…');
  try { await bootAfterAuth(true); } catch (e) { if (e.code === 'network') { setScr(`<div class="scr"><div class="center"><div style="font-size:50px">📡</div><div>${esc(e.message)}</div><button class="btn" onclick="__onlEnter()">تلاش دوباره</button></div></div>`); } else V.auth('login'); }
}
window.__onlEnter = enter;
checkMyketUpdate();   // با هر بار باز شدن بازی (نه فقط بخش آنلاین) بررسی نسخهٔ جدید مایکت
function hook() {
  const on = document.getElementById('mmOnline'); if (!on) return;
  on.className = 'mm-card mm-off'; on.removeAttribute('aria-disabled');
  on.innerHTML = '<div class="ic">🌐</div><h3>بازی آنلاین</h3><p>نبرد با بازیکنان واقعی؛ دوئل تک‌به‌تک و نبرد تیمی ۴ به ۴. سکه بگیرید، کشور بخرید، اتحاد بسازید.</p><span class="go">ورود به بازی آنلاین ◀</span>';
  on.onclick = enter;
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
