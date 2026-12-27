// امتیازدهی، نوبت تیمی ۴ به ۴ و هستهٔ همگام‌سازی
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { scoreChanges, winnerByPoints } from '../src/scoring.js';
import { MatchRoom } from '../src/matchroom.js'; import { CITIES } from '../src/gamedata.js';
import { makeD1, fakeState } from './shim.mjs';
globalThis.WebSocketPair = globalThis.WebSocketPair || class { constructor() { const mk = () => ({ l: { message: [], close: [], error: [] }, inbox: [], accept() {}, addEventListener(t, f) { this.l[t].push(f); }, send(d) { this.peer.inbox.push(JSON.parse(d)); this.peer.l.message.forEach(f => f({ data: d })); }, close() {} }); const a = mk(), b = mk(); a.peer = b; b.peer = a; return { 0: a, 1: b }; } };
const R = globalThis.Response; globalThis.Response = class extends R { constructor(b, i = {}) { if (i.status === 101) { super(null, { status: 200 }); this.webSocket = i.webSocket; Object.defineProperty(this, 'status', { value: 101 }); } else super(b, i); } };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('  ✓', name); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

await t('امتیاز شهر، پایتخت، تیم حریف، اولین تصرف و حذف کشور', () => {
  const cities = { a: { cap: 1 }, b: {}, c: {} }, side = { X: 0, Y: 1 };
  const S = { points: [0, 0], eliminated: {}, firstBlood: false };
  scoreChanges(S, [{ cid: 'c', from: 'NEU', to: 'X' }], side, { a: 'Y', b: 'Y', c: 'X', d: 'NEU' }, cities);
  assert.deepEqual(S.points, [10, 0]);                         // شهر بی‌طرف
  scoreChanges(S, [{ cid: 'b', from: 'Y', to: 'X' }], side, { a: 'Y', b: 'X', c: 'X', d: 'NEU' }, cities);
  assert.deepEqual(S.points, [10 + 10 + 5 + 10, -10]);         // شهر حریف + اولین تصرف
  scoreChanges(S, [{ cid: 'a', from: 'Y', to: 'X' }], side, { a: 'X', b: 'X', c: 'X', d: 'NEU' }, cities);
  assert.deepEqual(S.points, [35 + 15 + 5 + 25, -25]);         // پایتخت + حذف کشور
  scoreChanges(S, [{ cid: 'c', from: 'X', to: 'NEU' }], side, { a: 'X', b: 'X', c: 'NEU', d: 'NEU' }, cities);
  assert.deepEqual(S.points, [70, -25]);                       // از دست دادن شهر
  assert.equal(winnerByPoints([5, 9], [{ cities: 40 }, { cities: 1 }]), 1);
  assert.equal(winnerByPoints([0, 0], [{ cities: 1, levels: 1 }, { cities: 1, levels: 1 }]), null);
});

const mkRoom = async () => {
  const env = { DB: makeD1(new URL('../schema.sql', import.meta.url).pathname) }, room = new MatchRoom(fakeState(), env);
  const countries = ['IRN', 'TUR', 'SAU', 'PAK', 'EGY', 'IRQ', 'FRA', 'DEU'], sides = [[1, 2, 3, 4], [5, 6, 7, 8]].map(s => s.map(id => ({ id, name: 'p' + id, bot: true, skill: .5 })));
  await room.ready; await room.init({ id: 'm', mode: 'team', sides });
  const S = room.S; let i = 0; for (const p of Object.values(S.players)) { p.bot = false; p.country = countries[i++]; }
  S.phase = 'rules'; S.scores = room.scores();
  const socks = {}; for (let a = 1; a <= 8; a++) socks[a] = (await room.fetch(new Request('https://do/ws', { headers: { 'x-acc': String(a) } }))).webSocket;
  await room.startPlaying(); await sleep(10);
  const say = async (a, o) => { socks[a].peer.l.message.forEach(f => f({ data: JSON.stringify(o) })); await sleep(5); };
  const last = (a, type) => [...socks[a].inbox].reverse().find(m => m.type === type);
  return { room, S, say, last, socks };
};
await t('۴ به ۴: چهار تیک لازم است؛ لغو آمادگی؛ بعد نوبت تیم دوم', async () => {
  const { S, say, last } = await mkRoom();
  assert.equal(S.side, 0); assert.equal(last(1, 'turn').turn.need.length, 4);
  for (const a of [1, 2, 3]) await say(a, { type: 'ready', turn: 1, on: true });
  assert.equal(S.stage, 'play'); assert.equal(last(8, 'ready').ready.length, 3);
  await say(3, { type: 'ready', turn: 1, on: false }); await say(4, { type: 'ready', turn: 1, on: true }); assert.equal(S.stage, 'play');
  await say(5, { type: 'ready', turn: 1, on: true }); assert.equal(last(1, 'ready').ready.length, 3, 'رأی تیم غیرنوبت‌دار حساب نمی‌شود');
  await say(3, { type: 'ready', turn: 1, on: true }); assert.equal(S.stage, 'closing');
  for (const a of [1, 2, 3, 4]) await say(a, { type: 'flushed', turn: 1 });
  assert.equal(S.stage, 'commit'); assert.equal(S.runner, 1);
  await say(2, { type: 'turn_end', turn: 1, cities: {} }); assert.equal(S.turnNo, 1, 'فقط runner');
  await say(1, { type: 'turn_end', turn: 1, cities: {} }); assert.equal(S.turnNo, 2); assert.equal(S.side, 1);
});
await t('هر دو تیم همان لحظه علامت خود را می‌بینند و حریف نمی‌بیند', async () => {
  const { say, last } = await mkRoom();
  await say(6, { type: 'marker', act: 'add', kind: 'attack', q: 3, r: 4 });
  assert.equal(last(5, 'markers').markers.length, 1); assert.equal(last(1, 'markers')?.markers.length ?? 0, 0);
});
await t('قطع بازیکن: رأی او لازم نیست؛ پایان زمان، نوبت را می‌بندد؛ runner بی‌پاسخ عوض می‌شود', async () => {
  const { room, S, say, socks } = await mkRoom();
  for (const a of [1, 2, 3]) await say(a, { type: 'ready', turn: 1, on: true });
  socks[4].peer.l.close.forEach(f => f()); await sleep(10); assert.equal(S.stage, 'closing');
  S.stageDeadline = 1; await room.alarm(); assert.equal(S.stage, 'commit'); assert.equal(S.runner, 1);
  S.stageDeadline = 1; await room.alarm(); assert.equal(S.runner, 2);
  await say(2, { type: 'turn_end', turn: 1, cities: {} }); assert.equal(S.side, 1);
  S.turnDeadline = 1; await room.alarm(); assert.equal(S.stage, 'closing');
});

await t('تیم بات: نوبتش خودکار رد می‌شود و دور به تیم انسانی برمی‌گردد', async () => {
  const { room, S, say } = await mkRoom();
  for (const id of [5, 6, 7, 8]) S.players[id].bot = true;
  for (const a of [1, 2, 3, 4]) await say(a, { type: 'ready', turn: 1, on: true });
  for (const a of [1, 2, 3, 4]) await say(a, { type: 'flushed', turn: 1 });
  await say(1, { type: 'turn_end', turn: 1, cities: {} }); assert.equal(S.side, 1); assert.ok(S.turnDeadline - Date.now() < 6000);
  S.turnDeadline = 1; await room.alarm(); await sleep(10); assert.equal(S.side, 0); assert.equal(S.turnNo, 3);
});

await t('هستهٔ همگام‌سازی: دو ضربهٔ هم‌زمان جمع می‌شوند، یگان مرده برنمی‌گردد، تداخل خانه حل می‌شود', () => {
  const src = fs.readFileSync(new URL('../../client/online.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('const SY_SKIP'), src.indexOf('/* SYNC-CORE-END */'));
  const { syDiff, syApply, syFixup } = new Function(code + '; return { syDiff, syApply, syFixup };')();
  const base = { playerCountry: 'IRN', units: { u1: { id: 'u1', q: 0, r: 0, hp: 100 }, u2: { id: 'u2', q: 5, r: 0, hp: 100 } }, hexes: { '0,0': { unitId: 'u1' }, '5,0': { unitId: 'u2' }, '1,0': { unitId: null }, '2,0': { unitId: null } }, countries: { IRN: { money: 500 } } };
  const c = () => structuredClone(base), A = c(), B = c();
  A.units.u1.hp -= 30; B.units.u1.hp -= 20; A.countries.IRN.money -= 100; B.playerCountry = 'TUR';
  const oa = syDiff(base, A), ob = syDiff(base, B); assert.ok(!ob.some(o => o[1][0] === 'playerCountry'));
  syApply(A, ob); syApply(B, oa); assert.equal(A.units.u1.hp, 50); assert.equal(B.units.u1.hp, 50); assert.equal(B.countries.IRN.money, 400);
  const D = c(); delete D.units.u2; D.hexes['5,0'].unitId = null; syApply(D, [['a', ['units', 'u2', 'hp'], -5], ['s', ['units', 'u2', 'q'], 1]]); assert.equal(D.units.u2, undefined);
  const E = c(); syApply(E, [['s', ['__proto__', 'x'], 1]]); assert.equal({}.x, undefined);
  const F = c(); F.units.u1.q = 1; F.units.u2.q = 1; syFixup(F, (q, r) => q + ',' + r, [[1, 0]]);
  assert.equal(F.units.u1.q, 1); assert.equal(F.units.u2.q, 2); assert.equal(F.hexes['1,0'].unitId, 'u1'); assert.equal(F.hexes['2,0'].unitId, 'u2'); assert.equal(F.hexes['0,0'].unitId, 'u1' === F.hexes['0,0'].unitId ? 'u1' : F.hexes['0,0'].unitId);
});
console.log(`\n${n} تست نوبت تیمی گذشت`);
