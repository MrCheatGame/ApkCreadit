<script id="su57-mod">
// ============================================================================
//  🇷🇺 Su-57 فلون — جنگندهٔ رادارگریز روسیه (فقط با خرید از فروشگاه باز می‌شود)
//  قدرت/برد/هزینه مثل F-35 آمریکا · از فرودگاه (سطح ۲) یا ناو هواپیمابر · فقط حملهٔ هوایی
// ============================================================================
(function () {
  'use strict';
  const RUS = 'RUS';
  const SU57 = {
    id: 'su57', name: 'جنگنده Su-57 فلون', icon: '🛩️', weaponType: 'fighter', tier: 3, reqCityLvl: 2,
    special: 'shop', onlyCountry: RUS, stealth: 0.5,
    cost: { money: 430, energy: 48 }, range: 67, dmg: 112, facDmg: 50,
    desc: 'جنگندهٔ نسل پنجم روسیه: رادارگریز، برد ۶۷ و قدرت ۱۱۲ (هم‌تراز F-35)؛ هزینهٔ تولید بالا · فقط روسیه · باید از فروشگاه (🛒) خریداری شود · تولید در فرودگاه سطح ۲ (فقط برای حملهٔ هوایی) و اعزام از ناو هواپیمابر'
  };
  try { AIR_STRIKE_TYPES.su57 = SU57; } catch (e) { console.error('[su57] def', e); }
  try { FUEL_UNIT_COST.su57 = { type: 'jet', amount: 55 }; } catch (e) { }

  // ---------- مدل سه‌بعدی (models/su57.glb؛ پشتیبان Base64 برای WebView/file://) ----------
  // مدل: «Sukhoi Su-57 Felon» از bohmerang (Sketchfab، مجوز CC BY-NC-SA 4.0 — استفادهٔ غیرتجاری)؛ سبک‌شده با tools/make-su57.py
  // انیمیشن‌های خودِ مدل: جمع شدن چرخ‌ها، باز شدن درِ مهمات و شلیک R-77M، تکان خوردن سطوح فرمان و نازل‌ها
  const SU = window.SU57 = { tpl: null, clips: null, loading: null, PRE: 120 };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  function parse(buf) {
    return new Promise((ok, no) => { try { new THREE.GLTFLoader().parse(buf, '', g => ok(g), no); } catch (e) { no(e); } });
  }
  function fallback() {
    return new Promise((ok, no) => {
      if (window.MODEL3D_B64_SU57) return ok(b64ToArrayBuffer(window.MODEL3D_B64_SU57));
      const s = document.createElement('script'); s.src = 'models/su57-data.js?v=su57c';
      s.onload = () => window.MODEL3D_B64_SU57 ? ok(b64ToArrayBuffer(window.MODEL3D_B64_SU57)) : no(new Error('su57-data')); s.onerror = () => no(new Error('su57-data.js'));
      document.head.appendChild(s);
    });
  }
  SU.load = function () {
    if (SU.loading) return SU.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return SU.loading = fetch('models/su57.glb?v=su57c').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(fallback)
      .then(parse).then(gltf => {
        const scene = gltf.scene;
        scene.traverse(o => {
          if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.geometry.dispose = () => { };
          const m = o.material; if (m) { m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = Math.min(m.metalness == null ? 0.3 : m.metalness, 0.3); m.roughness = Math.max(m.roughness == null ? 0.7 : m.roughness, 0.7); if (m.map && !m.userData.lit) { m.userData.lit = 1; m.color.multiplyScalar(1.25); m.emissive.set(0x10151c); } }
        });
        // سه انیمیشن جدا: هر کدام فقط قطعه‌های خودش را حرکت می‌دهد
        const part = (name, re) => { const c = gltf.animations.find(x => x.name === name); return new THREE.AnimationClip(name, -1, c.tracks.filter(t => re.test(t.name.split('.')[0]))); };
        SU.clips = {
          gear: part('02_Gear_Up', /^(noseGear|mainGear[LR]|mainDoor[LR]|noseDoor[01]|closedDoors)$/),
          fire: part('04_Weapons_Fire', /^(door[01][01]|R77M_[01][01]|mflame[01][01])$/),
          ctl: part('06_Flight_Controls', /^(noz[LR]|stab[LR]|slat[LR]|fin[LR])$/)
        };
        SU.tpl = scene; return scene;
      }).catch(e => { console.error('[su57] model', e); SU.loading = null; return null; });
  };

  // طول ≈ ۱۹ واحد، دماغه در جهت +Z (مدل خام: دماغه +X و بالا +Z)
  SU.make = function (preview) {
    const root = new THREE.Group(), jet = new THREE.Group(), turn = new THREE.Group(), body = SU.tpl.clone(true);
    turn.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
    turn.add(body); root.add(jet); jet.add(turn);
    turn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(turn), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), k = 19 / size.z;
    turn.scale.setScalar(k); turn.position.copy(c).multiplyScalar(-k);
    const mixer = new THREE.AnimationMixer(body), act = {};
    for (const n in SU.clips) { const a = mixer.clipAction(SU.clips[n]); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); a.paused = true; act[n] = a; }
    const find = n => body.getObjectByName(n);
    const flames = [find('flameL'), find('flameR')], glows = [find('glowL'), find('glowR')], beacon = find('beacon'), light = find('landingLight'), navs = [find('navL'), find('navR')];
    const trails = [-1, 1].map(x => {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.15, 10, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -5), new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      t.position.set(x * size.x * k * 0.47, 0, -3.6); jet.add(t); return t;
    });
    const S = { roll: 0 };
    // thr: رانش ۰..۱ · gear: جمع شدن چرخ ۰..۱ · fire: پیشرفت شلیک ۰..۱ · ctl: ثانیهٔ انیمیشن سطوح فرمان
    S.set = function (thr, gear, fire, ctl, vapor, time) {
      act.gear.time = clamp(gear) * 5.6; act.fire.time = clamp(fire) * 9.5; act.ctl.time = ctl % 8;
      mixer.update(0);
      const ab = smooth((thr - 0.5) / 0.5);
      flames.forEach((f, i) => { const fl = 0.92 + 0.08 * Math.sin(time * 47 + i * 2.1), on = smooth(thr / 0.25); f.scale.set(on * (0.2 + 1.1 * ab) * fl, on * (0.55 + 0.45 * ab), on * (0.55 + 0.45 * ab)); });
      glows.forEach(g => g.scale.setScalar(smooth(thr / 0.4)));
      light.scale.setScalar(gear < 0.2 ? 1 : 0.001);
      beacon.scale.setScalar(thr > 0.01 && (time % 1.2) < 0.14 ? 1.6 : 0.001);
      navs.forEach(n => n.scale.setScalar(1));
      for (const t of trails) { t.visible = vapor > 0.02; t.material.opacity = 0.55 * clamp(vapor); t.scale.z = 0.3 + 0.7 * clamp(vapor); }
    };
    S.set(0.3, 0, 0, 0, 0, 0);
    // کلید j36 تا حلقهٔ رندر بازی همان مسیر جنگنده‌های ویژه را طی کند
    root.userData = { su57: S, j36: S };
    if (preview) {
      S.set(1, 1, 0, 0, 0, 0);
      root.userData.fly = 1;
      root.userData.tick = t => {
        const ph = t % 18;
        const thr = 0.25 + 0.75 * smooth((ph - 1.5) / 2.5) * (1 - smooth((ph - 15.5) / 1.5));
        const gear = smooth((ph - 3) / 3.5) * (1 - smooth((ph - 15) / 2.5));
        S.set(thr, gear, (ph - 7.5) / 7.5, ph > 5 ? ph - 5 : 0, 0, t);
      };
    }
    return root;
  };
  window.buildSU57Model3D = function (g, jb) {
    if (SU.tpl) { const m = SU.make(false); g.add(m); g.userData.su57 = g.userData.j36 = m.userData.su57; g.userData.b2Done = true; return; }
    SU.load();                                        // اگر هنوز بارگذاری نشده، این بار مدل ساده نمایش داده می‌شود
    if (typeof window.buildF35Model3D === 'function') window.buildF35Model3D(g, jb);
  };

  // پرواز: گرم کردن موتور ← برخاست ← جمع شدن چرخ‌ها ← باز شدن درِ مهمات و شلیک ← غلت و فلر
  SU.flight = function (a, p0, p1) {
    if (!a.s7Prep) { a.s7Prep = true; a.dur = Math.max(a.dur, 250) + SU.PRE; a.fireAt = 0.76; }
    const S = a.mesh.userData.su57, gy = HEX_HEIGHT + 8, cy = HEX_HEIGHT + 66, A = 0.3;
    const pre = clamp(a.p / SU.PRE), v = clamp((a.p - SU.PRE) / (a.dur - SU.PRE));
    const dx = a.tx - a.fx, dz = a.fy === a.ty && !dx ? 1 : a.ty - a.fy, L = Math.hypot(dx, dz) || 1;
    const at = (w, out) => {
      const s = w < A ? w * w / (A * (2 - A)) : (2 * w - A) / (2 - A), br = smooth((w - 0.79) / 0.21);
      return out.set(a.fx + dx * s * 1.28 - dz / L * br * br * 55, gy + (cy - gy) * smooth((w - 0.11) / 0.24) + br * 32, a.fy + dz * s * 1.28 + dx / L * br * br * 55);
    };
    at(v, p0); at(v + 0.025, p1);
    if (v <= 0) { p1.set(a.tx, gy, a.ty).sub(p0).setLength(1).add(p0); p0.x += Math.sin(a.p * 1.9) * 0.12 * pre; }
    const thr = v <= 0 ? 0.3 * smooth(pre * 2.5) + 0.7 * smooth((pre - 0.45) / 0.5) : 1 - 0.3 * smooth((v - 0.3) / 0.08) + 0.3 * smooth((v - 0.78) / 0.06);
    S.roll = smooth((v - 0.79) / 0.14) * (Math.PI * 2 + 0.9);
    S.set(thr, (v - 0.14) / 0.16, (v - 0.5) / 0.3, v > 0.3 ? (v - 0.3) * 22 : 0, v > 0.79 ? smooth((v - 0.79) / 0.08) : 0, performance.now() / 1000);
    if (v > 0.8 && v < 0.94 && (typeof SETTINGS === 'undefined' || SETTINGS.heavyFx !== false) && Math.random() < 0.8 * Math.min(1, window._fr || 1) && animations.length < 300) {
      const x = p0.x - dx / L * 8, y = p0.y - 2, z = p0.z - dz / L * 8;                                   // فلر
      animations.push({ type: 'puff3d', x, y, z, vx: (Math.random() - 0.5) * 0.5, vy: -0.12, vz: (Math.random() - 0.5) * 0.5, r: 1.1, p: 0, dur: 40, delay: 0, mesh: makePuffMesh(x, y, z, 1.1, Math.random() < 0.5 ? '#ffd27a' : '#fff4d6', 0.95) });
    }
    return v;
  };
  const hook = () => {
    const J = window.J36GLB; if (!J || J._su57) return; const prev = J.flight; J._su57 = 1;
    J.flight = function (x) { return x.mesh.userData.su57 ? SU.flight.apply(null, arguments) : prev.apply(this, arguments); };
  };
  if (document.readyState === 'complete') setTimeout(hook, 0); else window.addEventListener('load', hook);
  // شروع دانلود هم‌زمان با بازی (مثل بقیهٔ مدل‌ها)
  const kick = () => { try { SU.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 1500); else window.addEventListener('load', () => setTimeout(kick, 1500));

  // ---------- دکمهٔ اعزام از ناو هواپیمابر روسیه ----------
  const _prev = window.b2CarrierBtnHtml;
  window.b2CarrierBtnHtml = function (ship) {
    let h = typeof _prev === 'function' ? _prev.apply(this, arguments) : '';
    try {
      if (ship.owner === RUS && ship.owner === gameState.playerCountry && ship.kind === 'carrier' && typeof pgOwns === 'function' && pgOwns('su57')) {
        const src = getStrikeSrc('cv:' + ship.id), n = src && src.fac ? baseStockOf(src.fac, 'su57') : 0;
        h += `<div style="margin-top:8px;"><button class="btn btn-danger" style="width:100%;padding:7px;" ${n < 1 ? 'disabled' : ''} onclick="initiateAirStrike('cv:${ship.id}','su57')">🛩️ اعزام Su-57 از روی ناو (موجودی: ${n}) — برد ${fa(SU57.range)}</button></div>`;
      }
    } catch (e) { }
    return h;
  };
})();
</script>
