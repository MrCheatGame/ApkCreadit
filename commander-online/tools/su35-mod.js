<script id="su35-mod">
// ============================================================================
//  🇮🇷 Su-35 — جنگندهٔ برتری هوایی ایران (فقط با خرید از فروشگاه) · قدرت ۱۲۵ · تأسیسات ۱۰۰ · برد ۵۰ · فرودگاه سطح ۳
//  مدل: models/su35.glb (استتار کویری و نشان ایران، ساخته‌شده با tools/make-su35.py)
//  پرواز: استارت دو موتور ← پس‌سوز و برخاستن ← جمع شدن چرخ‌ها ← مانور کبرا ← شلیک دو موشک از زیر بال ← گردش تند با فلر.
// ============================================================================
(function () {
  'use strict';
  const ID = 'su35', LENGTH = 20;
  const DEF = {
    id: ID, name: 'جنگندهٔ Su-35', icon: '🛩️', weaponType: 'fighter', tier: 3, reqCityLvl: 3, special: 'shop', onlyCountry: 'IRN', maxHp: 140,
    cost: { money: 500, energy: 55 }, range: 50, dmg: 125, facDmg: 100,
    desc: 'جنگندهٔ برتری هوایی ایران: قدرت ۱۲۵، علیه تأسیسات ۱۰۰، برد ۵۰ خانه · رادارگریز نیست · فرودگاه سطح ۳ · باید از فروشگاه (🛒) خریده شود'
  };
  // غیرقابل‌شمارش تا هوش مصنوعی و کشورهای دیگر خودکار برندارند
  Object.defineProperty(AIR_STRIKE_TYPES, ID, { value: DEF, enumerable: false, writable: true, configurable: true });
  FUEL_UNIT_COST[ID] = { type: 'jet', amount: 55 };
  const _items = RSCH.airItems;
  RSCH.airItems = function (grp, owner) {
    const a = _items.call(this, grp, owner);
    if (grp === 'fighter' && owner === 'IRN') a.push(DEF);
    return a;
  };
  const _prod = window.produceBaseWeapon;
  window.produceBaseWeapon = function (facId, typeId) {
    const fac = typeId === ID && gameState && gameState.facilities[facId];
    if (fac && fac.owner !== 'IRN') { showToast('🔒 Su-35 فقط برای ایران است'); return; }
    return _prod.apply(this, arguments);
  };
  const _imp = window.resolveAirStrikeImpact;
  window.resolveAirStrikeImpact = function (src, hex, sDef) {
    const r = _imp.apply(this, arguments);
    if (sDef && sDef.id === ID) { const a = animations[animations.length - 1]; if (a && a.type === 'strike') a.su35 = true; }
    return r;
  };

  // ============================ مدل ============================
  const T = window.SU35 = { tpl: null, loading: null, def: DEF, PRE: 120 };
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const solid = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2 });
  const glow = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/su35-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_SU35 ? ok(b64ToArrayBuffer(window.MODEL3D_B64_SU35)) : no(new Error('su35-data')); s.onerror = () => no(new Error('su35-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/su35.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return; o.geometry.dispose = () => { }; o.castShadow = true; o.frustumCulled = false;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.15; m.roughness = 0.8;
          if (m.map) { m.color.setScalar(1.15); m.emissive.set(0x14120e); }
        });
        const holder = new THREE.Group(); holder.add(scene);
        const bb = new THREE.Box3().setFromObject(holder), k = LENGTH / bb.getSize(new THREE.Vector3()).z, c = bb.getCenter(new THREE.Vector3());
        scene.scale.setScalar(k); scene.position.copy(c).multiplyScalar(-k);
        return T.tpl = holder;
      }).catch(e => { console.error('[su35] model', e); T.loading = null; return null; });
  };

  // ============================ انیمیشن ============================
  T.make = function (preview) {
    const root = new THREE.Group(), jet = new THREE.Group(), body = T.tpl.clone(true); root.add(jet); jet.add(body);
    const gears = ['gear_nose', 'gear_l', 'gear_r'].map(n => body.getObjectByName(n)).filter(Boolean);
    const cone = (r, len) => keep(new THREE.ConeGeometry(r, len, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -len / 2));
    // دو موتور با نازل‌های رانش‌برداری (شعله کج می‌شود)
    const eng = [-1.6, 1.6].map((x, n) => {
      const e = new THREE.Group(); e.position.set(x, -1.95, -8.7);
      const core = new THREE.Mesh(cone(0.48, 3.4), glow(0x9fdcff)), plume = new THREE.Mesh(cone(0.75, 7.5), glow(0xff7a2b));
      const dia = [1, 2, 3, 4].map(i => { const d = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.3, 0)), glow(0xfff1d0)); d.position.z = -i * 1.05; d.scale.setScalar(1.15 - i * 0.18); e.add(d); return d; });
      e.add(plume, core); jet.add(e); return { e, core, plume, dia, ph: n * 2.1 };
    });
    const msl = [-5, 5].map(x => {
      const m = new THREE.Group();
      const tube = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.2, 0.2, 3.4, 10).rotateX(Math.PI / 2)), solid(0xe5e7eb));
      const tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.2, 0.7, 10).rotateX(Math.PI / 2)), solid(0xb91c1c)); tip.position.z = 2.05;
      const fire = new THREE.Mesh(cone(0.34, 3), glow(0xffb347)); fire.position.z = -1.7;
      m.add(tube, tip, fire); m.visible = false; root.add(m); return { m, x, fire };
    });
    // رد بخار نوک بال و ابر فشار هنگام کبرا
    const trails = [-10.6, 10.6].map(x => { const t = new THREE.Mesh(cone(0.16, 11), glow(0xdbeafe)); t.position.set(x, -0.7, -3.4); jet.add(t); return t; });
    const cloud = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 18, 12).scale(6.5, 0.9, 5)), glow(0xe8f1ff)); cloud.position.set(0, 0.2, -2); jet.add(cloud);
    const lamp = (c, x, y, z) => { const l = new THREE.Mesh(keep(new THREE.SphereGeometry(0.2, 8, 6)), glow(c)); l.position.set(x, y, z); jet.add(l); return l; };
    const red = lamp(0xff2d2d, 10.7, -0.6, -3), green = lamp(0x22ff66, -10.7, -0.3, -3), strobe = lamp(0xffffff, 0, -0.2, -9.5);
    const S = { roll: 0, dropped: false };
    // thr: رانش · gearUp · drop/shot: موشک · vapor · cobra: زاویهٔ دماغه (رادیان) · vec: کجی شعله
    S.set = function (thr, gearUp, drop, shot, vapor, cobra, vec, time) {
      const ab = smooth((thr - 0.5) / 0.4);
      for (const E of eng) {
        const f = 0.9 + 0.1 * Math.sin(time * 47 + E.ph);
        E.e.visible = thr > 0.01; E.e.rotation.x = vec;
        E.core.material.opacity = smooth(thr / 0.6) * 0.9; E.core.scale.set(1, 1, Math.max(0.05, thr) * f);
        E.plume.material.opacity = ab * 0.75 * f; E.plume.scale.set(1, 1, Math.max(0.05, ab) * f);
        E.dia.forEach((d, i) => { d.material.opacity = ab * (0.85 - i * 0.18) * f; });
      }
      const gu = smooth(gearUp);
      gears.forEach((g, i) => { g.visible = gu < 0.97; g.rotation.x = -gu * (i ? 1.45 : -1.45); });
      jet.rotation.x = -cobra;
      cloud.material.opacity = 0.3 * smooth((cobra - 0.5) / 0.9); cloud.visible = cobra > 0.5;
      const d = smooth(drop), s = clamp(shot);
      for (const q of msl) {
        q.m.visible = d > 0.01 && !S.dropped && s < 0.98;
        q.m.position.set(q.x, -1.9 - d * 1.2, -1.5 + s * s * 40);
        q.fire.material.opacity = s > 0.02 ? 0.95 : 0;
      }
      for (const t of trails) { t.visible = vapor > 0.02; t.material.opacity = 0.55 * clamp(vapor); t.scale.set(1, 1, 0.3 + 0.7 * clamp(vapor)); }
      red.material.opacity = green.material.opacity = 0.9; strobe.material.opacity = (time % 1.1) < 0.1 ? 1 : 0;
    };
    S.set(0, 0, 0, 0, 0, 0, 0, 0);
    // کلید j36 تا حلقهٔ رندر بازی همان مسیر جنگنده‌های ویژه را طی کند
    root.userData = { su35: S, j36: S };
    if (preview) {
      root.userData.fly = 1;
      root.userData.tick = t => {
        const ph = t % 14;
        const thr = smooth((ph - 0.6) / 2.6) * (1 - 0.95 * smooth((ph - 12.4) / 1.4));
        const gear = smooth((ph - 3.6) / 1.4) * (1 - smooth((ph - 11.4) / 1.4));
        const k = clamp((ph - 5.4) / 2.6), cobra = Math.sin(k * Math.PI) ** 2 * 1.5;
        S.set(thr, gear, smooth((ph - 8.6) / 0.7), ph > 9.4 ? (ph - 9.4) / 1.2 : 0, smooth((ph - 5.4) / 0.8) * (1 - smooth((ph - 8) / 1)), cobra, Math.sin(k * Math.PI * 2) * 0.35, t);
      };
    }
    return root;
  };
  T.build = function (g) {
    const m = T.make(false); g.add(m);
    g.userData.su35 = g.userData.j36 = m.userData.su35; g.userData.b2Done = true;
  };
  function puff(x, y, z, r, color, op, dur) {
    if (animations.length > 300) return;
    const m = makePuffMesh(x, y, z, r, color, op);
    animations.push({ type: 'puff3d', x, y, z, vx: (Math.random() - 0.5) * 0.5, vy: -0.12, vz: (Math.random() - 0.5) * 0.5, r, p: 0, dur, delay: 0, mesh: m });
  }
  T.flight = function (a, p0, p1) {
    if (!a.suPrep) { a.suPrep = true; a.dur = Math.max(a.dur, 250) + T.PRE; a.fireAt = 0.76; }
    const S = a.mesh.userData.su35, gy = HEX_HEIGHT + 8, cy = HEX_HEIGHT + 66, A = 0.3;
    const pre = clamp(a.p / T.PRE), v = clamp((a.p - T.PRE) / (a.dur - T.PRE));
    const dx = a.tx - a.fx, dz = a.fy === a.ty && !dx ? 1 : a.ty - a.fy, L = Math.hypot(dx, dz) || 1;
    const k = clamp((v - 0.36) / 0.2), slow = x => x - 0.05 * Math.sin(clamp((x - 0.36) / 0.2) * Math.PI);   // کاهش سرعت هنگام کبرا
    const at = (x, out) => {
      const w = slow(x), s = w < A ? w * w / (A * (2 - A)) : (2 * w - A) / (2 - A), br = smooth((x - 0.79) / 0.21);
      return out.set(a.fx + dx * s * 1.28 - dz / L * br * br * 55, gy + (cy - gy) * smooth((w - 0.11) / 0.24) + br * 32, a.fy + dz * s * 1.28 + dx / L * br * br * 55);
    };
    at(v, p0); at(v + 0.025, p1);
    if (v <= 0) { p1.set(a.tx, gy, a.ty).sub(p0).setLength(1).add(p0); p0.x += Math.sin(a.p * 1.9) * 0.12 * pre; }
    const cobra = Math.sin(k * Math.PI) ** 2 * 1.7;
    const thr = v <= 0 ? 0.3 * smooth(pre * 2.5) + 0.7 * smooth((pre - 0.45) / 0.5) : 1 - 0.3 * smooth((v - 0.3) / 0.08) + 0.3 * smooth((v - 0.46) / 0.08);
    S.roll = smooth((v - 0.79) / 0.14) * (Math.PI * 2 + 0.9);
    S.dropped = !!a.fired;
    S.set(thr, (v - 0.14) / 0.14, smooth((v - 0.61) / 0.06), (v - 0.67) / 0.1,
      k > 0 && k < 1 ? Math.sin(k * Math.PI) : (v > 0.79 ? smooth((v - 0.79) / 0.08) : 0), cobra, Math.sin(k * Math.PI * 2) * 0.4, performance.now() / 1000);
    if (v > 0.8 && v < 0.94 && (typeof SETTINGS === 'undefined' || SETTINGS.heavyFx !== false) && Math.random() < 0.8 * Math.min(1, window._fr || 1))
      puff(p0.x - dx / L * 8, p0.y - 2, p0.z - dz / L * 8, 1.1, Math.random() < 0.5 ? '#ffd27a' : '#fff4d6', 0.95, 40);   // فلر
    return v;
  };
  const _jf = window.J36GLB.flight;
  window.J36GLB.flight = function (a) { return a.mesh.userData.su35 ? T.flight.apply(null, arguments) : _jf.apply(this, arguments); };
  const kick = () => { try { T.load(); } catch (e) { console.error('[su35]', e); } };
  if (document.readyState === 'complete') setTimeout(kick, 1700); else window.addEventListener('load', () => setTimeout(kick, 1700));
})();
</script>
