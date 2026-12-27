<script id="shahed-mod">
// ============================================================================
//  🇮🇷 Shahed-136 — پهپاد انتحاری دوربرد ایران (مدل: models/shahed.glb ، ساخته‌شده با tools/make-shahed.py)
//  پرواز: برخاستن از پایگاه پهپادی (بدون لانچر) ← روشن شدن بوستر با دود ← جدا شدن بوستر ← پرواز ملخی با تکان‌های ملایم ← شیرجهٔ تند روی هدف.
// ============================================================================
(function () {
  'use strict';
  const T = window.SHAHED = { tpl: null, loading: null };
  const K = 20, ZC = 0.29;                         // طول ≈ ۱۹ ، دهانهٔ بال ≈ ۱۵٫۶ واحد
  const keep = g => { g.dispose = () => { }; return g; };
  const clamp = x => x < 0 ? 0 : (x > 1 ? 1 : x), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const b64 = () => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'models/shahed-data.js?v=1';
    s.onload = () => window.MODEL3D_B64_SHAHED ? ok(b64ToArrayBuffer(window.MODEL3D_B64_SHAHED)) : no(new Error('shahed-data')); s.onerror = () => no(new Error('shahed-data.js'));
    document.head.appendChild(s);
  });
  T.load = function () {
    if (T.loading) return T.loading;
    if (!window.THREE || !THREE.GLTFLoader) return Promise.resolve(null);
    return T.loading = fetch('models/shahed.glb?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(b64)
      .then(buf => new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', g => ok(g.scene), no)))
      .then(scene => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.geometry.dispose = () => { }; o.frustumCulled = false;
          const m = o.material; m.userData._shared = true; m.side = THREE.DoubleSide; m.metalness = 0.15; m.roughness = 0.8;
          if (m.map) { m.color.setScalar(0.95); m.emissive.set(0x15171a); }
        });
        return T.tpl = scene;
      }).catch(e => { console.error('[shahed] model', e); T.loading = null; return null; });
  };

  const basic = (c, o, add) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const solid = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.2 });
  let GEO = null;
  const geos = () => GEO || (GEO = {
    tube: keep(new THREE.CylinderGeometry(0.75, 0.75, 6, 10).rotateX(Math.PI / 2)),
    flame: keep(new THREE.ConeGeometry(0.85, 7, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3.5)),
    disc: keep(new THREE.CircleGeometry(3.4, 24))
  });

  T.build = function (g) {
    const gg = geos(), body = new THREE.Group(), S = new THREE.Group(), inner = T.tpl.clone(true);
    S.scale.setScalar(K); S.position.z = -ZC * K; S.position.y = -0.085 * K; S.add(inner); body.add(S);
    const prop = inner.getObjectByName('prop');
    const blur = new THREE.Mesh(gg.disc, basic(0xd9a066, 0)); blur.position.set(0, 0, (-0.165 - ZC) * K); body.add(blur);
    // بوستر پرتاب زیر دم
    const booster = new THREE.Group(), tube = new THREE.Mesh(gg.tube, solid(0x3b4252));
    const f1 = new THREE.Mesh(gg.flame, basic(0xff7a1a, 0.85, true)), f2 = new THREE.Mesh(gg.flame, basic(0xfff1c2, 0.95, true)); f2.scale.set(0.5, 0.5, 0.6);
    f1.position.z = f2.position.z = -3; booster.add(tube, f1, f2); booster.position.set(0, -1.9, -5); body.add(booster);
    body.scale.setScalar(1.25); g.add(body);
    g.userData.shahed = { body, prop, blur, booster, f1, f2, last: 0 };
  };

  function puff(x, y, z, r, color, op, dur) {
    if (animations.length > 300) return;
    const m = makePuffMesh(x, y, z, r, color, op);
    animations.push({ type: 'puff3d', x, y, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.08, vz: (Math.random() - 0.5) * 0.3, r, p: 0, dur, delay: 0, mesh: m });
  }

  // مسیر: v از ۰ تا ۱ ؛ ۰٫۱ اول روی سکو
  T.flight = function (a, p0, p1) {
    const S = a.mesh.userData.shahed;
    if (!a.shPrep) { a.shPrep = true; a.dur = Math.max(a.dur, 200) + 130; }
    const v = clamp(a.p / a.dur), w = clamp((v - 0.1) / 0.9);
    const dx = a.tx - a.fx, dz = a.ty - a.fy, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
    const y0 = HEX_HEIGHT + 10, cy = HEX_HEIGHT + 46, end = HEX_HEIGHT + 3, A = 0.2, C = 0.22, D = 0.78;
    const sOf = q => q < A ? q * q / (A * (2 - A)) : (2 * q - A) / (2 - A);
    const at = (s, out) => {
      let y;
      if (s < C) { const u = 1 - s / C; y = y0 + (cy - y0) * (1 - u * u); }
      else if (s < D) y = cy + Math.sin((s - C) * 38) * 1.2 * smooth((s - C) / 0.1) * smooth((D - s) / 0.1);
      else { const d = (s - D) / (1 - D); y = cy + Math.sin(clamp(d * 3) * Math.PI) * 5 - (cy - end) * d * d; }
      const side = Math.sin(s * Math.PI * 4) * 4 * smooth((s - C) / 0.15) * smooth((D - s) / 0.15);
      return out.set(a.fx + dx * s - uz * side, y, a.fy + dz * s + ux * side);
    };
    const s = sOf(w), h = 0.006;
    at(s, p0);
    if (s < C * 0.9) {                                            // روی پایگاه و هنگام اوج‌گیری: دماغه رو به بالا
      const pitch = 0.35 + 0.15 * Math.sin(clamp(s / (C * 0.9)) * Math.PI);
      const k = smooth((s / (C * 0.9) - 0.6) / 0.4), q = at(Math.min(1, s + h), new THREE.Vector3()).sub(p0).normalize();
      p1.set(ux * Math.cos(pitch), Math.sin(pitch), uz * Math.cos(pitch)).lerp(q, k).normalize().add(p0);
    } else if (s > 1 - h) { at(s - h, p1).sub(p0).negate().add(p0); }
    else at(s + h, p1);
    if (v < 0.1) p0.x += Math.sin(a.p * 2.3) * 0.12 * smooth(v / 0.06);

    // ملخ
    const spin = smooth(v / 0.08), now = a.p;
    S.prop.rotation.z += (now - S.last) * 1.7 * spin; S.last = now;
    S.blur.material.opacity = 0.22 * spin;
    // بوستر: روشن، سپس جدا شدن و سقوط
    const fire = v > 0.06 && v < 0.27, fl = 0.8 + Math.random() * 0.5;
    S.f1.visible = S.f2.visible = fire; S.f1.scale.set(fl, fl, fl * 1.2);
    const d = clamp((v - 0.27) / 0.13);
    S.booster.visible = v < 0.4;
    S.booster.position.set(0, -1.9 - 24 * d * d, -5 - 16 * d); S.booster.rotation.x = d * 4;
    // کج شدن بدنه هنگام مانور
    S.body.rotation.z = s > C && s < D ? Math.cos(s * Math.PI * 4) * 0.22 * smooth((s - C) / 0.15) * smooth((D - s) / 0.15) : 0;

    if (typeof SETTINGS === 'undefined' || SETTINGS.heavyFx !== false) {
      const f = Math.min(1, window._fr || 1);
      if (fire && Math.random() < 0.9 * f) puff(p0.x - ux * 12, p0.y - 4, p0.z - uz * 12, 2.6, Math.random() < 0.3 ? '#fdba74' : '#d6d3d1', 0.7, 46);
      else if (s > C && Math.random() < (s > D ? 0.55 : 0.14) * f) puff(p0.x - ux * 11, p0.y, p0.z - uz * 11, 0.7, '#cbd5e1', 0.35, 26);
    }
    return v;
  };
  const kick = () => { try { T.load(); } catch (e) { console.error('[shahed]', e); } };
  if (document.readyState === 'complete') setTimeout(kick, 1800); else window.addEventListener('load', () => setTimeout(kick, 1800));
})();
</script>
