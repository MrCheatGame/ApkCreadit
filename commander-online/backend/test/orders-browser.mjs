import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRequire } from 'node:module'; const require = createRequire('/'); const { chromium } = require('playwright');
import { start } from './e2e-server.mjs';
const PORT = 8803, ADM = 'test-admin-key-123456';
const { server, env } = await start(PORT, { ADMIN_KEY: ADM, IAP_ENABLED: '1', IAP_MODE: 'sandbox' });
const HTML = fs.readFileSync(new URL('../../admin/index.html', import.meta.url), 'utf8');
const b = await chromium.launch(); let fails = 0;
const step = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', String(e.stack || e).split('\n').slice(0, 6).join('\n     ')); } };
const errs = [];
const page = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'fa-IR', deviceScaleFactor: 1 }); await c.addInitScript(`window.ONLINE_API_BASE='http://localhost:${PORT}'`); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(String(e))); return p; };
const U = await page(400, 820), AD = await page(1280, 860);
// کاربر

await U.addInitScript(() => { window.CommanderPay = { purchase: async sku => ({ ok: true, sku, purchaseToken: 'TEST-browser-' + sku }), consume: async () => ({ ok: true }), setSkus() {} }; });
await U.goto(`http://localhost:${PORT}/`); await U.click('#mmOnline'); await U.fill('#fDisplay', 'خریدار'); await U.fill('#fUser', 'buyer_1'); await U.fill('#fPass', 'secret12');
await U.waitForSelector('#hDisplay.ok'); await U.waitForSelector('#hUser.ok'); await U.click('#bCreate'); await U.waitForSelector('#coinVal');
let code = '';
await step('کاربر: فروشگاه، سکهٔ جدید، خرید با مایکت، کد سفارش', async () => {
  await U.click('.burger'); await U.click('.drawer [data-to=shop]'); await U.waitForSelector('.pack');
  assert.equal(await U.locator('.pack').count(), 5); assert.ok(await U.locator('.pack .big').first().evaluate(e => getComputedStyle(e).backgroundImage.includes('svg')));
  await U.screenshot({ path: '/home/claude/out/ord-shop.png' });
  await U.click('.pack:nth-child(2) [data-a=buyCoins]'); await U.waitForSelector('.fx, .success, .toast', { timeout: 8000 });
  code = env.DB.raw.prepare('SELECT order_code c FROM iap_orders').get().c; assert.match(code, /^MK-/);
});
await step('کاربر: تراکنش‌ها ← فاکتور مایکت ← جزئیات و کد سفارش', async () => {
  await U.waitForTimeout(1500); await U.goto(`http://localhost:${PORT}/`).catch(() => {});
  await U.waitForSelector('#coinVal').catch(async () => { await U.click('#mmOnline'); await U.waitForSelector('#coinVal'); });
  await U.click('.burger'); await U.click('.drawer [data-to=tx]'); await U.waitForSelector('.tx-inv');
  assert.ok((await U.locator('.tx-inv').first().innerText()).includes(code)); await U.screenshot({ path: '/home/claude/out/ord-tx.png' });
  await U.click('.tx-inv'); await U.waitForSelector('.inv'); const t = await U.locator('.inv').innerText();
  assert.ok(t.includes(code) && t.includes('مایکت') && t.includes('۱٬۳۰۰') || t.includes('1,300') || /۱[,٬]?۳۰۰/.test(t), t);
  await U.screenshot({ path: '/home/claude/out/ord-invoice.png' });
});
await step('ادمین: بخش سفارش‌ها، جستجو با کد، جزئیات و حساب خریدار', async () => {
  await AD.route(`http://localhost:${PORT}/`, r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML }));
  await AD.goto(`http://localhost:${PORT}/`); await AD.fill('#lkey', ADM); await AD.click('#lgo'); await AD.waitForSelector('.stat');
  await AD.click('#side [data-p=orders]'); await AD.waitForSelector('[data-o]'); await AD.fill('#oq', code); await AD.waitForTimeout(700);
  assert.equal(await AD.locator('[data-o]').count(), 1); await AD.screenshot({ path: '/home/claude/out/ord-admin.png' });
  await AD.click('[data-o]'); await AD.waitForSelector('#oAcc'); const t = await AD.locator('#sheet').innerText();
  assert.ok(t.includes(code) && t.includes('buyer_1') && t.includes('TEST-browser')); await AD.screenshot({ path: '/home/claude/out/ord-admin-sheet.png' });
  await AD.fill('#oq', 'zzzz-none').catch(() => {});
});
console.log(errs.length ? 'خطاهای صفحه:\n' + errs.join('\n') : 'بدون خطای صفحه'); await b.close(); server.close(); process.exit(fails || errs.length ? 1 : 0);
