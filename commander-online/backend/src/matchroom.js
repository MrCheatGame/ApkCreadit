// اتاق بازی آنلاین: انتخاب کشور (۶۰ ثانیه) → ساخت جهان → قوانین → بازی (نوبت هر تیم ۳ دقیقه، کل ۳۰ دقیقه)
// نوبت تیمی: همهٔ اعضای یک تیم هم‌زمان بازی می‌کنند. تغییرات هر نفر (ops) زنده به بقیه رله می‌شود؛
// تیم مقابل همان‌ها را تماشا می‌کند. پایان نوبت: play → closing (ارسال آخرین تغییرات) → commit (یک نفر دنیا را جلو می‌برد).
// سرور مرجع زمان، نوبت، یکتایی کشورها، امتیاز و پاداش است.
import { mutedUntil } from './style.js';
import { CFG, COUNTRY_MAP, COUNTRY_LIST } from './catalog.js';
import { CITIES } from './gamedata.js';
import { unlockedCountries } from './api.js';
import { getCatalog } from './catalog-store.js';
import { now, uidOf } from './util.js';
import { SCORE, scoreChanges, winnerByPoints } from './scoring.js';

const MAX_CHUNKS = 80, MAX_CHUNK_LEN = 140_000, MAX_CITY_CHANGES = 60, GRACE_MS = 10_000, DISCONNECT_FORFEIT_MS = 120_000;
const CLOSE_WAIT_MS = 5_000, COMMIT_WAIT_MS = 45_000, MAX_OPS_LEN = 200_000, MAX_OPS_LOG = 6_000_000, MAX_MARKERS = 12;
const MARKER_KINDS = ['attack', 'defend', 'move', 'watch'];

export async function settleMatch(db, S, winnerSide) {
  const t = now(), rewardCfg = (await getCatalog(db)).cfg.reward || CFG.REWARD; const stmts = [];
  for (const [accId, p] of Object.entries(S.players)) {
    if (p.bot) continue; // حساب‌های بات مصنوعی‌اند و در آمار/دفترکل کاربران ثبت نمی‌شوند
    const res = winnerSide === null ? 'draw' : (p.side === winnerSide && !p.forfeited) ? 'win' : 'loss';
    const reward = res === 'win' ? (rewardCfg[S.mode] ?? CFG.REWARD[S.mode]) : 0, a = +accId;
    const w = res === 'win' ? 1 : 0, l = res === 'loss' ? 1 : 0, k = S.mode === 'duel' ? 'duel' : 'team';
    stmts.push(db.prepare('UPDATE match_players SET result=?,reward=?,country=? WHERE match_id=? AND account_id=? AND result IS NULL').bind(res, reward, p.country, S.id, a));
    stmts.push(db.prepare(`UPDATE accounts SET games=games+1,wins=wins+?,losses=losses+?,${k}_wins=${k}_wins+?,${k}_losses=${k}_losses+? WHERE id=? AND changes()=1`).bind(w, l, w, l, a));
    if (reward > 0) {
      stmts.push(db.prepare(`INSERT INTO transactions(account_id,kind,amount,balance_after,title,meta,idem_key,created_at) SELECT id,'match_win',?,coins+?,?,?,?,? FROM accounts WHERE id=? AND changes()=1`).bind(reward, reward, S.mode === 'duel' ? 'جایزهٔ پیروزی در دوئل' : 'جایزهٔ پیروزی در نبرد تیمی', JSON.stringify({ match: S.id }), `match:${S.id}:${a}`, t, a));
      stmts.push(db.prepare('UPDATE accounts SET coins=coins+? WHERE id=? AND changes()=1').bind(reward, a));
    }
  }
  stmts.push(db.prepare("UPDATE matches SET status='finished',finished_at=?,winner_side=?,summary=? WHERE id=?").bind(t, winnerSide, JSON.stringify({ scores: S.scores, points: S.points }), S.id));
  await db.batch(stmts);
}

const CAPITAL_OF = {}; for (const [cid, c] of Object.entries(CITIES)) if (c.cap) CAPITAL_OF[c.o] = cid;
export class MatchRoom {
  constructor(state, env) {
    this.st = state; this.env = env; this.S = null; this.socks = new Map();
    this.ops = []; this.opsLen = 0; this.seq = 0; // تغییرات نوبت جاری برای اتصال دوباره
    this.ready = state.blockConcurrencyWhile(async () => { this.S = (await state.storage.get('S')) || null; });
  }
  async fetch(req) {
    await this.ready;
    const u = new URL(req.url);
    if (u.pathname === '/init') { if (!this.S) await this.init(await req.json()); return new Response('ok'); }
    if (!this.S) return new Response('no match', { status: 404 });
    const acc = Number(req.headers.get('x-acc'));
    if (!this.S.players[acc]) return new Response('forbidden', { status: 403 });
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    server.accept();
    if (!this.socks.has(acc)) this.socks.set(acc, new Set());
    this.socks.get(acc).add(server);
    const p = this.S.players[acc]; p.connected = true; p.lastSeen = now();
    server.addEventListener('message', ev => this.onMsg(acc, server, ev).catch(e => console.error('ws', e)));
    const close = () => { const set = this.socks.get(acc); set && set.delete(server); if (!set || !set.size) { p.connected = false; p.lastSeen = now(); this.save(); this.bcast({ type: 'presence', uid: uidOf(acc), connected: false }); this.onLeave().catch(e => console.error('leave', e)); } };
    server.addEventListener('close', close); server.addEventListener('error', close);
    this.sendTo(acc, { type: 'state', state: this.view(acc) });
    if (this.S.phase === 'playing') await this.sync(acc);
    this.bcast({ type: 'presence', uid: uidOf(acc), connected: true }, acc);
    await this.save(); this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  async init({ id, mode, sides }) {
    const players = {}, unlocked = {};
    for (let s = 0; s < 2; s++) for (const m of sides[s]) {
      players[m.id] = { name: m.name, side: s, country: null, loaded: !!m.bot, ack: !!m.bot, connected: false, lastSeen: now(), forfeited: false, haveVer: 0, bot: !!m.bot, skill: m.skill || 0.5 };
      unlocked[m.id] = m.bot ? COUNTRY_LIST.map(c => c.id) : [...await unlockedCountries(this.env.DB, m.id)];
    }
    const cities = {}; for (const [cid, c] of Object.entries(CITIES)) cities[cid] = c.o;
    this.S = { id, mode, phase: 'pick', deadline: now() + CFG.PICK_SECONDS * 1000, seed: Math.floor(Math.random() * 2 ** 31), players, unlocked, taken: {}, side: 0, stage: 'play', ready: {}, flushed: {}, runner: null, failed: {}, stageDeadline: 0, markers: [], points: [0, 0], firstBlood: false, eliminated: {}, turnNo: 0, turnDeadline: 0, endsAt: 0, cities, snapVer: 0, pending: null, scores: [null, null], finished: false };
    this.S.scores = this.scores();
    await this.save(); this.schedule();
  }
  save() { return this.st.storage.put('S', this.S); }
  schedule() {
    const S = this.S; if (!S || S.phase === 'finished') return;
    let t = S.deadline;
    if (S.phase === 'playing') t = S.stage === 'play' ? Math.min(S.endsAt, S.turnDeadline, now() + 5000) : S.stageDeadline;
    return this.st.storage.setAlarm(Math.max(now() + 200, t));
  }
  sendTo(acc, msg) { const s = this.socks.get(acc); if (s) { const d = JSON.stringify(msg); for (const w of s) try { w.send(d); } catch {} } }
  bcast(msg, except) { for (const acc of this.socks.keys()) if (acc !== except) this.sendTo(acc, msg); }
  view(acc) {
    const S = this.S, me = S.players[acc];
    return {
      id: S.id, mode: S.mode, phase: S.phase, deadline: S.deadline, seed: S.seed, now: now(),
      me: { uid: uidOf(acc), side: me.side, country: me.country },
      players: Object.entries(S.players).map(([id, p]) => ({ uid: uidOf(+id), name: p.name, side: p.side, country: p.country, connected: p.connected, forfeited: p.forfeited, bot: !!p.bot, skill: p.bot ? p.skill : undefined })),
      unlocked: S.unlocked[acc], taken: S.taken,
      turn: S.phase === 'playing' ? this.turnView() : null,
      endsAt: S.endsAt, scores: S.scores, points: S.points, scoreRules: SCORE, snapVer: S.snapVer, cities: S.cities, chat: (S.chat || []).slice(-40), cfg: { turn: CFG.TURN_SECONDS, game: CFG.GAME_SECONDS },
    };
  }
  pubPlayers() { return Object.entries(this.S.players).map(([id, p]) => ({ uid: uidOf(+id), name: p.name, side: p.side, country: p.country, connected: p.connected, forfeited: p.forfeited, bot: !!p.bot, skill: p.bot ? p.skill : undefined })); }
  sideOfCountry() { const m = {}; for (const p of Object.values(this.S.players)) if (p.country) m[p.country] = p.side; return m; }
  scores() {
    const sc = this.sideOfCountry(), r = [{ cities: 0, levels: 0 }, { cities: 0, levels: 0 }];
    for (const [cid, o] of Object.entries(this.S.cities)) { const s = sc[o]; if (s !== undefined) { r[s].cities++; r[s].levels += CITIES[cid].l; } }
    return r;
  }

  async onMsg(acc, ws, ev) {
    await this.ready;
    const S = this.S; let m; try { m = JSON.parse(ev.data); } catch { return; }
    const p = S.players[acc]; p.lastSeen = now();
    switch (m.type) {
      case 'ping': return this.sendTo(acc, { type: 'pong', now: now() });
      case 'pick': {
        if (S.phase !== 'pick' || p.country) return;
        const c = String(m.country);
        if (!COUNTRY_MAP[c]) return this.sendTo(acc, { type: 'pick_error', code: 'bad_country' });
        if (!S.unlocked[acc].includes(c)) return this.sendTo(acc, { type: 'pick_error', code: 'locked', message: 'این کشور برای شما باز نیست' });
        if (S.taken[c]) return this.sendTo(acc, { type: 'pick_error', code: 'taken', message: 'این کشور قبلاً انتخاب شده' });
        p.country = c; S.taken[c] = uidOf(acc); this.assignBotCountries(); await this.save();
        this.bcast({ type: 'picked', uid: uidOf(acc), country: c });
        if (Object.values(S.players).every(x => x.country)) await this.toBuild();
        return;
      }
      case 'loaded': if (S.phase === 'build') { p.loaded = true; await this.save(); this.bcast({ type: 'loaded', uid: uidOf(acc) }); if (Object.values(S.players).every(x => x.bot || x.loaded || x.forfeited)) await this.toRules(); } return;
      case 'ack': if (S.phase === 'rules') { p.ack = true; await this.save(); if (Object.values(S.players).every(x => x.bot || x.ack || x.forfeited)) await this.startPlaying(); } return;
      case 'snap_begin': {
        if (S.phase !== 'playing' || S.stage !== 'commit' || S.runner !== acc) return;
        const total = Math.trunc(+m.total); if (!(total >= 1 && total <= MAX_CHUNKS)) return;
        S.pending = { by: acc, total, got: 0, ver: S.snapVer + 1 }; return;
      }
      case 'snap_chunk': {
        const pd = S.pending; if (!pd || pd.by !== acc || typeof m.data !== 'string' || m.data.length > MAX_CHUNK_LEN) return;
        const i = Math.trunc(+m.i); if (!(i >= 0 && i < pd.total)) return;
        await this.st.storage.put(`snap:${pd.ver}:${i}`, m.data); pd.got = Math.max(pd.got, 0) + 1; return;
      }
      case 'ops': {   // تغییرات زندهٔ یک بازیکنِ تیمِ نوبت‌دار
        if (!this.isActive(acc) || S.stage === 'commit' || m.turn !== S.turnNo) return;
        if (typeof m.ops !== 'string' || m.ops.length > MAX_OPS_LEN || this.opsLen + m.ops.length > MAX_OPS_LOG) return;
        const msg = { type: 'ops', turn: S.turnNo, seq: ++this.seq, uid: uidOf(acc), ops: m.ops };
        this.ops.push(msg); this.opsLen += m.ops.length;
        this.bcast(msg, acc); return;
      }
      case 'ready': {
        if (!this.isActive(acc) || S.stage !== 'play' || m.turn !== S.turnNo) return;
        if (m.on) S.ready[acc] = true; else delete S.ready[acc];
        await this.save(); this.bcastReady(); await this.checkReady(); return;
      }
      case 'ko': if (this.isActive(acc) && S.stage === 'play') await this.closeTurn(); return;
      case 'flushed': {
        if (!this.isActive(acc) || S.stage !== 'closing' || m.turn !== S.turnNo) return;
        S.flushed[acc] = true; await this.save(); await this.checkFlushed(); return;
      }
      case 'marker': return this.onMarker(acc, m);
      case 'chat': {
        if (S.phase === 'finished') return;
        const text = String(m.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
        if (!text) return;
        const t = now();
        p.chatTimes = (p.chatTimes || []).filter(x => t - x < 1e4);
        if (p.chatTimes.length >= 12 || (p.chatTimes.length && t - p.chatTimes[p.chatTimes.length - 1] < 500)) return;
        p.chatTimes.push(t);
        if (await mutedUntil(this.env.DB, acc)) { ws.send(JSON.stringify({ type: 'muted' })); return; }
        const msg = { type: 'chat', id: `${t}-${Math.random().toString(36).slice(2, 8)}`, uid: uidOf(acc), name: p.name, country: p.country, side: p.side, text, ts: t };
        S.chat = (S.chat || []).concat(msg).slice(-50);
        await this.save();
        this.bcast(msg);
        return;
      }
      case 'turn_end': return this.onTurnEnd(acc, m);
      case 'surrender': if (S.phase === 'playing') { p.forfeited = true; delete S.ready[acc]; await this.afterForfeit(); } return;
    }
  }
  isActive(acc) { const S = this.S, p = S.players[acc]; return S.phase === 'playing' && !!p && !p.bot && !p.forfeited && p.side === S.side; }
  /** اعضای انسانیِ آنلاینِ یک تیم (رأی و ارسال آخر نوبت فقط از این‌ها لازم است) */
  humans(side) { return Object.entries(this.S.players).filter(([, p]) => p.side === side && !p.bot && !p.forfeited && p.connected).map(([id]) => +id); }
  turnView() {
    const S = this.S, need = this.humans(S.side);
    return { side: S.side, n: S.turnNo, deadline: S.turnDeadline, stage: S.stage, need: need.map(uidOf), ready: need.filter(a => S.ready[a]).map(uidOf), runner: S.runner ? uidOf(S.runner) : null };
  }
  bcastReady() { const t = this.turnView(); this.bcast({ type: 'ready', turn: t.n, need: t.need, ready: t.ready }); }
  bcastSide(side, msg) { for (const [id, p] of Object.entries(this.S.players)) if (p.side === side) this.sendTo(+id, msg); }

  async onMarker(acc, m) {
    const S = this.S, p = S.players[acc]; if (S.phase !== 'playing' || p.forfeited) return;
    if (m.act === 'add') {
      const q = Math.trunc(+m.q), r = Math.trunc(+m.r);
      if (!MARKER_KINDS.includes(m.kind) || !Number.isFinite(q) || !Number.isFinite(r) || Math.abs(q) > 5000 || Math.abs(r) > 5000) return;
      const mine = S.markers.filter(x => x.by === uidOf(acc));
      if (mine.length >= MAX_MARKERS) S.markers = S.markers.filter(x => x !== mine[0]);
      S.markers.push({ id: `${now()}-${Math.random().toString(36).slice(2, 7)}`, by: uidOf(acc), name: p.name, side: p.side, kind: m.kind, q, r });
    } else if (m.act === 'del') S.markers = S.markers.filter(x => !(x.id === m.id && x.side === p.side));
    else return;
    await this.save(); this.bcastSide(p.side, { type: 'markers', markers: S.markers.filter(x => x.side === p.side) });
  }

  /** وضعیت کامل برای بازیکنی که وصل شده یا دوباره وصل شده است */
  async sync(acc) {
    const S = this.S, p = S.players[acc];
    p.haveVer = 0; await this.pushSnapshot(acc);
    for (const msg of this.ops) this.sendTo(acc, { ...msg, replay: true });
    this.sendTo(acc, { type: 'markers', markers: S.markers.filter(x => x.side === p.side) });
    this.bcastReady();
    if (S.stage === 'commit' && S.runner === acc) await this.commit();
  }

  async onLeave() {
    const S = this.S; if (S.phase !== 'playing') return this.schedule();
    if (S.stage === 'play') { this.bcastReady(); await this.checkReady(); }
    else if (S.stage === 'closing') await this.checkFlushed();
    this.schedule();
  }
  async checkReady() {
    const S = this.S, need = this.humans(S.side);
    if (S.stage === 'play' && need.length && need.every(a => S.ready[a])) await this.closeTurn();
  }
  async checkFlushed() {
    const S = this.S;
    if (S.stage === 'closing' && this.humans(S.side).every(a => S.flushed[a])) await this.commit();
  }
  async closeTurn() {
    const S = this.S; if (S.phase !== 'playing' || S.stage !== 'play') return;
    if (!this.humans(S.side).length) return this.advanceTurn();
    S.stage = 'closing'; S.flushed = {}; S.stageDeadline = now() + CLOSE_WAIT_MS; await this.save();
    this.bcast({ type: 'turn_closing', turn: S.turnNo }); this.schedule();
  }
  async commit() {
    const S = this.S; if (S.phase !== 'playing' || S.stage === 'play') return;
    const runner = this.humans(S.side).find(a => !S.failed[a]);
    if (runner === undefined) return this.advanceTurn();
    S.stage = 'commit'; S.runner = runner; S.pending = null; S.stageDeadline = now() + COMMIT_WAIT_MS; await this.save();
    this.bcast({ type: 'turn_commit', turn: S.turnNo, runner: uidOf(runner) }); this.schedule();
  }
  async onTurnEnd(acc, m) {
    const S = this.S; if (S.phase !== 'playing' || S.stage !== 'commit' || S.runner !== acc || m.turn !== S.turnNo) return;
    const pd = S.pending; let events = [];
    if (pd && pd.by === acc && pd.got >= pd.total) {
      const old = S.snapVer; S.snapVer = pd.ver; S.players[acc].haveVer = pd.ver;
      const dels = []; for (let i = 0; i < MAX_CHUNKS; i++) dels.push(`snap:${old}:${i}`); if (old) await this.st.storage.delete(dels);
      events = this.applyCities(acc, m.cities);
    }
    S.pending = null;
    if (await this.checkEnd(events)) return;
    await this.advanceTurn(events);
  }
  applyCities(acc, rep) {
    if (!rep || typeof rep !== 'object') return [];
    const S = this.S, mine = S.players[acc].side, sc = this.sideOfCountry(), changes = [];
    const botSides = new Set(Object.values(S.players).filter(p => p.bot).map(p => p.side));
    for (const [cid, old] of Object.entries(S.cities)) {
      const nw = rep[cid]; if (typeof nw !== 'string' || nw === old || !COUNTRY_MAP[nw]) continue;
      const sn = sc[nw];
      // گزارش‌دهنده نمی‌تواند شهری را به تیم مقابل (بدون بات) بدهد
      if (sn !== undefined && sn !== mine && !botSides.has(sn)) continue;
      if (changes.length >= MAX_CITY_CHANGES) break;
      S.cities[cid] = nw; changes.push({ cid, from: old, to: nw });
    }
    S.scores = this.scores();
    return scoreChanges(S, changes, sc, S.cities, CITIES);
  }
  // ضربهٔ فنی: وقتی همهٔ شهرهای یک طرف تصرف شود بازی تمام می‌شود و طرف دیگر برنده است.
  // سقوط پایتخت به‌تنهایی بازی را تمام نمی‌کند؛ اگر زمان تمام شود، تیمی که امتیاز بیشتری دارد برنده است.
  async checkEnd() {
    const S = this.S, sc = S.scores;
    if (sc[0].cities === 0 || sc[1].cities === 0) {
      const w = sc[0].cities === 0 ? 1 : 0; S.points[w] += SCORE.CONQUEST;
      await this.finish(w, 'conquered'); return true;
    }
    return false;
  }
  async startTurn(side, events = []) {
    const S = this.S, team = Object.values(S.players).filter(p => p.side === side);
    S.side = side; S.stage = 'play'; S.ready = {}; S.flushed = {}; S.failed = {}; S.runner = null; S.pending = null;
    this.ops = []; this.opsLen = 0;
    const humans = team.filter(p => !p.bot && !p.forfeited);
    const wait = humans.some(p => p.connected) ? CFG.TURN_SECONDS * 1000 : humans.length ? 6000 : 2500 + Math.floor(Math.random() * 1800);
    S.turnDeadline = now() + wait;
    await this.save();
    this.bcast({ type: 'turn', turn: this.turnView(), scores: S.scores, points: S.points, events, snapVer: S.snapVer, cities: S.cities, now: now() });
    for (const acc of this.socks.keys()) await this.pushSnapshot(acc);
    this.schedule();
  }
  async advanceTurn(events = []) {
    const S = this.S;
    if (now() >= S.endsAt) return this.finish(undefined, 'time');
    S.turnNo++;
    const other = 1 - S.side, alive = s => Object.values(S.players).some(p => p.side === s && !p.forfeited);
    await this.startTurn(alive(other) ? other : S.side, events);
  }
  async afterForfeit() {
    const S = this.S;
    for (const s of [0, 1]) if (Object.values(S.players).filter(p => p.side === s).every(p => p.forfeited)) { await this.finish(1 - s, 'forfeit'); return; }
    await this.save();
    if (!Object.values(S.players).some(p => p.side === S.side && !p.forfeited)) return this.advanceTurn();
    this.bcast({ type: 'state', state: null, refresh: true }); this.bcastReady();
    if (S.stage === 'play') await this.checkReady(); else if (S.stage === 'closing') await this.checkFlushed();
  }
  async pushSnapshot(acc) {
    const S = this.S, p = S.players[acc]; if (!S.snapVer || p.haveVer === S.snapVer) return;
    const keys = []; for (let i = 0; i < MAX_CHUNKS; i++) keys.push(`snap:${S.snapVer}:${i}`);
    const got = await this.st.storage.get(keys), parts = []; for (const k of keys) { if (got.has(k)) parts.push(got.get(k)); else break; }
    this.sendTo(acc, { type: 'snap_begin', ver: S.snapVer, total: parts.length });
    parts.forEach((d, i) => this.sendTo(acc, { type: 'snap_chunk', ver: S.snapVer, i, data: d }));
    p.haveVer = S.snapVer; await this.save();
  }

  assignBotCountries() {
    const S = this.S;
    for (const [acc, p] of Object.entries(S.players)) {
      if (!p.bot || p.country) continue;
      const free = (S.unlocked[acc] || []).filter(c => !S.taken[c]);
      if (!free.length) continue;
      const target = 35 + p.skill * 65;
      const ranked = free.slice().sort((a, b) => Math.abs((COUNTRY_MAP[a]?.power || 50) - target) - Math.abs((COUNTRY_MAP[b]?.power || 50) - target));
      const c = ranked[Math.floor(Math.random() * Math.min(4, ranked.length))] || ranked[0];
      p.country = c; p.auto = true; S.taken[c] = uidOf(+acc);
      this.bcast({ type: 'picked', uid: uidOf(+acc), country: c });
    }
    S.scores = this.scores();
  }
  async toBuild() {
    const S = this.S; if (S.phase !== 'pick') return;
    this.assignBotCountries();
    for (const [acc, p] of Object.entries(S.players)) if (!p.country) {      // انتخاب خودکار و تصادفی از کشورهای باز برای آن بازیکن
      const free = S.unlocked[acc].filter(c => !S.taken[c]);
      const c = p.bot ? (free.slice().sort((a, b) => Math.abs((COUNTRY_MAP[a]?.power || 50) - (35 + p.skill * 65)) - Math.abs((COUNTRY_MAP[b]?.power || 50) - (35 + p.skill * 65)))[Math.floor(Math.random() * Math.min(4, free.length))] || free[0]) : free[Math.floor(Math.random() * free.length)]; p.country = c; S.taken[c] = uidOf(+acc); p.auto = true;
    }
    S.scores = this.scores(); S.phase = 'build'; S.deadline = now() + CFG.BUILD_MAX_SECONDS * 1000; await this.save();
    this.bcast({ type: 'phase', phase: 'build', deadline: S.deadline, seed: S.seed, players: this.pubPlayers(), scores: S.scores, cities: S.cities });
    this.schedule();
  }
  async toRules() {
    const S = this.S; if (S.phase !== 'build') return;
    for (const p of Object.values(S.players)) if (!p.bot && !p.loaded && !p.connected) p.forfeited = true;
    S.phase = 'rules'; S.deadline = now() + CFG.RULES_SECONDS * 1000; await this.save();
    this.bcast({ type: 'phase', phase: 'rules', deadline: S.deadline }); this.schedule();
  }
  async startPlaying() {
    const S = this.S; if (S.phase !== 'rules') return;
    if (await this.checkAllGone()) return;
    S.phase = 'playing'; S.turnNo = 1;
    S.endsAt = now() + CFG.GAME_SECONDS * 1000;
    const side = Object.values(S.players).some(p => p.side === 0 && !p.forfeited) ? 0 : 1;
    S.side = side;
    this.bcast({ type: 'phase', phase: 'playing', turn: { side, n: 1, deadline: now() + CFG.TURN_SECONDS * 1000, stage: 'play', need: this.humans(side).map(uidOf), ready: [], runner: null }, endsAt: S.endsAt, scores: S.scores, points: S.points, cities: S.cities, now: now() });
    await this.startTurn(side);
  }
  async checkAllGone() {
    const S = this.S;
    for (const s of [0, 1]) if (Object.values(S.players).filter(p => p.side === s).every(p => p.forfeited)) { await this.finish(1 - s, 'forfeit'); return true; }
    return false;
  }
  async finish(winner, reason) {
    const S = this.S; if (S.phase === 'finished') return;
    S.phase = 'finished'; S.scores = this.scores();
    if (winner === undefined) winner = winnerByPoints(S.points, S.scores);
    S.winner = winner; await this.save();
    await settleMatch(this.env.DB, S, winner);
    const rewardCfg = (await getCatalog(this.env.DB)).cfg.reward || CFG.REWARD;
    this.bcast({ type: 'result', winner, reason, scores: S.scores, points: S.points, reward: rewardCfg[S.mode] ?? CFG.REWARD[S.mode] });
    const keys = []; for (let i = 0; i < MAX_CHUNKS; i++) keys.push(`snap:${S.snapVer}:${i}`); await this.st.storage.delete(keys);
    await this.st.storage.deleteAlarm();
  }
  async alarm() {
    await this.ready; const S = this.S; if (!S) return; const t = now();
    if (S.phase === 'pick' && t >= S.deadline) await this.toBuild();
    else if (S.phase === 'build' && t >= S.deadline) await this.toRules();
    else if (S.phase === 'rules' && t >= S.deadline) await this.startPlaying();
    else if (S.phase === 'playing') {
      for (const p of Object.values(S.players)) if (!p.bot && !p.connected && !p.forfeited && t - p.lastSeen > DISCONNECT_FORFEIT_MS) p.forfeited = true;
      if (await this.checkAllGone()) return;
      if (S.stage === 'closing') { if (t >= S.stageDeadline) await this.commit(); }
      else if (S.stage === 'commit') { if (t >= S.stageDeadline) { S.failed[S.runner] = true; await this.commit(); } }
      else if (t >= S.turnDeadline || t >= S.endsAt) await this.closeTurn();
      else await this.save();
    }
    this.schedule();
  }
}
