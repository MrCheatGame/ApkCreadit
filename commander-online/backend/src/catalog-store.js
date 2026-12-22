import { COUNTRY_LIST, UNITS, COIN_PACKS, CFG } from './catalog.js';
import { ApiError } from './util.js';

const defaults = () => ({
  countries: COUNTRY_LIST.map(c => ({ id:c.id,name:c.name,flag:c.flag,power:c.power,cities:c.cities,price:c.price,free:c.free,alliance:c.alliance||'NONE' })),
  units: Object.values(UNITS).map(u => ({...u, active:true})),
  packs: COIN_PACKS.map(p => ({...p, active:true})),
  cfg: { start_coins:CFG.START_COINS, alliance_cost:CFG.ALLIANCE_COST, reward:{...CFG.REWARD} }
});
let schemaReady = false, seeded = false, packsMigrated = false, unitsSynced = false;
async function ensure(db) {
  if (!schemaReady) {
    await db.prepare(`CREATE TABLE IF NOT EXISTS game_catalog (kind TEXT NOT NULL, item_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(kind,item_id))`).run();
    schemaReady = true;
  }
  if (!packsMigrated) {   // یک‌بار: بسته‌های مایکت (500COIN …) به دیتابیس‌های قدیمی اضافه و بسته‌های قبلی coins_* غیرفعال می‌شوند
    packsMigrated = true;
    const has = await db.prepare('SELECT COUNT(*) n FROM game_catalog').first();
    if (has?.n) {
      const t = Date.now(), stm = COIN_PACKS.map(p => db.prepare("INSERT OR IGNORE INTO game_catalog(kind,item_id,data,updated_at) VALUES('pack',?,?,?)").bind(p.sku, JSON.stringify({ ...p, name: 'خرید سکه', active: true }), t));
      await db.batch(stm);
      const mark = await db.prepare("INSERT OR IGNORE INTO game_catalog(kind,item_id,data,updated_at) VALUES('meta','myket_sku_migration','{}',?)").bind(t).run();
      if (mark.meta?.changes) {
        const old = (await db.prepare("SELECT item_id,data FROM game_catalog WHERE kind='pack' AND item_id LIKE 'coins\\_%' ESCAPE '\\'").all()).results;
        for (const r of old) { let v; try { v = JSON.parse(r.data); } catch { continue; } await db.prepare("UPDATE game_catalog SET data=?,updated_at=? WHERE kind='pack' AND item_id=?").bind(JSON.stringify({ ...v, active: false }), t, r.item_id).run(); }
      }
    }
  }
  if (!unitsSynced) {   // یگان‌های جدیدِ کد (مثل su57) به دیتابیس‌های قدیمی اضافه می‌شوند؛ ردیف‌های موجود (و ویرایش‌های ادمین) دست‌نخورده می‌مانند
    unitsSynced = true;
    const has = await db.prepare('SELECT COUNT(*) n FROM game_catalog').first();
    if (has?.n) { const t = Date.now(); await db.batch(Object.values(UNITS).map(u => db.prepare("INSERT OR IGNORE INTO game_catalog(kind,item_id,data,updated_at) VALUES('unit',?,?,?)").bind(u.id, JSON.stringify({ ...u, active: true }), t))); }
  }
  if (seeded) return;   // بعد از اولین بررسی، شمارش ردیف‌ها در هر درخواست تکرار نمی‌شود
  const n = await db.prepare('SELECT COUNT(*) n FROM game_catalog').first();
  if (n?.n) seeded = true;
  if (!n?.n) {
    const d=defaults(), t=Date.now(), stm=[];
    for (const [kind,items] of [['country',d.countries],['unit',d.units],['pack',d.packs]]) for (const x of items) stm.push(db.prepare('INSERT OR IGNORE INTO game_catalog(kind,item_id,data,updated_at) VALUES(?,?,?,?)').bind(kind,x.id||x.sku,JSON.stringify(x),t));
    stm.push(db.prepare('INSERT OR IGNORE INTO game_catalog(kind,item_id,data,updated_at) VALUES(?,?,?,?)').bind('cfg','main',JSON.stringify(d.cfg),t));
    await db.batch(stm);
    seeded = true;
  }
}
// ---- کش حافظه‌ای کاتالوگ (کشور، یگان، بسته، اقتصاد) ----
// فقط کاتالوگ کش می‌شود؛ سکه، خرید و اطلاعات کاربران هرگز کش نمی‌شوند.
// هر Worker/Durable Object حافظهٔ خودش را دارد، پس تغییر پنل ادمین حداکثر تا CATALOG_TTL_MS
// در بقیهٔ نمونه‌ها دیده نمی‌شود؛ در همان نمونه‌ای که ذخیره انجام شده فوراً اعمال می‌شود.
export const CATALOG_TTL_MS = 60_000;
let cache = null;          // { data, at }
let inflight = null;       // خواندن در جریان (برای جلوگیری از چند خواندن هم‌زمان)
let version = 0;           // با هر تغییر کاتالوگ زیاد می‌شود تا نتیجهٔ قدیمی در کش ننشیند
export function invalidateCatalogCache() { cache = null; inflight = null; version++; }

async function loadCatalog(db) {
  await ensure(db);
  const rows=(await db.prepare('SELECT kind,item_id,data FROM game_catalog').all()).results;
  const out={countries:[],units:[],packs:[],cfg:{}};
  for(const r of rows){let v;try{v=JSON.parse(r.data)}catch{continue} if(r.kind==='country')out.countries.push(v);else if(r.kind==='unit')out.units.push(v);else if(r.kind==='pack')out.packs.push(v);else if(r.kind==='cfg')out.cfg=v;}
  out.countries.sort((a,b)=>b.power-a.power); return out;
}
// fresh:true = همیشه از دیتابیس بخوان (برای پنل ادمین و خرید که باید قیمت دقیق ببینند)
export async function getCatalog(db, { fresh = false } = {}) {
  if (fresh) { const v = version, data = await loadCatalog(db); if (v === version) cache = { data, at: Date.now() }; return data; }
  if (cache && Date.now() - cache.at < CATALOG_TTL_MS) return cache.data;
  if (inflight) return inflight;
  const v = version;
  const p = loadCatalog(db).then(data => { if (v === version) cache = { data, at: Date.now() }; return data; }).finally(() => { if (inflight === p) inflight = null; });
  inflight = p; return p;
}
export async function saveCatalogItem(db, kind, id, data) {
  await ensure(db); const tableKinds=['country','unit','pack']; if(!tableKinds.includes(kind))throw new ApiError(400,'bad_kind');
  const key=String(id||'').trim(); if(!/^[A-Za-z0-9_-]{2,40}$/.test(key))throw new ApiError(400,'bad_id','شناسه نامعتبر است');
  const old=await db.prepare('SELECT data FROM game_catalog WHERE kind=? AND item_id=?').bind(kind,key).first();
  let v={}; try{v=old?JSON.parse(old.data):{}}catch{}
  const name=String(data.name??v.name??(kind==='pack'?key:'')).trim().slice(0,80); if(!name)throw new ApiError(400,'bad_name','نام الزامی است');
  if(kind==='country'){
    const power=Number(data.power??v.power),cities=Number(data.cities??v.cities),price=Number(data.price??v.price);
    if(!Number.isInteger(power)||power<1||power>100||!Number.isInteger(cities)||cities<1||cities>100||!Number.isSafeInteger(price)||price<0||price>1e9)throw new ApiError(400,'bad_values','قدرت، شهر یا قیمت نامعتبر است');
    v={...v,...data,id:key,name,flag:String(data.flag??v.flag??'🏳️').slice(0,12),power,cities,price,free:!!(data.free??v.free),active:true};
  } else if(kind==='unit'){
    const price=Number(data.price??v.price); if(!Number.isSafeInteger(price)||price<0||price>1e9)throw new ApiError(400,'bad_price','قیمت نامعتبر است');
    v={...v,...data,id:key,name,icon:String(data.icon??v.icon??'⭐').slice(0,12),price,only:String(data.only??v.only??'').trim().slice(0,8)||null,desc:String(data.desc??v.desc??'').slice(0,200),active:data.active===undefined?(v.active!==false):!!data.active};
  } else {
    const coins=Number(data.coins??v.coins),bonus=Number(data.bonus??v.bonus??0),priceToman=Number(data.priceToman??v.priceToman);
    if(!Number.isSafeInteger(coins)||coins<1||coins>1e9||!Number.isSafeInteger(bonus)||bonus<0||bonus>1e9||!Number.isSafeInteger(priceToman)||priceToman<0||priceToman>1e9)throw new ApiError(400,'bad_values','مقادیر بسته نامعتبر است');
    v={...v,...data,sku:key,name,coins,bonus,priceToman,tag:String(data.tag??v.tag??'').slice(0,30),active:data.active===undefined?(v.active!==false):!!data.active};
  }
  await db.prepare('INSERT INTO game_catalog(kind,item_id,data,updated_at) VALUES(?,?,?,?) ON CONFLICT(kind,item_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at').bind(kind,key,JSON.stringify(v),Date.now()).run(); invalidateCatalogCache(); return v;
}
export async function deleteCatalogItem(db,kind,id){await ensure(db);await db.prepare('DELETE FROM game_catalog WHERE kind=? AND item_id=?').bind(kind,id).run();invalidateCatalogCache();}
export async function saveCatalogConfig(db,cfg){
  await ensure(db); const old=(await getCatalog(db,{fresh:true})).cfg||{}, next={...old};
  for(const k of ['start_coins','alliance_cost']) if(k in cfg){const v=Number(cfg[k]);if(!Number.isSafeInteger(v)||v<0||v>1e9)throw new ApiError(400,'bad_cfg','مقدار تنظیم اقتصاد نامعتبر است');next[k]=v;}
  if(cfg.reward){next.reward={...(old.reward||{})};for(const k of ['duel','team'])if(k in cfg.reward){const v=Number(cfg.reward[k]);if(!Number.isSafeInteger(v)||v<0||v>1e9)throw new ApiError(400,'bad_cfg','جایزه نامعتبر است');next.reward[k]=v;}}
  await db.prepare("INSERT INTO game_catalog(kind,item_id,data,updated_at) VALUES('cfg','main',?,?) ON CONFLICT(kind,item_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at").bind(JSON.stringify(next),Date.now()).run();invalidateCatalogCache();return next;
}
