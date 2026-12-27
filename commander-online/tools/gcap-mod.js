<script id="gcap-mod">
// ============================================================================
//  🇬🇧🇮🇹🇯🇵 GCAP — جنگندهٔ نسل ششم مشترک بریتانیا، ایتالیا و ژاپن (فقط با خرید از فروشگاه)
//  قدرت ۱۲۰ · برد ۶۷ خانه · فرودگاه سطح ۳ · از فرودگاه و ناو هواپیمابر
//  مدل: models/gcap.glb (ساخته‌شده با tools/make-gcap.py؛ اگر بارگذاری نشود مدل ساده نمایش داده می‌شود)
// ============================================================================
(function () {
  'use strict';
  const ID = 'gcap', NATIONS = ['GBR', 'ITA', 'JPN'];
  const MODEL_YAW = 0, LENGTH = 18;   // اگر دماغهٔ مدل رو به -Z بود: Math.PI
  const GCAP = {
    id: ID, name: 'جنگندهٔ نسل ششم GCAP', icon: '🛩️', weaponType: 'fighter', tier: 3, reqCityLvl: 3,
    special: 'shop', countries: NATIONS, stealth: 0.75, normAaBlock: 0.2, advAaBlock: 0.55, maxHp: 140,
    cost: { money: 500, energy: 55 }, range: 67, dmg: 120, facDmg: 55,
    desc: 'جنگندهٔ مشترک بریتانیا، ایتالیا و ژاپن: قدرت ۱۲۰، برد ۶۷ خانه · از فرودگاه سطح ۳ و ناو هواپیمابر · باید از فروشگاه (🛒) خریده شود'
  };
  // غیرقابل‌شمارش تا هوش مصنوعی و کشورهای دیگر خودکار برندارند
  Object.defineProperty(AIR_STRIKE_TYPES, ID, { value: GCAP, enumerable: false, writable: true, configurable: true });
  FUEL_UNIT_COST[ID] = { type: 'jet', amount: 55 };
  const can = owner => NATIONS.includes(owner);

  const _items = RSCH.airItems;
  RSCH.airItems = function (grp, owner) {
    const a = _items.call(this, grp, owner);
    if (grp === 'fighter' && can(owner)) a.push(GCAP);
    return a;
  };
  const _prod = window.produceBaseWeapon;
  window.produceBaseWeapon = function (facId, typeId) {
    const fac = typeId === ID && gameState && gameState.facilities[facId];
    if (fac && !can(fac.owner)) { showToast('🔒 GCAP فقط برای بریتانیا، ایتالیا و ژاپن است'); return; }
    return _prod.apply(this, arguments);
  };
  const _imp = window.resolveAirStrikeImpact;
  window.resolveAirStrikeImpact = function (src, hex, sDef) {
    const r = _imp.apply(this, arguments);
    if (sDef && sDef.id === ID) { const a = animations[animations.length - 1]; if (a && a.type === 'strike') a.gcap = true; }
    return r;
  };
  // دکمهٔ اعزام از ناو هواپیمابر
  const _btn = window.b2CarrierBtnHtml;
  window.b2CarrierBtnHtml = function (ship) {
    let h = _btn.apply(this, arguments);
    if (ship.kind === 'carrier' && can(ship.owner) && ship.owner === gameState.playerCountry && pgOwns(ID)) {
      const src = getStrikeSrc('cv:' + ship.id), n = src && src.fac ? baseStockOf(src.fac, ID) : 0;
      h += `<div style="margin-top:8px;"><button class="btn btn-danger" style="width:100%;padding:7px;" ${n < 1 ? 'disabled' : ''} onclick="initiateAirStrike('cv:${ship.id}','${ID}')">🛩️ اعزام GCAP از روی ناو (موجودی: ${n}) — برد ${GCAP.range}</button></div>`;
    }
    return h;
  };

  // ============================ مدل ============================
  const T = window.GCAPJET = { tpl: null, loading: null, def: GCAP, custom: false };
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const solid = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0.25, side: THREE.DoubleSide });
  const glow = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  // مدل سادهٔ پشتیبان
  function placeholder() {
    const g = new THREE.Group(), body = solid(0x7b8794), dark = solid(0x3b4652), glass = solid(0xb08d3c);
    const add = (geo, m, x, y, z) => { const q = new THREE.Mesh(keep(geo), m); q.position.set(x || 0, y || 0, z || 0); q.castShadow = true; g.add(q); return q; };
    const slab = (pts, depth) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).rotateX(Math.PI / 2); };
    add(slab([[0, 9], [1.5, 3], [7, -4], [6.6, -5.6], [2.4, -5.2], [1.6, -8], [-1.6, -8], [-2.4, -5.2], [-6.6, -5.6], [-7, -4], [-1.5, 3]], 0.35), body, 0, 0.1);
    add(new THREE.SphereGeometry(1, 16, 10).scale(1.5, 0.9, 6.5), body, 0, 0, -0.5);
    add(new THREE.SphereGeometry(1, 14, 10).scale(0.65, 0.6, 2), glass, 0, 0.8, 2.8);
    for (const s of [-1, 1]) {
      const fin = add(slab([[0, 0], [2.6, -2.2], [2.6, -3.4], [0, -3]], 0.18).rotateZ(Math.PI / 2), dark, s * 1.7, 0.2, -4.4); fin.rotation.z = -s * 0.55;
      add(new THREE.CylinderGeometry(0.55, 0.65, 1.2, 12).rotateX(Math.PI / 2), dark, s * 0.85, 0, -7.8);
    }
    return g;
  }
  function normalize(scene) {
    const holder = new THREE.Group(); holder.add(scene);
    let bb = new THREE.Box3().setFromObject(holder); const k = LENGTH / Math.max(bb.getSize(new THREE.Vector3()).z, 1e-6);
    scene.scale.multiplyScalar(k); bb = new THREE.Box3().setFromObject(holder); scene.position.sub(bb.getCenter(new THREE.Vector3()));
    bb = new THREE.Box3().setFromObject(holder); holder.userData.size = bb.getSize(new THREE.Vector3());
    return holder;
  }
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/gcap-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_GCAP ? ok(b64ToArrayBuffer(window.MODEL3D_B64_GCAP)) : no(new Error('gcap-data')); s.onerror = () => no(new Error('gcap-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE) return Promise.resolve(null);
    if (!T.tpl) T.tpl = normalize(placeholder());
    if (!THREE.GLTFLoader) return Promise.resolve(T.tpl);
    return T.loading = fetch('models/gcap.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (o.geometry) o.geometry.dispose = () => { };
          if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          const m = o.material; if (m) { m.side = THREE.DoubleSide; m.metalness = Math.min(m.metalness == null ? 0.3 : m.metalness, 0.3); m.roughness = Math.max(m.roughness == null ? 0.8 : m.roughness, 0.8); m.userData = m.userData || {}; m.userData._shared = true; }
        });
        scene.rotation.y = MODEL_YAW; T.custom = true; return T.tpl = normalize(scene);
      }).catch(e => { console.error('[gcap] model', e); T.loading = null; return T.tpl; });   // تا بارگذاری مدل، مدل ساده
  };

  // ============================ انیمیشن ============================
  T.make = function (preview) {
    if (!T.tpl) T.load();
    const root = new THREE.Group(), body = T.tpl.clone(true); root.add(body);
    const sz = T.tpl.userData.size, hl = sz.z / 2, hw = sz.x / 2, hh = sz.y / 2;
    const find = n => body.getObjectByName(n);
    // محل موتورها، نوک بال و شکم: اندازه‌گیری‌شده روی مدل اصلی (طول ۱۸)
    const C = T.custom;
    const EX = C ? 0.96 : 0.85, EY = C ? -0.8 : 0, EZ = C ? -8.6 : -hl + 0.2;
    const TX = C ? hw - 0.2 : hw * 0.95, TY = C ? -0.85 : 0, TZ = C ? -5.7 : -hl * 0.55;
    const BY = C ? -hh : -hh * 0.3;
    // چرخ‌ها: از مدل، وگرنه ساخته می‌شوند
    let gears = ['gear_nose', 'gear_l', 'gear_r'].map(find).filter(Boolean);
    const own = gears.length > 0;
    if (!own) gears = [[0, C ? 4.2 : hl * 0.45], [-1.7, C ? -3.2 : -hl * 0.15], [1.7, C ? -3.2 : -hl * 0.15]].map(([x, z]) => {
      const g = new THREE.Group(); g.position.set(x, C ? -hh + 0.4 : -hh * 0.35, z);
      const strut = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.11, 0.11, 2, 8)), solid(0x9ca3af)); strut.position.y = -1;
      const w = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14).rotateZ(Math.PI / 2)), solid(0x111317)); w.position.y = -2;
      g.add(strut, w); root.add(g); return g;
    });
    const doors = ['door_l', 'door_r'].map(find).filter(Boolean).map(o => ({ o, s: Math.sign(o.position.x) || 1 }));
    const cone = (r, len) => keep(new THREE.ConeGeometry(r, len, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -len / 2));
    const eng = [-EX, EX].map((x, n) => {
      const e = new THREE.Group(); e.position.set(x, EY, EZ);
      const core = new THREE.Mesh(cone(0.32, 3.2), glow(0x9fdcff)), plume = new THREE.Mesh(cone(0.55, 6.5), glow(0xff7a2b));
      const dia = [1, 2, 3].map(i => { const d = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.24, 0)), glow(0xfff1d0)); d.position.z = -i; d.scale.setScalar(1.1 - i * 0.22); e.add(d); return d; });
      e.add(plume, core); root.add(e); return { e, core, plume, dia, ph: n * 2.1 };
    });
    // فضای تاریک داخل دریچه، پشت درهای بریده‌شده
    let hole = null;
    if (C && doors.length) {
      hole = new THREE.Mesh(keep(new THREE.BoxGeometry(1.9, 0.5, 3.5)), new THREE.MeshBasicMaterial({ color: 0x0b0f14, side: THREE.BackSide }));
      hole.position.set(0, -hh + 0.3, -2.1); hole.visible = false; root.add(hole);
    }
    // دو موشک از دریچهٔ زیر بدنه
    const msl = [-0.6, 0.6].map(x => {
      const m = new THREE.Group();
      const tube = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.15, 0.15, 2.7, 10).rotateX(Math.PI / 2)), solid(0xe5e7eb));
      const tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.15, 0.55, 10).rotateX(Math.PI / 2)), solid(0xb91c1c)); tip.position.z = 1.62;
      const fire = new THREE.Mesh(cone(0.28, 2.4), glow(0xffb347)); fire.position.z = -1.35;
      m.add(tube, tip, fire); m.visible = false; root.add(m); return { m, x, fire };
    });
    const trails = [-TX, TX].map(x => { const t = new THREE.Mesh(cone(0.13, 9), glow(0xdbeafe)); t.position.set(x, TY, TZ); root.add(t); return t; });
    const lamp = (c, x, y, z) => { const l = new THREE.Mesh(keep(new THREE.SphereGeometry(0.16, 8, 6)), glow(c)); l.position.set(x, y, z); root.add(l); return l; };
    const red = lamp(0xff2d2d, TX, TY + 0.1, TZ), green = lamp(0x22ff66, -TX, TY + 0.1, TZ), strobe = lamp(0xffffff, 0, C ? 0.35 : hh, -hl * 0.3);
    const S = { thr: 0, gear: 0, bay: 0, roll: 0, dropped: false };
    S.set = function (thr, gearUp, bayOpen, drop, shot, vapor, time) {
      S.thr = thr; S.gear = gearUp; S.bay = bayOpen;
      for (const E of eng) {
        const f = 0.9 + 0.1 * Math.sin(time * 47 + E.ph), ab = smooth((thr - 0.5) / 0.4);
        E.e.visible = thr > 0.01;
        E.core.material.opacity = smooth(thr / 0.6) * 0.9; E.core.scale.set(1, 1, Math.max(0.05, thr) * f);
        E.plume.material.opacity = ab * 0.75 * f; E.plume.scale.set(1, 1, Math.max(0.05, ab) * f);
        E.dia.forEach((d, i) => { d.material.opacity = ab * (0.85 - i * 0.2) * f; });
      }
      const gu = smooth(gearUp);
      for (const g of gears) { g.visible = gu < 0.98; g.rotation.x = -gu * 1.5; if (!own) g.scale.setScalar(1 - 0.6 * gu); }
      const bo = smooth(bayOpen);
      if (hole) hole.visible = bo > 0.01;
      for (const d of doors) d.o.rotation.z = d.s * bo * 1.7;
      const d = smooth(drop), s = clamp(shot);
      for (const q of msl) {
        q.m.visible = bo > 0.05 && !S.dropped && s < 0.98;
        q.m.position.set(q.x * (1 + 0.5 * s), BY + 0.3 - d * 1.3, -2.1 * (C ? 1 : 0) + s * s * 34);
        q.fire.material.opacity = s > 0.03 ? 0.95 : 0;
      }
      for (const t of trails) { t.visible = vapor > 0.02; t.material.opacity = 0.5 * clamp(vapor); t.scale.set(1, 1, 0.3 + 0.7 * clamp(vapor)); }
      red.material.opacity = green.material.opacity = 0.9; strobe.material.opacity = (time % 1.1) < 0.1 ? 1 : 0;
    };
    S.set(0, 0, 0, 0, 0, 0, 0);
    // کلید j36 عمداً هم تنظیم می‌شود تا حلقهٔ رندر بازی همان مسیر جنگندهٔ نسل ششم را طی کند
    root.userData = { gcap: S, j36: S };
    if (preview) {
      root.userData.fly = 1;
      root.userData.tick = t => {
        const ph = t % 14;
        const thr = smooth((ph - 0.6) / 2.8) * (1 - 0.95 * smooth((ph - 12.4) / 1.4));
        const gear = smooth((ph - 3.8) / 1.4) * (1 - smooth((ph - 11.2) / 1.4));
        const open = smooth((ph - 5.6) / 1) * (1 - smooth((ph - 9.8) / 1));
        S.set(thr, gear, open, smooth((ph - 6.6) / 0.9), ph > 8.2 ? (ph - 8.2) / 1.2 : 0, smooth((ph - 5) / 1) * (1 - smooth((ph - 10.6) / 1)), t);
      };
    }
    return root;
  };
  T.build = function (g) {
    const m = T.make(false); g.add(m);
    g.userData.gcap = g.userData.j36 = m.userData.gcap; g.userData.b2Done = true;
  };
  // استارت موتور ← برخاستن ← جمع شدن چرخ ← چرخش کامل (رول) ← شلیک ← گردش فرار
  T.PRE = 110;
  T.flight = function (a, p0, p1) {
    if (!a.gcPrep) { a.gcPrep = true; a.dur = Math.max(a.dur, 230) + T.PRE; a.fireAt = 0.74; }
    const S = a.mesh.userData.gcap, gy = HEX_HEIGHT + 7, cy = HEX_HEIGHT + 66, A = 0.3;
    const pre = clamp(a.p / T.PRE), v = clamp((a.p - T.PRE) / (a.dur - T.PRE));
    const dx = a.tx - a.fx, dz = a.fy === a.ty && !dx ? 1 : a.ty - a.fy, L = Math.hypot(dx, dz) || 1;
    const at = (w, out) => {
      const s = w < A ? w * w / (A * (2 - A)) : (2 * w - A) / (2 - A), br = smooth((w - 0.78) / 0.22);
      return out.set(a.fx + dx * s * 1.28 - dz / L * br * br * 50, gy + (cy - gy) * smooth((w - 0.11) / 0.26) + br * 30, a.fy + dz * s * 1.28 + dx / L * br * br * 50);
    };
    at(v, p0); at(v + 0.025, p1);
    if (v <= 0) { p1.set(a.tx, gy, a.ty).sub(p0).setLength(1).add(p0); p0.x += Math.sin(a.p * 1.9) * 0.1 * pre; }
    const thr = v <= 0 ? 0.3 * smooth(pre * 2.5) + 0.7 * smooth((pre - 0.45) / 0.5) : 1 - 0.25 * smooth((v - 0.4) / 0.2) + 0.25 * smooth((v - 0.76) / 0.08);
    S.roll = smooth((v - 0.34) / 0.18) * Math.PI * 2 + smooth((v - 0.78) / 0.14) * 0.95;
    S.dropped = !!a.fired;
    S.set(thr, (v - 0.13) / 0.14, smooth((v - 0.54) / 0.09) * (1 - smooth((v - 0.78) / 0.08)), smooth((v - 0.63) / 0.09), 0,
      v > 0.3 ? 0.35 + 0.65 * smooth((v - 0.78) / 0.14) : 0, performance.now() / 1000);
    return v;
  };
  const _jf = window.J36GLB.flight;
  window.J36GLB.flight = function (a) { return (a.mesh.userData.gcap ? T : window.J36GLB.__base).flight.apply(null, arguments); };
  window.J36GLB.__base = { flight: _jf };
  const kick = () => { try { T.load(); } catch (e) { console.error('[gcap]', e); } };
  if (document.readyState === 'complete') setTimeout(kick, 1500); else window.addEventListener('load', () => setTimeout(kick, 1500));
})();
</script>
