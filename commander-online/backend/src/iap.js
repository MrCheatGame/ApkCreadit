// اتصال به مایکت. تا زمانی که IAP_ENABLED=1 نباشد هیچ سکه‌ای از این مسیر واریز نمی‌شود.
// ⚠️ آدرس و هدر زیر را با مستندات رسمی مایکت (بخش «بررسی اعتبار خرید» / Developer API) تطبیق دهید؛
//    در این پروژه با سرور واقعی مایکت آزمایش نشده است.
export async function verifyMyket(env, sku, purchaseToken) {
  if (env.IAP_MODE === 'sandbox') return { valid: purchaseToken.startsWith('TEST-'), raw: { sandbox: true } };
  if (!env.MYKET_PACKAGE || !env.MYKET_ACCESS_TOKEN) throw new Error('MYKET credentials missing');
  const url = `https://developer.myket.ir/api/applications/${encodeURIComponent(env.MYKET_PACKAGE)}/purchases/products/${encodeURIComponent(sku)}/tokens/${encodeURIComponent(purchaseToken)}`;
  const r = await fetch(url, { headers: { 'X-Access-Token': env.MYKET_ACCESS_TOKEN } });
  if (!r.ok) return { valid: false, raw: { status: r.status } };
  const j = await r.json().catch(() => ({}));
  // purchaseState: 0 = خرید موفق
  return { valid: j.purchaseState === 0, raw: j };
}
