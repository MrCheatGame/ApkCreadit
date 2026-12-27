<script id="bavar-mod">
// ============================================================================
//  🇮🇷 باور ۳۷۳ — پدافند دوربرد ارتش ایران (فروشگاه + پایگاه نظامی سطح ۳)
//  مدل: models/bavar.glb ، ساخته‌شده با tools/make-bavar.py
//  باز شدن: جک‌ها پایین ← دکل رادار بالا و آنتن آرایه‌فازی باز و چرخان ← لانچر ۴ قوطی عمود. پیش از حرکت برعکس.
//  شلیک صیاد-۴: درپوش پرتاب می‌شود، پرتاب عمودی با شعله و دود، سپس پیچش به سمت هدف.
// ============================================================================
(function () {
  'use strict';
  const T = window.BAVAR3D = { tpl: null, loading: null, FOLD: 2.8, GAP: 0.75, LIFE: 3.4 };
  const K = 21.5, ZC = -0.01;                        // طول خودرو ≈ ۲۴ واحد
  const HINGE = [0, 0.18, -0.41], MUZ = 0.477;       // لولا ، فاصلهٔ لولا تا دهانه
  const CELL = i => [i % 2 ? 0.073 : -0.073, i < 2 ? 0.271 : 0.364];   // (x, y) دهانه‌ها در حالت خوابیده
  const ORDER = [2, 3];
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/bavar-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_BAVAR ? ok(b64ToArrayBuffer(window.MODEL3D_B64_BAVAR)) : no(new Error('bavar-data')); s.onerror = () => no(new Error('bavar-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/bavar.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.15; m.roughness = 0.85;
          if (m.map) { m.color.setScalar(1.12); m.emissive.set(0x14100a); }
        });
        return T.tpl = scene;
      }).catch(e => { console.error('[bavar] model', e); T.loading = null; return null; });
  };

  const basic = (c, o, add) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  let GEO = null;
  const geos = () => GEO || (GEO = {
    dart: keep(new THREE.CylinderGeometry(0.014, 0.017, 0.3, 10)), boost: keep(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 12)),
    nose: keep(new THREE.ConeGeometry(0.014, 0.09, 10)), fin: keep(new THREE.BoxGeometry(0.085, 0.05, 0.004)),
    flame: keep(new THREE.ConeGeometry(0.035, 0.4, 12, 1, true).rotateX(Math.PI).translate(0, -0.2, 0)),
    puff: keep(new THREE.IcosahedronGeometry(1, 1)), disc: keep(new THREE.PlaneGeometry(0.044, 0.044).rotateX(-Math.PI / 2)), lid: keep(new THREE.BoxGeometry(0.084, 0.076, 0.008)), lamp: keep(new THREE.SphereGeometry(0.012, 8, 6))
  });
  function missile() {
    const g = geos(), mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), white = mat(0xe9ecee), dark = mat(0x41484f), band = mat(0xd9731a);
    const fins = (y, k) => { const a = new THREE.Mesh(g.fin, dark), b = a.clone(); a.position.y = b.position.y = y; b.rotation.y = Math.PI / 2; a.scale.setScalar(k); b.scale.setScalar(k); return [a, b]; };
    const flame = (y, s) => { const f = new THREE.Group(); const o = new THREE.Mesh(g.flame, basic(0xff7a22, 0.85, true)), c = new THREE.Mesh(g.flame, basic(0xfff4cf, 0.95, true)); c.scale.set(0.5, 0.6, 0.5); f.add(o, c); f.position.y = y; f.scale.setScalar(s); return f; };
    const m = new THREE.Group(), body = new THREE.Group();
    const tube = new THREE.Mesh(g.boost, white); tube.scale.set(1.15, 2.3, 1.15);
    const tip = new THREE.Mesh(g.nose, white); tip.scale.set(2.05, 1.3, 2.05); tip.position.y = 0.288;
    const ring = (y, c) => { const r = new THREE.Mesh(g.boost, mat(c)); r.scale.set(1.19, 0.11, 1.19); r.position.y = y; return r; };
    body.add(tube, tip, ring(0.11, 0x0d8c3d), ring(0.08, 0xd9151c), ...fins(-0.18, 1.1), ...fins(0.02, 0.8));
    const f1 = flame(-0.23, 1.7); m.add(body, f1);
    return { m, f1 };
  }
  // مسیر صیاد نسبت به دهانه (واحد مدل): شتاب تند عمودی، سپس پیچش تند رو به جلو
  const tiltAt = t => 1.4 * smooth((t - 0.6) / 0.65);
  function path(t) {
    let y = -0.24, z = 0; const n = 30, h = t / n;
    for (let i = 0; i < n; i++) { const s = (i + 0.5) * h, v = 0.45 + 3.4 * s, a = tiltAt(s); y += Math.cos(a) * v * h; z += Math.sin(a) * v * h; }
    return { y, z, tilt: tiltAt(t) };
  }

  // رادار آرایه‌فازی تاشو روی سقف کابین
  function radarFace() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d');
    x.fillStyle = '#6d6444'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#2f3226'; x.fillRect(14, 14, 228, 164);
    for (let j = 0; j < 13; j++) for (let i = 0; i < 19; i++) { x.fillStyle = '#b9b08a'; x.beginPath(); x.arc(24 + i * 11.6 + (j % 2) * 5, 23 + j * 12, 3.4, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  let RM = null;
  function radar() {
    const mats = RM || (RM = (() => {
      const std = (o) => { const m = new THREE.MeshStandardMaterial(o); m.userData._shared = true; m.dispose = () => { }; return m; };
      return { sand: std({ color: 0xbfa577, roughness: 0.8 }), brown: std({ color: 0x7c6040, roughness: 0.8 }), steel: std({ color: 0x8f949a, roughness: 0.4, metalness: 0.4 }), face: std({ map: radarFace(), roughness: 0.7 }) };
    })());
    const box = (w, h, d, m, x, y, z, p) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    const cylinder = (r, h, m, y, p) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m); o.position.y = y; p.add(o); return o; };
    const root = new THREE.Group(); root.position.set(0, 0.418, 0.405);
    const post = new THREE.Group(); root.add(post); cylinder(0.02, 0.1, mats.steel, -0.05, post);
    const yaw = new THREE.Group(); post.add(yaw); cylinder(0.055, 0.022, mats.brown, 0.01, yaw);
    const hinge = new THREE.Group(); hinge.position.set(0, 0.032, -0.085); yaw.add(hinge);
    const panel = new THREE.Group(); hinge.add(panel);
    box(0.27, 0.026, 0.2, mats.sand, 0, 0, 0.1, panel);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.255, 0.188), mats.face); face.rotation.x = Math.PI / 2; face.position.set(0, -0.0138, 0.1); panel.add(face);
    for (const x of [-0.09, 0, 0.09]) box(0.014, 0.012, 0.18, mats.brown, x, 0.018, 0.1, panel);
    box(0.2, 0.02, 0.022, mats.brown, 0, 0, 0.214, panel);                  // آنتن شناسایی لبهٔ بالا
    box(0.03, 0.03, 0.03, mats.brown, -0.1, 0, 0, hinge); box(0.03, 0.03, 0.03, mats.brown, 0.1, 0, 0, hinge);
    // حلقه‌های موج رادار
    const ringGeo = keep(new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2));
    const waves = [0, 1, 2].map(() => { const w = new THREE.Mesh(ringGeo, basic(0x6dffa8, 0, true)); w.material.side = THREE.DoubleSide; w.position.y = 0.11; root.add(w); return w; });
    for (const x of [-0.075, 0.075]) box(0.022, 0.014, 0.11, mats.brown, x, 0.022, -0.045, yaw);   // بازوهای نگهدارندهٔ آنتن
    return { root, post, yaw, hinge, waves };
  }

  // a=0 جمع (حرکت)، a=1 لانچر عمود و آماده
  T.make = function () {
    const g = geos(), root = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true);
    S.scale.setScalar(K); S.position.z = -ZC * K; S.add(inner); root.add(S);
    const find = n => inner.getObjectByName(n);
    const rack = new THREE.Group(); rack.position.set(...HINGE); inner.add(rack);
    const launcher = find('launcher'); launcher.position.set(0, 0, 0); rack.add(launcher);
    const jacks = [0, 1, 2, 3].map(i => { const j = find('jack_' + i); j.userData.p0 = j.position.clone(); j.userData.s = i % 2 ? 1 : -1; return j; });
    const R = radar(); inner.add(R.root);
    const lidMat = () => new THREE.MeshStandardMaterial({ color: 0xa98d62, roughness: 0.8 });
    const lids = [], holes = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = CELL(i);
      const d = new THREE.Mesh(g.disc, new THREE.MeshBasicMaterial({ color: 0x07090b })); d.scale.set(1.75, 1, 1.6); d.rotation.x = Math.PI / 2; d.position.set(x, y - HINGE[1], MUZ + 0.004); d.visible = false; rack.add(d); holes.push(d);
      const l = new THREE.Mesh(g.lid, lidMat()); l.position.set(x, y - HINGE[1], MUZ + 0.008); l.visible = false; rack.add(l); lids.push(l);
    }
    const rodGeo = keep(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0));
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xc3cad2, roughness: 0.35, metalness: 0.4 }), cylMat = new THREE.MeshStandardMaterial({ color: 0x8b7047, roughness: 0.7 });
    const rams = [-0.098, 0.098].map(x => { const c = new THREE.Mesh(rodGeo, cylMat), r = new THREE.Mesh(rodGeo, rodMat); inner.add(c, r); return { x, c, r }; });
    // چراغ گردان کابین
    const lamp = new THREE.Mesh(g.lamp, basic(0xff8a00, 0)); lamp.position.set(-0.1, 0.41, 0.515); lamp.scale.setScalar(1.6); inner.add(lamp);
    const L = { a: 0, t: -1, shown: -1, lastFire: 0, shots: [], scan: 0 };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    let prev = null;
    function pose(clock) {
      const out = smooth(L.a / 0.14), down = smooth((L.a - 0.08) / 0.16), lift = smooth((L.a - 0.14) / 0.24), tilt = smooth((L.a - 0.34) / 0.26), up = smooth((L.a - 0.36) / 0.64);
      const dt = prev == null ? 0 : Math.min(0.1, Math.max(0, clock - prev)); prev = clock;
      for (const j of jacks) { const p = j.userData.p0; j.position.set(p.x - j.userData.s * 0.022 * (1 - out) + j.userData.s * 0.016 * out, p.y + 0.012 - 0.034 * down, p.z); }
      R.post.position.y = 0.085 * lift; R.hinge.rotation.x = -1.36 * tilt;
      // اسکن: آنتن فقط وقتی کامل باز است می‌چرخد و پیش از بسته شدن به جلو برمی‌گردد
      L.scan = clamp(L.scan + (L.a >= 1 ? dt * 0.8 : -dt * 3));
      R.yaw.rotation.y = Math.sin(clock * 0.9) * 1.15 * smooth(L.scan);
      R.waves.forEach((w, i) => { const u = (clock * 0.45 + i / 3) % 1; w.material.opacity = 0.34 * (1 - u) * smooth(L.scan); w.scale.setScalar(0.12 + 0.55 * u); });
      rack.rotation.x = -up * Math.PI / 2; rack.updateMatrix();
      for (const m of rams) {
        A.set(m.x, 0.165, -0.17); B.set(m.x, 0.042, 0.2).applyMatrix4(rack.matrix); B.x = m.x;
        D.subVectors(B, A); const len = D.length(); D.normalize();
        for (const [o, rad, f] of [[m.c, 0.014, 0.6], [m.r, 0.008, 1]]) { o.position.copy(A); o.quaternion.setFromUnitVectors(UP, D); o.scale.set(rad, len * f, rad); o.visible = up > 0.02; }
      }
      const moving = L.a > 0 && L.a < 1;
      lamp.material.opacity = (moving || L.a >= 1) && ((clock * (moving ? 3.5 : 1)) % 1) < 0.45 ? 1 : 0;
    }
    function clear() {
      for (const s of L.shots) { S.remove(s.g); s.g.traverse(o => { if (o.material) o.material.dispose(); }); }
      L.shots = []; L.t = -1; lids.forEach(l => l.visible = false); holes.forEach(h => h.visible = false); S.position.y = 0;
    }
    function addShot(n) {
      const cell = ORDER[n], [x, y] = CELL(cell), grp = new THREE.Group(), M = missile(); grp.add(M.m);
      const make = (k, c, add) => { const a = []; for (let i = 0; i < k; i++) { const p = new THREE.Mesh(g.puff, basic(c, 0, add)); grp.add(p); a.push(p); } return a; };
      const smoke = make(44, 0xdcd9d2), cloud = make(14, 0xc4bcae), flash = make(1, 0xffa53a, true)[0];
      const top = [x, HINGE[1] + MUZ, HINGE[2] - (y - HINGE[1])];
      grp.position.set(...top); S.add(grp);
      return { n, cell, g: grp, M, smoke, cloud, flash, top };
    }
    function drawShot(s, t) {
      s.g.visible = t >= 0; if (t < 0) return;
      const lid = lids[s.cell], [lx, ly] = CELL(s.cell); holes[s.cell].visible = true; lid.visible = t < 0.55;
      lid.position.set(lx * (1 + 3 * t), ly - HINGE[1] - 0.25 * t, MUZ + 0.01 + 0.9 * t); lid.rotation.set(t * 11, t * 6, 0);
      const P = path(t), M = s.M, flick = 0.85 + 0.15 * Math.sin(t * 75);
      M.m.visible = t < 2.3; M.m.position.set(0, P.y, P.z); M.m.rotation.x = P.tilt;
      M.f1.scale.set(1.8 * flick, Math.min(2.1, Math.max(0.3, (P.y - 0.23 + MUZ) / 0.4)) * flick, 1.8 * flick);   // شعله داخل قوطی می‌ماند
      const f0 = t / 0.35;
      if (f0 < 1) { s.flash.material.opacity = 0.95 * (1 - f0); s.flash.position.set(0, 0.03, 0); s.flash.scale.setScalar(0.07 + 0.18 * f0); }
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
        const born = 0.04 + i * 0.045, age = t - born;
        if (age < 0) { p.material.opacity = 0; return; }
        const q = path(born), u = age / 1.4, thin = 1;
        p.material.opacity = 0.55 * thin * clamp(1 - u) * clamp(age * 14);
        p.position.set(Math.sin(i * 7.3) * 0.04 * u, q.y - 0.42 * Math.cos(q.tilt), q.z - 0.42 * Math.sin(q.tilt) + Math.cos(i * 5.1) * 0.04 * u);
        p.scale.setScalar((0.04 + 0.1 * u) * thin);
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
        // لرزش خودرو هنگام خروج موشک
        S.position.y = L.shots.reduce((a, q) => { const u = L.t - q.n * T.GAP; return a + (u > 0 && u < 0.45 ? Math.sin(u * 70) * 0.16 * (1 - u / 0.45) : 0); }, 0);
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
    const mk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.5), new THREE.MeshBasicMaterial({ color: team })); mk.position.set(0, 3.1, 12.3); root.add(mk);
    anim.s400 = m.userData.s400; root.userData = anim; return root;
  };
  T.makePreview = function () {
    const m = T.make(), L = m.userData.s400; let last = null, fired = false;
    m.userData.tick = t => {
      const dt = last == null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t;
      const ph = t % 13, open = ph < 10.8;
      if (ph < 3) fired = false; else if (ph > 4.6 && !fired && L.a >= 1) { fired = true; L.fire(); }
      L.update(open, dt, 1);
    };
    return m;
  };
  const kick = () => { try { T.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 2000); else window.addEventListener('load', () => setTimeout(kick, 2000));
})();
</script>
