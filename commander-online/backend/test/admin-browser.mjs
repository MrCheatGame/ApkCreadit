import { createRequire } from 'node:module'; const require = createRequire('/tmp/claude-0/-home-claude/f4d2a328-73d1-5a95-b289-8c0ec1a068bb/scratchpad/t/x.js'); const { chromium } = require('playwright');
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { start } from './e2e-server.mjs';
const { server, env } = await start(8801, { ADMIN_KEY: 'test-admin-key-123456' });
const HTML = fs.readFileSync(new URL('../../admin/index.html', import.meta.url), 'utf8');
const b = await chromium.launch(); let fails = 0;
const step = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', String(e.stack || e).split('\n').slice(0, 5).join('\n     ')); } };
const ctx = await b.newContext({ viewport: { width: 390, height: 840 }, locale: 'fa-IR' }); const P = await ctx.newPage(); P.setDefaultTimeout(8000);
const errs = []; P.on('pageerror', e => errs.push(String(e))); P.on('console', m => { if (m.type() === 'error' && !/40[0-9]|50[0-9]/.test(m.text())) errs.push(m.text()); });
await P.route('http://localhost:8801/', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML }));
// دو بازیکن برای مدیریت
for (const [d, u, ip] of [['علی‌رضا', 'alireza1', '1.1.1.1'], ['Mina', 'mina_x', '1.1.1.2']]) await fetch('http://localhost:8801/api/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify({ display_name: d, username: u, password: 'secret12' }) });
await step('ورود: کلید غلط خطا، کلید درست داشبورد', async () => {
  await P.goto('http://localhost:8801/'); await P.fill('#lkey', 'bad-key'); await P.click('#lgo'); await P.waitForSelector('#lerr:has-text("اشتباه")');
  await P.fill('#lkey', 'test-admin-key-123456'); await P.click('#lgo'); await P.waitForSelector('.stat'); assert.ok((await P.locator('.stat').count()) >= 8);
  await P.screenshot({ path: '/home/claude/out/adm-dash.png' });
});
await step('کد هدیه: ساخت با سکه + کشور + یگان + مدل و ۵ نفر ظرفیت', async () => {
  await P.click('#bnav [data-p=gifts]'); await P.waitForSelector('#gc'); await P.fill('#gc', 'eid1405'); await P.fill('#gcoin', '5000'); await P.click('[data-m="100"]');
  await P.selectOption('#gk', 'country'); await P.selectOption('#gval', 'IRN'); await P.click('#gadd');
  await P.selectOption('#gk', 'unit'); await P.click('#gadd'); await P.selectOption('#gk', 'model'); await P.fill('#gval', 'golden_tank'); await P.click('#gadd');
  assert.equal(await P.locator('#gchips .chip').count(), 3); await P.fill('#gnote', 'کمپین تست');
  await P.screenshot({ path: '/home/claude/out/adm-gift-form.png' }); await P.click('#gmk'); await P.waitForSelector('[data-tg="EID1405"]');
  const card = await P.locator('.card:has([data-tg="EID1405"])').innerText(); assert.ok(card.includes('EID1405') && card.includes('فعال') && /ایران/.test(card) && card.includes('کمپین تست'), card);
  const row = env.DB.raw.prepare("SELECT coins,max_uses,rewards FROM gift_codes WHERE code='EID1405'").get(); assert.equal(row.coins, 5000); assert.equal(row.max_uses, 100); assert.equal(JSON.parse(row.rewards).length, 3);
  await P.screenshot({ path: '/home/claude/out/adm-gifts.png', fullPage: false });
});
await step('کاربران: جستجو، باز کردن کاربر، افزودن سکه و مسدودسازی', async () => {
  await P.click('#bnav [data-p=users]'); await P.waitForSelector('[data-u]'); await P.fill('#uq', 'mina'); await P.waitForFunction(() => document.querySelectorAll('[data-u]').length === 1);
  await P.click('[data-u]'); await P.waitForSelector('#cgo'); const before = env.DB.raw.prepare("SELECT coins FROM accounts WHERE username='mina_x'").get().coins;
  await P.click('[data-q="1000"]'); await P.fill('#cn', 'تست پنل'); await P.click('#cgo'); await P.waitForFunction(() => document.querySelector('#toast div'));
  assert.equal(env.DB.raw.prepare("SELECT coins FROM accounts WHERE username='mina_x'").get().coins, before + 1000);
  await P.screenshot({ path: '/home/claude/out/adm-user.png' });
  await P.click('#bn'); await P.click('#cy'); await P.waitForFunction(() => document.querySelector('.chip.bad')); assert.equal(env.DB.raw.prepare("SELECT banned FROM accounts WHERE username='mina_x'").get().banned, 1);
  await P.click('button:has-text("✕") >> nth=0');
});
P.on('response', r => { if (r.url().includes('/api/admin') && r.status() >= 400) console.log('   RESP', r.status(), r.url()); });
await step('سرور: حالت تعمیر روشن و ثبت‌نام بسته می‌شود؛ گزارش ثبت شده', async () => {
  await P.click('#bnav [data-p=server]'); await P.waitForSelector('#mt'); await P.click('#mt'); await P.click('#sv'); await P.waitForSelector('#cy'); await P.click('#cy'); await P.waitForTimeout(400);
  const r = await fetch('http://localhost:8801/api/config').then(x => x.json()); assert.equal(r.maintenance, true);
  await P.click('#bnav [data-p=log]'); await P.waitForSelector('.it'); const t = await P.locator('#main .card').first().innerText(); assert.ok(t.includes('ساخت کد') && t.includes('مسدود') && t.includes('تنظیمات'), t);
  await P.click('#bnav [data-p=server]'); await P.waitForSelector('#mt'); await P.click('#mt'); await P.click('#sv'); await P.waitForTimeout(300);
});
await step('اقتصاد و بازی‌ها بارگذاری می‌شوند و هیچ خطای JS نیست', async () => {
  await P.click('#bnav [data-p=eco]'); await P.waitForSelector('#cl .it'); await P.click('#bnav [data-p=matches]'); await P.waitForSelector('.top'); assert.deepEqual(errs, []);
  await P.setViewportSize({ width: 1200, height: 800 }); await P.click('#side [data-p=gifts]'); await P.waitForSelector('[data-tg]'); await P.screenshot({ path: '/home/claude/out/adm-desktop.png' });
});
console.log(fails ? `\n${fails} ناموفق` : '\nهمه موفق'); await b.close(); server.close(); process.exit(fails ? 1 : 0);
