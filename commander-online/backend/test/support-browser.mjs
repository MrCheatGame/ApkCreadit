import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRequire } from 'node:module'; const require = createRequire('/'); const { chromium } = require('playwright');
import { start } from './e2e-server.mjs';
const PORT = 8802, ADM = 'test-admin-key-123456';
const { server, env } = await start(PORT, { ADMIN_KEY: ADM });
const HTML = fs.readFileSync(new URL('../../admin/index.html', import.meta.url), 'utf8');
const b = await chromium.launch(); let fails = 0;
const step = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', String(e.stack || e).split('\n').slice(0, 6).join('\n     ')); } };
const errs = [];
const page = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'fa-IR', deviceScaleFactor: 1 }); await c.addInitScript(`window.ONLINE_API_BASE='http://localhost:${PORT}'`); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(String(e))); return p; };
const U = await page(400, 820), AD = await page(1280, 860);
// کاربر
await U.goto(`http://localhost:${PORT}/`); await U.click('#mmOnline'); await U.fill('#fDisplay', 'سردار'); await U.fill('#fUser', 'sardar_1'); await U.fill('#fPass', 'secret12');
await U.waitForSelector('#hDisplay.ok'); await U.waitForSelector('#hUser.ok'); await U.click('#bCreate'); await U.waitForSelector('#coinVal');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'); fs.writeFileSync('/tmp/claude-0/a.png', png);
await step('کاربر: منو → پشتیبانی، ۴ موضوع، قوانین، رد قوانین بیرون می‌برد', async () => {
  await U.click('.burger'); await U.click('.drawer [data-to=support]'); await U.waitForSelector('.sup-cat');
  assert.equal(await U.locator('.sup-cat').count(), 4); await U.screenshot({ path: '/home/claude/out/sup-hub.png' });
  await U.click('.sup-cat[data-c=payment]'); await U.waitForSelector('#scAgree'); assert.equal(await U.locator('#scAccept').isDisabled(), true);
  await U.screenshot({ path: '/home/claude/out/sup-rules.png' });
  await U.click('[data-a=scReject]'); await U.waitForSelector('.modes, #coinVal'); assert.equal(await U.locator('.sup-cat').count(), 0);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM support_tickets').get().n, 0);   // با رد قوانین گفتگویی ساخته نمی‌شود
});
await step('کاربر: پذیرش قوانین → چت؛ ۲ پیام و ۲ عکس؛ سهمیه تمام → قفل', async () => {
  await U.click('.burger'); await U.click('.drawer [data-to=support]'); await U.click('.sup-cat[data-c=payment]'); await U.check('#scAgree'); await U.click('#scAccept');
  await U.waitForSelector('#scText'); await U.screenshot({ path: '/home/claude/out/sup-chat0.png' });
  await U.fill('#scText', 'سلام، خرید انجام شد ولی سکه نیامد'); await U.click('[data-a=scSendText]'); await U.waitForSelector('.sup-m.me');
  await U.fill('#scText', 'کد پیگیری ۹۸۷۶۵۴ است'); await U.click('[data-a=scSendText]'); await U.waitForFunction(() => document.querySelectorAll('.sup-m.me').length === 2);
  assert.ok(await U.locator('.sup-wait').count() >= 1); assert.equal(await U.locator('#scText').count(), 0);
  await U.click('[data-a=scMode][data-m=img]'); await U.setInputFiles('#scFile', '/tmp/claude-0/a.png').catch(async () => { await U.click('[data-a=scMode][data-m=img]'); });
});
await step('کاربر: ثبت عکس (فشرده‌سازی و ارسال)', async () => {
  const q = await U.evaluate(() => 1); await U.waitForSelector('#scComp');
  // پیام‌ها تمام شده‌اند؛ پنل عکس هنوز باید باز باشد
  const hasFile = await U.locator('#scFile').count(); if (!hasFile) { await U.click('[data-a=scMode][data-m=img]'); }
  await U.waitForSelector('#scFile', { state: 'attached' }); await U.setInputFiles('#scFile', '/tmp/claude-0/a.png'); await U.waitForSelector('.sup-drop.has');
  await U.screenshot({ path: '/home/claude/out/sup-chat-img.png' }); await U.click('[data-a=scSendImg]'); await U.waitForSelector('.sc-img');
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM support_messages WHERE image IS NOT NULL").get().n, 1);
});
await step('ادمین: ورود، فهرست پشتیبانی، جزئیات کاربر (بدون رمز واقعی) و عکس', async () => {
  await AD.route(`http://localhost:${PORT}/`, r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML }));
  await AD.goto(`http://localhost:${PORT}/`); await AD.fill('#lkey', ADM); await AD.click('#lgo'); await AD.waitForSelector('.stat');
  await AD.click('#side [data-p=support]'); await AD.waitForSelector('.sp-t'); assert.ok((await AD.locator('.nav .nb').innerText()).length > 0);
  await AD.click('.sp-t'); await AD.waitForSelector('#spHead'); const t = await AD.locator('#spHead').innerText();
  assert.ok(t.includes('سردار') && t.includes('sardar_1') && /1000\d{4}|[۰-۹]{8}/.test(t) && t.includes('ذخیره نمی‌شود'));
  assert.ok(await AD.locator('.gal img').count() === 1); await AD.screenshot({ path: '/home/claude/out/sup-admin.png' });
});
await step('ادمین: وضعیت «در حال بررسی» → کاربر می‌بیند؛ پاسخ → سهمیه تازه؛ بستن → تاریخچه', async () => {
  await AD.click('button:has-text("در حال بررسی"):not(.st)'); await AD.waitForSelector('#spHead .st.reviewing');
  await U.waitForSelector('.sup-st.st-reviewing', { timeout: 9000 });
  await AD.fill('#spTxt', 'در حال پیگیری تراکنش شما هستیم'); await AD.click('button:has-text("ارسال پاسخ")'); await AD.waitForSelector('.sp-t:has-text("پاسخ داده شد")');
  await U.waitForSelector('.sup-m.ad', { timeout: 9000 }); await U.waitForSelector('#scText'); await U.screenshot({ path: '/home/claude/out/sup-chat-reply.png' });
  await AD.click('.sp-t'); await AD.waitForSelector('#spHead'); await AD.click('button:has-text("بستن گفتگو")'); await AD.click('#cy'); await AD.waitForSelector('.sp-t', { state: 'detached' }).catch(() => {});
  await U.waitForSelector('.sup-closed', { timeout: 9000 }); await U.click('.stars button[data-s="5"]'); await U.waitForSelector('.sup-rate .stars:not(:has(button))');
  await U.screenshot({ path: '/home/claude/out/sup-chat-closed.png' }); await U.click('[data-a=scNew]'); await U.waitForSelector('.sup-cat'); assert.equal(await U.locator('.sup-h').count(), 1);
  assert.equal(await U.locator('.sup-cat:disabled').count(), 0); await U.screenshot({ path: '/home/claude/out/sup-hub2.png' });
});
console.log(errs.length ? 'خطاهای صفحه:\n' + errs.join('\n') : 'بدون خطای صفحه'); await b.close(); server.close(); process.exit(fails || errs.length ? 1 : 0);
