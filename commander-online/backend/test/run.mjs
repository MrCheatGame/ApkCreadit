import assert from 'node:assert/strict';
import { makeD1, fakeState, sleep } from './shim.mjs';
import { route } from '../src/api.js';
import { ApiError } from '../src/util.js';
import { MatchRoom } from '../src/matchroom.js';
import { Matchmaker, Lobby } from '../src/matchmaker.js';
import { CFG } from '../src/catalog.js';
import { GIFT_SCHEMA } from '../src/gift.js';

const env = { DB: makeD1(new URL('../schema.sql', import.meta.url).pathname), IAP_ENABLED: '1', IAP_MODE: 'sandbox', DEV_GRANTS: '1', TEAM_SIZE: '2', ADMIN_KEY: 'test-admin-key-123456' };
// DOها در تست درون‌پردازشی
const rooms = new Map(), lobbies = new Map(); let mm;
const stub = (cls, store, make) => ({ idFromName: n => n, get: n => ({ fetch: (u, init) => { if (!store.has(n)) store.set(n, make()); return store.get(n).fetch(u instanceof Request ? u : new Request(u, init)); } }) });
env.MATCHROOM = stub(MatchRoom, rooms, () => new MatchRoom(fakeState(), env));
env.LOBBY = stub(Lobby, lobbies, () => new Lobby(fakeState(), env));
mm = new Matchmaker(fakeState(), env); env.MATCHMAKER = { idFromName: () => 'g', get: () => ({ fetch: (u, i) => mm.fetch(u instanceof Request ? u : new Request(u, i)) }) };

let n = 0, ok = 0;
const t = async (name, fn) => { try { await fn(); ok++; console.log('  ✓', name); } catch (e) { console.log('  ✗', name, '\n   ', e.stack?.split('\n').slice(0, 4).join('\n    ')); n++; } };
const call = async (method, path, { token, body, ip = '1.1.1.1' } = {}) => {
  const url = new URL('https://x' + path);
  const req = new Request(url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), 'cf-connecting-ip': ip }, body: body ? JSON.stringify(body) : undefined });
  try { const r = await route(req, env, url, {}); return { status: r.status, json: r.status === 101 ? null : await r.json(), res: r }; }
  catch (e) { if (e instanceof ApiError) return { status: e.status, json: { error: e.code, message: e.message } }; throw e; }
};
const reg = async (d, u) => { const r = await call('POST', '/api/register', { body: { display_name: d, username: u, password: 'secret1' } }); assert.equal(r.status, 201, JSON.stringify(r.json)); return r.json.token; };
const me = async tk => (await call('GET', '/api/me', { token: tk })).json;
const ledgerOk = async uid => { const a = env.DB.raw.prepare('SELECT id,coins FROM accounts WHERE id=?').get(uid - 10000000); const s = env.DB.raw.prepare('SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE account_id=?').get(a.id).s; assert.equal(s, a.coins, 'دفتر کل با موجودی نمی‌خواند'); };

console.log('— حساب کاربری');
let A, B, C;
await t('ثبت‌نام + سکهٔ اولیه + uid عددی', async () => { A = await reg('علی‌رضا', 'ali_user'); const p = await me(A); assert.equal(p.coins, 500); assert.ok(p.uid > 10000000); await ledgerOk(p.uid); });
await t('نام نمایشی/کاربری تکراری رد می‌شود', async () => {
  assert.equal((await call('GET', '/api/check?kind=display&value=' + encodeURIComponent('علی‌رضا'))).json.available, false);
  assert.equal((await call('GET', '/api/check?kind=username&value=ALI_user')).json.available, false);
  assert.equal((await call('GET', '/api/check?kind=username&value=free_name')).json.available, true);
  assert.equal((await call('POST', '/api/register', { body: { display_name: 'علی‌رضا', username: 'other_1', password: 'secret1' } })).status, 409);
  assert.equal((await call('POST', '/api/register', { body: { display_name: 'Other', username: 'ali_user', password: 'secret1' } })).status, 409);
});
await t('ورود درست/غلط + محدودیت تلاش', async () => {
  assert.equal((await call('POST', '/api/login', { body: { username: 'ali_user', password: 'bad' }, ip: '9.9.9.9' })).status, 401);
  assert.equal((await call('POST', '/api/login', { body: { username: 'ali_user', password: 'secret1' }, ip: '9.9.9.9' })).status, 200);
  let last; for (let i = 0; i < 10; i++) last = await call('POST', '/api/login', { body: { username: 'ali_user', password: 'x' }, ip: '8.8.8.8' });
  assert.equal(last.status, 429);
});
await t('بدون توکن 401', async () => assert.equal((await call('GET', '/api/me')).status, 401));

console.log('— سکه و فروشگاه (اتمیک)');
await t('کاتالوگ: کشورهای رایگان طبق قانون (یک شهر، قدرت ۳۰–۵۰)', async () => {
  const c = (await call('GET', '/api/catalog', { token: A })).json.countries; const free = c.filter(x => x.free);
  assert.ok(free.length > 20); assert.ok(free.every(x => x.cities === 1 && x.power >= 30 && x.power <= 50 && x.price === 0));
  assert.ok(c.filter(x => !x.free).every(x => x.price > 0)); assert.ok(c[0].power >= c[c.length - 1].power);
});
await t('موجودی ناکافی: هیچ چیز تغییر نمی‌کند', async () => {
  const r = await call('POST', '/api/shop/purchase', { token: A, body: { country: 'RUS', idem: 'i1' } }); assert.equal(r.status, 402);
  const p = await me(A); assert.equal(p.coins, 500); assert.equal(p.owned.length, 0); await ledgerOk(p.uid);
});
await t('خرید کشور + یگان ویژه با سبد؛ کسر دقیق؛ فعال‌شدن', async () => {
  await call('POST', '/api/dev/grant', { token: A, body: { amount: 40000 } });
  const r = await call('POST', '/api/shop/purchase', { token: A, body: { country: 'RUS', units: ['s400', 'tank_nuke'], idem: 'i2' } });
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.total, 25000 + 4000 + 3800);
  const p = r.json.profile; assert.equal(p.coins, 40500 - 32800); assert.deepEqual(p.owned.sort(), ['country:RUS', 'unit:s400', 'unit:tank_nuke']); await ledgerOk(p.uid);
});
await t('ارسال دوبارهٔ همان خرید و خرید تکراری رد می‌شود (بدون کسر دوباره)', async () => {
  const before = (await me(A)).coins;
  assert.equal((await call('POST', '/api/shop/purchase', { token: A, body: { country: 'RUS', idem: 'i2' } })).status, 409);
  assert.equal((await call('POST', '/api/shop/purchase', { token: A, body: { units: ['tank_nuke'], idem: 'i3' } })).status, 409);
  assert.equal((await me(A)).coins, before);
});
await t('یگان ویژهٔ کشور دیگر بدون داشتن آن کشور رد می‌شود', async () => assert.equal((await call('POST', '/api/shop/purchase', { token: A, body: { units: ['bomber_b2'], idem: 'i4' } })).status, 400));
await t('تراکنش‌ها قابل مشاهده', async () => { const r = (await call('GET', '/api/transactions', { token: A })).json; assert.ok(r.items.length >= 3); assert.equal(r.items[0].kind, 'purchase'); assert.equal(r.items[0].amount, -32800); });
await t('خرید همزمان: هرگز موجودی منفی نمی‌شود', async () => {
  const T = await reg('Racer', 'racer_1'); await call('POST', '/api/dev/grant', { token: T, body: { amount: 3000 } });  // 3500 موجودی
  const rs = await Promise.all(['TUR', 'FRA', 'DEU'].map((c, i) => call('POST', '/api/shop/purchase', { token: T, body: { country: c, idem: 'r' + i } })));
  const p = await me(T); assert.ok(p.coins >= 0); await ledgerOk(p.uid);
});
await t('IAP: تأیید توکن، واریز یک‌باره، تکرار توکن دوباره واریز نمی‌کند، توکن جعلی رد', async () => {
  const before = (await me(A)).coins;
  assert.equal((await call('POST', '/api/iap/verify', { token: A, body: { sku: '500COIN', purchaseToken: 'FAKE' } })).status, 402);
  const r = await call('POST', '/api/iap/verify', { token: A, body: { sku: '1200COIN', purchaseToken: 'TEST-abc' } }); assert.equal(r.json.coins, 1300);
  const r2 = await call('POST', '/api/iap/verify', { token: A, body: { sku: '1200COIN', purchaseToken: 'TEST-abc' } }); assert.ok(r2.json.duplicate);
  const B2 = await reg('Thief', 'thief_1'); assert.equal((await call('POST', '/api/iap/verify', { token: B2, body: { sku: '1200COIN', purchaseToken: 'TEST-abc' } })).status, 409);
  const p = await me(A); assert.equal(p.coins, before + 1300); await ledgerOk(p.uid);
});
await t('تنظیمات در دیتابیس ذخیره و فیلتر می‌شود', async () => {
  const r = await call('PUT', '/api/me/settings', { token: A, body: { settings: { quality: 'high', shadows: 'off', coins: 999999, evil: 'x' } } });
  assert.deepEqual(r.json.settings, { quality: 'high', shadows: 'off' }); assert.deepEqual((await me(A)).settings, { quality: 'high', shadows: 'off' });
});

console.log('— دوستان و اتحاد');
await t('درخواست دوستی، قبول، آنلاین/آفلاین', async () => {
  B = await reg('Bahram', 'bahram_1'); const pb = await me(B), pa = await me(A);
  assert.equal((await call('POST', '/api/friends/request', { token: A, body: { uid: pb.uid } })).status, 200);
  assert.equal((await call('GET', '/api/friends', { token: B })).json.incoming.length, 1);
  assert.equal((await call('POST', '/api/friends/respond', { token: B, body: { uid: pa.uid, accept: true } })).status, 200);
  const f = (await call('GET', '/api/friends', { token: A })).json.friends; assert.equal(f.length, 1); assert.equal(f[0].online, true);
  env.DB.raw.prepare('UPDATE accounts SET last_seen=0 WHERE id=?').run(pb.uid - 10000000);
  assert.equal((await call('GET', '/api/friends', { token: A })).json.friends[0].online, false);
  const s = (await call('GET', '/api/players/search?q=' + pb.uid, { token: A })).json.players; assert.equal(s[0].relation, 'accepted');
});
await t('ساخت اتحاد ۱۰۰۰ سکه؛ ناکافی رد؛ عضویت/اخراج/چت', async () => {
  const poor = await call('POST', '/api/alliances', { token: B, body: { name: 'Wolves', tag: 'WLF' } }); assert.equal(poor.status, 402);
  const before = (await me(A)).coins;
  const r = await call('POST', '/api/alliances', { token: A, body: { name: 'عقاب‌ها', tag: 'EGL' } }); assert.equal(r.status, 201, JSON.stringify(r.json)); assert.equal(r.json.profile.coins, before - 1000);
  assert.equal((await call('POST', '/api/alliances', { token: A, body: { name: 'دیگر', tag: 'DGR' } })).status, 409);
  const aid = r.json.alliance.id; assert.equal((await call('POST', `/api/alliances/${aid}/join`, { token: B })).json.joined, true);
  assert.equal((await call('POST', `/api/alliances/${aid}/messages`, { token: B, body: { text: 'سلام' } })).status, 200);
  assert.equal((await call('GET', `/api/alliances/${aid}/messages`, { token: A })).json.messages[0].text, 'سلام');
  assert.equal((await call('POST', `/api/alliances/${aid}/kick`, { token: B, body: { uid: (await me(A)).uid } })).status, 403);
  assert.equal((await call('POST', `/api/alliances/${aid}/kick`, { token: A, body: { uid: (await me(B)).uid } })).status, 200);
  await ledgerOk((await me(A)).uid);
});

await t('کد هدیه AMIN: یک میلیون سکه، یک‌بار برای هر حساب، کد غلط رد، بدون توکن رد', async () => {
  const G = (await call('POST', '/api/register', { body: { display_name: 'هدیه‌گیر', username: 'gift_user', password: 'secret1' }, ip: '9.9.9.9' })).json.token; GIFT_SCHEMA.forEach(q => env.DB.raw.exec(q)); env.DB.raw.prepare("INSERT INTO gift_codes(code,coins,created_at) VALUES('AMIN',1000000,1)").run();   // کد فقط در دیتابیس تست
  const c0 = (await me(G)).coins;
  assert.equal((await call('POST', '/api/gift/redeem', { body: { code: 'AMIN' } })).status, 401);
  assert.equal((await call('POST', '/api/gift/redeem', { token: G, body: { code: 'WRONG1' } })).status, 404);
  const r = await call('POST', '/api/gift/redeem', { token: G, body: { code: ' amin ' } }); assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.coins, 1000000); assert.equal(r.json.profile.coins, c0 + 1000000);
  assert.equal((await call('POST', '/api/gift/redeem', { token: G, body: { code: 'AMIN' } })).status, 409);
  assert.equal((await me(G)).coins, c0 + 1000000);
  await ledgerOk((await me(G)).uid);
  env.DB.raw.prepare("INSERT INTO gift_codes(code,coins,max_uses,created_at) VALUES('ONCE',50,1,1)").run();
  assert.equal((await call('POST', '/api/gift/redeem', { token: G, body: { code: 'ONCE' } })).status, 200);
  assert.equal((await call('POST', '/api/gift/redeem', { token: A, body: { code: 'ONCE' } })).status, 410);   // ظرفیت تمام
});
console.log('— بازی دوئل (اتاق بازی)');
const connect = async (token, path) => { const r = await call('GET', path, { token }); return r; };
async function play() {
  const pa = await me(A), pb = await me(B), coinsA = pa.coins, coinsB = pb.coins;
  // صف دوئل: دو سوکت
  const mkReq = (acc, name) => new Request('https://do/ws', { headers: { 'x-acc': String(acc), 'x-name': encodeURIComponent(name) } });
  const ra = await mm.fetch(mkReq(pa.uid - 10000000, 'A')), rb = await mm.fetch(mkReq(pb.uid - 10000000, 'B')); await sleep(50);
  const sa = ra.webSocket, sb = rb.webSocket; const matchedA = sa.inbox.find(m => m.type === 'matched'); assert.ok(matchedA, 'مچ نشد'); const id = matchedA.matchId;
  const room = rooms.get(id), S = () => room.S;
  const open = async (user) => { const r = await room.fetch(new Request('https://do/ws', { headers: { 'x-acc': String(user.uid - 10000000), 'x-name': 'x' } })); return r.webSocket; };
  const wa = await open(pa), wb = await open(pb); await sleep(30);
  const send = (w, o) => w.peer.l.message.forEach(f => f({ data: JSON.stringify(o) })); await 0;
  const from = (w, o) => { w.l.message; };
  return { pa, pb, coinsA, coinsB, id, room, S, wa, wb };
}
await t('مچ‌میکینگ → اتاق → انتخاب کشور (یکتایی/قفل بودن) → بازی → برد و جایزه ۱۰۰ سکه', async () => {
  const g = await play(); const { room, S, wa, wb, pa, pb } = g;
  const say = (w, o) => w.peer.l.message.forEach(f => f({ data: JSON.stringify(o) })); // پیام از طرف کلاینت
  const lastOf = (w, type) => [...w.inbox].reverse().find(m => m.type === type);
  assert.equal(S().phase, 'pick');
  say(wa, { type: 'pick', country: 'IRN' }); await sleep(20);                               // کشور قفل (نیاز به خرید)
  assert.equal(lastOf(wa, 'pick_error').code, 'locked');
  say(wa, { type: 'pick', country: 'RUS' }); await sleep(20); assert.equal(S().taken.RUS, pa.uid);  // A خریده است
  say(wb, { type: 'pick', country: 'RUS' }); await sleep(20); assert.equal(lastOf(wb, 'pick_error').code, 'locked');
  say(wb, { type: 'pick', country: 'VAT' }); await sleep(20); assert.equal(S().phase, 'build');
  // چت: نام و کشور را سرور می‌گذارد؛ پیام خالی/سیل رد می‌شود؛ هر دو طرف می‌گیرند
  say(wa, { type: 'chat', text: '  سلام <b>حریف</b>  ', name: 'جعلی', country: 'USA' }); await sleep(20);
  const ca = lastOf(wa, 'chat'), cb = lastOf(wb, 'chat');
  assert.ok(ca && cb && ca.id === cb.id); assert.equal(ca.text, 'سلام <b>حریف</b>'); assert.equal(ca.country, 'RUS'); assert.equal(ca.name, S().players[pa.uid - 10000000].name); assert.equal(ca.uid, pa.uid);
  say(wa, { type: 'chat', text: '   ' }); say(wa, { type: 'chat', text: 'سریع' }); await sleep(20);
  assert.equal(wb.inbox.filter(m => m.type === 'chat').length, 1);   // خالی نادیده، پیام دوم زیر ۵۰۰ms نادیده
  say(wa, { type: 'loaded' }); say(wb, { type: 'loaded' }); await sleep(20); assert.equal(S().phase, 'rules');
  say(wa, { type: 'ack' }); say(wb, { type: 'ack' }); await sleep(20); assert.equal(S().phase, 'playing');
  const accA = pa.uid - 10000000, accB = pb.uid - 10000000, first = S().players[accA].side === S().side ? accA : accB;
  const fw = first === accA ? wa : wb, sw = fw === wa ? wb : wa;
  // بازیکن غیرِنوبت‌دار نمی‌تواند نوبت را ببندد یا تغییر بفرستد
  say(sw, { type: 'ready', turn: 1, on: true }); say(sw, { type: 'ops', turn: 1, ops: '[]' }); say(sw, { type: 'turn_end', turn: 1, cities: {} }); await sleep(20);
  assert.equal(S().turnNo, 1); assert.equal(S().stage, 'play');
  // تغییرات زنده به حریف می‌رسد
  say(fw, { type: 'ops', turn: 1, ops: '[["s",["x"],1]]' }); await sleep(10); assert.equal(lastOf(sw, 'ops').uid, first + 10000000);
  // آمادگی → closing → flushed → commit → آپلود snapshot و تصرف شهر ایتالیا
  say(fw, { type: 'ready', turn: 1, on: true }); await sleep(20); assert.equal(S().stage, 'closing');
  say(fw, { type: 'flushed', turn: 1 }); await sleep(20); assert.equal(S().stage, 'commit'); assert.equal(lastOf(sw, 'turn_commit').runner, first + 10000000);
  const myC = S().players[first].country, cityIT = Object.entries(S().cities).find(([, o]) => o === 'ITA')[0];
  say(fw, { type: 'snap_begin', total: 2 }); say(fw, { type: 'snap_chunk', i: 0, data: 'AAAA' }); say(fw, { type: 'snap_chunk', i: 1, data: 'BBBB' });
  await sleep(10); say(fw, { type: 'turn_end', turn: 1, cities: { [cityIT]: myC } }); await sleep(30);
  assert.equal(S().turnNo, 2); assert.equal(S().cities[cityIT], myC); assert.equal(S().snapVer, 1);
  const cap = !!(await import('../src/gamedata.js')).CITIES[cityIT].cap;
  assert.equal(S().points[S().players[first].side], cap ? 15 : 10);
  assert.deepEqual(sw.inbox.filter(m => m.type === 'snap_chunk').map(m => m.data), ['AAAA', 'BBBB']);
  // تقلب: دادن شهر خودِ حریفِ اول به کشور دیگر توسط نوبت دوم
  const myOwn = Object.entries(S().cities).find(([, o]) => o === myC)[0];
  say(sw, { type: 'ready', turn: 2, on: true }); await sleep(10); say(sw, { type: 'flushed', turn: 2 }); await sleep(10);
  say(sw, { type: 'snap_begin', total: 1 }); say(sw, { type: 'snap_chunk', i: 0, data: 'CC' }); await sleep(10);
  say(sw, { type: 'turn_end', turn: 2, cities: { [myOwn]: myC === 'FRA' ? 'DEU' : 'FRA' } }); await sleep(30); assert.equal(S().turnNo, 3);
  // پایان زمان: آخرین نوبت بسته و سپس برنده با امتیاز
  S().endsAt = 1; await room.alarm(); await sleep(20); say(fw, { type: 'flushed', turn: 3 }); await sleep(10);
  say(fw, { type: 'turn_end', turn: 3, cities: {} }); await sleep(30);
  assert.equal(S().phase, 'finished'); const res = lastOf(wa, 'result'); assert.ok(res.points);
  const { winnerByPoints } = await import('../src/scoring.js'); assert.equal(res.winner, winnerByPoints(S().points, S().scores));
  const winnerAcc = res.winner === S().players[accA].side ? accA : accB, loserAcc = winnerAcc === accA ? accB : accA;
  const wp = env.DB.raw.prepare('SELECT coins,wins,losses,games,duel_wins FROM accounts WHERE id=?'), lp = wp.get(loserAcc), wr = wp.get(winnerAcc);
  const base = winnerAcc === accA ? g.coinsA : g.coinsB; assert.equal(wr.coins, base + 100); assert.equal(wr.wins, 1); assert.equal(wr.duel_wins, 1); assert.equal(lp.losses, 1);
  await ledgerOk(winnerAcc + 10000000); await ledgerOk(loserAcc + 10000000);
  const { settleMatch } = await import('../src/matchroom.js'); await settleMatch(env.DB, S(), S().winner);   // تلاش دوباره: بی‌اثر
  assert.equal(wp.get(winnerAcc).coins, base + 100); assert.equal(wp.get(winnerAcc).games, 1);
});
await t('ضربهٔ فنی: تصرف همهٔ شهرهای حریف بازی را فوراً تمام می‌کند (برنده، جایزه، reason)', async () => {
  const g = await play(); const { S, wa, wb, pa, pb } = g; const say = (w, o) => w.peer.l.message.forEach(f => f({ data: JSON.stringify(o) }));
  say(wa, { type: 'pick', country: 'RUS' }); say(wb, { type: 'pick', country: 'VAT' }); await sleep(30);
  say(wa, { type: 'loaded' }); say(wb, { type: 'loaded' }); await sleep(20); say(wa, { type: 'ack' }); say(wb, { type: 'ack' }); await sleep(20);
  assert.equal(S().phase, 'playing');
  const first = S().players[pa.uid - 10000000].side === S().side ? pa.uid - 10000000 : pb.uid - 10000000, fw = first === pa.uid - 10000000 ? wa : wb, myC = S().players[first].country, enemyC = myC === 'RUS' ? 'VAT' : 'RUS';
  const { CITIES } = await import('../src/gamedata.js'); const capE = Object.entries(CITIES).find(([, c]) => c.o === enemyC && c.cap)[0];
  say(fw, { type: 'ready', turn: 1, on: true }); await sleep(10); say(fw, { type: 'flushed', turn: 1 }); await sleep(10);
  say(fw, { type: 'snap_begin', total: 1 }); say(fw, { type: 'snap_chunk', i: 0, data: 'AA' }); await sleep(10);
  say(fw, { type: 'turn_end', turn: 1, cities: { [capE]: myC } }); await sleep(40);
  assert.equal(S().phase, 'finished'); const r = [...wa.inbox].reverse().find(m => m.type === 'result'); assert.equal(r.reason, 'conquered'); assert.equal(r.winner, S().players[first].side);
});
await t('سقوط پایتخت به‌تنهایی بازی را تمام نمی‌کند (حریف هنوز شهر دارد)', async () => {
  env.DB.raw.prepare('INSERT OR IGNORE INTO owned_items(account_id,item_id,acquired_at) VALUES(?,?,?)').run((await me(B)).uid - 10000000, 'country:USA', Date.now());   // قبل از ساخت اتاق
  const g = await play(); const { S, wa, wb, pa, pb } = g; const say = (w, o) => w.peer.l.message.forEach(f => f({ data: JSON.stringify(o) }));
  say(wa, { type: 'pick', country: 'RUS' }); say(wb, { type: 'pick', country: 'USA' }); await sleep(30);
  say(wa, { type: 'loaded' }); say(wb, { type: 'loaded' }); await sleep(20); say(wa, { type: 'ack' }); say(wb, { type: 'ack' }); await sleep(20);
  assert.equal(S().phase, 'playing');
  const first = S().players[pa.uid - 10000000].side === S().side ? pa.uid - 10000000 : pb.uid - 10000000, fw = first === pa.uid - 10000000 ? wa : wb, myC = S().players[first].country, enemyC = myC === 'RUS' ? 'USA' : 'RUS';
  const { CITIES } = await import('../src/gamedata.js'); const capE = Object.entries(CITIES).find(([, c]) => c.o === enemyC && c.cap)[0];
  say(fw, { type: 'ready', turn: 1, on: true }); await sleep(10); say(fw, { type: 'flushed', turn: 1 }); await sleep(10);
  say(fw, { type: 'snap_begin', total: 1 }); say(fw, { type: 'snap_chunk', i: 0, data: 'AA' }); await sleep(10);
  say(fw, { type: 'turn_end', turn: 1, cities: { [capE]: myC } }); await sleep(40);
  assert.equal(S().phase, 'playing', 'با وجود شهرهای باقی‌مانده نباید تمام شود');
});
await t('انتخاب خودکار بعد از پایان ۶۰ ثانیه، از کشورهای باز همان بازیکن', async () => {
  const g = await play(); const { room, S } = g; S().deadline = 1; await room.alarm(); await sleep(10);
  assert.equal(S().phase, 'build'); const ps = Object.values(S().players);
  assert.ok(ps.every(p => p.country && p.auto)); assert.notEqual(ps[0].country, ps[1].country);
  for (const [acc, p] of Object.entries(S().players)) assert.ok(S().unlocked[acc].includes(p.country));
});
await t('تسلیم/قطع طولانی → حریف برنده و جایزه می‌گیرد', async () => {
  const g = await play(); const { room, S, wa, wb } = g; const say = (w, o) => w.peer.l.message.forEach(f => f({ data: JSON.stringify(o) }));
  S().deadline = 1; await room.alarm(); say(wa, { type: 'loaded' }); say(wb, { type: 'loaded' }); await sleep(10); say(wa, { type: 'ack' }); say(wb, { type: 'ack' }); await sleep(10);
  assert.equal(S().phase, 'playing'); say(wb, { type: 'surrender' }); await sleep(40); assert.equal(S().phase, 'finished');
  assert.equal(S().winner, S().players[g.pa.uid - 10000000].side);
});

console.log('— لابی تیمی (۲ در ۲ در تست)');
await t('لابی، دعوت دوست، تکمیل و مچ دو تیم', async () => {
  const mkU = async (d, u) => { const tk = await reg(d, u); return { tk, p: await me(tk) }; };
  const [u1, u2, u3, u4] = [await mkU('Team1', 'team_u1'), await mkU('Team2', 'team_u2'), await mkU('Team3', 'team_u3'), await mkU('Team4', 'team_u4')];
  const lobbyOf = async (leader, mems) => {
    const id = (await call('POST', '/api/lobby/create', { token: leader.tk })).json.lobby_id; const socks = [];
    const hdr = (u, inv) => new Request('https://do/ws', { headers: { 'x-acc': String(u.p.uid - 10000000), 'x-name': 'n', 'x-invited': inv ? '1' : '0' } });
    const L = lobbies.get(id); socks.push((await L.fetch(hdr(leader, 0))).webSocket);
    for (const m of mems) { await call('POST', `/api/lobby/${id}/invite`, { token: leader.tk, body: { uid: m.p.uid } }); socks.push((await L.fetch(hdr(m, 1))).webSocket); }
    return { id, L, socks };
  };
  const l1 = await lobbyOf(u1, [u2]), l2 = await lobbyOf(u3, [u4]);
  assert.equal(l1.L.view().members.length, 2);
  // نفر سوم بدون دعوت وارد نمی‌شود
  const rej = (await l1.L.fetch(new Request('https://do/ws', { headers: { 'x-acc': String(u3.p.uid - 10000000), 'x-name': 'n', 'x-invited': '0' } }))).webSocket; await sleep(10); assert.ok(rej.inbox.some(m => m.code === 'not_invited'));
  const say = (w, o) => w.peer.l.message.forEach(f => f({ data: JSON.stringify(o) }));
  say(l1.socks[0], { type: 'start' }); await sleep(30); assert.equal(l1.L.L.status, 'searching');
  say(l2.socks[0], { type: 'start' }); await sleep(100);
  const m1 = l1.socks[1].inbox.find(m => m.type === 'matched'), m2 = l2.socks[1].inbox.find(m => m.type === 'matched'); assert.ok(m1 && m1.matchId === m2.matchId);
  const S = rooms.get(m1.matchId).S; const sides = Object.values(S.players).map(p => p.side);
  assert.equal(sides.filter(x => x === 0).length, 2); assert.equal(sides.filter(x => x === 1).length, 2);
  const s0 = Object.entries(S.players).filter(([, p]) => p.side === 0).map(([id]) => +id).sort();
  assert.ok(JSON.stringify(s0) === JSON.stringify([u1, u2].map(u => u.p.uid - 10000000).sort()) || JSON.stringify(s0) === JSON.stringify([u3, u4].map(u => u.p.uid - 10000000).sort()), 'هم‌تیمی‌های لابی باید کنار هم باشند');
});

console.log('— پنل ادمین');
let ADM = '', aipn = 60;
const adm = (method, path, body) => call(method, '/api/admin' + path, { token: ADM, body, ip: '5.5.5.5' });
const regA = async (d, u) => { const r = await call('POST', '/api/register', { ip: '8.8.8.' + (aipn++), body: { display_name: d, username: u, password: 'secret1' } }); assert.equal(r.status, 201, JSON.stringify(r.json)); return r.json.token; };
await t('ادمین: ورود فقط با کلید درست؛ بدون توکن/توکن بازیکن رد؛ محدودیت تلاش', async () => {
  assert.equal((await call('GET', '/api/admin/stats', { ip: '5.5.5.5' })).status, 401);
  assert.equal((await call('GET', '/api/admin/stats', { token: await regA('AdmPlayer', 'adm_player'), ip: '5.5.5.5' })).status, 401);
  for (let i = 0; i < 6; i++) assert.equal((await call('POST', '/api/admin/login', { body: { key: 'wrong' }, ip: '6.6.6.6' })).status, i < 6 ? 401 : 429);
  assert.equal((await call('POST', '/api/admin/login', { body: { key: 'wrong' }, ip: '6.6.6.6' })).status, 429);
  const r = await call('POST', '/api/admin/login', { body: { key: 'test-admin-key-123456' }, ip: '5.5.5.5' }); assert.equal(r.status, 200); ADM = r.json.token;
  assert.equal((await adm('GET', '/stats')).status, 200); assert.ok((await adm('GET', '/stats')).json.accounts >= 1);
  assert.equal((await call('GET', '/api/admin/stats', { token: ADM.replace(/.$/, c => c === 'a' ? 'b' : 'a'), ip: '5.5.5.5' })).status, 401);   // امضای دست‌کاری‌شده
});
await t('ادمین: ساخت کد هدیه چندجایزه‌ای (سکه+کشور+یگان+مدل)، تعداد استفاده، یک‌بار برای هر حساب', async () => {
  assert.equal((await adm('POST', '/gifts', { code: 'x', coins: 5 })).status, 400);
  assert.equal((await adm('POST', '/gifts', { code: 'EMPTYC', coins: 0, rewards: [] })).status, 400);
  assert.equal((await adm('POST', '/gifts', { code: 'BADCTRY', rewards: [{ kind: 'country', id: 'ZZZ' }] })).status, 400);
  const mk = await adm('POST', '/gifts', { code: 'vip-pack', coins: 2500, max_uses: 2, rewards: [{ kind: 'country', id: 'USA' }, { kind: 'unit', id: 'tank_nuke' }, { kind: 'model', id: 'golden_tank' }] }); assert.equal(mk.status, 201, JSON.stringify(mk.json)); assert.equal(mk.json.code, 'VIPPACK');
  assert.equal((await adm('POST', '/gifts', { code: 'VIPPACK', coins: 1 })).status, 409);
  const U1 = await regA('GiftAdm1', 'giftadm1'), U2 = await regA('GiftAdm2', 'giftadm2'), U3 = await regA('GiftAdm3', 'giftadm3');
  const b = (await me(U1)).coins, r = await call('POST', '/api/gift/redeem', { token: U1, body: { code: 'vippack' } });
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.ok(r.json.summary.includes('سکه')); const p1 = await me(U1);
  assert.equal(p1.coins, b + 2500); for (const it of ['country:USA', 'unit:tank_nuke', 'model:golden_tank']) assert.ok(p1.owned.includes(it), it);
  assert.equal((await call('POST', '/api/gift/redeem', { token: U1, body: { code: 'VIPPACK' } })).status, 409);
  assert.equal((await call('POST', '/api/gift/redeem', { token: U2, body: { code: 'VIPPACK' } })).status, 200);
  assert.equal((await call('POST', '/api/gift/redeem', { token: U3, body: { code: 'VIPPACK' } })).status, 410);   // ظرفیت ۲ نفر تمام شد
  const g = (await adm('GET', '/gifts')).json.codes.find(x => x.code === 'VIPPACK'); assert.equal(g.used, 2); assert.equal(g.rewards.length, 3);
  assert.equal((await adm('GET', '/gifts/VIPPACK/redemptions')).json.redemptions.length, 2);
  assert.equal((await adm('PUT', '/gifts/VIPPACK', { max_uses: 3 })).status, 200); assert.equal((await call('POST', '/api/gift/redeem', { token: U3, body: { code: 'VIPPACK' } })).status, 200);
  await ledgerOk((await me(U1)).uid);
  // فقط آیتم (بدون سکه) + غیرفعال + انقضا
  assert.equal((await adm('POST', '/gifts', { code: 'ONLYUNIT', rewards: [{ kind: 'unit', id: 's400' }] })).status, 201);
  const U4 = await regA('GiftAdm4', 'giftadm4'), c4 = (await me(U4)).coins;
  assert.equal((await adm('PUT', '/gifts/ONLYUNIT', { active: false })).status, 200); assert.equal((await call('POST', '/api/gift/redeem', { token: U4, body: { code: 'ONLYUNIT' } })).status, 404);
  assert.equal((await adm('PUT', '/gifts/ONLYUNIT', { active: true })).status, 200); assert.equal((await call('POST', '/api/gift/redeem', { token: U4, body: { code: 'ONLYUNIT' } })).status, 200);
  const p4 = await me(U4); assert.equal(p4.coins, c4); assert.ok(p4.owned.includes('unit:s400'));
  assert.equal((await adm('POST', '/gifts', { code: 'AUTO', coins: 10 })).status, 201);
  const auto = (await adm('POST', '/gifts', { coins: 10 })); assert.match(auto.json.code, /^[A-Z0-9]{10}$/);
  assert.equal((await adm('DELETE', '/gifts/AUTO')).status, 200); assert.equal((await adm('GET', '/gifts')).json.codes.some(x => x.code === 'AUTO'), false);
});
await t('ادمین: کاربران — جستجو، سکه، آیتم، مسدودسازی، نام، رمز، آمار', async () => {
  const U = await regA('MgmtUser', 'mgmt_user'), uid = (await me(U)).uid, c0 = (await me(U)).coins;
  const f = (await adm('GET', '/users?q=mgmt')).json; assert.equal(f.users.length, 1); assert.equal(f.users[0].uid, uid); assert.equal((await adm('GET', `/users?q=${uid}`)).json.total, 1);
  assert.equal((await adm('POST', `/users/${uid}/coins`, { delta: 700, note: 'تست' })).status, 200); assert.equal((await me(U)).coins, c0 + 700);
  assert.equal((await adm('POST', `/users/${uid}/coins`, { delta: -(c0 + 701) })).status, 400); assert.equal((await adm('POST', `/users/${uid}/coins`, { delta: -200 })).status, 200); assert.equal((await me(U)).coins, c0 + 500);
  await ledgerOk(uid);
  assert.equal((await adm('POST', `/users/${uid}/items`, { add: [{ kind: 'country', id: 'DEU' }], remove: [] })).status, 200); assert.ok((await me(U)).owned.includes('country:DEU'));
  assert.equal((await adm('POST', `/users/${uid}/items`, { remove: [{ kind: 'country', id: 'DEU' }] })).status, 200); assert.ok(!(await me(U)).owned.includes('country:DEU'));
  const d = (await adm('GET', `/users/${uid}`)).json; assert.equal(d.user.display_name, 'MgmtUser'); assert.ok(d.transactions.length >= 2);
  assert.equal((await adm('POST', `/users/${uid}/rename`, { display_name: 'نام جدید' })).status, 200); assert.equal((await me(U)).display_name, 'نام جدید');
  assert.equal((await adm('POST', `/users/${uid}/rename`, { display_name: 'GiftAdm1' })).status, 409);
  assert.equal((await adm('POST', `/users/${uid}/ban`, { banned: true, reason: 'تست' })).status, 200);
  assert.equal((await call('GET', '/api/me', { token: U })).status, 401); assert.equal((await call('POST', '/api/login', { body: { username: 'mgmt_user', password: 'secret1' }, ip: '3.3.3.3' })).status, 403);
  assert.equal((await adm('GET', '/users?filter=banned')).json.total, 1); await adm('POST', `/users/${uid}/ban`, { banned: false });
  assert.equal((await adm('POST', `/users/${uid}/password`, { password: 'abc' })).status, 400); assert.equal((await adm('POST', `/users/${uid}/password`, { password: 'newpass99' })).status, 200);
  assert.equal((await call('POST', '/api/login', { body: { username: 'mgmt_user', password: 'secret1' }, ip: '3.3.3.4' })).status, 401);
  assert.equal((await call('POST', '/api/login', { body: { username: 'mgmt_user', password: 'newpass99' }, ip: '3.3.3.5' })).status, 200);
  assert.equal((await adm('POST', `/users/${uid}/bogus`, {})).status, 404); assert.equal((await adm('POST', '/users/99999999/coins', { delta: 1 })).status, 404);
});
await t('ادمین: هدیهٔ سکه به همه، حالت تعمیر، اعلان، لاگ و کاتالوگ', async () => {
  const U = await regA('BulkUser', 'bulk_user'), b = (await me(U)).coins;
  const r = await adm('POST', '/bulk/coins', { amount: 50, note: 'عیدی' }); assert.equal(r.status, 200); assert.ok(r.json.accounts >= 2); assert.equal((await me(U)).coins, b + 50); await ledgerOk((await me(U)).uid);
  assert.equal((await adm('POST', '/bulk/coins', { amount: 0 })).status, 400);
  assert.equal((await adm('PUT', '/settings', { maintenance: true, maintenance_message: 'بروزرسانی', announcement: 'سلام' })).status, 200);
  const rg = await call('POST', '/api/register', { ip: '9.9.9.9', body: { display_name: 'MaintUser', username: 'maint_user', password: 'secret1' } }); assert.equal(rg.status, 503); assert.equal(rg.json.message, 'بروزرسانی');
  assert.equal((await call('GET', '/api/config')).json.maintenance, true); assert.equal((await call('GET', '/api/me', { token: U })).status, 200);   // بازیکن واردشده فقط از ورود/مچ منع می‌شود
  await adm('PUT', '/settings', { maintenance: false }); assert.equal((await call('GET', '/api/config')).json.maintenance, false); assert.equal((await call('GET', '/api/config')).json.announcement, 'سلام');
  const cat = (await adm('GET', '/catalog')).json; assert.ok(cat.countries.length > 100 && cat.units.length >= 5);
  const lg = (await adm('GET', '/log')).json.log; assert.ok(lg.some(x => x.action === 'gift_create') && lg.some(x => x.action === 'ban') && lg.some(x => x.action === 'bulk_coins'));
  assert.equal((await adm('GET', '/matches')).status, 200);
});

await t('ادمین: مدیریت کاتالوگ زنده (قیمت کشور، یگان، بسته و اقتصاد پایه)', async () => {
  const before=(await adm('GET','/catalog')).json;
  assert.equal((await adm('PUT','/catalog/country/IRN',{price:8765,free:false})).status,200);
  assert.equal((await call('GET','/api/catalog',{token:A})).json.countries.find(x=>x.id==='IRN').price,8765);
  assert.equal((await adm('PUT','/catalog/unit/tank_nuke',{price:4321,name:'تانک آزمایشی'})).status,200);
  assert.equal((await call('GET','/api/catalog',{token:A})).json.units.find(x=>x.id==='tank_nuke').price,4321);
  assert.equal((await adm('POST','/catalog/unit',{id:'test_unit',name:'یگان تست',price:99,icon:'🧪'})).status,201);
  assert.ok((await call('GET','/api/catalog',{token:A})).json.units.some(x=>x.id==='test_unit'));
  assert.equal((await adm('POST','/catalog/pack',{sku:'coins_test',coins:100,bonus:10,priceToman:5000})).status,201);
  assert.equal((await call('POST','/api/iap/verify',{token:A,body:{sku:'coins_test',purchaseToken:'TEST-new-pack'}})).status,200);
  assert.equal((await adm('PUT','/catalog/pack/coins_test',{coins:250,bonus:25,priceToman:9000})).status,200);
  assert.equal((await call('GET','/api/catalog',{token:A})).json.packs.find(x=>x.sku==='coins_test').coins,250);
  assert.equal((await adm('PUT','/catalog/cfg',{start_coins:777,alliance_cost:1500,reward:{duel:222,team:444}})).status,200);
  const fresh=await regA('CatalogUser','catalog_user'); assert.equal((await me(fresh)).coins,777);
  assert.equal((await adm('DELETE','/catalog/unit/test_unit')).status,200);
  assert.equal((await adm('DELETE','/catalog/pack/coins_test')).status,200);
  assert.equal((await adm('DELETE','/catalog/country/IRN')).status,400);
});
await t('ادمین: ظاهر اسم، تیک، سکوت، پیام خصوصی و یادداشت', async () => {
  const P = await regA('StyleUser', 'style_user'), uid = (await me(P)).uid;
  assert.equal((await adm('POST', `/users/${uid}/style`, { color: 'red;x' })).status, 400);
  assert.equal((await adm('POST', `/users/${uid}/style`, { color: '#FF0000', effect: 'glow', verified: true, title: 'قهرمان', badge: '👑' })).status, 200);
  assert.deepEqual((await call('GET', '/api/styles', { token: P })).json.styles[uid], { c: '#ff0000', e: 'glow', v: 1, t: 'قهرمان', b: '👑' });
  assert.equal((await adm('GET', '/users?filter=verified')).json.users[0].uid, uid);
  await adm('POST', `/users/${uid}/message`, { text: 'سلام' });
  const n = (await call('POST', '/api/heartbeat', { token: P })).json.notice; assert.equal(n.text, 'سلام');
  await call('POST', '/api/notice/ack', { token: P, body: { id: n.id } });
  assert.equal((await call('POST', '/api/heartbeat', { token: P })).json.notice, null);
  await adm('POST', `/users/${uid}/mute`, { hours: 1 }); await adm('POST', `/users/${uid}/note`, { text: 'n' });
  const d = (await adm('GET', `/users/${uid}`)).json; assert.ok(d.flags.muted_until > Date.now()); assert.equal(d.flags.note, 'n'); assert.equal(d.flags.style.v, 1);
  const { mutedUntil } = await import('../src/style.js'); assert.ok(await mutedUntil(env.DB, uid - 10000000));
  await adm('POST', `/users/${uid}/style`, {}); assert.equal((await call('GET', '/api/styles', { token: P })).json.styles[uid], undefined);
});
console.log('— کش کاتالوگ');
await t('کاتالوگ: درخواست‌های بی‌ربط نمی‌خوانند؛ کش ۶۰ ثانیه‌ای؛ ادمین و خرید تازه می‌خوانند', async () => {
  const cs = await import('../src/catalog-store.js');
  const reads = { n: 0 }, orig = env.DB.prepare;
  env.DB.prepare = sql => { if (/FROM game_catalog/i.test(sql) && /^\s*SELECT kind,item_id,data/i.test(sql)) reads.n++; return orig(sql); };
  try {
    const tk = (await call('POST', '/api/register', { ip: '7.7.7.7', body: { display_name: 'کش‌تست', username: 'cache_user', password: 'secret1' } })).json.token; assert.ok(tk);
    cs.invalidateCatalogCache(); reads.n = 0;
    // مسیرهایی که به کاتالوگ ربطی ندارند
    for (const path of ['/api/heartbeat', '/api/friends', '/api/notifications', '/api/me', '/api/styles']) await call(path === '/api/heartbeat' ? 'POST' : 'GET', path, { token: tk });
    assert.equal(reads.n, 0, 'مسیرهای بی‌ربط نباید کاتالوگ بخوانند');
    // چند درخواست کاتالوگ = فقط یک خواندن
    for (let i = 0; i < 5; i++) assert.equal((await call('GET', '/api/catalog', { token: tk })).status, 200);
    assert.equal(reads.n, 1, 'کاتالوگ باید کش شود');
    // خرید همیشه تازه می‌خواند
    const before = reads.n; await call('POST', '/api/shop/purchase', { token: tk, body: { country: 'ZZZ', idem: 'c1' } });
    assert.equal(reads.n, before + 1, 'خرید باید مستقیم از دیتابیس بخواند');
    // ذخیرهٔ ادمین کش را فوراً باطل می‌کند
    const cat0 = (await call('GET', '/api/catalog', { token: tk })).json.countries.find(c => !c.free);
    await cs.saveCatalogItem(env.DB, 'country', cat0.id, { price: cat0.price + 7 });
    const cat1 = (await call('GET', '/api/catalog', { token: tk })).json.countries.find(c => c.id === cat0.id);
    assert.equal(cat1.price, cat0.price + 7, 'بعد از ذخیره قیمت جدید باید فوراً دیده شود');
    await cs.saveCatalogItem(env.DB, 'country', cat0.id, { price: cat0.price });
    // انقضای ۶۰ ثانیه
    const realNow = Date.now; try { cs.invalidateCatalogCache(); await cs.getCatalog(env.DB); const r0 = reads.n; Date.now = () => realNow() + 59_000; await cs.getCatalog(env.DB); assert.equal(reads.n, r0, 'قبل از ۶۰ ثانیه از کش'); Date.now = () => realNow() + 61_000; await cs.getCatalog(env.DB); assert.equal(reads.n, r0 + 1, 'بعد از ۶۰ ثانیه تازه‌سازی'); } finally { Date.now = realNow; }
    // خواندن تازه (ادمین)
    const r1 = reads.n; await cs.getCatalog(env.DB, { fresh: true }); assert.equal(reads.n, r1 + 1);
  } finally { env.DB.prepare = orig; cs.invalidateCatalogCache(); }
});
console.log('— پشتیبانی');
await t('پشتیبانی: ساخت گفتگو، محدودیت ۲ پیام/۲ عکس، یک گفتگوی فعال، پاسخ ادمین، بستن و تاریخچه', async () => {
  const U = await regA('SupUser', 'sup_user'), U2 = await regA('SupTwo', 'sup_two'), sup = (m, pth, b, tk = U) => call(m, '/api/support' + pth, { token: tk, body: b });
  const ov = await sup('GET', '/overview'); assert.equal(ov.status, 200); assert.equal(ov.json.categories.length, 4); assert.equal(ov.json.active, null);
  assert.equal((await sup('POST', '/tickets', { category: 'bug' })).status, 400);                         // بدون پذیرش قوانین
  assert.equal((await sup('POST', '/tickets', { category: 'zzz', accepted_rules: true })).status, 400);
  const c = await sup('POST', '/tickets', { category: 'payment', accepted_rules: true }); assert.equal(c.status, 201); const id = c.json.ticket.id;
  // هنوز پیامی نیست: تغییر موضوع مجاز و گفتگوی تازه ساخته نمی‌شود
  const c2 = await sup('POST', '/tickets', { category: 'finance', accepted_rules: true }); assert.equal(c2.status, 200); assert.equal(c2.json.ticket.id, id); assert.equal(c2.json.ticket.category, 'finance');
  assert.equal((await sup('GET', '/tickets/' + id, null, U2)).status, 404);                              // گفتگوی دیگران
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { text: 'کیر تو این بازی' })).status, 400); // الفاظ رکیک
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { text: 'سلام، خریدم ولی سکه نیامد' })).status, 201);
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { text: 'کد پیگیری: ۱۲۳۴۵' })).status, 201);
  const third = await sup('POST', `/tickets/${id}/messages`, { text: 'پیام سوم' }); assert.equal(third.status, 429); assert.equal(third.json.error, 'msg_limit');
  const img = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { image: 'http://x/y.png' })).status, 400);
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { image: img })).status, 201); assert.equal((await sup('POST', `/tickets/${id}/messages`, { image: img })).status, 201);
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { image: img })).status, 429);
  assert.equal((await sup('POST', '/tickets', { category: 'bug', accepted_rules: true })).status, 409);   // گفتگوی فعال دارد
  // ادمین
  const lst = await adm('GET', '/support/tickets'); assert.equal(lst.status, 200); const row = lst.json.tickets.find(x => x.id === id); assert.ok(row && row.awaiting);
  const det = await adm('GET', '/support/tickets/' + id); assert.equal(det.json.user.username, 'sup_user'); assert.equal(det.json.images, 2); assert.ok(det.json.user.uid > 10000000); assert.ok(det.json.messages.some(m => m.image));
  assert.equal((await adm('POST', `/support/tickets/${id}/status`, { status: 'reviewing' })).status, 200);
  assert.equal((await adm('POST', `/support/tickets/${id}/note`, { text: 'یادداشت داخلی' })).status, 200);
  let g = await sup('GET', '/tickets/' + id); assert.equal(g.json.ticket.status, 'reviewing'); assert.ok(!g.json.messages.some(m => m.sender === 'note'), 'یادداشت داخلی نباید برای کاربر دیده شود');
  assert.equal(g.json.quota.text_used, 2);
  assert.equal((await adm('POST', `/support/tickets/${id}/reply`, { text: 'در حال بررسی تراکنش شما هستیم' })).status, 200);
  assert.equal((await call('GET', '/api/notifications', { token: U })).json.support_unread, 1);
  g = await sup('GET', '/tickets/' + id); assert.equal(g.json.ticket.status, 'answered'); assert.equal(g.json.quota.text_used, 0); assert.equal(g.json.quota.img_used, 0);   // سهمیه بعد از پاسخ ادمین تازه می‌شود
  assert.equal((await call('GET', '/api/notifications', { token: U })).json.support_unread, 0);
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { text: 'ممنون، منتظرم' })).status, 201);
  assert.equal((await sup('GET', '/tickets/' + id)).json.ticket.status, 'new');                           // پیام تازهٔ کاربر: دوباره در صف
  assert.equal((await sup('POST', `/tickets/${id}/rate`, { stars: 5 })).status, 409);                    // قبل از بسته شدن
  assert.equal((await adm('POST', `/support/tickets/${id}/status`, { status: 'closed' })).status, 200);
  assert.equal((await sup('POST', `/tickets/${id}/messages`, { text: 'بعد از بسته شدن' })).status, 409);
  const ov2 = (await sup('GET', '/overview')).json; assert.equal(ov2.active, null); assert.equal(ov2.history.length, 1);
  assert.equal((await sup('POST', `/tickets/${id}/rate`, { stars: 4 })).json.rating, 4);
  // بعد از بسته شدن گفتگوی جدید مجاز است
  assert.equal((await sup('POST', '/tickets', { category: 'bug', accepted_rules: true })).status, 201);
  assert.equal((await adm('GET', '/support/tickets?view=closed')).json.tickets.length >= 1, true);
  assert.equal((await adm('GET', '/support/stats')).status, 200);
  assert.equal((await call('GET', '/api/admin/support/tickets', { token: U, ip: '5.5.5.5' })).status, 401);   // کاربر عادی به پنل دسترسی ندارد
});
await t('سفارش مایکت: کد سفارش، فاکتور کاربر، تراکنش و پنل ادمین', async () => {
  const regIp = async (d, u, ip) => { const r = await call('POST', '/api/register', { ip, body: { display_name: d, username: u, password: 'secret1' } }); assert.equal(r.status, 201, JSON.stringify(r.json)); return r.json.token; };
  const U = await regIp('Orderer', 'orderer_1', '8.8.1.1'); const start0 = (await me(U)).coins;
  const r = await call('POST', '/api/iap/verify', { token: U, body: { sku: '3000COIN', purchaseToken: 'TEST-order-1' } });
  assert.equal(r.status, 200); assert.match(r.json.order_code, /^MK-[A-Z2-9]{5}-[A-Z2-9]{5}$/); assert.equal(r.json.coins, 3400);
  const code = r.json.order_code, inv = r.json.invoice;
  assert.equal(inv.provider_name, 'مایکت'); assert.equal(inv.coins, 3400); assert.equal(inv.base, 3000); assert.equal(inv.bonus, 400); assert.equal(inv.price_toman, 100000); assert.equal(inv.token_hint, '…rder-1');
  // تکرار همان خرید: همان کد، سکهٔ اضافه نمی‌دهد
  const r2 = await call('POST', '/api/iap/verify', { token: U, body: { sku: '3000COIN', purchaseToken: 'TEST-order-1' } });
  assert.equal(r2.json.duplicate, true); assert.equal(r2.json.order_code, code); assert.equal((await me(U)).coins, start0 + 3400);
  // فهرست تراکنش‌ها کد سفارش دارد و فاکتور قابل دریافت است
  const txs = (await call('GET', '/api/transactions?limit=10', { token: U })).json.items; const itx = txs.find(x => x.kind === 'iap'); assert.equal(itx.order_code, code);
  assert.equal((await call('GET', '/api/orders/' + code, { token: U })).json.invoice.order_code, code);
  assert.equal((await call('GET', '/api/orders/tx/' + itx.id, { token: U })).json.invoice.order_code, code);
  // حساب دیگر فاکتور را نمی‌بیند
  const V2 = await regIp('Peeker', 'peeker_1', '8.8.1.2'); assert.equal((await call('GET', '/api/orders/' + code, { token: V2 })).status, 404);
  // ادمین: جستجو با کد سفارش، نام کاربری و شناسهٔ عددی
  const byCode = (await adm('GET', '/orders?q=' + code)).json; assert.equal(byCode.items.length, 1); assert.equal(byCode.items[0].username, 'orderer_1');
  assert.equal((await adm('GET', '/orders?q=orderer_1')).json.items.length, 1);
  assert.equal((await adm('GET', '/orders?q=' + byCode.items[0].uid)).json.items.some(x => x.order_code === code), true);
  const det = (await adm('GET', '/orders/' + byCode.items[0].id)).json; assert.equal(det.account.username, 'orderer_1'); assert.equal(det.invoice.token, 'TEST-order-1');
  assert.equal((await call('GET', '/api/admin/orders', { token: U, ip: '5.5.5.5' })).status, 401);
});
console.log(`\n${ok} موفق، ${n} ناموفق`); process.exit(n ? 1 : 0);
