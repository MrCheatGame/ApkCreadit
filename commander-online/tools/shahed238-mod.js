<script id="shahed238-mod">
// ============================================================================
//  🇮🇷 Shahed-238 — پهپاد انتحاری جت و رادارگریز ایران (مدل: models/shahed238.glb ، ساخته‌شده با tools/make-shahed238.py)
//  پرواز: برخاستن از پایگاه پهپادی با بوستر ← روشن شدن موتور جت ← اوج‌گیری تند ← کروز پنهان (محو شدن از رادار) ← چرخش و شیرجهٔ عمودی.
// ============================================================================
(function () {
  'use strict';
  const T = window.SHAHED238 = { tpl: null, loading: null };
  const K = 20, ZC = 0.165, YC = 0.085;            // طول ≈ ۱۸٫۶ ، دهانهٔ بال ≈ ۱۶٫۶ واحد
  const TAIL = (-0.3 - ZC) * K;                    // دهانهٔ اگزوز
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const keep = g => { g.dispose = () => { }; return g; };
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/shahed238-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_SHAHED238 ? ok(b64ToArrayBuffer(window.MODEL3D_B64_SHAHED238)) : no(new Error('shahed238-data')); s.onerror = () => no(new Error('shahed238-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/shahed238.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.25; m.roughness = 0.6;
          if (m.map) { m.color.setScalar(1.3); m.emissive.set(0x1b2028); }
        });
        return T.tpl = scene;
      }).catch(e => { console.error('[shahed238] model', e); T.loading = null; return null; });
  };

  const basic = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  let GEO = null;
  const geos = () => GEO || (GEO = {
    tube: keep(new THREE.CylinderGeometry(0.7, 0.7, 6, 10).rotateX(Math.PI / 2)),
    flame: keep(new THREE.ConeGeometry(0.75, 7, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3.5)),
    ring: keep(new THREE.TorusGeometry(9, 0.22, 6, 40))
  });
  function flame(c1, c2) {
    const g = new THREE.Group(), o = new THREE.Mesh(geos().flame, basic(c1, 0.8)), i = new THREE.Mesh(geos().flame, basic(c2, 0.95));
    i.scale.set(0.5, 0.5, 0.6); g.add(o, i); return g;
  }
  // مدل + شعلهٔ جت (مشترک بین حمله و پیش‌نمایش فروشگاه)
  function craft() {
    const body = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true);
    S.scale.setScalar(K); S.position.set(0, -YC * K, -ZC * K); S.add(inner); body.add(S);
    const jet = flame(0x3b82f6, 0xffe0b0); jet.position.set(0, -0.05, TAIL); body.add(jet);
    return { body, inner, jet };
  }
  T.make = function () {
    const root = new THREE.Group(), c = craft(); root.add(c.body); c.body.position.y = 6;
    root.userData = { flame: c.jet, fly: 1 }; return root;
  };
  T.build = function (g) {
    const c = craft(), mats = [];
    c.inner.traverse(o => { if (!o.isMesh) return; o.material = o.material.clone(); delete o.material.userData._shared; o.material.transparent = true; mats.push(o.material); });
    // بوستر برخاست زیر شکم
    const booster = new THREE.Group(), tube = new THREE.Mesh(geos().tube, new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.6 })), bf = flame(0xff7a1a, 0xfff1c2);
    bf.position.z = -3; booster.add(tube, bf); booster.position.set(0, -2.4, -4); c.body.add(booster);
    // حلقهٔ «پنهان‌کاری»: لحظهٔ محو شدن از رادار
    const ring = new THREE.Mesh(geos().ring, basic(0x22d3ee, 0)); c.body.add(ring);
    c.body.scale.setScalar(1.25); g.add(c.body);
    g.userData.shahed238 = { body: c.body, jet: c.jet, mats, booster, bf, ring };
  };
  function puff(x, y, z, r, color, op, dur) {
    if (animations.length > 300) return;
    const m = makePuffMesh(x, y, z, r, color, op);
    animations.push({ type: 'puff3d', x, y, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.08, vz: (Math.random() - 0.5) * 0.3, r, p: 0, dur, delay: 0, mesh: m });
  }

  // مسیر: v از ۰ تا ۱ ؛ ۰٫۱ اول روی محوطهٔ پایگاه
  T.flight = function (a, p0, p1) {
    const S = a.mesh.userData.shahed238;
    if (!a.shPrep) { a.shPrep = true; a.dur = Math.max(a.dur, 200) + 90; }
    const v = clamp(a.p / a.dur), w = clamp((v - 0.1) / 0.9);
    const dx = a.tx - a.fx, dz = a.ty - a.fy, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
    const y0 = HEX_HEIGHT + 10, cy = HEX_HEIGHT + 66, end = HEX_HEIGHT + 3, A = 0.3, C = 0.24, D = 0.8;
    const sOf = q => q < A ? q * q / (A * (2 - A)) : (2 * q - A) / (2 - A);
    const at = (s, out) => {
      let y;
      if (s < C) { const u = 1 - s / C; y = y0 + (cy - y0) * (1 - u * u); }
      else if (s < D) y = cy;
      else { const d = (s - D) / (1 - D); y = cy + Math.sin(clamp(d * 2.5) * Math.PI) * 9 - (cy - end) * d * d * d; }
      // مانور فرار از رادار: زیگزاگ
      const side = Math.sin((s - C) / (D - C) * Math.PI * 3) * 7 * smooth((s - C) / 0.12) * smooth((D - s) / 0.12);
      return out.set(a.fx + dx * s - uz * side, y, a.fy + dz * s + ux * side);
    };
    const s = sOf(w), h = 0.006;
    at(s, p0);
    if (s < C * 0.9) {
      const pitch = 0.3 + 0.35 * Math.sin(clamp(s / (C * 0.9)) * Math.PI);
      const k = smooth((s / (C * 0.9) - 0.6) / 0.4), q = at(Math.min(1, s + h), new THREE.Vector3()).sub(p0).normalize();
      p1.set(ux * Math.cos(pitch), Math.sin(pitch), uz * Math.cos(pitch)).lerp(q, k).normalize().add(p0);
    } else if (s > 1 - h) at(s - h, p1).sub(p0).negate().add(p0);
    else at(s + h, p1);

    // موتور جت: روشن شدن، پس‌سوز در اوج‌گیری و شیرجه
    const spool = smooth(v / 0.1), boostFx = v < 0.3 || s > D, fl = (0.85 + Math.random() * 0.3) * spool;
    S.jet.scale.set(fl, fl, fl * (boostFx ? 1.5 : 0.9));
    // بوستر
    const fire = v > 0.07 && v < 0.24, d = clamp((v - 0.24) / 0.13);
    S.bf.visible = fire; S.bf.scale.set(1, 1, 0.9 + Math.random() * 0.5);
    S.booster.visible = v < 0.37;
    S.booster.position.set(0, -2.4 - 24 * d * d, -4 - 16 * d); S.booster.rotation.x = d * 4;
    // رادارگریزی: در کروز نیمه‌محو می‌شود
    const hide = smooth((s - C) / 0.08) * smooth((D - s) / 0.08), op = 1 - hide * (0.55 + 0.08 * Math.sin(a.p * 0.5));
    for (const m of S.mats) m.opacity = op;
    const rk = clamp((s - C) / 0.14);
    S.ring.material.opacity = rk > 0 && rk < 1 ? 0.8 * (1 - rk) : 0; S.ring.scale.setScalar(0.3 + rk * 1.4);
    // غلت: کج شدن در زیگزاگ و یک دور کامل پیش از شیرجه
    const bank = s > C && s < D ? Math.cos((s - C) / (D - C) * Math.PI * 3) * 0.5 * smooth((s - C) / 0.12) * smooth((D - s) / 0.12) : 0;
    S.body.rotation.z = bank + smooth((s - D) / 0.12) * Math.PI * 2;

    if (typeof SETTINGS === 'undefined' || SETTINGS.heavyFx !== false) {
      const f = Math.min(1, window._fr || 1);
      if (fire && Math.random() < 0.9 * f) puff(p0.x - ux * 12, p0.y - 4, p0.z - uz * 12, 2.8, Math.random() < 0.3 ? '#fdba74' : '#d6d3d1', 0.7, 46);
      else if (s > C * 0.8 && Math.random() < (s > D ? 0.8 : 0.3 * (1 - hide * 0.7)) * f) puff(p0.x - ux * 12, p0.y, p0.z - uz * 12, s > D ? 1.3 : 0.7, s > D ? '#fb923c' : '#cbd5e1', 0.4, 26);
    }
    return v;
  };
  const kick = () => { try { T.load(); } catch (e) { console.error('[shahed238]', e); } };
  if (document.readyState === 'complete') setTimeout(kick, 1800); else window.addEventListener('load', () => setTimeout(kick, 1800));
})();
</script>
