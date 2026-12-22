export const J = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
export class ApiError extends Error { constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; } }
export const now = () => Date.now();
const enc = new TextEncoder();
export const b64 = u8 => btoa(String.fromCharCode(...u8));
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const rand = n => crypto.getRandomValues(new Uint8Array(n));
export async function sha256hex(s) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))); return [...h].map(x => x.toString(16).padStart(2, '0')).join(''); }
// Workers: حداکثر ۱۰۰٬۰۰۰ دور PBKDF2
export async function hashPassword(pw, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256)));
}
export function safeEq(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
// کلید یکتایی نام‌ها: حروف کوچک + یکسان‌سازی ی/ک عربی-فارسی + حذف فاصله‌های اضافه
export const nameKey = s => String(s).normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌‏‎]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
export const UID_BASE = 10_000_000;
export const uidOf = id => id + UID_BASE;
export const idOfUid = uid => Number(uid) - UID_BASE;
export async function body(req, max = 200_000) { try { const t = await req.text(); if (t.length > max) throw 0; return t ? JSON.parse(t) : {}; } catch { throw new ApiError(400, 'bad_json'); } }
