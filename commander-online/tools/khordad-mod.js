<script id="khordad-mod">
// ============================================================================
//  🇮🇷 سامانهٔ ۱۵ خرداد — پدافند میان‌برد ارتش ایران (پایگاه نظامی سطح ۲)
//  مدل: models/khordad.glb ، سبک‌شده با tools/make-khordad.py ؛ انیمیشن‌های جک، لانچر، درپوش و شلیک از خودِ مدل است.
//  رادار آرایه‌فازی تاشوی روی کابین در بازی اضافه شده است.
// ============================================================================
(function () {
  'use strict';
  const T = window.KHORDAD3D = { tpl: null, clips: null, loading: null, FOLD: 2.8 };
  const LEN = 24, RATE = 2.2, SKIP = 0.8;                 // طول خودرو در بازی ، سرعت پخش شلیک
  const LAUNCH = [1.0, 3.2, 5.4, 7.6];                    // لحظهٔ خروج موشک‌ها در انیمیشن
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const basic = (c, o, add) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/khordad-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_KHORDAD ? ok(b64ToArrayBuffer(window.MODEL3D_B64_KHORDAD)) : no(new Error('khordad-data')); s.onerror = () => no(new Error('khordad-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/khordad.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', ok, no)))
      .then(gltf => {
        gltf.scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; o.castShadow = o.receiveShadow = !m.transparent;
          if (m.transparent) m.depthWrite = false;
          if (!m.userData.lit) { m.userData.lit = 1; m.metalness = Math.min(m.metalness, 0.3); m.roughness = Math.max(m.roughness, 0.65); if (m.map && !m.transparent && m.name !== 'decal') { m.color.setRGB(0.97, 0.99, 1); m.emissive.set(0x0b0d0e); } }
        });
        T.clips = {};
        for (const c of gltf.animations) T.clips[c.name.slice(0, 2)] = c;
        return T.tpl = gltf.scene;
      }).catch(e => { console.error('[khordad] model', e); T.loading = null; return null; });
  };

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
    const root = new THREE.Group(); root.position.set(0, 0.248, 0.41); root.scale.setScalar(0.74);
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

  // a=0 جمع (حرکت)، a=1 جک‌ها پایین، لانچر بالا، درپوش‌ها باز و رادار در حال چرخش
  T.make = function () {
    const root = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true); S.add(inner); root.add(S);
    inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner.getObjectByName('body')), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), k = LEN / size.z;
    S.scale.setScalar(k); S.position.set(-c.x * k, 0, -c.z * k);
    const truck = inner.getObjectByName('Khordad15'), R = radar(); truck.add(R.root);
    const mixer = new THREE.AnimationMixer(inner), act = {};
    for (const n of ['02', '03', '04']) { const a = mixer.clipAction(T.clips[n]); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); a.paused = true; a.setEffectiveWeight(0); act[n] = a; }
    // شعلهٔ پرنور پشت هر موشک (روی شعلهٔ خود مدل)
    const cone = keep(new THREE.ConeGeometry(0.022, 0.3, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.15));
    const flames = [0, 1, 2, 3].map(i => {
      const g = new THREE.Group(), o = new THREE.Mesh(cone, basic(0xff7a22, 0.85, true)), core = new THREE.Mesh(cone, basic(0xfff4cf, 0.95, true));
      core.scale.set(0.5, 0.5, 0.6); g.add(o, core); g.position.copy(inner.getObjectByName('flame' + i).position); g.visible = false; inner.getObjectByName('missile' + i).add(g); return g;
    });
    const L = { a: 0, t: -1, lastFire: 0, scan: 0 };
    let prev = null;
    function pose(clock) {
      const dt = prev == null ? 0 : Math.min(0.1, Math.max(0, clock - prev)); prev = clock;
      const use = L.t >= 0 ? '04' : (L.a < 0.25 ? '02' : '03');
      for (const n in act) act[n].setEffectiveWeight(n === use ? 1 : 0);
      act['02'].time = clamp(L.a / 0.25) * 3.6; act['03'].time = clamp((L.a - 0.25) / 0.75) * 7.8;
      act['04'].time = L.t >= 0 ? Math.min(13, SKIP + L.t * RATE) : 0;
      mixer.update(0);
      flames.forEach((f, i) => { const u = act['04'].time - LAUNCH[i]; f.visible = L.t >= 0 && u > 0 && u < 2.4; if (f.visible) { const k = 0.85 + 0.2 * Math.sin(clock * 70 + i * 2); f.scale.set(k, k, clamp(0.25 + u * 1.5) * k); } });
      const lift = smooth((L.a - 0.1) / 0.3), tilt = smooth((L.a - 0.3) / 0.35);
      R.post.position.y = 0.085 * lift; R.hinge.rotation.x = -1.36 * tilt;
      L.scan = clamp(L.scan + (L.a >= 1 ? dt * 0.8 : -dt * 3));
      R.yaw.rotation.y = Math.sin(clock * 0.9) * 1.15 * smooth(L.scan);
      R.waves.forEach((w, i) => { const u = (clock * 0.45 + i / 3) % 1; w.material.opacity = 0.34 * (1 - u) * smooth(L.scan); w.scale.setScalar(0.12 + 0.55 * u); });
    }
    L.fire = () => { L.a = 1; L.t = 0; };
    // wantOpen: یگان ایستاده است؛ dt به ثانیه
    L.update = function (wantOpen, dt, speed) {
      const goal = wantOpen ? 1 : 0, step = dt * speed / T.FOLD;
      if (!wantOpen) L.t = -1;
      if (L.a !== goal) L.a = goal > L.a ? Math.min(goal, L.a + step) : Math.max(goal, L.a - step);
      S.position.y = 0;
      if (L.t >= 0) {
        L.t += dt * speed;
        const ct = SKIP + L.t * RATE;
        for (const at of LAUNCH) { const u = ct - at; if (u > 0 && u < 0.8) S.position.y += Math.sin(u * 30) * 0.18 * (1 - u / 0.8); }   // لرزش هنگام پرتاب
        if (ct > 13) L.t = -1;
      }
      pose(performance.now() / 1000);
    };
    pose(0);
    root.userData = { s400: L };   // حلقهٔ رندر بازی همان رابط S-400 را صدا می‌زند
    return root;
  };
  T.build = function (root, anim, team) {
    const m = T.make(); root.add(m);
    const mk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.5), new THREE.MeshBasicMaterial({ color: team })); mk.position.set(0, 3.1, 12.4); root.add(mk);
    anim.s400 = m.userData.s400; root.userData = anim; return root;
  };
  const kick = () => { try { T.load(); } catch (e) { } };
  if (document.readyState === 'complete') setTimeout(kick, 2000); else window.addEventListener('load', () => setTimeout(kick, 2000));
})();
</script>
