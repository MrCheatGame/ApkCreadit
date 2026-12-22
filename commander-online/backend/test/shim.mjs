// شبیه‌ساز D1 روی node:sqlite + شبیه‌ساز WebSocketPair و Durable Object برای تست محلی
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

export function makeD1(schemaPath) {
  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(schemaPath, 'utf8'));
  const mk = sql => {
    const st = { sql, args: [], bind(...a) { return Object.assign(Object.create(st), { args: a.map(x => x === undefined ? null : x) }); },
      exec() { // node:sqlite در برخی نسخه‌ها ?1 و ?2 را مثل D1 نمی‌پذیرد؛ برای تست به ? معمولی تبدیل می‌کنیم.
        const numbered = /\?(\d+)/g; let match, expanded = [], hasNumbered = false;
        while ((match = numbered.exec(sql))) { hasNumbered = true; expanded.push(this.args[Number(match[1]) - 1]); }
        const query = hasNumbered ? sql.replace(numbered, '?') : sql;
        const s = db.prepare(query), args = hasNumbered ? expanded : this.args;
        const kw = query.trim().slice(0, 6).toUpperCase(); if (kw === 'SELECT') return { rows: s.all(...args), meta: { changes: 0 } };
        const r = s.run(...args); return { rows: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; 
      },
      async run() { const r = this.exec(); return { success: true, meta: r.meta, results: [] }; },
      async first() { return this.exec().rows[0] ?? null; },
      async all() { return { results: this.exec().rows, meta: {} }; } };
    return st;
  };
  return {
    raw: db, prepare: mk,
    async batch(stmts) { db.exec('BEGIN'); try { const out = []; for (const s of stmts) { const r = s.exec(); out.push({ success: true, meta: r.meta, results: r.rows }); } db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}

// Response با status=101 (در Node مجاز نیست)
const RealResponse = globalThis.Response;
globalThis.Response = class extends RealResponse {
  constructor(b, init = {}) { if (init.status === 101) { const ws = init.webSocket; super(null, { ...init, status: 200, webSocket: undefined }); Object.defineProperty(this, 'status', { value: 101 }); this.webSocket = ws; } else super(b, init); }
};
class Sock {
  constructor() { this.l = { message: [], close: [], error: [] }; this.peer = null; this.inbox = []; this.closed = false; }
  accept() {} addEventListener(t, f) { (this.l[t] ||= []).push(f); if (t === 'message' && this.pend) { const q = this.pend; this.pend = null; q.forEach(d => queueMicrotask(() => f({ data: d }))); } }
  send(d) { if (this.closed) return; queueMicrotask(() => { this.peer.inbox.push(JSON.parse(d)); if (!this.peer.l.message.length) (this.peer.pend ||= []).push(d); else this.peer.l.message.forEach(f => f({ data: d })); }); }
  close() { if (this.closed) return; this.closed = true; this.peer.closed = true; setTimeout(() => { this.l.close.forEach(f => f()); this.peer.l.close.forEach(f => f()); }, 20); }
}
globalThis.WebSocketPair = function () { const a = new Sock(), b = new Sock(); a.peer = b; b.peer = a; return { 0: a, 1: b }; };

export function fakeState() {
  const m = new Map();
  return { storage: { async get(k) { if (Array.isArray(k)) { const r = new Map(); k.forEach(x => m.has(x) && r.set(x, m.get(x))); return r; } return m.get(k); },
      async put(k, v) { if (typeof k === 'object') for (const [a, b] of Object.entries(k)) m.set(a, b); else m.set(k, v); },
      async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }, async setAlarm() {}, async deleteAlarm() {} },
    blockConcurrencyWhile: fn => fn() };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
