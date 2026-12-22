// ظاهر اسم (رنگ/افکت/تیک/لقب/نشان)، سکوت چت، پیام خصوصی و یادداشت ادمین
import { ApiError, now, uidOf } from './util.js';

export const STYLE_SCHEMA = `CREATE TABLE IF NOT EXISTS user_flags (
  account_id INTEGER PRIMARY KEY, color TEXT NOT NULL DEFAULT '', effect TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '', badge TEXT NOT NULL DEFAULT '', muted_until INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '', message_id INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '')`;
export const EFFECTS = ['', 'glow', 'rainbow', 'gold', 'fire'];
const ready = new WeakSet();
export async function ensureStyle(db) { if (ready.has(db)) return; await db.prepare(STYLE_SCHEMA).run(); ready.add(db); }

export const publicStyle = r => r && (r.color || r.effect || r.verified || r.title || r.badge) ? { c: r.color, e: r.effect, v: r.verified ? 1 : 0, t: r.title, b: r.badge } : null;
export async function getFlags(db, id) { await ensureStyle(db); return db.prepare('SELECT * FROM user_flags WHERE account_id=?').bind(id).first(); }
export async function allStyles(db) {
  await ensureStyle(db);
  const rows = (await db.prepare("SELECT account_id,color,effect,verified,title,badge FROM user_flags WHERE color<>'' OR effect<>'' OR verified=1 OR title<>'' OR badge<>'' LIMIT 5000").all()).results;
  return Object.fromEntries(rows.map(r => [uidOf(r.account_id), publicStyle(r)]));
}
// فقط ستون‌های داده‌شده تغییر می‌کنند (نام ستون‌ها از کد می‌آید، نه از ورودی کاربر)
export async function setFlags(db, id, fields) {
  await ensureStyle(db);
  const keys = Object.keys(fields);
  await db.prepare(`INSERT INTO user_flags(account_id,${keys.join(',')}) VALUES(?,${keys.map(() => '?').join(',')}) ON CONFLICT(account_id) DO UPDATE SET ${keys.map(k => `${k}=excluded.${k}`).join(',')}`).bind(id, ...keys.map(k => fields[k])).run();
}
export function cleanStyle(b) {
  const color = String(b.color || '').toLowerCase(), effect = String(b.effect || '');
  if (color && !/^#[0-9a-f]{6}$/.test(color)) throw new ApiError(400, 'bad_color', 'رنگ نامعتبر است');
  if (!EFFECTS.includes(effect)) throw new ApiError(400, 'bad_effect', 'افکت نامعتبر است');
  const cut = (v, n) => [...String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, n).join('');
  return { color, effect, verified: b.verified ? 1 : 0, title: cut(b.title, 18), badge: cut(b.badge, 4) };
}
export async function mutedUntil(db, id) { const r = await getFlags(db, id); return r && r.muted_until > now() ? r.muted_until : 0; }
