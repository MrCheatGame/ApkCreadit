<script id="hq9-mod">
// ============================================================================
//  🇨🇳 HQ-9B — سامانهٔ پدافند دوربرد چین (مدل: models/hq9.glb ، ساخته‌شده با tools/make-hq9.py)
//  باز شدن: جک‌ها پایین ← لانچر ۵ لوله‌ای با بازوی هیدرولیک عمود می‌شود ← چراغ‌ها. پیش از حرکت برعکس.
//  شلیک: درپوش لوله می‌پرد ← پرتاب سرد ← روشن شدن موتور ← چرخش به سمت هدف با رد دود.
// ============================================================================
(function () {
  'use strict';
  const T = window.HQ93D = { tpl: null, loading: null, FOLD: 2.2, GAP: 0.55, LIFE: 3.2 };
  const K = 21.5;                                   // طول خودرو ≈ ۲۴ واحد (هم‌اندازهٔ S-400)
  const HINGE = [0, 0.19, -0.5], SLIDE = 0.12;
  const AXES = [[0.26, -0.118], [0.26, 0], [0.26, 0.12], [0.342, -0.056], [0.342, 0.056]];   // (y, x) لوله‌ها در حالت خوابیده
  const ORDER = [3, 4, 0, 2];                       // ترتیب شلیک رگبار
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/hq9-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_HQ9 ? ok(b64ToArrayBuffer(window.MODEL3D_B64_HQ9)) : no(new Error('hq9-data')); s.onerror = () => no(new Error('hq9-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/hq9.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.15; m.roughness = 0.85;
          if (m.map) { m.color.setScalar(1.2); m.emissive.set(0x10150d); }
        });
        return T.tpl = scene;
      }).catch(e => { console.error('[hq9] model', e); T.loading = null; return null; });
  };

  const basic = (c, o, add) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  let GEO = null;
  const geos = () => GEO || (GEO = {
    body: keep(new THREE.CylinderGeometry(0.036, 0.036, 0.46, 12)), nose: keep(new THREE.ConeGeometry(0.036, 0.14, 12)),
    fin: keep(new THREE.BoxGeometry(0.15, 0.07, 0.006)), flame: keep(new THREE.ConeGeometry(0.05, 0.42, 12, 1, true).rotateX(Math.PI).translate(0, -0.21, 0)),
    puff: keep(new THREE.IcosahedronGeometry(1, 1)), disc: keep(new THREE.CircleGeometry(0.045, 18).rotateX(-Math.PI / 2)), lamp: keep(new THREE.SphereGeometry(0.014, 8, 6))
  });
  function missile() {
    const g = geos(), m = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.7 });
    const b = new THREE.Mesh(g.body, white), n = new THREE.Mesh(g.nose, dark); n.position.y = 0.3;
    const f1 = new THREE.Mesh(g.fin, dark), f2 = f1.clone(); f1.position.y = f2.position.y = -0.18; f2.rotation.y = Math.PI / 2;
    const outer = new THREE.Mesh(g.flame, basic(0xff6a1f, 0.85, true)), core = new THREE.Mesh(g.flame, basic(0xfff3c4, 0.95, true));
    outer.position.y = core.position.y = -0.23; core.scale.set(0.5, 0.6, 0.5);
    m.add(b, n, f1, f2, outer, core); m.userData = { outer, core }; return m;
  }
  // مسیر موشک نسبت به دهانهٔ لوله (واحد مدل): پرتاب سرد، سپس شتاب و خم شدن رو به جلو
  const EJ = 0.55;
  function path(t) {
    if (t < EJ) { const u = t / EJ; return { y: -0.2 + 0.75 * (1 - (1 - u) * (1 - u)), z: 0, tilt: 0 }; }
    let y = 0.55, z = 0, tilt = 0; const tau = t - EJ, n = 24, h = tau / n;
    for (let i = 0; i < n; i++) { const s = (i + 0.5) * h; tilt = 1.25 * smooth(s / 1.5); const v = 0.25 + 5.5 * s; y += Math.cos(tilt) * v * h; z += Math.sin(tilt) * v * h; }
    return { y, z, tilt: 1.25 * smooth(tau / 1.5) };
  }

  // a=0 جمع (حرکت)، a=1 لانچر عمود و آماده
  T.make = function () {
    const g = geos(), root = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true);
    S.scale.setScalar(K); S.add(inner); root.add(S);
    const find = n => inner.getObjectByName(n);
    const rack = new THREE.Group(); rack.position.set(...HINGE); inner.add(rack);
    const launcher = find('launcher'); launcher.position.set(0, 0, 0); rack.add(launcher);
    const lids = AXES.map((_, i) => { const l = find('lid_' + i); l.position.set(0, 0, 0); rack.add(l); return l; });
    const jacks = [0, 1, 2, 3].map(i => { const j = find('jack_' + i); j.userData.y0 = j.position.y; return j; });
    // دهانهٔ تاریک لوله‌ها پس از پریدن درپوش
    const holes = AXES.map(([ay, ax]) => { const d = new THREE.Mesh(g.disc, new THREE.MeshBasicMaterial({ color: 0x07090b })); d.rotation.x = Math.PI / 2; d.position.set(ax, ay - HINGE[1], 0.612); d.visible = false; rack.add(d); return d; });
    // بازوی هیدرولیک (سیلندر + میله)
    const rodGeo = keep(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0));
    const rams = [-0.09, 0.09].map(x => {
      const cyl = new THREE.Mesh(rodGeo, new THREE.MeshStandardMaterial({ color: 0x55663a, roughness: 0.7 })), rod = new THREE.Mesh(rodGeo, new THREE.MeshStandardMaterial({ color: 0xc3cad2, roughness: 0.35, metalness: 0.4 }));
      inner.add(cyl, rod); return { x, cyl, rod };
    });
    const lamps = [-0.065, 0.065].map(x => { const l = new THREE.Mesh(g.lamp, basic(0xff2a2a, 0)); l.position.set(x, 0.325, 0.47); l.scale.setScalar(1.6); inner.add(l); return l; });
    const L = { a: 0, t: -1, shown: -1, lastFire: 0, shots: [] };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
    function pose(clock) {
      const jk = smooth(L.a / 0.28), up = smooth((L.a - 0.2) / 0.8);
      jacks.forEach(j => { j.position.y = j.userData.y0 + (1 - jk) * 0.032; });
      rack.rotation.x = -up * Math.PI / 2; rack.position.set(HINGE[0], HINGE[1] - SLIDE * smooth((up - 0.45) / 0.55), HINGE[2]);
      rack.updateMatrix();
      for (const r of rams) {
        A.set(r.x, 0.165, -0.2); B.set(r.x, 0, 0.3).applyMatrix4(rack.matrix);   // پایه روی شاسی ← زیر لانچر
        D.subVectors(B, A); const len = D.length(); D.normalize();
        for (const [m, rad, f] of [[r.cyl, 0.017, 0.58], [r.rod, 0.01, 1]]) { m.position.copy(A); m.quaternion.setFromUnitVectors(UP, D); m.scale.set(rad, len * f, rad); m.visible = L.a > 0.22; }
      }
      const ready = L.a >= 1;
      lamps.forEach((l, i) => { l.material.opacity = (ready || (L.a > 0 && L.a < 1)) && ((clock * (ready ? 1.2 : 4) + i * 0.5) % 1) < 0.45 ? 1 : 0; });
    }
    function clear() {
      for (const s of L.shots) { S.remove(s.g); s.g.traverse(o => { if (o.material) o.material.dispose(); }); }
      L.shots = []; L.t = -1; lids.forEach(l => { l.visible = true; l.position.set(0, 0, 0); }); holes.forEach(h => h.visible = false);
    }
    function addShot(n) {
      const tube = ORDER[n], [ay, ax] = AXES[tube], grp = new THREE.Group(), m = missile(); grp.add(m);
      const smoke = []; for (let i = 0; i < 22; i++) { const p = new THREE.Mesh(g.puff, basic(0xd8d5cf, 0)); grp.add(p); smoke.push(p); }
      const gas = []; for (let i = 0; i < 9; i++) { const p = new THREE.Mesh(g.puff, basic(0xbdb6aa, 0)); grp.add(p); gas.push(p); }
      const flash = new THREE.Mesh(g.puff, basic(0xffa53a, 0, true)); grp.add(flash);
      grp.position.set(ax, HINGE[1] + 0.65 - SLIDE, HINGE[2] - (ay - HINGE[1])); S.add(grp);
      return { n, tube, g: grp, m, smoke, gas, flash };
    }
    function drawShot(s, t) {
      s.g.visible = t >= 0; if (t < 0) return;
      // درپوش
      const lid = lids[s.tube]; holes[s.tube].visible = true; lid.visible = t < 0.5;
      lid.position.set((s.tube - 2) * 0.12 * t, -0.25 * t, t * 1.3);
      const P = path(t);
      s.m.visible = t > 0.08 && t < 2.3; s.m.position.set(0, P.y, P.z); s.m.rotation.x = P.tilt;
      const lit = t >= EJ, flick = 0.85 + 0.15 * Math.sin(t * 70);
      s.m.userData.outer.visible = s.m.userData.core.visible = lit;
      s.m.userData.outer.scale.set(flick, (0.5 + clamp((t - EJ) * 2)) * flick, flick);
      // فلاش روشن شدن موتور
      const fl = (t - EJ) / 0.28; s.flash.material.opacity = fl > 0 && fl < 1 ? 0.95 * (1 - fl) : 0; s.flash.position.set(0, 0.4, 0); s.flash.scale.setScalar(0.06 + 0.22 * clamp(fl));
      // گاز پرتاب سرد دور دهانه
      s.gas.forEach((p, i) => {
        const u = t / 1.1, an = i * 2.4;
        p.material.opacity = u < 1 ? 0.75 * (1 - u) : 0; p.position.set(Math.cos(an) * u * 0.22, 0.03 + (i % 3) * 0.06 * u, Math.sin(an) * u * 0.22); p.scale.setScalar(0.03 + 0.09 * u);
      });
      // رد دود پشت موشک
      s.smoke.forEach((p, i) => {
        const born = EJ + i * 0.065, age = t - born;
        if (age < 0 || born > 2.0) { p.material.opacity = 0; return; }
        const q = path(born), u = age / 1.5;
        p.material.opacity = 0.7 * clamp(1 - u) * clamp(age * 12);
        p.position.set(Math.sin(i * 7.3) * 0.05 * u, q.y - 0.3 * Math.cos(q.tilt) + u * 0.08, q.z - 0.3 * Math.sin(q.tilt) + Math.cos(i * 5.1) * 0.05 * u);
        p.scale.setScalar(0.035 + 0.11 * u + (i < 3 ? 0.08 * u : 0));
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
        if (L.t > (ORDER.length - 1) * T.GAP + T.LIFE) clear();   // بارگیری دوباره
      }
    };
    pose(0);
    root.userData = { s400: L };   // حلقهٔ رندر بازی همان رابط S-400 را صدا می‌زند
    return root;
  };
  T.build = function (root, anim, team) {
    const m = T.make(); root.add(m);
    const mk = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 1.2), new THREE.MeshBasicMaterial({ color: team })); mk.position.set(0, 7.1, 9.6); root.add(mk);   // نوار رنگ تیم روی کابین
    anim.s400 = m.userData.s400; root.userData = anim; return root;
  };
  T.makePreview = function () {
    const m = T.make(), L = m.userData.s400; let last = null, fired = false;
    m.userData.tick = t => {
      const dt = last == null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t;
      const ph = t % 11, open = ph < 9;
      if (ph < 2.4) fired = false; else if (open && !fired && L.a >= 1) { fired = true; L.fire(); }
      L.update(open, dt, 1);
    };
    return m;
  };
  const kick = () => { try { T.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 2000); else window.addEventListener('load', () => setTimeout(kick, 2000));
})();
</script>
