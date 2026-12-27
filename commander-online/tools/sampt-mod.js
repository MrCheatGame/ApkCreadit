<script id="sampt-mod">
// ============================================================================
//  🇫🇷🇮🇹 SAMP/T NG — پدافند دوربرد فرانسه و ایتالیا (باز شدن در سطح ۱۵ بازیکن، بدون خرید)
//  مدل: models/sampt.glb ، ساخته‌شده با tools/make-sampt.py
//  باز شدن: جک‌ها بیرون و پایین ← دکل آنتن بالا ← لانچر ۸تایی با جک هیدرولیک عمود می‌شود. پیش از حرکت برعکس.
//  شلیک Aster: پرتاب داغ با شعله و دود ← جدا شدن بوستر ← پیچش تند به سمت هدف.
// ============================================================================
(function () {
  'use strict';
  const T = window.SAMPT3D = { tpl: null, loading: null, FOLD: 2.6, GAP: 0.6, LIFE: 3.4 };
  const K = 22.4, ZC = 0.055;                        // طول خودرو ≈ ۲۴ واحد
  const HINGE = [0, 0.25, -0.43], MUZ = 0.53;        // لولا ، فاصلهٔ لولا تا دهانه
  const CELL = i => [-0.0825 + (i % 4) * 0.055, i < 4 ? 0.29 : 0.346];   // (x, y) دهانه‌ها در حالت خوابیده
  const ORDER = [0, 3, 5, 6];
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/sampt-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_SAMPT ? ok(b64ToArrayBuffer(window.MODEL3D_B64_SAMPT)) : no(new Error('sampt-data')); s.onerror = () => no(new Error('sampt-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/sampt.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.15; m.roughness = 0.85;
          if (m.map) { m.color.setScalar(1.35); m.emissive.set(0x12170f); }
        });
        return T.tpl = scene;
      }).catch(e => { console.error('[sampt] model', e); T.loading = null; return null; });
  };

  const basic = (c, o, add) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  let GEO = null;
  const geos = () => GEO || (GEO = {
    dart: keep(new THREE.CylinderGeometry(0.014, 0.017, 0.3, 10)), boost: keep(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 12)),
    nose: keep(new THREE.ConeGeometry(0.014, 0.09, 10)), fin: keep(new THREE.BoxGeometry(0.085, 0.05, 0.004)),
    flame: keep(new THREE.ConeGeometry(0.035, 0.4, 12, 1, true).rotateX(Math.PI).translate(0, -0.2, 0)),
    puff: keep(new THREE.IcosahedronGeometry(1, 1)), disc: keep(new THREE.PlaneGeometry(0.044, 0.044).rotateX(-Math.PI / 2)), lamp: keep(new THREE.SphereGeometry(0.012, 8, 6))
  });
  function missile() {
    const g = geos(), mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), white = mat(0xe9ecee), dark = mat(0x41484f), band = mat(0xd9731a);
    const fins = (y, k) => { const a = new THREE.Mesh(g.fin, dark), b = a.clone(); a.position.y = b.position.y = y; b.rotation.y = Math.PI / 2; a.scale.setScalar(k); b.scale.setScalar(k); return [a, b]; };
    const flame = (y, s) => { const f = new THREE.Group(); const o = new THREE.Mesh(g.flame, basic(0xff7a22, 0.85, true)), c = new THREE.Mesh(g.flame, basic(0xfff4cf, 0.95, true)); c.scale.set(0.5, 0.6, 0.5); f.add(o, c); f.position.y = y; f.scale.setScalar(s); return f; };
    const m = new THREE.Group(), dart = new THREE.Group(), booster = new THREE.Group();
    const body = new THREE.Mesh(g.dart, white), tip = new THREE.Mesh(g.nose, dark); tip.position.y = 0.195;
    dart.add(body, tip, ...fins(-0.11, 0.7));
    const bb = new THREE.Mesh(g.boost, white), ring = new THREE.Mesh(g.boost, band); ring.scale.set(1.04, 0.12, 1.04); ring.position.y = 0.06;
    booster.add(bb, ring, ...fins(-0.07, 1)); booster.position.y = -0.25;
    const f1 = flame(-0.35, 1.5), f2 = flame(-0.15, 0.7); m.add(dart, booster, f1, f2);
    return { m, booster, f1, f2 };
  }
  // مسیر Aster نسبت به دهانه (واحد مدل): شتاب تند عمودی، سپس پیچش تند رو به جلو
  const SEP = 0.95;
  const tiltAt = t => 1.4 * smooth((t - 0.5) / 0.55);
  function path(t) {
    let y = -0.2, z = 0; const n = 30, h = t / n;
    for (let i = 0; i < n; i++) { const s = (i + 0.5) * h, v = 0.6 + 3.6 * s, a = tiltAt(s); y += Math.cos(a) * v * h; z += Math.sin(a) * v * h; }
    return { y, z, tilt: tiltAt(t) };
  }

  // a=0 جمع (حرکت)، a=1 لانچر عمود و آماده
  T.make = function () {
    const g = geos(), root = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true);
    S.scale.setScalar(K); S.position.z = -ZC * K; S.add(inner); root.add(S);
    const find = n => inner.getObjectByName(n);
    const rack = new THREE.Group(); rack.position.set(...HINGE); inner.add(rack);
    const launcher = find('launcher'); launcher.position.set(0, 0, 0); rack.add(launcher);
    const lids = []; for (let i = 0; i < 8; i++) { const l = find('lid_' + i); l.position.set(0, 0, 0); rack.add(l); lids.push(l); }
    const jacks = [0, 1, 2, 3].map(i => { const j = find('jack_' + i); j.userData.p0 = j.position.clone(); j.userData.s = i % 2 ? 1 : -1; return j; });
    const mast = find('mast'); mast.userData.y0 = mast.position.y;
    const holes = lids.map((_, i) => { const [x, y] = CELL(i); const d = new THREE.Mesh(g.disc, new THREE.MeshBasicMaterial({ color: 0x07090b })); d.rotation.x = Math.PI / 2; d.position.set(x, y - HINGE[1], MUZ - 0.006); d.visible = false; rack.add(d); return d; });
    const rodGeo = keep(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0));
    const cyl = new THREE.Mesh(rodGeo, new THREE.MeshStandardMaterial({ color: 0x4c5a34, roughness: 0.7 })), rod = new THREE.Mesh(rodGeo, new THREE.MeshStandardMaterial({ color: 0xc3cad2, roughness: 0.35, metalness: 0.4 }));
    inner.add(cyl, rod);
    // چراغ گردان کابین
    const lamp = new THREE.Mesh(g.lamp, basic(0xff8a00, 0)); lamp.position.set(-0.06, 0.335, 0.51); lamp.scale.setScalar(1.7); inner.add(lamp);
    const L = { a: 0, t: -1, shown: -1, lastFire: 0, shots: [] };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    function pose(clock) {
      const out = smooth(L.a / 0.16), down = smooth((L.a - 0.12) / 0.18), tall = smooth((L.a - 0.2) / 0.3), up = smooth((L.a - 0.3) / 0.7);
      for (const j of jacks) { const p = j.userData.p0; j.position.set(p.x - j.userData.s * 0.045 * (1 - out), p.y + 0.05 * (1 - down), p.z); }
      mast.position.y = mast.userData.y0 - 0.07 * (1 - tall);
      rack.rotation.x = -up * Math.PI / 2; rack.updateMatrix();
      A.set(0, 0.2, -0.13); B.set(0, -0.006, 0.24).applyMatrix4(rack.matrix);
      D.subVectors(B, A); const len = D.length(); D.normalize();
      for (const [m, rad, f] of [[cyl, 0.022, 0.58], [rod, 0.013, 1]]) { m.position.copy(A); m.quaternion.setFromUnitVectors(UP, D); m.scale.set(rad, len * f, rad); m.visible = L.a > 0.32; }
      const moving = L.a > 0 && L.a < 1;
      lamp.material.opacity = (moving || L.a >= 1) && ((clock * (moving ? 3.5 : 1)) % 1) < 0.45 ? 1 : 0;
    }
    function clear() {
      for (const s of L.shots) { S.remove(s.g); s.g.traverse(o => { if (o.material) o.material.dispose(); }); }
      L.shots = []; L.t = -1; lids.forEach(l => { l.visible = true; l.position.set(0, 0, 0); }); holes.forEach(h => h.visible = false);
    }
    function addShot(n) {
      const cell = ORDER[n], [x, y] = CELL(cell), grp = new THREE.Group(), M = missile(); grp.add(M.m);
      const make = (k, c, add) => { const a = []; for (let i = 0; i < k; i++) { const p = new THREE.Mesh(g.puff, basic(c, 0, add)); grp.add(p); a.push(p); } return a; };
      const smoke = make(22, 0xdcd9d2), cloud = make(14, 0xc4bcae), flash = make(1, 0xffa53a, true)[0];
      const top = [x, HINGE[1] + MUZ, HINGE[2] - (y - HINGE[1])];
      grp.position.set(...top); S.add(grp);
      return { n, cell, g: grp, M, smoke, cloud, flash, top };
    }
    function drawShot(s, t) {
      s.g.visible = t >= 0; if (t < 0) return;
      const lid = lids[s.cell]; holes[s.cell].visible = true; lid.visible = t < 0.45;
      lid.position.set(((s.cell % 4) - 1.5) * 0.3 * t, -0.2 * t, t * 1.6);
      const P = path(t), M = s.M, flick = 0.85 + 0.15 * Math.sin(t * 75), sep = t > SEP;
      M.m.visible = t < 2.2; M.m.position.set(0, P.y, P.z); M.m.rotation.x = P.tilt;
      M.f1.visible = !sep; M.f1.scale.set(1.5 * flick, 1.6 * flick, 1.5 * flick);
      M.f2.visible = t > SEP + 0.08; M.f2.scale.set(0.8 * flick, 1.1 * flick, 0.8 * flick);
      // جدا شدن بوستر: عقب می‌ماند، می‌چرخد و می‌افتد
      const d = Math.max(0, t - SEP);
      M.booster.visible = d < 0.8; M.booster.position.set(0, -0.25 - 1.1 * d - 0.5 * d * d, -0.35 * d); M.booster.rotation.x = d * 5;
      // درخشش پرتاب و لحظهٔ جدایش
      const f0 = t / 0.3, f1 = (t - SEP) / 0.2;
      if (f0 < 1) { s.flash.material.opacity = 0.95 * (1 - f0); s.flash.position.set(0, 0.03, 0); s.flash.scale.setScalar(0.06 + 0.16 * f0); }
      else if (f1 > 0 && f1 < 1) { const q = path(SEP); s.flash.material.opacity = 0.9 * (1 - f1); s.flash.position.set(0, q.y - 0.2, q.z - 0.1); s.flash.scale.setScalar(0.05 + 0.13 * f1); }
      else s.flash.material.opacity = 0;
      // ابر دود پرتاب داغ: دور دهانه و پایین کنار کامیون
      s.cloud.forEach((p, i) => {
        const low = i > 4, u = (t - (low ? 0.12 : 0)) / (low ? 2.2 : 1.1), an = i * 2.4;
        if (u < 0 || u > 1) { p.material.opacity = 0; return; }
        const r = (low ? 0.34 : 0.14) * Math.sqrt(u);
        p.material.opacity = (low ? 0.6 : 0.75) * (1 - u);
        p.position.set(Math.cos(an) * r, (low ? -s.top[1] + 0.05 + (i % 3) * 0.04 * u : (i % 3) * 0.05 * u), Math.sin(an) * r * 0.8);
        p.scale.setScalar(low ? 0.045 + 0.13 * u : 0.025 + 0.08 * u);
      });
      // رد دود
      s.smoke.forEach((p, i) => {
        const born = 0.04 + i * 0.085, age = t - born;
        if (age < 0) { p.material.opacity = 0; return; }
        const q = path(born), u = age / 1.4, thin = born > SEP ? 0.55 : 1;
        p.material.opacity = 0.72 * thin * clamp(1 - u) * clamp(age * 14);
        p.position.set(Math.sin(i * 7.3) * 0.04 * u, q.y - 0.42 * Math.cos(q.tilt), q.z - 0.42 * Math.sin(q.tilt) + Math.cos(i * 5.1) * 0.04 * u);
        p.scale.setScalar((0.03 + 0.09 * u) * thin);
      });
    }
    L.fire = () => { L.a = 1; clear(); L.t = 0; L.shots = ORDER.map((_, n) => addShot(n)); };
    // wantOpen: یگان ایستاده است؛ dt به ثانیه
    L.update = function (wantOpen, dt, speed) {
      const goal = wantOpen ? 1 : 0, step = dt * speed / T.FOLD;
      if (!wantOpen && L.t >= 0) clear();
      if (L.a !== goal) L.a = goal > L.a ? Math.min(goal, L.a + step) : Math.max(goal, L.a - step);
      pose(performance.now() / 1000);
      if (L.t >= 0) {
        L.t += dt * speed;
        L.shots.forEach(s => drawShot(s, L.t - s.n * T.GAP));
        if (L.t > (ORDER.length - 1) * T.GAP + T.LIFE) clear();
      }
    };
    pose(0);
    root.userData = { s400: L };   // حلقهٔ رندر بازی همان رابط S-400 را صدا می‌زند
    return root;
  };
  T.build = function (root, anim, team) {
    const m = T.make(); root.add(m);
    const mk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 1.1), new THREE.MeshBasicMaterial({ color: team })); mk.position.set(0, 7.6, 9.6); root.add(mk);
    anim.s400 = m.userData.s400; root.userData = anim; return root;
  };
  const kick = () => { try { T.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 2000); else window.addEventListener('load', () => setTimeout(kick, 2000));
})();
</script>
