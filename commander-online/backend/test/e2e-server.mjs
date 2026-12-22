// سرور محلی برای تست مرورگر: Worker واقعی (route + DOها) روی SQLite، با WebSocket دست‌نویس
import http from 'node:http'; import crypto from 'node:crypto'; import fs from 'node:fs';
import { makeD1, fakeState } from './shim.mjs';
import { route } from '../src/api.js'; import { ApiError, J } from '../src/util.js';
import { MatchRoom } from '../src/matchroom.js'; import { Matchmaker, Lobby } from '../src/matchmaker.js'; import { CFG } from '../src/catalog.js';
export function start(port, extraEnv = {}) {
  const env = { DB: makeD1(new URL('../schema.sql', import.meta.url).pathname), IAP_ENABLED: '0', DEV_GRANTS: '1', TEAM_SIZE: '2', ...extraEnv };
  const mk = (cls, store) => ({ idFromName: n => n, get: n => ({ fetch: (u, i) => { if (!store.has(n)) store.set(n, new cls(fakeState(), env)); return store.get(n).fetch(u instanceof Request ? u : new Request(u, i)); } }) });
  const rooms = new Map(), lobbies = new Map(), mm = new Matchmaker(fakeState(), env);
  env.MATCHROOM = mk(MatchRoom, rooms); env.LOBBY = mk(Lobby, lobbies); env.MATCHMAKER = { idFromName: () => 'g', get: () => ({ fetch: (u, i) => mm.fetch(u instanceof Request ? u : new Request(u, i)) }) };
  const handle = async (method, url, headers, bodyBuf) => {
    const u = new URL(url, 'http://x');
    try { const req = new Request(u, { method, headers, body: ['GET', 'HEAD'].includes(method) ? undefined : bodyBuf }); return await route(req, env, u, {}); }
    catch (e) { if (e instanceof ApiError) return J({ error: e.code, message: e.message }, e.status); console.error(e); return J({ error: 'server_error' }, 500); }
  };
  const server = http.createServer(async (rq, rs) => {
    const u = new URL(rq.url, 'http://x');
    if (!u.pathname.startsWith('/api/')) { const f = u.pathname === '/' ? 'harness.html' : u.pathname.slice(1); try { const p = f.startsWith('client/') ? new URL('../../' + f, import.meta.url) : new URL('./' + f, import.meta.url); rs.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' }); return rs.end(fs.readFileSync(p)); } catch { rs.writeHead(404); return rs.end(); } }
    const chunks = []; for await (const c of rq) chunks.push(c);
    const r = await handle(rq.method, rq.url, { ...rq.headers, 'cf-connecting-ip': rq.socket.remoteAddress }, Buffer.concat(chunks));
    rs.writeHead(r.status, { 'content-type': 'application/json' }); rs.end(Buffer.from(await r.arrayBuffer()));
  });
  server.on('upgrade', async (rq, sock) => {
    const r = await handle('GET', rq.url, { ...rq.headers, upgrade: 'websocket' }, null);
    if (r.status !== 101) { sock.write(`HTTP/1.1 ${r.status} X\r\nConnection: close\r\n\r\n`); return sock.destroy(); }
    const key = crypto.createHash('sha1').update(rq.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
    const ws = r.webSocket; const frame = (op, buf) => { const n = buf.length; const h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); return Buffer.concat([h, buf]); };
    ws.addEventListener('message', ev => !sock.destroyed && sock.write(frame(1, Buffer.from(ev.data))));
    ws.l.close.push(() => { if (!sock.destroyed) { sock.write(frame(8, Buffer.alloc(0))); sock.end(); } });
    let buf = Buffer.alloc(0);
    sock.on('data', d => { buf = Buffer.concat([buf, d]);
      for (;;) { if (buf.length < 2) return; const op = buf[0] & 15; let len = buf[1] & 127, off = 2; if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + 4 + len) return; const mask = buf.subarray(off, off + 4), p = Buffer.from(buf.subarray(off + 4, off + 4 + len)); for (let i = 0; i < len; i++) p[i] ^= mask[i & 3]; buf = buf.subarray(off + 4 + len);
        if (op === 1) ws.send(p.toString()); else if (op === 8) { ws.close(); return; } else if (op === 9) sock.write(frame(10, p)); } });
    sock.on('close', () => ws.close()); sock.on('error', () => ws.close());
  });
  return new Promise(res => server.listen(port, () => res({ server, env, rooms, lobbies, mm, CFG })));
}
