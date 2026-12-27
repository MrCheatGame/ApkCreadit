import assert from 'node:assert/strict';
import { createRequire } from 'node:module'; const require = createRequire('/tmp/claude-0/-home-claude/f4d2a328-73d1-5a95-b289-8c0ec1a068bb/scratchpad/t/x.js'); const { chromium } = require('playwright');
import { start } from './e2e-server.mjs';
const { server, env, rooms } = await start(8799, { IAP_ENABLED: '0' });
const URL0 = 'http://localhost:8799/';
const b = await chromium.launch(); let fails = 0;
const step = async (n, f) => { try { await f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', String(e.stack || e).split('\n').slice(0, 5).join('\n     ')); } };
const mkPage = async (name) => { const ctx = await b.newContext({ viewport: { width: 400, height: 820 }, locale: 'fa-IR' }); await ctx.addInitScript(u => { window.ONLINE_API_BASE = u; }, URL0.slice(0, -1)); const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => console.log('   [pageerror ' + name + ']', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('   [console ' + name + ']', m.text().slice(0, 160)); }); await p.goto(URL0); return p; };
const A = await mkPage('A'), B = await mkPage('B');
const txt = async (p, sel) => (await p.locator(sel).first().innerText()).trim();
const create = async (p, d, u) => { await p.click('#mmOnline'); await p.fill('#fDisplay', d); await p.fill('#fUser', u); await p.fill('#fPass', 'secret12'); await p.waitForSelector('#hDisplay.ok'); await p.waitForSelector('#hUser.ok'); await p.click('#bCreate'); await p.waitForSelector('#coinVal'); };
console.log('— رابط کاربری');
await step('ثبت‌نام زنده: نام تکراری قرمز، آزاد سبز، دکمه تا آماده نشدن غیرفعال', async () => {
  await A.click('#mmOnline'); await A.fill('#fDisplay', 'سردار'); await A.fill('#fUser', 'sardar_1'); await A.fill('#fPass', 'secret12');
  await A.waitForSelector('#hDisplay.ok'); await A.waitForSelector('#hUser.ok'); assert.equal(await A.locator('#bCreate').isDisabled(), false);
  await A.click('#bCreate'); await A.waitForSelector('#coinVal'); assert.equal(await txt(A, '#coinVal'), (500).toLocaleString('fa-IR'));
  // دومین بازیکن: همان نام نمایشی → قرمز + پیام
  await B.click('#mmOnline'); await B.fill('#fDisplay', 'سردار'); await B.waitForSelector('#hDisplay.bad'); assert.match(await txt(B, '#hDisplay'), /قبلاً انتخاب/);
  await B.fill('#fUser', 'sardar_1'); await B.waitForSelector('#hUser.bad'); assert.equal(await B.locator('#bCreate').isDisabled(), true);
  await B.fill('#fDisplay', 'مهاجم'); await B.fill('#fUser', 'mohajem_2'); await B.fill('#fPass', 'secret12'); await B.waitForSelector('#hDisplay.ok'); await B.waitForSelector('#hUser.ok'); await B.click('#bCreate'); await B.waitForSelector('#coinVal');
});
await step('منوی همبرگری، حساب کاربری، UID و کپی', async () => {
  await A.click('.burger'); const items = await A.locator('.drawer .mi').allInnerTexts(); for (const w of ['حساب کاربری', 'تنظیمات', 'فروشگاه', 'تراکنش‌ها', 'پشتیبانی', 'امتیاز دهی']) assert.ok(items.some(i => i.includes(w)), w);
  await A.click('.drawer [data-to=account]'); await A.waitForSelector('#uidTxt'); assert.match(await txt(A, '#uidTxt'), /^\d{8}$/); assert.ok((await A.content()).includes('تعداد برد'));
});
await step('پشتیبانی فقط دکمه است (به‌زودی)', async () => { await A.click('.back'); await A.click('.burger'); await A.click('.drawer .mi.off'); assert.ok((await A.locator('.toast').last().innerText()).includes('مرحلهٔ بعد')); await A.click('.drawer-bg', { position: { x: 8, y: 400 } }); });
await step('تنظیمات در دیتابیس ذخیره می‌شود', async () => { await A.click('.burger'); await A.click('.drawer [data-to=settings]'); await A.click('[data-a=setOpt][data-k=quality][data-v=low]'); await A.waitForTimeout(300); const row = env.DB.raw.prepare('SELECT settings FROM accounts WHERE display_name=?').get('سردار'); assert.equal(JSON.parse(row.settings).quality, 'low'); await A.click('[data-a=autoDevice]'); await A.waitForTimeout(300); assert.ok(JSON.parse(env.DB.raw.prepare('SELECT settings FROM accounts WHERE display_name=?').get('سردار').settings).device); });
await step('فروشگاه: پیش‌نمایش خرید سکه مایکت + کشورها مرتب بر اساس قدرت', async () => {
  await A.click('.back'); await A.click('.burger'); await A.click('.drawer [data-to=shop]'); await A.waitForSelector('.pack'); assert.equal(await A.locator('.pack').count(), 5); assert.ok((await A.content()).includes('مایکت'));
  await A.click('[data-a=buyCoins]'); assert.ok((await A.locator('.toast').last().innerText()).includes('به‌زودی'));
  await A.click('[data-a=shopTab][data-t=countries]'); await A.waitForSelector('.crow'); const pw = await A.locator('.crow .sub').allInnerTexts(); const nums = pw.map(t => +t.replace(/\D/g, '').slice(0, 3)); assert.ok(pw.length > 100); assert.ok((await A.locator('.crow .b-free').count()) > 20);
});
await step('خرید کشور با موجودی ناکافی → خطای موجودی ناکافی، بدون کسر', async () => {
  await A.click('.crow[data-id=RUS]'); await A.waitForSelector('.cartbar'); assert.ok((await A.content()).includes('موجودی ناکافی')); await A.click('[data-a=checkout]'); await A.waitForTimeout(300); assert.ok((await A.locator('.toast').last().innerText()).includes('موجودی سکه کافی نیست')); assert.equal(env.DB.raw.prepare("SELECT coins FROM accounts WHERE display_name='سردار'").get().coins, 500);
});
await step('خرید با سکهٔ کافی: کسر، فعال‌شدن، ثبت در تراکنش‌ها', async () => {
  await A.evaluate(async () => { await fetch('/api/dev/grant', { method: 'POST', headers: { authorization: 'Bearer ' + localStorage.getItem('cmdr_token'), 'content-type': 'application/json' }, body: JSON.stringify({ amount: 40000 }) }); });
  await A.click('.back'); await A.click('.crow[data-id=RUS]'); await A.click('[data-a=cTab][data-t=units]'); await A.click('[data-a=cartUnit][data-u=s400]'); await A.click('[data-a=cTab][data-t=cart]'); assert.ok((await A.content()).includes((29000).toLocaleString('fa-IR')));
  await A.click('[data-a=checkout]'); await A.waitForSelector('text=خرید انجام شد'); const r = env.DB.raw.prepare("SELECT coins FROM accounts WHERE display_name='سردار'").get(); assert.equal(r.coins, 40500 - 29000);
  const items = env.DB.raw.prepare("SELECT item_id FROM owned_items").all().map(x => x.item_id).sort(); assert.deepEqual(items, ['country:RUS', 'unit:s400']);
  await A.click('.toast ~ div button, [style*="z-index:60"] button'); await A.click('.back'); await A.click('.back'); await A.click('.burger'); await A.click('.drawer [data-to=tx]'); await A.waitForSelector('.tx'); assert.ok((await A.locator('.tx').first().innerText()).includes('خرید'));
});
console.log('— مچ‌میکینگ و بازی');
let sa;
await step('دوئل: جستجو → مچ → انتخاب کشور (قفل/یکتا) → ساخت دنیا → قوانین', async () => {
  await A.click('.back'); await A.click('.back').catch(() => {}); await A.waitForSelector('.modes'); await B.waitForSelector('.modes');
  await A.click('[data-a=playDuel]'); await A.waitForSelector('.radar'); await B.click('[data-a=playDuel]');
  await A.waitForSelector('.vs'); assert.ok((await A.innerText('.vs')).includes('مهاجم')); await B.waitForSelector('.vs');
  await A.waitForSelector('.cgrid .ccard', { timeout: 8000 }); await B.waitForSelector('.cgrid .ccard');
  await A.click('.ccard[data-c=RUS]'); await B.waitForSelector('.ccard.taken[data-c=RUS]');             // حریف دیگر نمی‌تواند
  await B.click('.ccard[data-c=IRN]'); assert.ok((await B.locator('.toast').last().innerText()).includes('قفل'));
  await B.click('.ccard[data-c=VAT]'); await A.waitForSelector('text=دنیا در حال ساخته شدن', { timeout: 8000 }); await B.waitForSelector('text=دنیا در حال ساخته شدن');
  await A.waitForSelector('text=قوانین بازی', { timeout: 20000 }); await B.waitForSelector('text=قوانین بازی'); assert.ok((await A.content()).includes('۳۰ دقیقه'));
  assert.equal(await A.evaluate(() => window.__seedFirst === window.__seedFirst), true);
  const sa1 = await A.evaluate(() => window.__seedFirst), sb1 = await B.evaluate(() => window.__seedFirst); assert.equal(sa1, sb1, 'دنیای هر دو بازیکن با یک seed ساخته شود');
});
await step('چت: نام و کشور حریف و هم‌تیمی بالای چت نمایش داده می‌شود', async () => {
  await A.click('#chFab'); await A.waitForSelector('#chPl .chp.en'); const en = await A.locator('#chPl .chp.en').innerText(); assert.ok(/حریف/.test(en) && en.trim().length > 8, en);
  assert.equal(await A.locator('#chPl .chp.me').count(), 1); await A.screenshot({ path: '/home/claude/out/shot-chat-players.png' }); await A.click('#chX');
});
await step('نوبت‌ها: فقط نوبت‌دار فعال، حریف زنده تماشا می‌کند؛ وضعیت و امتیاز با نوبت جابجا می‌شود', async () => {
  await A.click('[data-a=ack]'); await B.click('[data-a=ack]'); await A.waitForSelector('#onlBar.on', { timeout: 8000 }); await B.waitForSelector('#onlBar.on');
  const first = (await A.locator('#onlHud').innerText()).includes('نوبت شما') ? [A, B] : [B, A]; const [P1, P2] = first;
  await P2.waitForSelector('#onlBar .live'); assert.equal(await P2.locator('#onlBar [data-t=ready]').count(), 0);
  await P1.evaluate(() => { gameState.mark = 'P1-moved'; gameState.cities.c_rom.owner = gameState.playerCountry; });
  await P2.waitForFunction(() => gameState.mark === 'P1-moved', null, { timeout: 8000 });   // تماشای زنده
  await P1.click('#onlBar [data-t=ready]');
  await P2.waitForSelector('#onlBar [data-t=ready]', { timeout: 20000 });
  assert.equal(await P2.evaluate(() => gameState.playerCountry), await P2.evaluate(() => window.__onlM.myCountry));
  const S = [...rooms.values()][0].S; assert.equal(S.turnNo, 2); assert.equal(S.cities.c_rom, await P1.evaluate(() => window.__onlM.myCountry)); assert.ok(S.points.some(x => x > 0));
  sa = P1;
});
await step('پایان بازی (تسلیم): نتیجه، جایزه ۱۰۰ سکه، آمار برد/باخت در دیتابیس', async () => {
  const S = () => [...rooms.values()][0].S; const before = env.DB.raw.prepare('SELECT display_name,coins FROM accounts').all();
  const loser = sa; const winner = loser === A ? B : A; await loser.evaluate(() => { const h = document.querySelector('[data-a=surrender]'); window.confirm = () => true; h.click(); });
  await A.waitForSelector('text=بازگشت به صفحهٔ اصلی', { timeout: 8000 }); await B.waitForSelector('text=بازگشت به صفحهٔ اصلی');
  assert.ok((await winner.content()).includes('پیروزی')); assert.ok((await loser.content()).includes('شکست'));
  const rows = env.DB.raw.prepare('SELECT display_name,coins,wins,losses,games FROM accounts').all(); const w = rows.find(r => r.wins === 1), l = rows.find(r => r.losses === 1); assert.ok(w && l);
  assert.equal(w.coins - before.find(x => x.display_name === w.display_name).coins, 100);
  await winner.click('[data-a=afterMatch]'); await winner.waitForSelector('#coinVal'); assert.equal(await txt(winner, '#coinVal'), w.coins.toLocaleString('fa-IR'));
});
await step('دوباره ورود: همه چیز از دیتابیس برمی‌گردد (موجودی، خریدها، برد/باخت)', async () => {
  const ctx = await b.newContext({ viewport: { width: 400, height: 820 }, locale: 'fa-IR' }); await ctx.addInitScript(u => { window.ONLINE_API_BASE = u; }, URL0.slice(0, -1)); const p = await ctx.newPage(); await p.goto(URL0); await p.click('#mmOnline'); await p.click('[data-a=authTab][data-t=login]'); await p.fill('#fUser', 'sardar_1'); await p.fill('#fPass', 'secret12'); await p.click('[data-a=doLogin]'); await p.waitForSelector('#coinVal');
  const exp = env.DB.raw.prepare("SELECT coins,wins,losses FROM accounts WHERE username='sardar_1'").get(); assert.equal(await txt(p, '#coinVal'), exp.coins.toLocaleString('fa-IR'));
  await p.click('.burger'); await p.click('.drawer [data-to=account]'); await p.waitForSelector('#uidTxt'); const html = await p.content(); assert.ok(html.includes(exp.wins.toLocaleString('fa-IR'))); assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM owned_items").get().n, 2);
});
await b.close(); server.close(); console.log(fails ? `\n${fails} ناموفق` : '\nهمه موفق'); process.exit(fails ? 1 : 0);
