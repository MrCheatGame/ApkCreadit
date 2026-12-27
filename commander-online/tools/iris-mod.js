<script id="iris-mod">
// ============================================================================
//  🇩🇪 IRIS-T SLM — پدافند میان‌برد آلمان
//  مدل: models/iris.glb ، ساخته‌شده با tools/make-iris.py
//  استقرار: جک‌ها بیرون و پایین ← دکل‌های تلسکوپی آنتن بالا ← رادار از روی شاسی بالا می‌رود، عمود می‌شود و می‌چرخد
//  ← لانچر ۸تایی با جک هیدرولیک عمود می‌شود. پیش از حرکت همه برعکس جمع می‌شوند.
//  شلیک: پرتاب عمودی داغ با شعله و دود ← پیچش تند به سمت هدف ← جدا شدن پوستهٔ دماغه.
// ============================================================================
(function () {
  'use strict';
  const T = window.IRIS3D = { tpl: null, loading: null, FOLD: 3.2, GAP: 0.55, LIFE: 3.4 };
  const K = 21, ZC = 0.056;                          // طول خودرو ≈ ۲۴ واحد
  const HINGE = [0, 0.205, -0.5], MUZ = 0.406;       // لولا ، فاصلهٔ لولا تا دهانه
  const CELL = i => [[-0.096, -0.038, 0.043, 0.101][i % 4], i < 4 ? 0.294 : 0.341];   // دهانه‌ها در حالت خوابیده
  const ORDER = [0, 3, 5, 6];
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/iris-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_IRIS ? ok(b64ToArrayBuffer(window.MODEL3D_B64_IRIS)) : no(new Error('iris-data')); s.onerror = () => no(new Error('iris-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/iris.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.15; m.roughness = 0.85;
          if (m.map) { m.color.setScalar(1.35); m.emissive.set(0x12170f); }
        });
        return T.tpl = scene;
      }).catch(e => { console.error('[iris] model', e); T.loading = null; return null; });
  };

  const basic = (c, o, add) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  let GEO = null;
  const geos = () => GEO || (GEO = {
    dart: keep(new THREE.CylinderGeometry(0.014, 0.017, 0.3, 10)), boost: keep(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 12)),
    nose: keep(new THREE.ConeGeometry(0.014, 0.09, 10)), fin: keep(new THREE.BoxGeometry(0.085, 0.05, 0.004)),
    flame: keep(new THREE.ConeGeometry(0.035, 0.4, 12, 1, true).rotateX(Math.PI).translate(0, -0.2, 0)),
    puff: keep(new THREE.IcosahedronGeometry(1, 1)), disc: keep(new THREE.PlaneGeometry(0.042, 0.038).rotateX(-Math.PI / 2)),
    lid: keep(new THREE.BoxGeometry(0.05, 0.043, 0.006)), pole: keep(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0)), box: keep(new THREE.BoxGeometry(1, 1, 1)), lamp: keep(new THREE.SphereGeometry(0.012, 8, 6))
  });
  function missile() {
    const g = geos(), mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), white = mat(0xd9dde0), dark = mat(0x2f353b), band = mat(0xd9b31a);
    const fins = (y, k) => { const a = new THREE.Mesh(g.fin, dark), b = a.clone(); a.position.y = b.position.y = y; b.rotation.y = Math.PI / 2; a.scale.setScalar(k); b.scale.setScalar(k); return [a, b]; };
    const flame = (y, s) => { const f = new THREE.Group(); const o = new THREE.Mesh(g.flame, basic(0xff7a22, 0.85, true)), c = new THREE.Mesh(g.flame, basic(0xfff4cf, 0.95, true)); c.scale.set(0.5, 0.6, 0.5); f.add(o, c); f.position.y = y; f.scale.setScalar(s); return f; };
    const m = new THREE.Group();
    const body = new THREE.Mesh(g.dart, white), ring = new THREE.Mesh(g.dart, band); ring.scale.set(1.1, 0.07, 1.1); ring.position.y = 0.07;
    const seeker = new THREE.Mesh(g.lamp, dark); seeker.position.y = 0.152; seeker.scale.setScalar(1.15);
    // پوستهٔ دونیمهٔ دماغه که در پرواز جدا می‌شود
    const shells = [-1, 1].map(s => { const n = new THREE.Mesh(g.nose, white); n.position.set(s * 0.003, 0.195, 0); n.userData.s = s; return n; });
    m.add(body, ring, seeker, ...shells, ...fins(-0.11, 0.9), ...fins(0.02, 0.6));
    const f1 = flame(-0.16, 1.4); m.add(f1);
    return { m, shells, f1 };
  }
  // مسیر Aster نسبت به دهانه (واحد مدل): شتاب تند عمودی، سپس پیچش تند رو به جلو
  const SEP = 1.15;                                    // لحظهٔ جدا شدن پوستهٔ دماغه
  const tiltAt = t => 1.4 * smooth((t - 0.5) / 0.55);
  function path(t) {
    let y = -0.2, z = 0; const n = 30, h = t / n;
    for (let i = 0; i < n; i++) { const s = (i + 0.5) * h, v = 0.6 + 3.6 * s, a = tiltAt(s); y += Math.cos(a) * v * h; z += Math.sin(a) * v * h; }
    return { y, z, tilt: tiltAt(t) };
  }

  function radarTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d');
    x.fillStyle = '#2c342c'; x.fillRect(0, 0, 256, 160);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) { x.fillStyle = (i + j) % 2 ? '#7d867a' : '#8b9487'; x.fillRect(8 + i * 20, 10 + j * 20, 18, 18); x.fillStyle = '#4a5247'; x.fillRect(15 + i * 20, 17 + j * 20, 4, 4); }
    const t = new THREE.CanvasTexture(c); return t;
  }
  let RTEX = null;

  // a=0 جمع (حرکت)، a=1 مستقر و آماده
  T.make = function () {
    const g = geos(), root = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true);
    S.scale.setScalar(K); S.position.z = -ZC * K; S.add(inner); root.add(S);
    const find = n => inner.getObjectByName(n);
    const std = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r == null ? 0.75 : r, metalness: m || 0.1 });
    const green = std(0x55663a), dgreen = std(0x333f24), steel = std(0xbfc6cd, 0.35, 0.4), black = std(0x181a1b);
    const box = (w, h, d, mat, x, y, z, to) => { const m = new THREE.Mesh(g.box, mat); m.scale.set(w, h, d); m.position.set(x, y, z); (to || inner).add(m); return m; };
    const pole = (r, mat, x, y, z, to) => { const m = new THREE.Mesh(g.pole, mat); m.position.set(x, y, z); m.scale.set(r, 0.01, r); (to || inner).add(m); return m; };
    const rack = new THREE.Group(); rack.position.set(...HINGE); inner.add(rack);
    const launcher = find('launcher'); launcher.position.set(0, 0, 0); rack.add(launcher);
    // درپوش و دهانهٔ هر قوطی
    const lids = [], holes = [];
    for (let i = 0; i < 8; i++) {
      const [x, y] = CELL(i), ry = y - HINGE[1];
      const h = new THREE.Mesh(g.disc, new THREE.MeshBasicMaterial({ color: 0x050607 })); h.rotation.x = Math.PI / 2; h.position.set(x, ry, MUZ + 0.002); h.visible = false; rack.add(h); holes.push(h);
      const l = new THREE.Mesh(g.lid, dgreen); rack.add(l); lids.push(l); l.userData.p0 = new THREE.Vector3(x, ry, MUZ + 0.004); l.position.copy(l.userData.p0);
    }
    // جک‌های تعادل
    const jacks = [];
    for (const z of [-0.455, 0.065]) for (const s of [-1, 1]) {
      const beam = box(0.1, 0.028, 0.032, dgreen, s * 0.08, 0.135, z), leg = pole(0.016, green, 0, 0, z), rod = pole(0.009, steel, 0, 0, z), pad = pole(0.034, black, 0, 0, z);
      jacks.push({ s, beam, leg, rod, pad });
    }
    // دکل‌های تلسکوپی آنتن با کابل فنری
    const helix = k => { const pts = []; for (let i = 0; i <= 160; i++) { const u = i / 160, a = u * Math.PI * 2 * 9; pts.push(new THREE.Vector3(Math.cos(a) * k, u, Math.sin(a) * k)); } return keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.0022, 5)); };
    const ants = [['ant_a', 0.15], ['ant_b', 0.11]].map(([n, h]) => {
      const o = find(n), y0 = o.position.y, x = o.position.x, z = o.position.z;
      const low = pole(0.011, dgreen, x, y0 - 0.03, z), high = pole(0.0065, steel, x, y0 - 0.02, z);
      const cable = new THREE.Mesh(helix(0.019), black); cable.position.set(x, y0, z); inner.add(cable);
      return { o, y0, h, low, high, cable };
    });
    // رادار دوار روی سکوی جلوی ماژول میانی
    const RZ = 0.2, RY = 0.172;
    box(0.11, 0.022, 0.1, dgreen, 0, RY, RZ);
    const m1 = pole(0.024, green, 0, RY, RZ), m2 = pole(0.017, steel, 0, RY, RZ), m3 = pole(0.012, steel, 0, RY, RZ);
    const head = new THREE.Group(), tilt = new THREE.Group(); inner.add(head); head.add(tilt);
    box(0.05, 0.022, 0.05, dgreen, 0, -0.006, 0, head);
    RTEX = RTEX || radarTexture();
    box(0.172, 0.112, 0.024, green, 0, 0.066, 0, tilt);
    const face = new THREE.Mesh(g.box, new THREE.MeshStandardMaterial({ map: RTEX, roughness: 0.55, emissive: 0x151a14 })); face.scale.set(0.158, 0.098, 0.004); face.position.set(0, 0.066, 0.0135); tilt.add(face);
    for (let i = 0; i < 6; i++) box(0.006, 0.09, 0.012, dgreen, -0.06 + i * 0.024, 0.066, -0.017, tilt);   // پره‌های خنک‌کننده
    box(0.15, 0.012, 0.016, black, 0, 0.13, 0, tilt);                                                      // آنتن شناسایی دوست/دشمن
    const beacon = new THREE.Mesh(g.lamp, basic(0xff2a1a, 0)); beacon.position.set(0.078, 0.142, 0); tilt.add(beacon);
    // پرتو پویش رادار
    const fan = keep(new THREE.CircleGeometry(0.62, 24, -Math.PI / 2 - 0.2, 0.4).rotateX(-Math.PI / 2));
    const beam = new THREE.Mesh(fan, basic(0x5affc0, 0, true)); beam.material.side = THREE.DoubleSide; beam.rotation.x = -0.12; beam.position.set(0, 0.07, 0.02); head.add(beam);
    // پمپ هیدرولیک: دو جک سه‌مرحله‌ای زیر لانچر
    const hyd = [-0.075, 0.075].map(x => ({ x, p: [[0.017, green], [0.012, steel], [0.008, steel]].map(([r, m]) => ({ m: pole(r, m, x, 0, 0), r })) }));
    // چراغ گردان کابین
    const lamp = new THREE.Mesh(g.lamp, basic(0xff8a00, 0)); lamp.position.set(-0.07, 0.385, 0.5); lamp.scale.setScalar(1.7); inner.add(lamp);
    const L = { a: 0, t: -1, shown: -1, lastFire: 0, shots: [] };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    let yaw = 0, last = performance.now() / 1000;
    function pose(clock) {
      const a = L.a, out = smooth(a / 0.14), down = smooth((a - 0.1) / 0.16), tall = smooth((a - 0.18) / 0.26),
        rise = smooth((a - 0.22) / 0.3), stand = smooth((a - 0.4) / 0.18), up = smooth((a - 0.45) / 0.55);
      const dt = Math.min(0.1, Math.max(0, clock - last)); last = clock;
      for (const j of jacks) {
        const x = j.s * (0.128 + 0.062 * out), foot = 0.085 * (1 - down);
        j.beam.position.x = x - j.s * 0.05; j.leg.position.set(x, 0.09, j.leg.position.z); j.leg.scale.y = 0.065;
        j.rod.position.set(x, foot, j.rod.position.z); j.rod.scale.y = Math.max(0.01, 0.1 - foot);
        j.pad.position.set(x, foot, j.pad.position.z); j.pad.scale.y = 0.012;
      }
      for (const t of ants) {
        const h = t.h * tall; t.o.position.y = t.y0 + h;
        t.low.scale.y = 0.03 + h * 0.55; t.high.scale.y = 0.02 + h; t.cable.scale.y = Math.max(0.001, h); t.cable.visible = h > 0.01;
      }
      const H = 0.03 + 0.3 * rise;
      m1.scale.y = Math.min(H, 0.12); m2.scale.y = Math.min(H, 0.23); m3.scale.y = H;
      head.position.set(0, RY + H + 0.012, RZ - 0.0);
      tilt.rotation.x = -Math.PI / 2 * (1 - stand) - 0.2 * stand;
      tilt.position.z = 0.055 * (1 - stand);
      // چرخش رادار پس از استقرار؛ هنگام جمع شدن به رو‌به‌جلو برمی‌گردد
      if (a > 0.62) yaw = (yaw + dt * 2.4) % (Math.PI * 2);
      else { if (yaw > Math.PI) yaw -= Math.PI * 2; yaw *= Math.max(0, 1 - dt * 9); if (a < 0.45) yaw = 0; }
      head.rotation.y = yaw;
      beam.material.opacity = a >= 1 ? 0.13 + 0.04 * Math.sin(clock * 5) : 0;
      beacon.material.opacity = a > 0.55 && (clock * 1.6) % 1 < 0.25 ? 1 : 0;
      rack.rotation.x = -up * Math.PI / 2; rack.updateMatrix();
      for (const c of hyd) {
        A.set(c.x, 0.175, -0.355); B.set(c.x, 0.022, 0.215).applyMatrix4(rack.matrix);
        D.subVectors(B, A); const len = D.length(); D.normalize();
        c.p.forEach((s, i) => { s.m.position.copy(A); s.m.quaternion.setFromUnitVectors(UP, D); s.m.scale.set(s.r, len * [0.42, 0.72, 1][i], s.r); s.m.visible = a > 0.46; });
      }
      const moving = a > 0 && a < 1;
      lamp.material.opacity = moving && (clock * 3.5) % 1 < 0.45 ? 1 : 0;
    }
    function clear() {
      for (const s of L.shots) { S.remove(s.g); s.g.traverse(o => { if (o.material) o.material.dispose(); }); }
      L.shots = []; L.t = -1; lids.forEach(l => { l.visible = true; l.position.copy(l.userData.p0); l.rotation.set(0, 0, 0); }); holes.forEach(h => h.visible = false);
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
      const lid = lids[s.cell], p0 = lid.userData.p0; holes[s.cell].visible = true; lid.visible = t < 0.6;
      lid.position.set(p0.x + ((s.cell % 4) - 1.5) * 0.35 * t, p0.y - 0.3 * t, p0.z + 1.4 * t - 1.6 * t * t); lid.rotation.set(t * 14, t * 9, 0);
      const P = path(t), M = s.M, flick = 0.85 + 0.15 * Math.sin(t * 75), sep = t > SEP;
      M.m.visible = t < 2.2; M.m.position.set(0, P.y, P.z); M.m.rotation.x = P.tilt;
      M.f1.scale.set(1.4 * flick, 1.6 * flick, 1.4 * flick);
      const d = Math.max(0, t - SEP);
      M.shells.forEach(n => { const k = n.userData.s; n.visible = d < 0.5; n.position.set(k * (0.003 + 0.28 * d), 0.195 - 0.6 * d * d - 0.3 * d, 0); n.rotation.z = -k * d * 7; });
      // درخشش پرتاب و لحظهٔ جدایش
      const f0 = t / 0.3, f1 = (t - SEP) / 0.2;
      if (f0 < 1) { s.flash.material.opacity = 0.95 * (1 - f0); s.flash.position.set(0, 0.03, 0); s.flash.scale.setScalar(0.06 + 0.16 * f0); }
      else if (f1 > 0 && f1 < 1) { const q = path(SEP); s.flash.material.opacity = 0.55 * (1 - f1); s.flash.position.set(0, q.y + 0.18 * Math.cos(q.tilt), q.z + 0.18 * Math.sin(q.tilt)); s.flash.scale.setScalar(0.02 + 0.05 * f1); }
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
        const q = path(born), u = age / 1.4, thin = born > SEP ? 0.7 : 1;
        p.material.opacity = 0.72 * thin * clamp(1 - u) * clamp(age * 14);
        p.position.set(Math.sin(i * 7.3) * 0.04 * u, q.y - 0.24 * Math.cos(q.tilt), q.z - 0.24 * Math.sin(q.tilt) + Math.cos(i * 5.1) * 0.04 * u);
        p.scale.setScalar((0.03 + 0.09 * u) * thin);
      });
    }
    L.fire = () => { L.a = 1; clear(); pose(performance.now() / 1000); L.t = 0; L.shots = ORDER.map((_, n) => addShot(n)); };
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
    const mk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 1.1), new THREE.MeshBasicMaterial({ color: team })); mk.position.set(0, 8.6, 10); root.add(mk);
    anim.s400 = m.userData.s400; root.userData = anim; return root;
  };
  const kick = () => { try { T.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 2000); else window.addEventListener('load', () => setTimeout(kick, 2000));
})();
</script>
