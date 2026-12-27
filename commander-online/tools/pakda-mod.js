<script id="pakda-mod">
// ============================================================================
//  🇷🇺 PAK DA «پوسلانیک» — بمب‌افکن نسل جدید روسیه (فروشگاه + تحقیق «پرنده‌های نسل جدید»)
//  قدرت ۶۰۰ (۴ بمب × ۱۵۰) · علیه تأسیسات ۳۲۵ · برد: کل کرهٔ زمین · فرودگاه سطح ۳ · فقط ۱ فروند · بعد از هر پرواز ۳ نوبت استراحت
// ============================================================================
(function () {
  'use strict';
  const RUS = 'RUS', ID = 'pakda', EARTH = 9999, REST = 3;
  const PAKDA = {
    id: ID, name: 'بمب‌افکن نسل جدید PAK DA', icon: '🦅', weaponType: 'bomber', tier: 3, reqCityLvl: 3,
    special: 'shop', onlyCountry: RUS, maxOwned: 1, stealth: 0.85, advAaBlock: 0.4, maxHp: 260,
    cost: { money: 2500, energy: 150 }, range: EARTH, dmg: 600, facDmg: 325,
    desc: 'بال‌پرندهٔ فوق‌پیشرفتهٔ روسیه: ۴ بمب ۱۵۰تایی (قدرت ۶۰۰)، علیه تأسیسات ۳۲۵، برد کل کرهٔ زمین · فقط ۱ فروند · بعد از هر حمله ۳ نوبت قفل می‌شود · نیازمند فروشگاه (🛒) و تحقیق «پرنده‌های نسل جدید پیشرفته»'
  };
  // غیرقابل‌شمارش: هوش مصنوعی، حملهٔ مشترک و دایرهٔ برد روی نقشه آن را خودکار برنمی‌دارند
  Object.defineProperty(AIR_STRIKE_TYPES, ID, { value: PAKDA, enumerable: false, writable: true, configurable: true });
  FUEL_UNIT_COST[ID] = { type: 'jet', amount: 90 };
  const fa = n => Math.round(Number(n) || 0).toLocaleString('fa-IR');

  // ---------------- تحقیق: شاخهٔ rus_air
  const COST = [[3200, 350], [5000, 600], [7500, 900], [11000, 1300]];
  RLAB_TREE.rus_air = {
    icon: '🦅', name: 'پرنده‌های نسل جدید پیشرفته', color: '#c084fc', russian: true,
    tiers: [
      ['موتورهای نسل جدید «ایزدلیه»', 'قدرت پرنده‌های مخصوص روسیه (Su-57 و Tu-160) ۵٪ بیشتر می‌شود'],
      ['سوخت ترکیبی کم‌مصرف', 'مصرف سوخت پرنده‌های مخصوص روسیه ۲۰٪ کمتر می‌شود'],
      ['مخازن هم‌شکل و آیرودینامیک نو', 'برد پرنده‌های مخصوص روسیه ۱۰٪ بیشتر می‌شود'],
      ['پروژهٔ PAK DA', 'بمب‌افکن فوق‌پیشرفتهٔ PAK DA آزاد می‌شود و اجازهٔ ساخت می‌دهد']
    ].map((a, i) => ({ t: a[0], fx: a[1], cost: { money: COST[i][0], energy: COST[i][1] } }))
  };
  const lvl = owner => (owner === RUS ? RSCH.lvl(RUS, 'rus_air') : 0);
  const BIRDS = { su57: 1, tu160: 1 };

  const _air = RSCH.air.bind(RSCH), cache = {};
  RSCH.air = function (def, owner) {
    if (def && def.id === ID) return PAKDA;                    // قدرت و برد PAK DA ثابت است
    const d = _air(def, owner);
    if (!d || !BIRDS[d.id] || d._paFx) return d;
    const l = lvl(owner); if (!l) return d;
    const key = [d.id, l, d.dmg, d.range, d.cost && d.cost.money].join('|');
    if (!cache[key]) {
      const x = Object.assign({}, d, { _paFx: 1, _rs: 1 });
      x.dmg = Math.round(d.dmg * 1.05); x.facDmg = Math.round((d.facDmg || 0) * 1.05);
      if (l >= 3) x.range = Math.round(d.range * 1.10);
      cache[key] = x;
    }
    return cache[key];
  };
  const _fuel = window.getAirStrikeFuel;
  window.getAirStrikeFuel = function (typeId, owner) {
    const f = _fuel.apply(this, arguments);
    const who = owner || (gameState && gameState.playerCountry);
    if (f && (BIRDS[typeId] || typeId === ID) && lvl(who) >= 2) f.amount = Math.max(1, Math.round(f.amount * 0.8));
    return f;
  };

  // در فهرست ساخت/حملهٔ فرودگاه روسیه
  const _items = RSCH.airItems;
  RSCH.airItems = function (grp, owner) {
    const a = _items.call(this, grp, owner);
    if (grp === 'bomber' && owner === RUS) a.push(PAKDA);
    return a;
  };

  // ---------------- محدودیت‌ها: تحقیق، فروشگاه، ۳ نوبت استراحت
  const restLeft = owner => Math.max(0, (((gameState && gameState.pakdaCd) || {})[owner] || 0) - gameState.turn);
  const restMsg = () => '⏳ PAK DA در حال آماده‌سازی است (۳ نوبت استراحت)؛ از نوبت ' + fa(gameState.turn + restLeft(gameState.playerCountry)) + ' دوباره آماده است';
  const _prod = window.produceBaseWeapon;
  window.produceBaseWeapon = function (facId, typeId) {
    const fac = typeId === ID && gameState && gameState.facilities[facId];
    if (fac && lvl(fac.owner) < 4) { showToast('🔬 ابتدا در ساختمان تحقیقات، مرحلهٔ ۴ «پرنده‌های نسل جدید پیشرفته» را کامل کنید'); return; }
    return _prod.apply(this, arguments);
  };
  const _val = window.validateAirStrikePlacement;
  window.validateAirStrikePlacement = function (cityId, typeId) {
    if (typeId === ID && gameState) {
      const n = restLeft(gameState.playerCountry);
      if (n) return { ok: false, reason: restMsg() };
    }
    return _val.apply(this, arguments);
  };
  const _init = window.initiateAirStrike;
  window.initiateAirStrike = function (cityId, typeId) {
    if (typeId === ID && gameState) { const n = restLeft(gameState.playerCountry); if (n) { showToast(restMsg()); return; } }
    return _init.apply(this, arguments);
  };
  const _range = window.toggleRangePreview;
  window.toggleRangePreview = function (kind, cityId, typeId) {
    if (typeId === ID) { showToast('🌍 برد PAK DA کل کرهٔ زمین است'); return; }
    return _range.apply(this, arguments);
  };
  const _imp = window.resolveAirStrikeImpact;
  window.resolveAirStrikeImpact = function (src, hex, sDef, delay) {
    if (sDef && sDef.id === ID) {
      (gameState.pakdaCd || (gameState.pakdaCd = {}))[src.owner] = gameState.turn + REST + 1;
      const r = _imp.apply(this, arguments);
      const a = animations[animations.length - 1];
      if (a && a.type === 'strike') { a.pakda = true; a.plane = 'bomber'; a.isBomberStrike = true; }
      return r;
    }
    return _imp.apply(this, arguments);
  };

  // ============================ مدل سه‌بعدی ============================
  const T = window.PAKDA = { tpl: null, loading: null, def: PAKDA, restLeft };
  const parse = buf => new Promise((ok, no) => { try { new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no); } catch (e) { no(e); } });
  function fallback() {
    return new Promise((ok, no) => {
      if (window.MODEL3D_B64_PAKDA) return ok(b64ToArrayBuffer(window.MODEL3D_B64_PAKDA));
      const s = document.createElement('script'); s.src = 'models/pakda-data.js?v=pd1';
      s.onload = () => window.MODEL3D_B64_PAKDA ? ok(b64ToArrayBuffer(window.MODEL3D_B64_PAKDA)) : no(new Error('pakda-data')); s.onerror = () => no(new Error('pakda-data.js'));
      document.head.appendChild(s);
    });
  }
  const SPAN = 30;
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/pakda.glb?v=pd1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(fallback)
      .then(parse).then(scene => {
        scene.traverse(o => {
          if (o.geometry) o.geometry.dispose = () => { };
          if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          const m = o.material; if (m) { m.side = THREE.DoubleSide; m.metalness = 0.3; m.roughness = 0.7; m.userData = m.userData || {}; m.userData._shared = true; if (m.map) { m.emissiveMap = m.map; m.emissive.setScalar(0.24); } }
        });
        const holder = new THREE.Group(); holder.add(scene);
        let bb = new THREE.Box3().setFromObject(holder); const k = SPAN / Math.max(bb.getSize(new THREE.Vector3()).x, 1e-6);
        scene.scale.setScalar(k); bb = new THREE.Box3().setFromObject(holder); scene.position.sub(bb.getCenter(new THREE.Vector3()));
        T.tpl = holder; return holder;
      }).catch(e => { console.error('[pakda] model', e); T.loading = null; return null; });
  };

  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const NOZ = [[-1.85, -0.05, -5.3], [1.85, -0.05, -5.3]];
  const TIPX = 14.6, TIPZ = -7.2, BAY_X = 0.8, BAY_Z = -0.9;
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const cone = (r, len) => {
      const g = new THREE.ConeGeometry(r, len, 16, 10, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -len / 2);
      const P = g.attributes.position, col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const k = Math.pow(clamp(1 + P.getZ(i) / len), 1.8); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return keep(g);
    };
    return GEO = {
      core: cone(0.42, 3.6), plume: cone(0.7, 7.5), trail: cone(0.17, 18), disk: keep(new THREE.CircleGeometry(0.55, 20)),
      diamond: keep(new THREE.SphereGeometry(0.22, 10, 8)), dot: keep(new THREE.SphereGeometry(0.2, 8, 6)),
      ring: keep(new THREE.RingGeometry(0.82, 1, 48)), shell: keep(new THREE.SphereGeometry(1, 24, 14)),
      strut: keep(new THREE.CylinderGeometry(0.13, 0.13, 1, 8)), wheel: keep(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 14).rotateZ(Math.PI / 2))
    };
  }
  const glow = (c, vc) => new THREE.MeshBasicMaterial({ color: c, vertexColors: !!vc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const solid = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.35, emissive: c, emissiveIntensity: 0.15 });

  // بمب هدایت‌شونده: بدنه، دماغهٔ سرخ، چهار بالک
  let BG = null;
  function makeBomb() {
    if (!BG) BG = {
      tube: keep(new THREE.CylinderGeometry(0.3, 0.3, 2.1, 12).rotateX(Math.PI / 2)), tip: keep(new THREE.ConeGeometry(0.3, 0.85, 12).rotateX(Math.PI / 2)),
      fin: keep(new THREE.BoxGeometry(1.15, 0.06, 0.5)), band: keep(new THREE.CylinderGeometry(0.315, 0.315, 0.16, 12).rotateX(Math.PI / 2)),
      body: solid(0x3f4a3c), red: solid(0xdc2626), yel: solid(0xfbbf24)
    };
    const b = new THREE.Group(), add = (g, m, z, rz) => { const q = new THREE.Mesh(g, m); q.position.z = z || 0; q.rotation.z = rz || 0; b.add(q); };
    add(BG.tube, BG.body); add(BG.tip, BG.red, 1.45); add(BG.band, BG.yel, 0.55); add(BG.fin, BG.body, -0.9, Math.PI / 4); add(BG.fin, BG.body, -0.9, -Math.PI / 4);
    return b;
  }

  T.make = function (preview) {
    const G = geo(), root = new THREE.Group(), body = T.tpl.clone(true); root.add(body);
    const doors = [];
    body.traverse(o => {
      if (!/^door_\d$/.test(o.name)) return;
      let mesh = null; o.traverse(q => { if (!mesh && q.isMesh) mesh = q; });
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox; doors.push({ o, s: -Math.sign(b.min.x + b.max.x) || 1 });
    });
    const metal = solid(0x9ca3af), tyre = solid(0x111317);
    const gears = [[0, -0.7, 4.2], [-2.6, -0.7, -1.8], [2.6, -0.7, -1.8]].map(([x, y, z]) => {
      const g = new THREE.Group(); g.position.set(x, y, z);
      const len = y + 2.9, strut = new THREE.Mesh(G.strut, metal); strut.scale.y = len; strut.position.y = -len / 2; g.add(strut);
      for (const sx of [-0.33, 0.33]) { const w = new THREE.Mesh(G.wheel, tyre); w.position.set(sx, -len, 0); g.add(w); }
      root.add(g); return g;
    });
    const eng = NOZ.map((p, n) => {
      const e = new THREE.Group(); e.position.set(p[0], p[1], p[2]);
      const core = new THREE.Mesh(G.core, glow(0xbfe9ff, true)), plume = new THREE.Mesh(G.plume, glow(0x4f7cff, true)), disk = new THREE.Mesh(G.disk, glow(0x9fd4ff));
      const dia = [1, 2, 3].map(i => { const d = new THREE.Mesh(G.diamond, glow(0xffe6c2)); d.position.z = -i * 1.15; d.scale.setScalar(1.1 - i * 0.2); e.add(d); return d; });   // حلقه‌های ضربه‌ای پس‌سوز
      e.add(plume, core, disk); e.visible = false; root.add(e); return { e, core, plume, disk, dia, ph: n * 1.9 };
    });
    const bay = new THREE.Group(); bay.visible = false; root.add(bay);
    const bayGlow = new THREE.Mesh(G.disk, glow(0xff3b30)); bayGlow.rotation.x = Math.PI / 2; bayGlow.position.set(0, -0.7, BAY_Z); bayGlow.scale.set(2.4, 3.4, 1); bay.add(bayGlow);
    const bombs = [[-BAY_X, 1.1], [BAY_X, 1.1], [-BAY_X, -1.3], [BAY_X, -1.3]].map(([x, dz]) => { const b = makeBomb(); b.position.set(x, -0.55, BAY_Z + dz); b.scale.setScalar(0.85); bay.add(b); return b; });
    const trails = [-TIPX, TIPX, -1.85, 1.85].map((x, i) => { const t = new THREE.Mesh(G.trail, glow(0xdbeafe, true)); t.position.set(x, i < 2 ? 0.1 : -0.05, i < 2 ? TIPZ : -10); t.visible = false; root.add(t); return t; });
    // موج شکست دیوار صوتی
    const cone = new THREE.Mesh(G.ring, glow(0xe8f4ff)), cone2 = new THREE.Mesh(G.ring, glow(0x93c5fd)); cone.position.z = -1; cone2.position.z = -3.5; root.add(cone, cone2);
    // سپر پنهان‌کاری پلاسما
    const veil = new THREE.Mesh(G.shell, glow(0x8b5cf6)); veil.scale.set(16, 3, 9.5); veil.visible = false; root.add(veil);
    const lamp = (c, x, y, z) => { const l = new THREE.Mesh(G.dot, glow(c)); l.position.set(x, y, z); root.add(l); return l; };
    const lamps = { r: lamp(0xff2d2d, TIPX, 0.3, TIPZ), g: lamp(0x22ff66, -TIPX, 0.3, TIPZ), s: lamp(0xffffff, 0, 1.45, 1.5), b: lamp(0xff3b30, 0, -1.2, -3) };

    const S = { thr: 0, gear: 0, bay: 0, roll: 0, veil: 0, boom: 0, dropped: 0 };
    // thr موتور · gearUp جمع‌شدن چرخ · bayOpen درها · dropped تعداد بمب‌های رهاشده · vapor رد بخار · veil سپر پلاسما · boom موج صوتی ۰..۱
    S.set = function (thr, gearUp, bayOpen, dropped, vapor, veilA, boom, time) {
      S.thr = thr; S.gear = gearUp; S.bay = bayOpen;
      for (const E of eng) {
        const f = 0.9 + 0.07 * Math.sin(time * 43 + E.ph) + 0.05 * Math.sin(time * 87 + E.ph), hot = smooth((thr - 0.45) / 0.45);
        E.e.visible = thr > 0.01;
        E.disk.material.opacity = clamp(thr * 2) * 0.95; E.disk.scale.setScalar(0.75 + 0.35 * thr);
        E.core.material.opacity = smooth((thr - 0.15) / 0.5) * 0.95; E.core.scale.set(1, 1, Math.max(0.05, thr) * f);
        E.plume.material.opacity = hot * 0.75 * f; E.plume.scale.set(1, 1, Math.max(0.05, hot) * f);
        E.dia.forEach((d, i) => { d.material.opacity = hot * (0.8 - i * 0.2) * (0.7 + 0.3 * Math.sin(time * 30 - i * 2 + E.ph)); });
      }
      const gu = smooth(gearUp);
      for (const g of gears) { g.visible = gu < 0.98; g.rotation.x = -gu * 1.5; g.scale.setScalar(1 - 0.5 * gu); }
      const bo = smooth(bayOpen); bay.visible = bo > 0.01;
      for (const d of doors) d.o.rotation.z = d.s * bo * 1.6;
      bayGlow.material.opacity = bo * (0.35 + 0.2 * Math.sin(time * 9));
      bombs.forEach((b, i) => { b.visible = i >= dropped && bo > 0.3; });
      for (let i = 0; i < trails.length; i++) { const t = trails[i]; t.visible = vapor > 0.02; t.material.opacity = (i < 2 ? 0.6 : 0.3) * clamp(vapor); t.scale.set(1, 1, 0.3 + 0.7 * clamp(vapor)); }
      veil.visible = veilA > 0.01; veil.material.opacity = veilA * (0.06 + 0.035 * Math.sin(time * 13)); veil.rotation.y = Math.sin(time * 2) * 0.04;
      const bm = clamp(boom), on = bm > 0 && bm < 1;
      cone.material.opacity = on ? (1 - bm) * 0.8 : 0; cone.scale.setScalar(3 + bm * 17);
      cone2.material.opacity = on ? (1 - bm) * 0.5 : 0; cone2.scale.setScalar(2 + bm * 11);
      lamps.r.material.opacity = lamps.g.material.opacity = 0.9;
      lamps.s.material.opacity = (time % 1.2) < 0.1 ? 1 : 0; lamps.b.material.opacity = ((time + 0.6) % 1.2) < 0.1 ? 1 : 0;
    };
    S.set(0, 0, 0, 0, 0, 0, 0, 0);
    root.userData = { pakda: S };
    if (preview) {
      root.userData.fly = 1;
      root.userData.tick = t => {
        const ph = t % 15;
        const thr = smooth((ph - 0.8) / 3) * (1 - 0.95 * smooth((ph - 13.4) / 1.4));
        const gear = smooth((ph - 3.6) / 1.6) * (1 - smooth((ph - 12) / 1.6));
        const open = smooth((ph - 7) / 1.2) * (1 - smooth((ph - 10.6) / 1.2));
        S.set(thr, gear, open, ph > 8.4 && ph < 11.8 ? Math.min(4, Math.floor((ph - 8.4) / 0.4) + 1) : 0,
          smooth((ph - 5) / 1) * (1 - smooth((ph - 11.6) / 1)), smooth((ph - 5.6) / 1) * (1 - smooth((ph - 7) / 0.6)), (ph - 5.2) / 1.1, t);
      };
    }
    return root;
  };
  T.build = function (g) {
    const m = T.make(false); g.add(m);
    g.userData.pakda = m.userData.pakda; g.userData.b2Done = true;
  };

  // ============================ پرواز حمله ============================
  T.PRE = 210;
  T.flight = function (a, p0, p1) {
    if (!a.pdPrep) { a.pdPrep = true; a.dur = 520 + T.PRE; a.fireAt = 0.6; }
    const S = a.mesh.userData.pakda, gy = HEX_HEIGHT + 5.5, cy = HEX_HEIGHT + 92, A = 0.34;
    const pre = clamp(a.p / T.PRE), v = clamp((a.p - T.PRE) / (a.dur - T.PRE));
    const dx = a.tx - a.fx, dz = a.fy === a.ty && !dx ? 1 : a.ty - a.fy, L = Math.hypot(dx, dz) || 1;
    const at = (w, out) => {
      const s = w < A ? w * w / (A * (2 - A)) : (2 * w - A) / (2 - A), br = smooth((w - 0.78) / 0.22);
      return out.set(a.fx + dx * s * 1.3 - dz / L * br * br * 70, gy + (cy - gy) * smooth((w - 0.14) / 0.3) + br * br * 60, a.fy + dz * s * 1.3 + dx / L * br * br * 70);
    };
    at(v, p0); at(v + 0.02, p1);
    if (v <= 0) { p1.set(a.tx, gy, a.ty).sub(p0).setLength(1).add(p0); p0.x += Math.sin(a.p * 1.7) * 0.12 * pre; }
    const thr = v <= 0 ? 0.25 * smooth(pre * 2.5) + 0.75 * smooth((pre - 0.4) / 0.6) : 1;
    S.roll = smooth((v - 0.78) / 0.14) * 0.75 + (v > 0.3 && v < 0.45 ? Math.sin((v - 0.3) / 0.15 * Math.PI * 2) * 0.22 : 0);
    S.set(thr, (v - 0.17) / 0.14, smooth((v - 0.48) / 0.1) * (1 - smooth((v - 0.76) / 0.08)), S.dropped,
      smooth((v - 0.32) / 0.1), smooth((v - 0.36) / 0.06) * (1 - smooth((v - 0.5) / 0.06)), (v - 0.3) / 0.12, performance.now() / 1000);
    return v;
  };

  // ============================ صدای مخصوص (ساخته‌شده با WebAudio) ============================
  let AC = null, NOISE = null;
  function audio() {
    if (typeof SETTINGS !== 'undefined' && SETTINGS.sound === false) return null;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try {
      if (!AC) { AC = new C(); NOISE = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NOISE.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { last = last * 0.93 + (Math.random() * 2 - 1) * 0.25; d[i] = last; } }
      if (AC.state === 'suspended') AC.resume().catch(() => { });
    } catch (e) { return null; }
    const v = typeof SETTINGS !== 'undefined' ? Number(SETTINGS.soundVolume) : 0.75;
    return { c: AC, vol: Number.isFinite(v) ? clamp(v) : 0.75 };
  }
  const live = new Set();
  T.engineSound = function () {
    const x = audio(); if (!x) return null;
    const c = x.c, t = c.currentTime, out = c.createGain(), nodes = [];
    out.gain.setValueAtTime(0.001, t); out.gain.linearRampToValueAtTime(0.5 * x.vol, t + 2.6); out.connect(c.destination);
    const osc = (type, f0, f1, gain, dur, detune) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.detune.value = detune || 0;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.value = gain; o.connect(g); g.connect(out); o.start(t); nodes.push(o); return o;
    };
    osc('sine', 28, 52, 0.55, 4);                                    // غرش زیر‌صوت
    osc('sawtooth', 48, 112, 0.09, 4); osc('sawtooth', 48, 112, 0.09, 4, 17);
    osc('sine', 380, 1850, 0.035, 3.6); osc('triangle', 610, 2700, 0.015, 3.6);   // سوت توربین
    const n = c.createBufferSource(), lp = c.createBiquadFilter(), ng = c.createGain(); n.buffer = NOISE; n.loop = true;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(220, t); lp.frequency.linearRampToValueAtTime(1500, t + 4); ng.gain.value = 1.1;
    n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t); nodes.push(n);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 7.5; lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t); nodes.push(lfo);
    let dead = false;
    const h = {
      stop() {
        if (dead) return; dead = true; live.delete(h); clearTimeout(h.to);
        const now = c.currentTime;
        try { out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(Math.max(0.001, out.gain.value), now); out.gain.exponentialRampToValueAtTime(0.001, now + 0.9); nodes.forEach(q => q.stop(now + 1)); } catch (e) { }
      }
    };
    h.to = setTimeout(h.stop, 22000); live.add(h); return h;
  };
  function burst(f0, f1, dur, gain, type, when) {
    const x = audio(); if (!x) return;
    const c = x.c, t = c.currentTime + (when || 0), g = c.createGain();
    g.gain.setValueAtTime(gain * x.vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(c.destination);
    if (type === 'noise') {
      const n = c.createBufferSource(), lp = c.createBiquadFilter(); n.buffer = NOISE; n.loop = true; lp.type = 'lowpass';
      lp.frequency.setValueAtTime(f0, t); lp.frequency.exponentialRampToValueAtTime(f1, t + dur); n.connect(lp); lp.connect(g); n.start(t); n.stop(t + dur + 0.05);
    } else {
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  const sonicBoom = () => { burst(90, 30, 0.7, 0.9, 'sine'); burst(1800, 90, 0.9, 0.8, 'noise'); burst(80, 28, 0.6, 0.7, 'sine', 0.17); };
  const whistle = when => burst(2100, 520, 1.15, 0.07, 'sine', when);
  const bigBlast = () => { burst(70, 18, 3.4, 1.0, 'sine'); burst(2400, 60, 4.2, 1.0, 'noise'); burst(150, 30, 0.8, 0.7, 'triangle'); burst(500, 40, 5.5, 0.5, 'noise', 0.5); };
  const _stopAll = GameAudio.stopAllTracks;
  GameAudio.stopAllTracks = function () { for (const h of Array.from(live)) h.stop(); return _stopAll.apply(this, arguments); };

  // ============================ جلوه‌ها: بمب‌ها، انفجار، قارچ ============================
  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    const make = (stops, bumps) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
      const blob = (x, y, r) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of stops) gr.addColorStop(o, c); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      if (bumps) { blob(64, 64, 46); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const an = rnd() * 6.28, d = rnd() * 34; blob(64 + Math.cos(an) * d, 64 + Math.sin(an) * d, 12 + rnd() * 18); } }
      else blob(64, 64, 63);
      return new THREE.CanvasTexture(cv);
    };
    return TEX = {
      smoke: make([[0, 'rgba(255,255,255,0.75)'], [0.6, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']], true),
      fire: make([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']], true),
      spark: make([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,240,200,0.9)'], [1, 'rgba(255,200,100,0)']])
    };
  }
  const FX = []; let raf = 0;
  function runFx() {
    if (raf) return;
    let last = performance.now();
    const step = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (let i = FX.length - 1; i >= 0; i--) {
        const e = FX[i]; e.t += dt;
        if (e.t < 0) continue;
        e.obj.visible = true;
        const k = e.t / e.life;
        if (k >= 1) { fxGroup.remove(e.obj); if (e.obj.material) e.obj.material.dispose(); FX.splice(i, 1); if (e.end) e.end(); continue; }
        e.up(e.obj, k, e.t, dt);
      }
      raf = FX.length ? requestAnimationFrame(step) : 0;
    };
    raf = requestAnimationFrame(step);
  }
  function add(obj, life, delay, up, end) { obj.visible = false; fxGroup.add(obj); FX.push({ obj, life, t: -(delay || 0), up, end }); runFx(); return obj; }
  const sprite = (tex, color, additive) => new THREE.Sprite(new THREE.SpriteMaterial({ map: textures()[tex], color, transparent: true, opacity: 0, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  const R = () => Math.random();
  const lite = () => (typeof SETTINGS !== 'undefined' && SETTINGS.heavyFx === false);
  const A3 = new THREE.Color(), B3 = new THREE.Color();
  const tint = (m, c0, c1, k) => m.color.copy(A3.set(c0)).lerp(B3.set(c1), clamp(k));

  // یک ذرهٔ پف: از pos با سرعت vel، رشد s0→s1، رنگ c0→c1
  function puff(tex, additive, x, y, z, vx, vy, vz, s0, s1, c0, c1, op, life, delay, drag) {
    const s = sprite(tex, c0, additive); s.position.set(x, y, z); s.material.rotation = R() * 6.28;
    const spin = (R() - 0.5) * 0.5;
    add(s, life, delay, (o, k, t, dt) => {
      const d = Math.pow(drag || 0.35, dt); vx *= d; vy *= d; vz *= d;
      o.position.x += vx * dt; o.position.y += vy * dt; o.position.z += vz * dt;
      o.scale.setScalar(s0 + (s1 - s0) * (1 - Math.pow(1 - k, 3)));
      o.material.opacity = op * Math.min(1, k * 14) * (1 - smooth((k - 0.55) / 0.45));
      o.material.rotation += spin * dt; tint(o.material, c0, c1, k * 1.6);
    });
  }
  function ringWave(x, y, z, r0, r1, color, op, life, delay) {
    const m = new THREE.Mesh(geo().ring, glow(color)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
    add(m, life, delay, (o, k) => { o.scale.setScalar(r0 + (r1 - r0) * (1 - Math.pow(1 - k, 3))); o.material.opacity = op * (1 - k); });
  }
  function shake(v) { if (typeof SETTINGS === 'undefined' || SETTINGS.camShake !== false) camShake = Math.min(5, camShake + v); }

  function bombHit(x, z, n) {
    const y = HEX_HEIGHT + 3;
    burst(130, 28, 1.3, 0.75, 'sine'); burst(2000, 110, 1.2, 0.6, 'noise'); shake(1.4);
    puff('spark', true, x, y + 3, z, 0, 0, 0, 8, 34, '#ffffff', '#ffb347', 1, 0.35, 0);
    ringWave(x, y + 0.5, z, 2, 24, 0xffd9a0, 0.9, 0.6, 0);
    const N = lite() ? 6 : 14;
    for (let i = 0; i < N; i++) {
      const a = R() * 6.28, sp = 8 + R() * 16;
      puff('fire', true, x, y + 2, z, Math.cos(a) * sp, 8 + R() * 22, Math.sin(a) * sp, 3, 9 + R() * 6, '#ffe08a', '#c2410c', 0.95, 0.55 + R() * 0.35, 0, 0.12);
      if (i % 2) puff('smoke', false, x, y + 3, z, Math.cos(a) * sp * 0.6, 10 + R() * 16, Math.sin(a) * sp * 0.6, 4, 14 + R() * 6, '#8a7a6a', '#2b2b30', 0.75, 2 + R(), 0.12, 0.25);
    }
    if (typeof spawnFloatingText === 'function') spawnFloatingText(x, z - 14 - n * 9, '💣 ' + fa(n + 1) + ' × ۱۵۰', '#fbbf24');
  }

  // انفجار نهایی: درخشش، گوی آتش، ستون دود، کلاهک قارچی چرخان، حلقهٔ گردوغبار، اخگرها، دهانهٔ سوخته
  function mushroom(x, z) {
    const y = HEX_HEIGHT + 2, q = lite() ? 0.45 : 1, H = 66;
    bigBlast(); shake(5);
    puff('spark', true, x, y + 10, z, 0, 0, 0, 30, 150, '#ffffff', '#ff9d3b', 1, 0.7, 0);
    puff('spark', true, x, y + 6, z, 0, 0, 0, 20, 80, '#fff4c2', '#ff6a00', 0.9, 1.6, 0);
    ringWave(x, y + 0.8, z, 3, 85, 0xfff0d0, 0.95, 1.1, 0);
    ringWave(x, y + 0.6, z, 3, 62, 0xff8a2b, 0.8, 1.8, 0.12);
    // موج صدمه در هوا
    const dome = new THREE.Mesh(geo().shell, glow(0xffdcb0)); dome.position.set(x, y, z);
    add(dome, 0.9, 0, (o, k) => { o.scale.setScalar(5 + 52 * (1 - Math.pow(1 - k, 3))); o.material.opacity = 0.3 * (1 - k); });
    // نور روی زمین و دهانهٔ سوخته
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x0c0a09, transparent: true, opacity: 0, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2; scorch.position.set(x, y + 0.2, z); scorch.scale.setScalar(19);
    add(scorch, 14, 0.2, (o, k) => { o.material.opacity = 0.7 * Math.min(1, k * 12) * (1 - smooth((k - 0.6) / 0.4)); });
    // گوی آتش اولیه
    for (let i = 0; i < 26 * q; i++) {
      const a = R() * 6.28, sp = R() * 24;
      puff('fire', true, x, y + 4 + R() * 6, z, Math.cos(a) * sp, 6 + R() * 26, Math.sin(a) * sp, 8, 20 + R() * 14, '#ffd27a', '#b91c1c', 0.95, 1.1 + R() * 0.9, R() * 0.15, 0.1);
    }
    // ستون (ساقهٔ قارچ): دود پی‌درپی که بالا می‌رود
    for (let i = 0; i < 46 * q; i++) {
      const d = i / (46 * q), a = R() * 6.28, rr = R() * 4;
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, top = H * (0.95 - d * 0.8) + R() * 6, s = sprite('smoke', '#ff9b45'), life = 6.5 + R() * 1.5, sz = 10 + R() * 8;
      s.position.set(px, y, pz);
      add(s, life, 0.15 + d * 1.1, (o, k, t) => {
        o.position.y = y + top * (1 - Math.exp(-t * 1.1)) + t * 1.2; o.scale.setScalar(sz * (0.6 + 0.8 * clamp(k * 2.5)));
        o.material.opacity = 0.92 * Math.min(1, t * 5) * (1 - smooth((k - 0.65) / 0.35)); tint(o.material, '#ff9b45', i % 3 ? '#3a3734' : '#5b524a', t / 1.6);
      });
    }
    // کلاهک: حلقهٔ چنبره‌ای که از داخل بالا می‌آید و به بیرون می‌غلتد
    for (let i = 0; i < 90 * q; i++) {
      const a = (i / (90 * q)) * 6.28 * 7 + R() * 0.4, ph0 = R() * 6.28, rm = 0.75 + R() * 0.4, sz = 12 + R() * 11, jit = R() * 5;
      const s = sprite('smoke', '#ffb257'), life = 7.5 + R() * 1.5;
      add(s, life, 0.35 + R() * 0.35, (o, k, t) => {
        const rise = 1 - Math.exp(-t * 0.95), big = 4 + 21 * (1 - Math.exp(-t * 0.8)), tube = 3 + 8 * (1 - Math.exp(-t)), roll = ph0 + t * 2.1 * Math.exp(-t * 0.18);
        const rad = (big + Math.cos(roll) * tube) * rm;
        o.position.set(x + Math.cos(a) * rad, y + 8 + H * rise + t * 1.5 + Math.sin(roll) * tube * 0.85 + jit, z + Math.sin(a) * rad);
        o.scale.setScalar(sz * (0.55 + 0.65 * clamp(t / 1.8)));
        o.material.opacity = 0.93 * Math.min(1, t * 4) * (1 - smooth((k - 0.62) / 0.38));
        tint(o.material, '#ffb257', i % 4 ? '#453f3a' : '#6e6258', (t - 0.3 - (i % 5) * 0.25) / 2);
      });
    }
    // هستهٔ سرخ داخل کلاهک
    for (let i = 0; i < 16 * q; i++) {
      const a = R() * 6.28, rr = R() * 14, sz = 12 + R() * 10, s = sprite('fire', '#ffd166', true);
      add(s, 3.2 + R(), 0.4 + R() * 0.5, (o, k, t) => {
        const rise = 1 - Math.exp(-t * 0.95);
        o.position.set(x + Math.cos(a) * rr * (0.4 + rise), y + 6 + H * rise + Math.sin(a * 3) * 3, z + Math.sin(a) * rr * (0.4 + rise));
        o.scale.setScalar(sz * (0.7 + rise * 0.6)); o.material.opacity = 0.8 * (1 - k); tint(o.material, '#ffd166', '#991b1b', k);
      });
    }
    // حلقهٔ گردوغبار روی زمین
    for (let i = 0; i < 40 * q; i++) {
      const a = (i / (40 * q)) * 6.28, sp = 34 + R() * 14;
      puff('smoke', false, x, y + 2, z, Math.cos(a) * sp, 1 + R() * 3, Math.sin(a) * sp, 6, 17 + R() * 7, '#d6b88f', '#6b5b4b', 0.7, 3 + R(), 0.05, 0.28);
    }
    // اخگرهای پرتابی
    for (let i = 0; i < 36 * q; i++) {
      const a = R() * 6.28, sp = 14 + R() * 30, s = sprite('spark', '#ffb547', true); let vy = 22 + R() * 46;
      s.position.set(x, y + 4, z); s.scale.setScalar(1.6 + R() * 2);
      add(s, 1.6 + R() * 1.4, R() * 0.2, (o, k, t, dt) => { vy -= 42 * dt; o.position.x += Math.cos(a) * sp * dt; o.position.z += Math.sin(a) * sp * dt; o.position.y = Math.max(y, o.position.y + vy * dt); o.material.opacity = 1 - k; tint(o.material, '#ffe6a3', '#ea580c', k); });
    }
    // آتش باقی‌مانده روی زمین
    for (let i = 0; i < 30 * q; i++) {
      const a = R() * 6.28, rr = R() * 15, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, d = 0.5 + R() * 6;
      puff('fire', true, px, y + 1.5, pz, 0, 5 + R() * 4, 0, 3, 7 + R() * 3, '#ffbe4d', '#9a3412', 0.9, 1 + R(), d, 0.6);
      if (i % 3 === 0) puff('smoke', false, px, y + 5, pz, 2, 8 + R() * 5, 1, 4, 12, '#4b4440', '#22201f', 0.55, 3, d + 0.3, 0.7);
    }
  }

  // رهاسازی چهار بمب از زیر شکم؛ آسیب وقتی بمب چهارم برخورد کرد اعمال می‌شود
  T.drop = function (a, onImpact) {
    const spread = [[-8, -5], [8, -3], [-5, 8], [6, 7]];
    let done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(guard); if (onImpact) onImpact(); };
    const guard = setTimeout(finish, 9000);   // اگر صفحه در پس‌زمینه برود، آسیب از دست نمی‌رود
    const S = a.mesh.userData.pakda;
    spread.forEach(([ox, oz], i) => {
      const delay = i * 0.32, FALL = 1.45, b = makeBomb(), from = new THREE.Vector3(), prev = new THREE.Vector3();
      const tx = a.tx + ox, tz = a.ty + oz; let started = false, smokeT = 0;
      b.scale.setScalar(2.1);
      whistle(delay + 0.15);
      add(b, FALL, delay, (o, k, t, dt) => {
        if (!started) { started = true; S.dropped = Math.max(S.dropped, i + 1); if (a.mesh.parent) from.copy(a.mesh.position); else from.set(a.tx, HEX_HEIGHT + 90, a.ty); from.y -= 3; prev.copy(from); o.position.copy(from); }
        const h = 1 - (1 - k) * (1 - k);                     // سرعت افقی هواپیما کم‌کم گرفته می‌شود
        o.position.set(from.x + (tx - from.x) * h, from.y + (HEX_HEIGHT + 3 - from.y) * k * k, from.z + (tz - from.z) * h);
        if (o.position.distanceToSquared(prev) > 0.01) o.lookAt(o.position.x * 2 - prev.x, o.position.y * 2 - prev.y, o.position.z * 2 - prev.z);
        o.rotateZ(t * 7); prev.copy(o.position);
        smokeT += dt;
        if (smokeT > (lite() ? 0.09 : 0.045)) { smokeT = 0; puff('smoke', false, o.position.x, o.position.y, o.position.z, 0, 0.5, 0, 1.2, 4, '#f1f5f9', '#94a3b8', 0.6, 0.9, 0); puff('spark', true, o.position.x, o.position.y, o.position.z, 0, 0, 0, 3, 1, '#ffd08a', '#f97316', 0.9, 0.18, 0); }
      }, () => {
        bombHit(tx, tz, i);
        if (i === 3) { mushroom(a.tx, a.ty); finish(); }
      });
    });
  };
  T.sonic = sonicBoom;
  T.fx = { mushroom, FX };
  const kick = () => { try { T.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 2600); else window.addEventListener('load', () => setTimeout(kick, 2600));
})();
</script>
