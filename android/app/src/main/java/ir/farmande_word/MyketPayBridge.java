package ir.farmande_word;

import android.app.Activity;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.List;

import ir.myket.billingclient.IabHelper;
import ir.myket.billingclient.util.Purchase;

/**
 * پل بین بازی (HTML داخل WebView) و پرداخت مایکت.
 * در جاوااسکریپت با نام  window.MyketBilling  در دسترس است و فایل بازی آن را خودکار به
 * window.CommanderPay تبدیل می‌کند. هر متد آخرین آرگومانش callbackId است و نتیجه با
 * window.__myketCb(id, jsonString) به صفحه برمی‌گردد.
 */
public class MyketPayBridge {
    private static final String TAG = "MyketPayBridge";

    /** شناسه‌های محصول — دقیقاً همان «شناسه محصول» در پنل مایکت */
    // شناسه‌های اولیه؛ بسته‌های جدیدی که در پنل ادمین ساخته شوند از طریق setSkus() به این فهرست اضافه می‌شوند
    public static final List<String> SKUS = new java.util.concurrent.CopyOnWriteArrayList<>(Arrays.asList(
            "500COIN", "1200COIN", "3000COIN", "7000COIN", "16000COIN"));

    /** بازی فهرست شناسه‌های فعال فروشگاه را (جدا شده با کاما) اعلام می‌کند */
    @JavascriptInterface
    public void setSkus(String csv) {
        if (csv == null) return;
        for (String k : csv.split(",")) {
            k = k.trim();
            if (k.matches("[A-Za-z0-9_.\\-]{2,64}") && !SKUS.contains(k)) SKUS.add(k);
        }
    }

    private final Activity activity;
    private final WebView web;
    private IabHelper helper;
    private boolean ready = false;

    public MyketPayBridge(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        helper = new IabHelper(activity, BuildConfig.IAB_PUBLIC_KEY);
        helper.enableDebugLogging(BuildConfig.DEBUG, TAG);
        helper.startSetup(result -> {
            ready = result.isSuccess();
            if (!ready) Log.e(TAG, "Setup error: " + result.getMessage());
        });
    }

    /** خرید یک بستهٔ سکه. نتیجه: {ok, sku, purchaseToken} یا {ok:false, cancelled} یا {ok:false, message} */
    @JavascriptInterface
    public void purchase(final String sku, final String cb) {
        activity.runOnUiThread(() -> {
            if (!ready || helper == null) { reply(cb, fail("پرداخت مایکت آماده نیست؛ مطمئن شوید مایکت نصب و به‌روز است")); return; }
            if (sku == null || !sku.matches("[A-Za-z0-9_.\\-]{2,64}")) { reply(cb, fail("محصول نامعتبر است")); return; }
            if (!SKUS.contains(sku)) SKUS.add(sku);   // اعتبار شناسه را مایکت و سرور بررسی می‌کنند
            try {
                helper.launchPurchaseFlow(activity, sku, (result, purchase) -> {
                    if (result.isFailure() || purchase == null) {
                        // لغو توسط کاربر یا خطا
                        JSONObject o = new JSONObject();
                        put(o, "ok", false);
                        put(o, "cancelled", result.getResponse() == 1 /* BILLING_RESPONSE_RESULT_USER_CANCELED */);
                        put(o, "message", result.getMessage());
                        reply(cb, o.toString());
                        return;
                    }
                    reply(cb, ok(purchase));
                }, "");
            } catch (Exception e) {
                reply(cb, fail("خطا در شروع پرداخت: " + e.getMessage()));
            }
        });
    }

    /** مصرف‌کردن خرید (بعد از واریز سکه توسط سرور) تا همان بسته دوباره قابل خرید باشد */
    @JavascriptInterface
    public void consume(final String token, final String cb) {
        activity.runOnUiThread(() -> {
            if (!ready || helper == null) { reply(cb, fail("not_ready")); return; }
            try {
                helper.queryInventoryAsync(true, SKUS, (invResult, inv) -> {
                    if (invResult.isFailure() || inv == null) { reply(cb, fail("inventory")); return; }
                    for (String sku : SKUS) {
                        Purchase p = inv.getPurchase(sku);
                        if (p != null && token.equals(p.getToken())) {
                            try {
                                helper.consumeAsync(p, (purchase, res) -> reply(cb, res.isSuccess() ? "{\"ok\":true}" : fail("consume")));
                            } catch (Exception e) { reply(cb, fail("consume")); }
                            return;
                        }
                    }
                    reply(cb, "{\"ok\":true,\"already\":true}");   // قبلاً مصرف شده
                });
            } catch (Exception e) { reply(cb, fail("inventory")); }
        });
    }

    /** خریدهای پرداخت‌شده‌ای که هنوز مصرف نشده‌اند (برای واریز دوبارهٔ سکه بعد از قطع اینترنت/بستن برنامه) */
    @JavascriptInterface
    public void pending(final String cb) {
        activity.runOnUiThread(() -> {
            if (!ready || helper == null) { reply(cb, "{\"ok\":true,\"items\":[]}"); return; }
            try {
                helper.queryInventoryAsync(true, SKUS, (invResult, inv) -> {
                    JSONArray arr = new JSONArray();
                    if (invResult.isSuccess() && inv != null) {
                        for (String sku : SKUS) {
                            Purchase p = inv.getPurchase(sku);
                            if (p == null) continue;
                            JSONObject o = new JSONObject();
                            put(o, "sku", p.getSku());
                            put(o, "purchaseToken", p.getToken());
                            arr.put(o);
                        }
                    }
                    JSONObject out = new JSONObject();
                    put(out, "ok", true); put(out, "items", arr);
                    reply(cb, out.toString());
                });
            } catch (Exception e) { reply(cb, "{\"ok\":true,\"items\":[]}"); }
        });
    }

    /** از onActivityResult صدا زده شود. true یعنی نتیجه مال پرداخت بوده */
    public boolean handleActivityResult(int requestCode, int resultCode, android.content.Intent data) {
        return false;   // کتابخانهٔ مایکت ۱.۶ نتیجه را خودش مدیریت می‌کند
    }

    public void dispose() {
        if (helper != null) { helper.dispose(); helper = null; }
    }

    // ---------- کمکی‌ها ----------
    private static String ok(Purchase p) {
        JSONObject o = new JSONObject();
        put(o, "ok", true); put(o, "sku", p.getSku()); put(o, "purchaseToken", p.getToken());
        return o.toString();
    }
    private static String fail(String msg) {
        JSONObject o = new JSONObject(); put(o, "ok", false); put(o, "message", msg); return o.toString();
    }
    private static void put(JSONObject o, String k, Object v) { try { o.put(k, v); } catch (Exception ignored) {} }

    private void reply(String cb, String json) {
        // JSON را به‌صورت رشتهٔ امن جاوااسکریپت می‌فرستیم
        final String js = "window.__myketCb&&window.__myketCb(" + JSONObject.quote(cb) + "," + JSONObject.quote(json) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }
}
