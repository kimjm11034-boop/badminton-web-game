// Production 3D + 2D Smash VFX Engine for Shuttle Park (PC Web, Mobile Web /m/, Android Capacitor App).
// Triggered exclusively on the player's PERFECT smash; renders whichever effect is equipped (default: 'arcade').
// Zero per-frame geometry/material allocations; all meshes have castShadow = false and warm up during court load.
import * as T from 'three';

const UP = new T.Vector3(0, 1, 0);
const FWD_Z = new T.Vector3(0, 0, 1);
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function makeRadialTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}
function makeStarTex(rays, inner, cIn, cOut) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  const gr = g.createRadialGradient(0, 0, 4, 0, 0, 124);
  gr.addColorStop(0, cIn); gr.addColorStop(0.42, cOut); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const r = i % 2 === 0 ? 122 : 122 * inner, a = (i / (rays * 2)) * Math.PI * 2;
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}
function makeComicStarTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  const spikes = 12;
  g.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? (i % 4 === 0 ? 116 : 94) : 44, a = (i / (spikes * 2)) * Math.PI * 2 - 0.15;
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath(); g.fillStyle = '#fef08a'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#111827'; g.stroke();
  g.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 64 : 26, a = (i / (spikes * 2)) * Math.PI * 2 + 0.1;
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath(); g.fillStyle = '#ffffff'; g.fill();
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}
function makeDiamondFlareTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  const star = (rays, len, thin, color) => {
    g.fillStyle = color; g.beginPath();
    for (let i = 0; i < rays * 2; i++) {
      const r = i % 2 === 0 ? len : thin, a = (i / (rays * 2)) * Math.PI * 2;
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  };
  star(4, 124, 14, 'rgba(56,189,248,0.65)');
  g.rotate(Math.PI / 4); star(4, 92, 11, 'rgba(232,121,249,0.65)'); g.rotate(-Math.PI / 4);
  star(4, 108, 7, '#ffffff');
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}
function makeSplatTex(fillCol, rimCol, seedOffset = 0) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  g.fillStyle = fillCol; g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const lobe = 56 + Math.sin(a * 5 + seedOffset) * 16 + Math.cos(a * 9 - seedOffset) * 12 + hash(i * 7 + seedOffset) * 14;
    if (i === 0) g.moveTo(Math.cos(a) * lobe, Math.sin(a) * lobe); else g.lineTo(Math.cos(a) * lobe, Math.sin(a) * lobe);
  }
  g.closePath(); g.fill();
  if (rimCol) { g.lineWidth = 4; g.strokeStyle = rimCol; g.stroke(); }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + hash(i * 11 + seedOffset) * 0.4;
    const d = 76 + hash(i * 19 + seedOffset) * 36, r = 4 + hash(i * 23 + seedOffset) * 9;
    g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, Math.PI * 2); g.fill();
  }
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}
function makeInkSlashTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.save(); g.translate(256, 128); g.rotate(-0.42);
  g.fillStyle = '#e11d48'; g.beginPath(); g.moveTo(-240, 0); g.quadraticCurveTo(0, -48, 240, -4); g.quadraticCurveTo(0, 32, -240, 0); g.fill();
  g.fillStyle = '#09090b'; g.beginPath(); g.moveTo(-225, 2); g.quadraticCurveTo(-20, -34, 228, -2); g.quadraticCurveTo(10, 18, -225, 2); g.fill();
  g.fillStyle = '#fde047'; g.beginPath(); g.moveTo(-160, 0); g.quadraticCurveTo(0, -10, 175, -1); g.quadraticCurveTo(0, 4, -160, 0); g.fill();
  g.fillStyle = '#09090b';
  for (let i = 0; i < 16; i++) {
    g.beginPath(); g.arc((hash(i * 5.1) - 0.5) * 360, (hash(i * 9.7) - 0.5) * 110, 3 + hash(i * 3.3) * 7, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}

export function createSmashVfx({scene, cam, canvas, mobile = false}) {
  const root = new T.Group();
  root.name = 'SmashVfxRoot';
  scene.add(root);

  // 2D overlay canvas mounted right over the WebGL court canvas (zero HTML edits needed on PC/mobile).
  const overlay = document.createElement('canvas');
  overlay.className = 'smash-fx-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '1'});
  canvas.parentElement?.insertBefore(overlay, canvas.nextSibling);
  const fxCtx = overlay.getContext('2d');
  function resizeOverlay() {
    const w = canvas.clientWidth || innerWidth || 640, h = canvas.clientHeight || innerHeight || 360;
    const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5);
    const rw = Math.round(w * dpr), rh = Math.round(h * dpr);
    if (overlay.width !== rw || overlay.height !== rh) { overlay.width = rw; overlay.height = rh; }
  }
  new ResizeObserver(resizeOverlay).observe(canvas);
  resizeOverlay();

  // Dynamic accent lights (castShadow = false!)
  const impactLight = new T.PointLight('#ffe58f', 0, 9.5, 1.6); impactLight.castShadow = false; root.add(impactLight);
  const landLight = new T.PointLight('#ffe066', 0, 7.5, 1.8); landLight.castShadow = false; root.add(landLight);

  // Shared Procedural Textures
  const tex = {
    glowWhite: makeRadialTex([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]),
    glowGold:  makeRadialTex([[0, 'rgba(255,255,245,1)'], [0.32, 'rgba(255,212,70,0.85)'], [0.7, 'rgba(255,95,120,0.35)'], [1, 'rgba(255,60,90,0)']]),
    glowCyan:  makeRadialTex([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(56,189,248,0.9)'], [0.7, 'rgba(37,99,235,0.3)'], [1, 'rgba(37,99,235,0)']]),
    glowBlaze: makeRadialTex([[0, 'rgba(255,255,230,1)'], [0.28, 'rgba(255,170,30,0.95)'], [0.62, 'rgba(239,68,68,0.55)'], [1, 'rgba(180,20,20,0)']]),
    glowMag:   makeRadialTex([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(232,121,249,0.85)'], [0.7, 'rgba(56,189,248,0.35)'], [1, 'rgba(56,189,248,0)']]),
    glowPurp:  makeRadialTex([[0, 'rgba(255,255,255,1)'], [0.28, 'rgba(168,85,247,0.92)'], [0.65, 'rgba(79,70,229,0.4)'], [1, 'rgba(79,70,229,0)']]),
    star8:     makeStarTex(8, 0.14, '#ffffff', '#ffd54f'),
    flare4:    makeStarTex(4, 0.08, '#ffffff', '#fb923c'),
    comicStar: makeComicStarTex(),
    diamond:   makeDiamondFlareTex(),
    inkSlash:  makeInkSlashTex(),
    inkBlot:   makeSplatTex('#09090b', '#e11d48', 1.2),
    paint1:    makeSplatTex('#ff3b7f', '#fde047', 4.7),
    paint2:    makeSplatTex('#fde047', '#38bdf8', 8.3),
  };

  // Scratch vectors (zero GC!)
  const _p = new T.Vector3(), _tang = new T.Vector3(), _toCam = new T.Vector3(), _side = new T.Vector3();
  const _u = new T.Vector3(), _v = new T.Vector3(), _dir = new T.Vector3(), _tmp = new T.Vector3(), _tmp2 = new T.Vector3();
  const _cH = new T.Color(), _cT = new T.Color(), _cTmp = new T.Color();
  const _qTmp = new T.Quaternion();

  // --- Ribbon Builder ---
  function makeRibbon(segments, additive = false) {
    const vertCount = (segments + 1) * 2;
    const positions = new Float32Array(vertCount * 3), colors = new Float32Array(vertCount * 3), indices = [];
    for (let i = 0; i < segments; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; indices.push(a, b, c, b, d, c); }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending, toneMapped: false
    }));
    mesh.visible = false; mesh.castShadow = false; mesh.frustumCulled = false;
    root.add(mesh);
    return {mesh, geo, positions, colors, segments};
  }
  function updateRibbon(rib, pts, count, widthFn, colHead, colTail, camPos, opacity, rainbow = false) {
    rib.mesh.visible = count >= 2 && opacity > 0.01;
    if (!rib.mesh.visible) return;
    rib.mesh.material.opacity = opacity;
    const n = rib.segments;
    _cH.set(colHead); _cT.set(colTail);
    for (let i = 0; i <= n; i++) {
      const u = i / n, idxF = u * (count - 1), i0 = Math.floor(idxF), i1 = Math.min(count - 1, i0 + 1), frac = idxF - i0;
      _p.lerpVectors(pts[i0], pts[i1], frac);
      _tang.subVectors(pts[Math.min(count - 1, i1 + 1)], pts[Math.max(0, i0 - 1)]).normalize();
      _toCam.subVectors(camPos, _p).normalize();
      _side.crossVectors(_tang, _toCam);
      if (_side.lengthSq() < 1e-5) _side.set(1, 0, 0); else _side.normalize();
      const w = widthFn(u), o = i * 6;
      rib.positions[o] = _p.x + _side.x * w; rib.positions[o + 1] = _p.y + _side.y * w; rib.positions[o + 2] = _p.z + _side.z * w;
      rib.positions[o + 3] = _p.x - _side.x * w; rib.positions[o + 4] = _p.y - _side.y * w; rib.positions[o + 5] = _p.z - _side.z * w;
      if (rainbow) _cTmp.setHSL((0.52 + u * 0.42) % 1, 0.95, 0.72);
      else _cTmp.copy(_cH).lerp(_cT, u);
      const fade = Math.pow(1 - u, 0.75);
      rib.colors[o] = _cTmp.r * fade; rib.colors[o + 1] = _cTmp.g * fade; rib.colors[o + 2] = _cTmp.b * fade;
      rib.colors[o + 3] = _cTmp.r * fade; rib.colors[o + 4] = _cTmp.g * fade; rib.colors[o + 5] = _cTmp.b * fade;
    }
    rib.geo.attributes.position.needsUpdate = true;
    rib.geo.attributes.color.needsUpdate = true;
  }

  const swingArcOuter = makeRibbon(20, false);
  const swingArcInner = makeRibbon(20, true);
  const trailOuter = makeRibbon(22, false);
  const trailInner = makeRibbon(22, true);
  const vortexRibs = [makeRibbon(24, false), makeRibbon(24, true)];
  const vortexPts = Array.from({length: 25}, () => new T.Vector3());

  // --- Sprites ---
  function makeSprite(t, additive = true) {
    const s = new T.Sprite(new T.SpriteMaterial({map: t, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, toneMapped: false}));
    s.visible = false; s.castShadow = false; root.add(s); return s;
  }
  const spCore = makeSprite(tex.glowGold, true);
  const spBurst = makeSprite(tex.star8, true);
  const spSolidBurst = makeSprite(tex.comicStar, false);
  const spHalo = makeSprite(tex.glowGold, true);

  // --- Rings (Circle + Hexagon) ---
  function makeRing(sides, innerR, outerR, color, additive = false) {
    const m = new T.Mesh(
      new T.RingGeometry(innerR, outerR, sides),
      new T.MeshBasicMaterial({color, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, toneMapped: false})
    );
    m.visible = false; m.castShadow = false; root.add(m); return m;
  }
  const ring1 = makeRing(48, 0.90, 1.0, '#fbbf24', false);
  const ring2 = makeRing(48, 0.92, 1.0, '#ff4d88', true);
  const ringDark = makeRing(48, 0.84, 1.0, '#111827', false);
  const hex1 = makeRing(6, 0.86, 1.0, '#22d3ee', false);
  const hex2 = makeRing(6, 0.90, 1.0, '#e879f9', true);
  const floorRing1 = makeRing(48, 0.84, 1.0, '#fbbf24', false);
  const floorRing2 = makeRing(48, 0.90, 1.0, '#ffffff', true);
  const floorRing3 = makeRing(48, 0.92, 1.0, '#e879f9', true);
  const floorHex1 = makeRing(6, 0.82, 1.0, '#e879f9', false);
  const floorHex2 = makeRing(6, 0.88, 1.0, '#22d3ee', true);
  const machRings = [makeRing(40, 0.89, 1.0, '#ccfbf1', false), makeRing(40, 0.89, 1.0, '#ccfbf1', false)];

  // --- Specialized Meshes (Mach Cone, Laser Beam + Pillar, Floor Glow/Decals) ---
  const machCone = new T.Mesh(
    new T.ConeGeometry(0.54, 1.45, 28, 1, true),
    new T.MeshBasicMaterial({color: '#99f6e4', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, toneMapped: false})
  );
  machCone.visible = false; machCone.castShadow = false; root.add(machCone);

  const laserOuter = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1, 10, 1, true), new T.MeshBasicMaterial({color: '#e879f9', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
  const laserCore = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1, 8, 1, true), new T.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
  const laserPillar = new T.Mesh(new T.CylinderGeometry(0.14, 0.28, 3.6, 14, 1, true), new T.MeshBasicMaterial({color: '#22d3ee', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
  for (const m of [laserOuter, laserCore, laserPillar]) { m.visible = false; m.castShadow = false; root.add(m); }

  const floorGlow = new T.Mesh(new T.CircleGeometry(1.0, 32), new T.MeshBasicMaterial({map: tex.glowBlaze, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
  floorGlow.rotation.x = -Math.PI / 2; floorGlow.visible = false; floorGlow.castShadow = false; root.add(floorGlow);

  const floorDecal1 = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), new T.MeshBasicMaterial({map: tex.inkBlot, transparent: true, opacity: 0, depthWrite: false, toneMapped: false}));
  const floorDecal2 = new T.Mesh(new T.PlaneGeometry(1.65, 1.65), new T.MeshBasicMaterial({map: tex.paint2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false}));
  for (const d of [floorDecal1, floorDecal2]) { d.rotation.x = -Math.PI / 2; d.visible = false; d.castShadow = false; root.add(d); }

  // --- 3D Billboarded Lightning Bolt Ribbons (Volt) ---
  function makeBolt(segCount, color, additive = false) {
    const pos = new Float32Array((segCount + 1) * 6), idx = [];
    for (let i = 0; i < segCount; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({color, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, toneMapped: false}));
    mesh.visible = false; mesh.castShadow = false; mesh.frustumCulled = false; root.add(mesh);
    return {mesh, geo, pos, segCount, pts: Array.from({length: segCount + 1}, () => new T.Vector3())};
  }
  const impactBolts = Array.from({length: mobile ? 5 : 7}, (_, i) => makeBolt(7, i % 2 ? '#fde047' : '#0ea5e9', false));
  const flightBolts = [makeBolt(14, '#0284c7', false), makeBolt(14, '#fef08a', true)];
  const floorBolts = Array.from({length: mobile ? 4 : 6}, (_, i) => makeBolt(6, i % 2 ? '#fef08a' : '#38bdf8', false));

  function updateBolt(bolt, start, end, jitter, seed, opacity, width, camPos) {
    bolt.mesh.visible = opacity > 0.02;
    if (!bolt.mesh.visible) return;
    bolt.mesh.material.opacity = opacity;
    _dir.subVectors(end, start); const len = _dir.length() || 1; _dir.divideScalar(len);
    _tmp.set(Math.abs(_dir.y) < 0.9 ? 0 : 1, Math.abs(_dir.y) < 0.9 ? 1 : 0, 0);
    _u.crossVectors(_dir, _tmp).normalize();
    _v.crossVectors(_dir, _u).normalize();
    for (let i = 0; i <= bolt.segCount; i++) {
      const f = i / bolt.segCount;
      bolt.pts[i].lerpVectors(start, end, f);
      if (i > 0 && i < bolt.segCount) {
        const env = Math.sin(Math.PI * f);
        bolt.pts[i].addScaledVector(_u, (hash(seed + i * 13.7) - 0.5) * 2 * jitter * env);
        bolt.pts[i].addScaledVector(_v, (hash(seed + i * 29.3 + 7) - 0.5) * 2 * jitter * env);
      }
    }
    for (let i = 0; i <= bolt.segCount; i++) {
      const f = i / bolt.segCount, p = bolt.pts[i];
      _tang.subVectors(bolt.pts[Math.min(bolt.segCount, i + 1)], bolt.pts[Math.max(0, i - 1)]).normalize();
      _toCam.subVectors(camPos, p).normalize();
      _side.crossVectors(_tang, _toCam); if (_side.lengthSq() < 1e-5) _side.set(1, 0, 0); else _side.normalize();
      const w = width * (1 - f * 0.55), o = i * 6;
      bolt.pos[o] = p.x + _side.x * w; bolt.pos[o + 1] = p.y + _side.y * w; bolt.pos[o + 2] = p.z + _side.z * w;
      bolt.pos[o + 3] = p.x - _side.x * w; bolt.pos[o + 4] = p.y - _side.y * w; bolt.pos[o + 5] = p.z - _side.z * w;
    }
    bolt.geo.attributes.position.needsUpdate = true;
  }

  // --- Shared Particle Pools (Sparks, Feathers, Droplets, Crystal Shards, Cubes, Shuttle Ghosts) ---
  const SPARK_N = mobile ? 12 : 18;
  const sparkGeo = new T.ConeGeometry(0.022, 0.24, 5);
  const sparks = Array.from({length: SPARK_N}, (_, i) => {
    const m = new T.Mesh(sparkGeo, new T.MeshBasicMaterial({color: '#fff', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
    m.visible = false; m.castShadow = false; root.add(m);
    const az = (i / SPARK_N) * Math.PI * 2 + hash(i * 3.1) * 0.4, el = (hash(i * 7.7) - 0.35) * 1.35;
    return {m, az, dir: new T.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize(), spd: 2.4 + hash(i * 11.3) * 3.4, up: 2.2 + hash(i * 8.9) * 2.5};
  });

  const FEATHER_N = mobile ? 7 : 10;
  const fShape = new T.Shape();
  fShape.moveTo(0, -0.07); fShape.quadraticCurveTo(0.036, 0, 0.018, 0.09); fShape.lineTo(0, 0.11); fShape.lineTo(-0.018, 0.09); fShape.quadraticCurveTo(-0.036, 0, 0, -0.07);
  const fGeo = new T.ShapeGeometry(fShape);
  const feathers = Array.from({length: FEATHER_N}, (_, i) => {
    const m = new T.Mesh(fGeo, new T.MeshBasicMaterial({color: '#ffffff', side: T.DoubleSide, transparent: true, opacity: 0, toneMapped: false}));
    m.visible = false; m.castShadow = false; root.add(m);
    return {m, az: (i / FEATHER_N) * Math.PI * 2 + 0.25, spd: 1.5 + hash(i * 5.3) * 1.8, up: 0.7 + hash(i * 9.1) * 1.2, spin: (hash(i * 2.7) - 0.5) * 14};
  });

  const DROP_N = mobile ? 12 : 16;
  const dropGeo = new T.SphereGeometry(0.056, 8, 6);
  const droplets = Array.from({length: DROP_N}, (_, i) => {
    const m = new T.Mesh(dropGeo, new T.MeshBasicMaterial({color: '#ff3b7f', transparent: true, opacity: 0, toneMapped: false}));
    m.visible = false; m.castShadow = false; root.add(m);
    const az = (i / DROP_N) * Math.PI * 2 + hash(i * 3.7) * 0.4, el = (hash(i * 8.1) - 0.3) * 1.3;
    return {m, az, dir: new T.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize(), spd: 2.2 + hash(i * 11.9) * 3.2, sz: 0.75 + hash(i * 5.3) * 0.85};
  });

  const SHARD_N = mobile ? 10 : 14;
  const shardGeo = new T.OctahedronGeometry(0.075, 0);
  const shards = Array.from({length: SHARD_N}, (_, i) => {
    const m = new T.Mesh(shardGeo, new T.MeshStandardMaterial({color: '#a5f3fc', emissive: '#38bdf8', emissiveIntensity: 0.75, roughness: 0.14, metalness: 0.55, transparent: true, opacity: 0}));
    m.visible = false; m.castShadow = false; root.add(m);
    const az = (i / SHARD_N) * Math.PI * 2 + hash(i * 4.3) * 0.35, el = (hash(i * 6.7) - 0.35) * 1.25;
    return {m, az, dir: new T.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize(), spd: 2.5 + hash(i * 13.1) * 3.4, spin: 8 + hash(i * 2.9) * 11};
  });

  const CUBE_N = mobile ? 9 : 12;
  const cubeGeo = new T.BoxGeometry(0.085, 0.085, 0.085);
  const cubes = Array.from({length: CUBE_N}, (_, i) => {
    const m = new T.Mesh(cubeGeo, new T.MeshBasicMaterial({color: '#e879f9', transparent: true, opacity: 0, toneMapped: false}));
    m.visible = false; m.castShadow = false; root.add(m);
    return {m, az: (i / CUBE_N) * Math.PI * 2 + hash(i * 7.1) * 0.4, r: 0.45 + hash(i * 5.9) * 1.3, up: 1.4 + hash(i * 9.7) * 2.4, spin: 5 + hash(i * 3.1) * 8};
  });

  // Shuttle & Racket Phantom Ghosts (Concept 10: Meteor)
  const ghostConeGeo = new T.ConeGeometry(0.14, 0.28, 12, 1, true);
  const shuttleGhosts = Array.from({length: 5}, (_, i) => {
    const m = new T.Mesh(ghostConeGeo, new T.MeshBasicMaterial({color: i % 2 ? '#a855f7' : '#e0f2fe', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
    m.visible = false; m.castShadow = false; root.add(m); return m;
  });
  const racketGhostGeo = new T.TorusGeometry(0.21, 0.022, 6, 20);
  const racketGhosts = Array.from({length: 4}, (_, i) => {
    const m = new T.Mesh(racketGhostGeo, new T.MeshBasicMaterial({color: i % 2 ? '#c084fc' : '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
    m.scale.set(0.84, 1.06, 1); m.visible = false; m.castShadow = false; root.add(m); return m;
  });

  // Rolling Racket-Head & Shuttle History Buffers (zero GC)
  const RACKET_HIST = 14;
  const racketHist = Array.from({length: RACKET_HIST}, () => ({t: -10, pos: new T.Vector3(), quat: new T.Quaternion()}));
  let racketIdx = 0;
  const TRAIL_MAX = 24;
  const trailBuf = Array.from({length: TRAIL_MAX}, () => ({t: -10, pos: new T.Vector3(), vel: new T.Vector3()}));
  const trailPts = Array.from({length: TRAIL_MAX}, () => new T.Vector3());
  const swingPts = Array.from({length: RACKET_HIST}, () => new T.Vector3());
  const machSpawnPos = [new T.Vector3(), new T.Vector3()];
  const machSpawned = [false, false];

  const reducedMotion = () => matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Active Smash State
  const st = {
    active: false, id: 'arcade', seq: null, startAt: -10,
    contact: new T.Vector3(), dir: new T.Vector3(0, -0.35, -0.94), land: new T.Vector3(0, 0.04, -3.5),
    landAt: -10, landed: false, flightEndAt: -10, flying: false,
    swingCount: 0, trailCount: 0, lastTrailT: -10,
    lastBall: new T.Vector3(), lastBallTime: -10,
  };
  const camOut = {shakeX: 0, shakeY: 0, punchZ: 0, fovKick: 0, exposureDelta: 0};

  function hideAll() {
    swingArcOuter.mesh.visible = swingArcInner.mesh.visible = false;
    trailOuter.mesh.visible = trailInner.mesh.visible = false;
    vortexRibs[0].mesh.visible = vortexRibs[1].mesh.visible = false;
    spCore.visible = spBurst.visible = spSolidBurst.visible = spHalo.visible = false;
    ring1.visible = ring2.visible = ringDark.visible = hex1.visible = hex2.visible = false;
    floorRing1.visible = floorRing2.visible = floorRing3.visible = floorHex1.visible = floorHex2.visible = false;
    machRings[0].visible = machRings[1].visible = machCone.visible = false;
    laserOuter.visible = laserCore.visible = laserPillar.visible = false;
    floorGlow.visible = floorDecal1.visible = floorDecal2.visible = false;
    for (const b of impactBolts) b.mesh.visible = false;
    for (const b of flightBolts) b.mesh.visible = false;
    for (const b of floorBolts) b.mesh.visible = false;
    for (const p of sparks) p.m.visible = false;
    for (const f of feathers) f.m.visible = false;
    for (const d of droplets) d.m.visible = false;
    for (const sh of shards) sh.m.visible = false;
    for (const c of cubes) c.m.visible = false;
    for (const g of shuttleGhosts) g.visible = false;
    for (const g of racketGhosts) g.visible = false;
    impactLight.intensity = 0; landLight.intensity = 0;
  }

  function recordRacket(headPos, worldQuat, now) {
    const slot = racketHist[racketIdx];
    slot.t = now; slot.pos.copy(headPos); slot.quat.copy(worldQuat);
    racketIdx = (racketIdx + 1) % RACKET_HIST;
  }

  function trigger({effectId = 'arcade', contact, vel, landing, seq, now}) {
    st.active = true; st.id = effectId || 'arcade'; st.seq = seq; st.startAt = now;
    st.contact.copy(contact);
    if (vel && vel.lengthSq() > 0.01) st.dir.copy(vel).normalize(); else st.dir.set(0, -0.32, -0.94).normalize();
    if (landing) st.land.set(landing.x, 0.04, -landing.y);
    else st.land.copy(st.contact).addScaledVector(st.dir, 6.2).setY(0.04);
    st.landed = false; st.landAt = -10; st.flying = true; st.flightEndAt = -10;
    st.trailCount = 1; trailBuf[0].t = now; trailBuf[0].pos.copy(st.contact); trailBuf[0].vel.copy(st.dir);
    st.lastTrailT = now; st.lastBall.copy(st.contact); st.lastBallTime = now;
    machSpawned[0] = machSpawned[1] = false;

    // Snapshot recent racket head positions (newest -> oldest) for authentic swing arc!
    const recent = [];
    for (let i = 0; i < RACKET_HIST; i++) {
      const h = racketHist[(racketIdx - 1 - i + RACKET_HIST) % RACKET_HIST];
      if (now - h.t <= 0.16 && h.t > 0) recent.push(h);
    }
    st.swingCount = Math.min(RACKET_HIST, recent.length);
    for (let i = 0; i < st.swingCount; i++) swingPts[i].copy(recent[i].pos);
    // Position racket ghosts immediately if meteor
    if (st.id === 'meteor') {
      for (let i = 0; i < racketGhosts.length; i++) {
        const h = recent[Math.min(recent.length - 1, i * 2 + 1)];
        if (h) { racketGhosts[i].position.copy(h.pos); racketGhosts[i].quaternion.copy(h.quat); }
      }
    }
  }

  function reset() {
    st.active = false; st.flying = false; st.landed = false;
    hideAll();
    fxCtx?.clearRect(0, 0, overlay.width, overlay.height);
  }

  function update({s, now, camPos}) {
    camOut.shakeX = camOut.shakeY = camOut.punchZ = camOut.fovKick = camOut.exposureDelta = 0;
    hideAll();
    if (!st.active) return camOut;

    const age = now - st.startAt;
    if (age < 0 || age > 1.35) { st.active = false; return camOut; }

    // Track real shuttle flight while our smash is still in flight
    const sameShot = s.phase === 'rally' && s.ball && (s.lastShot?.seq ?? null) === st.seq;
    if (st.flying) {
      if (sameShot) {
        _p.set(s.ball.x, s.ball.z, -s.ball.y);
        st.lastBall.copy(_p); st.lastBallTime = now;
        if (now - st.lastTrailT >= 0.012 || st.trailCount === 0) {
          st.lastTrailT = now;
          const cap = Math.min(TRAIL_MAX - 1, st.trailCount);
          for (let i = cap; i > 0; i--) {
            trailBuf[i].t = trailBuf[i - 1].t; trailBuf[i].pos.copy(trailBuf[i - 1].pos); trailBuf[i].vel.copy(trailBuf[i - 1].vel);
          }
          trailBuf[0].t = now; trailBuf[0].pos.copy(_p); trailBuf[0].vel.set(s.ball.vx, s.ball.vz, -s.ball.vy);
          st.trailCount = Math.min(TRAIL_MAX, st.trailCount + 1);
        }
        if (s.landing) st.land.set(s.landing.x, 0.04, -s.landing.y);
        if (!machSpawned[0] && age >= 0.09) { machSpawned[0] = true; machSpawnPos[0].copy(_p); }
        if (!machSpawned[1] && age >= 0.19) { machSpawned[1] = true; machSpawnPos[1].copy(_p); }
      } else {
        st.flying = false; st.flightEndAt = now;
        // Did our smash slam into the opponent's floor? (low y on far court z < 0, and not returned by opponent)
        const returned = s.phase === 'rally' && s.ball && (s.lastShot?.seq ?? null) !== st.seq;
        if (!returned && st.lastBall.z < -0.15 && st.lastBall.y < 1.15) {
          st.landed = true; st.landAt = now;
          st.land.set(st.lastBall.x, 0.04, st.lastBall.z);
        }
      }
    }

    // Build trail point slice (newest -> oldest, max 0.24s window)
    let tCount = 0;
    const maxSpan = st.id === 'blaze' || st.id === 'meteor' ? 0.26 : 0.20;
    for (let i = 0; i < st.trailCount; i++) {
      if (now - trailBuf[i].t <= maxSpan + 0.14) trailPts[tCount++].copy(trailBuf[i].pos);
    }
    const trailFade = st.flying ? 1 : clamp(1 - (now - st.flightEndAt) / 0.18, 0, 1);
    const arcFade = age < 0.08 ? 1 : clamp(1 - (age - 0.08) / 0.16, 0, 1);
    const landAge = st.landed ? now - st.landAt : -1;
    const cid = st.id;

    // Camera impulse (respects prefers-reduced-motion)
    const rm = reducedMotion() ? 0.25 : 1.0;
    const imp = age < 0.20 ? Math.pow(1 - age / 0.20, 1.6) : 0;
    const lnd = landAge >= 0 && landAge < 0.22 ? Math.pow(1 - landAge / 0.22, 1.6) : 0;
    let shakeAmp = imp * 0.045 + lnd * 0.03, shakeFreq = 58;
    if (cid === 'arcade') { camOut.fovKick = (imp * 2.4 + lnd * 1.0) * rm; }
    else if (cid === 'volt') { shakeAmp = imp * 0.07 + lnd * 0.045; shakeFreq = 84; camOut.fovKick = imp * 2.6 * rm; }
    else if (cid === 'comic') { shakeAmp = imp * 0.05 + lnd * 0.04; camOut.fovKick = (imp * -2.6 + lnd * 1.2) * rm; }
    else if (cid === 'sonic') { shakeAmp = imp * 0.048 + lnd * 0.035; shakeFreq = 42; camOut.fovKick = imp * 3.2 * rm; camOut.punchZ = imp * 0.14 * rm; }
    else if (cid === 'blaze') { shakeAmp = imp * 0.085 + lnd * 0.07; camOut.fovKick = (age < 0.06 ? -3.0 : imp * 3.4) * rm; camOut.exposureDelta = age < 0.20 ? -0.32 * (1 - age / 0.20) : 0; }
    else if (cid === 'laser') { shakeAmp = imp * 0.045 + lnd * 0.038; camOut.fovKick = (imp * 3.0 + lnd * 1.2) * rm; }
    else if (cid === 'ink') { shakeAmp = imp * 0.072 + lnd * 0.055; shakeFreq = 46; camOut.fovKick = (imp * -2.0 + lnd * 1.4) * rm; }
    else if (cid === 'paint') { shakeAmp = imp * 0.04 + lnd * 0.035; camOut.fovKick = imp * 2.0 * rm; }
    else if (cid === 'prism') { shakeAmp = imp * 0.055 + lnd * 0.04; shakeFreq = 80; camOut.fovKick = imp * 2.5 * rm; }
    else if (cid === 'meteor') { shakeAmp = imp * 0.08 + lnd * 0.085; camOut.fovKick = (imp * 3.4 + lnd * 2.0) * rm; camOut.exposureDelta = age < 0.22 ? -0.24 * (1 - age / 0.22) : 0; }
    shakeAmp *= rm;
    camOut.shakeX = Math.sin(age * shakeFreq * 1.1) * shakeAmp;
    camOut.shakeY = Math.cos(age * shakeFreq * 1.43) * shakeAmp;

    _qTmp.setFromUnitVectors(FWD_Z, st.dir);

    // ===== 1. ARCADE CRISP PUNCH (DEFAULT) =====
    if (cid === 'arcade') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.16 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.45), '#ff4f87', '#fbbf24', camPos, arcFade * 0.88);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.055 * Math.sin(Math.PI * u), '#ffffff', '#fde047', camPos, arcFade * 0.92);
      }
      if (age < 0.22) {
        const u = age / 0.22, pop = 1 - Math.pow(1 - Math.min(1, age / 0.045), 3);
        spBurst.visible = true; spBurst.position.copy(st.contact); spBurst.material.map = tex.star8;
        spBurst.scale.setScalar((0.45 + pop * 0.98) * (1 - u * 0.35)); spBurst.material.opacity = Math.pow(1 - u, 1.4); spBurst.material.rotation = age * 2.2;
        spCore.visible = true; spCore.position.copy(st.contact); spCore.material.map = tex.glowGold;
        spCore.scale.setScalar(1.05 * (1 - u * 0.48)); spCore.material.opacity = Math.pow(1 - u, 1.6) * 0.82;
        ring1.visible = true; ring1.position.copy(st.contact); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.16 + Math.pow(u, 0.52) * 0.96); ring1.material.color.set('#fbbf24'); ring1.material.opacity = Math.pow(1 - u, 1.7) * 0.95;
        ring2.visible = true; ring2.position.copy(st.contact).addScaledVector(st.dir, 0.20 * u); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.10 + Math.pow(u, 0.62) * 0.68); ring2.material.color.set('#ff4d88'); ring2.material.opacity = Math.pow(1 - u, 1.7) * 0.92;
        impactLight.color.set('#ffe58f'); impactLight.position.copy(st.contact); impactLight.intensity = 5.5 * (1 - u);
        for (let i = 0; i < Math.min(14, SPARK_N); i++) {
          const sp = sparks[i]; sp.m.visible = true; sp.m.position.copy(st.contact).addScaledVector(sp.dir, sp.spd * age * 0.62);
          sp.m.quaternion.setFromUnitVectors(UP, sp.dir); sp.m.scale.set(0.85, 1.15 - u * 0.7, 0.85);
          sp.m.material.color.set(i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? '#fbbf24' : '#ff4f87')); sp.m.material.opacity = Math.pow(1 - u, 1.2);
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.135 * (1 - u * 0.92), '#fbbf24', '#ff4785', camPos, trailFade * 0.92);
        updateRibbon(trailInner, trailPts, tCount, u => 0.048 * (1 - u), '#ffffff', '#fef08a', camPos, trailFade * 0.95);
        if (st.flying) { spHalo.visible = true; spHalo.position.copy(trailPts[0]); spHalo.material.map = tex.glowGold; spHalo.scale.setScalar(0.46); spHalo.material.opacity = 0.72; }
      }
      if (landAge >= 0 && landAge < 0.44) {
        const u = landAge / 0.44;
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.025, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.18 + Math.pow(u, 0.5) * 1.35); floorRing1.material.color.set('#fbbf24'); floorRing1.material.opacity = Math.pow(1 - u, 1.2) * 0.95;
        floorRing2.visible = true; floorRing2.position.set(st.land.x, 0.028, st.land.z); floorRing2.rotation.set(-Math.PI / 2, 0, 0); floorRing2.scale.setScalar(0.12 + Math.pow(u, 0.65) * 0.92); floorRing2.material.color.set('#ff4d88'); floorRing2.material.opacity = (1 - u) * 0.88;
        landLight.color.set('#fde047'); landLight.position.set(st.land.x, 0.4, st.land.z); landLight.intensity = 5.0 * (1 - u);
        for (let i = 0; i < Math.min(10, SPARK_N); i++) {
          const sp = sparks[i]; sp.m.visible = true;
          sp.m.position.set(st.land.x + Math.cos(sp.az) * sp.spd * landAge * 0.55, Math.max(0.03, sp.up * landAge * 0.65 - 4.4 * landAge * landAge), st.land.z + Math.sin(sp.az) * sp.spd * landAge * 0.55);
          sp.m.rotation.set(0, -sp.az, -0.55); sp.m.scale.set(0.9, 1.15 - u * 0.65, 0.9); sp.m.material.color.set(i % 2 ? '#ff5e8a' : '#fde047'); sp.m.material.opacity = 1 - u;
        }
      }
    }

    // ===== 2. HIGH-VOLT ELECTRIC SPARK =====
    else if (cid === 'volt') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.15 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.4), '#0284c7', '#38bdf8', camPos, arcFade * 0.88);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.048 * Math.sin(Math.PI * u), '#ffffff', '#fde047', camPos, arcFade * 0.95);
      }
      if (age < 0.24) {
        const u = age / 0.24, tick = Math.floor(age * 45);
        spCore.visible = true; spCore.position.copy(st.contact); spCore.material.map = tex.glowCyan; spCore.scale.setScalar(1.25 * (1 - u * 0.45)); spCore.material.opacity = Math.pow(1 - u, 1.4) * 0.82;
        ring1.visible = true; ring1.position.copy(st.contact); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.18 + Math.pow(u, 0.48) * 1.05); ring1.material.color.set('#0ea5e9'); ring1.material.opacity = Math.pow(1 - u, 1.6) * 0.95;
        ring2.visible = true; ring2.position.copy(st.contact); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.12 + Math.pow(u, 0.45) * 0.74); ring2.material.color.set('#fef08a'); ring2.material.opacity = Math.pow(1 - u, 1.6) * 0.9;
        for (let i = 0; i < impactBolts.length; i++) {
          const az = (i / impactBolts.length) * Math.PI * 2 + 0.3, el = (hash(i * 9.3) - 0.42) * 1.3;
          const len = (0.95 + hash(i * 4.1) * 0.95) * (0.5 + Math.min(1, u * 3.5) * 0.72);
          _tmp2.copy(st.contact).add(_tmp.set(Math.cos(az) * Math.cos(el) * len, Math.sin(el) * len, Math.sin(az) * Math.cos(el) * len));
          updateBolt(impactBolts[i], st.contact, _tmp2, 0.19, tick * 19 + i * 43, 1 - u, 0.036, camPos);
        }
        impactLight.color.set('#38bdf8'); impactLight.position.copy(st.contact); impactLight.intensity = 7.5 * (1 - u);
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.13 * (1 - u * 0.9), '#0284c7', '#1e3a8a', camPos, trailFade * 0.85);
        updateRibbon(trailInner, trailPts, tCount, u => 0.045 * (1 - u), '#ffffff', '#7dd3fc', camPos, trailFade);
        const tick = Math.floor(age * 50);
        updateBolt(flightBolts[0], trailPts[0], trailPts[tCount - 1], 0.20, tick * 23 + 5, trailFade * 0.95, 0.036, camPos);
        updateBolt(flightBolts[1], trailPts[0], trailPts[Math.floor((tCount - 1) * 0.75)], 0.15, tick * 31 + 19, trailFade * 0.9, 0.025, camPos);
        if (st.flying) { spHalo.visible = true; spHalo.position.copy(trailPts[0]); spHalo.material.map = tex.glowCyan; spHalo.scale.setScalar(0.55); spHalo.material.opacity = 0.85; }
      }
      if (landAge >= 0 && landAge < 0.46) {
        const u = landAge / 0.46, tick = Math.floor(landAge * 45);
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.025, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.22 + Math.pow(u, 0.48) * 1.48); floorRing1.material.color.set('#38bdf8'); floorRing1.material.opacity = (1 - u) * 0.95;
        floorRing2.visible = true; floorRing2.position.set(st.land.x, 0.028, st.land.z); floorRing2.rotation.set(-Math.PI / 2, 0, 0); floorRing2.scale.setScalar(0.14 + Math.pow(u, 0.6) * 0.92); floorRing2.material.color.set('#fef08a'); floorRing2.material.opacity = (1 - u) * 0.9;
        for (let i = 0; i < floorBolts.length; i++) {
          const az = (i / floorBolts.length) * Math.PI * 2 + 0.15, dist = 0.65 + Math.pow(u, 0.5) * 1.55;
          _tmp.set(st.land.x, 0.06, st.land.z); _tmp2.set(st.land.x + Math.cos(az) * dist, 0.08 + (i % 2) * 0.18, st.land.z + Math.sin(az) * dist);
          updateBolt(floorBolts[i], _tmp, _tmp2, 0.18, tick * 29 + i * 53, Math.pow(1 - u, 0.85), 0.038, camPos);
        }
        landLight.color.set('#38bdf8'); landLight.position.set(st.land.x, 0.45, st.land.z); landLight.intensity = 7.0 * (1 - u);
      }
    }

    // ===== 3. COMIC POP BURST =====
    else if (cid === 'comic') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.17 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.4), '#a3e635', '#15803d', camPos, arcFade * 0.92);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.068 * Math.sin(Math.PI * u), '#ffffff', '#fef08a', camPos, arcFade);
      }
      if (age < 0.28) {
        const u = age / 0.28, pop = u < 0.18 ? (u / 0.18) * 1.15 : (1.15 - (u - 0.18) * 0.48);
        spSolidBurst.visible = true; spSolidBurst.position.copy(st.contact); spSolidBurst.material.map = tex.comicStar;
        spSolidBurst.scale.setScalar(Math.max(0.01, pop * 1.15)); spSolidBurst.material.opacity = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35; spSolidBurst.material.rotation = 0.12 + u * 0.4;
        ringDark.visible = true; ringDark.position.copy(st.contact); ringDark.quaternion.copy(_qTmp); ringDark.scale.setScalar(0.22 + Math.pow(u, 0.55) * 1.05); ringDark.material.opacity = Math.pow(1 - u, 1.3) * 0.92;
        impactLight.color.set('#fef08a'); impactLight.position.copy(st.contact); impactLight.intensity = 4.2 * (1 - u);
      }
      if (age < 0.68) {
        const u = age / 0.68, drag = 1 - Math.exp(-3.2 * age);
        for (const f of feathers) {
          f.m.visible = true;
          f.m.position.set(st.contact.x + Math.cos(f.az) * f.spd * drag * 0.78, st.contact.y + f.up * drag * 0.58 - 0.65 * age * age, st.contact.z + Math.sin(f.az) * f.spd * drag * 0.78);
          f.m.rotation.set(age * f.spin * 0.7, f.az + age * 2.5, age * f.spin);
          f.m.scale.setScalar(1.35 * (1 - u * 0.35)); f.m.material.opacity = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35;
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.145 * (1 - u * 0.85), '#a3e635', '#eab308', camPos, trailFade * 0.94);
        updateRibbon(trailInner, trailPts, tCount, u => 0.055 * (1 - u), '#ffffff', '#fef9c3', camPos, trailFade * 0.98);
      }
      if (landAge >= 0 && landAge < 0.45) {
        const u = landAge / 0.45;
        ringDark.visible = true; ringDark.position.set(st.land.x, 0.022, st.land.z); ringDark.rotation.set(-Math.PI / 2, 0, 0); ringDark.scale.setScalar(0.24 + Math.pow(u, 0.5) * 1.32); ringDark.material.opacity = (1 - u) * 0.88;
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.028, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.18 + Math.pow(u, 0.52) * 1.15); floorRing1.material.color.set('#bef264'); floorRing1.material.opacity = (1 - u) * 0.95;
        landLight.color.set('#bef264'); landLight.position.set(st.land.x, 0.35, st.land.z); landLight.intensity = 4.2 * (1 - u);
      }
    }

    // ===== 4. MACH SONIC BOOM & AIR CUTTER =====
    else if (cid === 'sonic') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.18 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.4), '#e0fdfa', '#2dd4bf', camPos, arcFade * 0.62);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.05 * Math.sin(Math.PI * u), '#ffffff', '#ccfbf1', camPos, arcFade * 0.88);
      }
      if (age < 0.24) {
        const u = age / 0.24;
        machCone.visible = true; machCone.position.copy(st.contact).addScaledVector(st.dir, 0.28 + u * 0.95);
        machCone.quaternion.setFromUnitVectors(UP, _tmp.copy(st.dir).negate());
        machCone.scale.set(0.42 + Math.pow(u, 0.45) * 1.05, 0.72 + u * 0.85, 0.42 + Math.pow(u, 0.45) * 1.05);
        machCone.material.opacity = Math.pow(1 - u, 1.5) * 0.38;
        ring1.visible = true; ring1.position.copy(st.contact).addScaledVector(st.dir, 0.14 + u * 0.42); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.20 + Math.pow(u, 0.45) * 1.18); ring1.material.color.set('#ffffff'); ring1.material.opacity = Math.pow(1 - u, 1.7) * 0.88;
        ring2.visible = true; ring2.position.copy(st.contact).addScaledVector(st.dir, 0.38 + u * 0.65); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.14 + Math.pow(u, 0.55) * 0.76); ring2.material.color.set('#5eead4'); ring2.material.opacity = Math.pow(1 - u, 1.7) * 0.78;
        spCore.visible = true; spCore.position.copy(st.contact); spCore.material.map = tex.glowWhite; spCore.scale.setScalar(0.88 * (1 - u * 0.4)); spCore.material.opacity = Math.pow(1 - u, 1.8) * 0.72;
        impactLight.color.set('#ccfbf1'); impactLight.position.copy(st.contact); impactLight.intensity = 4.2 * (1 - u);
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.09 * (1 - u * 0.85), '#ffffff', '#5eead4', camPos, trailFade * 0.55);
        _u.crossVectors(st.dir, UP); if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0); else _u.normalize();
        _v.crossVectors(st.dir, _u).normalize();
        for (let idx = 0; idx < 2; idx++) {
          const phase = idx * Math.PI;
          for (let i = 0; i < 25; i++) {
            const u = i / 24, idxF = u * (tCount - 1), i0 = Math.floor(idxF), i1 = Math.min(tCount - 1, i0 + 1);
            vortexPts[i].lerpVectors(trailPts[i0], trailPts[i1], idxF - i0);
            const r = 0.045 + u * 0.22, ang = phase + u * Math.PI * 5.2 - age * 26;
            vortexPts[i].addScaledVector(_u, Math.cos(ang) * r).addScaledVector(_v, Math.sin(ang) * r);
          }
          updateRibbon(vortexRibs[idx], vortexPts, 25, u => 0.028 * (1 - u * 0.65), idx === 0 ? '#ffffff' : '#5eead4', '#99f6e4', camPos, trailFade * 0.76);
        }
        [0.09, 0.19].forEach((spawnT, idx) => {
          if (machSpawned[idx] && age >= spawnT && age < spawnT + 0.28) {
            const u = (age - spawnT) / 0.28, r = machRings[idx];
            r.visible = true; r.position.copy(machSpawnPos[idx]); r.quaternion.copy(_qTmp);
            r.scale.setScalar(0.14 + Math.pow(u, 0.5) * 0.68); r.material.opacity = Math.pow(1 - u, 1.5) * 0.85;
          }
        });
      }
      if (landAge >= 0 && landAge < 0.48) {
        const u = landAge / 0.48;
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.025, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.2 + Math.pow(u, 0.45) * 1.75); floorRing1.material.color.set('#e0fdfa'); floorRing1.material.opacity = (1 - u) * 0.85;
        floorRing2.visible = true; floorRing2.position.set(st.land.x, 0.028, st.land.z); floorRing2.rotation.set(-Math.PI / 2, 0, 0); floorRing2.scale.setScalar(0.14 + Math.pow(u, 0.65) * 1.12); floorRing2.material.color.set('#5eead4'); floorRing2.material.opacity = (1 - u) * 0.72;
        landLight.color.set('#ccfbf1'); landLight.position.set(st.land.x, 0.35, st.land.z); landLight.intensity = 3.5 * (1 - u);
      }
    }

    // ===== 5. HYPER BLAZE CLIMAX =====
    else if (cid === 'blaze') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.24 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.4), '#f97316', '#b91c1c', camPos, arcFade * 0.96);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.085 * Math.sin(Math.PI * u), '#fffbeb', '#fde047', camPos, arcFade);
      }
      if (age < 0.28) {
        const u = age / 0.28;
        spBurst.visible = true; spBurst.position.copy(st.contact); spBurst.material.map = tex.flare4;
        spBurst.scale.set((1.0 + Math.min(1, u * 4) * 1.35) * (1 - u * 0.25), (0.65 + Math.min(1, u * 4) * 0.95) * (1 - u * 0.3), 1); spBurst.material.opacity = Math.pow(1 - u, 1.3); spBurst.material.rotation = 0.25 + u * 0.5;
        spCore.visible = true; spCore.position.copy(st.contact); spCore.material.map = tex.glowBlaze; spCore.scale.setScalar(1.55 * (1 - u * 0.45)); spCore.material.opacity = Math.pow(1 - u, 1.3) * 0.9;
        ring1.visible = true; ring1.position.copy(st.contact); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.20 + Math.pow(u, 0.48) * 1.22); ring1.material.color.set('#ea580c'); ring1.material.opacity = Math.pow(1 - u, 1.5) * 0.98;
        ring2.visible = true; ring2.position.copy(st.contact).addScaledVector(st.dir, 0.22 * u); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.14 + Math.pow(u, 0.55) * 0.86); ring2.material.color.set('#fde047'); ring2.material.opacity = Math.pow(1 - u, 1.5) * 0.95;
        impactLight.color.set('#ff6a1a'); impactLight.position.copy(st.contact); impactLight.intensity = 10.0 * (1 - u);
        for (let i = 0; i < SPARK_N; i++) {
          const sp = sparks[i]; sp.m.visible = true; sp.m.position.copy(st.contact).addScaledVector(sp.dir, sp.spd * age * 0.78); sp.m.position.y -= 1.5 * age * age;
          sp.m.quaternion.setFromUnitVectors(UP, sp.dir); sp.m.scale.set(1.05, 1.4 * (1 - u * 0.55), 1.05);
          sp.m.material.color.set(i % 3 === 0 ? '#fffbeb' : (i % 3 === 1 ? '#fb923c' : '#ef4444')); sp.m.material.opacity = Math.pow(1 - u, 1.05);
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.22 * (1 - u * 0.88), '#f97316', '#991b1b', camPos, trailFade * 0.96);
        updateRibbon(trailInner, trailPts, tCount, u => 0.088 * (1 - u), '#fffbeb', '#fde047', camPos, trailFade);
        if (st.flying) { spHalo.visible = true; spHalo.position.copy(trailPts[0]); spHalo.material.map = tex.glowBlaze; spHalo.scale.setScalar(0.75); spHalo.material.opacity = 0.92; }
      }
      if (landAge >= 0 && landAge < 0.65) {
        const u = landAge / 0.65;
        floorGlow.visible = true; floorGlow.position.set(st.land.x, 0.020, st.land.z); floorGlow.scale.setScalar(1.35 + Math.min(1, u * 3) * 0.55); floorGlow.material.opacity = Math.pow(1 - u, 0.85) * 0.95;
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.028, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.24 + Math.pow(u, 0.45) * 1.92); floorRing1.material.color.set('#f97316'); floorRing1.material.opacity = (1 - u) * 0.98;
        floorRing2.visible = true; floorRing2.position.set(st.land.x, 0.032, st.land.z); floorRing2.rotation.set(-Math.PI / 2, 0, 0); floorRing2.scale.setScalar(0.16 + Math.pow(u, 0.55) * 1.24); floorRing2.material.color.set('#fde047'); floorRing2.material.opacity = (1 - u) * 0.94;
        landLight.color.set('#ff6a1a'); landLight.position.set(st.land.x, 0.55, st.land.z); landLight.intensity = 10.5 * (1 - u);
        for (let i = 0; i < Math.min(12, SPARK_N); i++) {
          const sp = sparks[i]; sp.m.visible = true;
          sp.m.position.set(st.land.x + Math.cos(sp.az) * sp.spd * landAge * 0.65, Math.max(0.03, sp.up * landAge * 0.82 - 5.0 * landAge * landAge), st.land.z + Math.sin(sp.az) * sp.spd * landAge * 0.65);
          sp.m.rotation.set(0, -sp.az, -0.3); sp.m.scale.set(1.15, 1.55 * (1 - u * 0.6), 1.15); sp.m.material.color.set(i % 2 ? '#fde047' : '#ef4444'); sp.m.material.opacity = Math.pow(1 - u, 0.8);
        }
      }
    }

    // ===== 6. CYBER NEON LASER =====
    else if (cid === 'laser') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.16 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.4), '#e879f9', '#06b6d4', camPos, arcFade * 0.92);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.05 * Math.sin(Math.PI * u), '#ffffff', '#67e8f9', camPos, arcFade);
      }
      if (age < 0.16) {
        const u = age / 0.16, w = Math.max(0.05, 1 - u * 0.85), dist = st.contact.distanceTo(st.land);
        _dir.subVectors(st.land, st.contact).normalize();
        _tmp.copy(st.contact).lerp(st.land, 0.5);
        for (const [b, mult, op] of [[laserOuter, 1.4, 0.85], [laserCore, 1.0, 0.98]]) {
          b.visible = true; b.position.copy(_tmp); b.quaternion.setFromUnitVectors(UP, _dir);
          b.scale.set(w * mult, dist, w * mult); b.material.opacity = (1 - u) * op;
        }
      }
      if (age < 0.26) {
        const u = age / 0.26;
        hex1.visible = true; hex1.position.copy(st.contact); hex1.quaternion.copy(_qTmp); hex1.rotateZ(age * 2.5); hex1.scale.setScalar(0.18 + Math.pow(u, 0.48) * 1.15); hex1.material.color.set('#22d3ee'); hex1.material.opacity = Math.pow(1 - u, 1.4) * 0.96;
        hex2.visible = true; hex2.position.copy(st.contact).addScaledVector(st.dir, 0.26 * u); hex2.quaternion.copy(_qTmp); hex2.rotateZ(-age * 3.2 + 0.5); hex2.scale.setScalar(0.14 + Math.pow(u, 0.55) * 0.82); hex2.material.color.set('#e879f9'); hex2.material.opacity = Math.pow(1 - u, 1.4) * 0.92;
        spCore.visible = true; spCore.position.copy(st.contact); spCore.material.map = tex.glowMag; spCore.scale.setScalar(1.2 * (1 - u * 0.45)); spCore.material.opacity = Math.pow(1 - u, 1.5) * 0.85;
        impactLight.color.set('#e879f9'); impactLight.position.copy(st.contact); impactLight.intensity = 7.5 * (1 - u);
        for (let i = 0; i < Math.min(10, CUBE_N); i++) {
          const c = cubes[i]; c.m.visible = true; c.m.position.set(st.contact.x + Math.cos(c.az) * c.r * u * 1.1, st.contact.y + (hash(i * 5) - 0.4) * 1.2 * u, st.contact.z + Math.sin(c.az) * c.r * u * 1.1);
          c.m.rotation.set(age * c.spin, age * c.spin * 0.7, 0); c.m.scale.setScalar((1 - u * 0.7) * 0.95); c.m.material.color.set(i % 2 ? '#22d3ee' : '#e879f9'); c.m.material.opacity = 1 - u;
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.14 * (1 - u * 0.88), '#e879f9', '#06b6d4', camPos, trailFade * 0.92);
        updateRibbon(trailInner, trailPts, tCount, u => 0.048 * (1 - u), '#ffffff', '#f5d0fe', camPos, trailFade);
      }
      if (landAge >= 0 && landAge < 0.48) {
        const u = landAge / 0.48;
        floorHex1.visible = true; floorHex1.position.set(st.land.x, 0.025, st.land.z); floorHex1.rotation.set(-Math.PI / 2, 0, u * 1.2); floorHex1.scale.setScalar(0.22 + Math.pow(u, 0.45) * 1.48); floorHex1.material.color.set('#e879f9'); floorHex1.material.opacity = (1 - u) * 0.96;
        floorHex2.visible = true; floorHex2.position.set(st.land.x, 0.030, st.land.z); floorHex2.rotation.set(-Math.PI / 2, 0, -u * 1.8 + 0.5); floorHex2.scale.setScalar(0.16 + Math.pow(u, 0.58) * 0.98); floorHex2.material.color.set('#22d3ee'); floorHex2.material.opacity = (1 - u) * 0.92;
        if (u < 0.45) { const pu = u / 0.45; laserPillar.visible = true; laserPillar.position.set(st.land.x, 1.8, st.land.z); laserPillar.scale.set(1 - pu * 0.75, 1, 1 - pu * 0.75); laserPillar.material.opacity = (1 - pu) * 0.72; }
        landLight.color.set('#22d3ee'); landLight.position.set(st.land.x, 0.5, st.land.z); landLight.intensity = 7.5 * (1 - u);
      }
    }

    // ===== 7. SUMI INK SLASH =====
    else if (cid === 'ink') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.21 * Math.sin(Math.PI * u) ** 0.65 * (1 - u * 0.35), '#09090b', '#e11d48', camPos, arcFade * 0.96);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.045 * Math.sin(Math.PI * u), '#fde047', '#f43f5e', camPos, arcFade * 0.92);
      }
      if (age < 0.30) {
        const u = age / 0.30, pop = u < 0.16 ? (0.45 + (u / 0.16) * 0.75) : (1.20 - (u - 0.16) * 0.22);
        spSolidBurst.visible = true; spSolidBurst.position.copy(st.contact); spSolidBurst.material.map = tex.inkSlash;
        spSolidBurst.scale.set(2.35 * pop, 1.18 * pop, 1); spSolidBurst.material.opacity = u < 0.55 ? 0.98 : 0.98 * (1 - (u - 0.55) / 0.45); spSolidBurst.material.rotation = 0;
        ring1.visible = true; ring1.position.copy(st.contact); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.22 + Math.pow(u, 0.48) * 1.18); ring1.material.color.set('#09090b'); ring1.material.opacity = Math.pow(1 - u, 1.3) * 0.92;
        ring2.visible = true; ring2.position.copy(st.contact).addScaledVector(st.dir, 0.16 * u); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.16 + Math.pow(u, 0.55) * 0.88); ring2.material.color.set('#f43f5e'); ring2.material.opacity = Math.pow(1 - u, 1.4) * 0.92;
        impactLight.color.set('#fda4af'); impactLight.position.copy(st.contact); impactLight.intensity = 5.0 * (1 - u);
        for (let i = 0; i < Math.min(14, DROP_N); i++) {
          const d = droplets[i]; d.m.visible = true; d.m.position.copy(st.contact).addScaledVector(d.dir, d.spd * age * 0.65); d.m.position.y -= 1.8 * age * age;
          d.m.scale.setScalar(d.sz * (1 - u * 0.55)); d.m.material.color.set(i % 4 === 0 ? '#e11d48' : (i % 5 === 0 ? '#fde047' : '#09090b')); d.m.material.opacity = 1 - u;
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.17 * (1 - u * 0.86), '#09090b', '#9f1239', camPos, trailFade * 0.95);
        updateRibbon(trailInner, trailPts, tCount, u => 0.045 * (1 - u), '#fde047', '#f43f5e', camPos, trailFade * 0.95);
      }
      if (landAge >= 0 && landAge < 0.72) {
        const u = landAge / 0.72;
        floorDecal1.visible = true; floorDecal1.material.map = tex.inkBlot; floorDecal1.position.set(st.land.x, 0.018, st.land.z);
        floorDecal1.scale.setScalar(0.75 + Math.min(1, u * 5) * 0.45); floorDecal1.material.opacity = u < 0.55 ? 0.92 : 0.92 * (1 - (u - 0.55) / 0.45);
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.026, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.24 + Math.pow(Math.min(1, u * 1.5), 0.5) * 1.48); floorRing1.material.color.set('#e11d48'); floorRing1.material.opacity = Math.max(0, 1 - u * 1.4) * 0.95;
        if (u < 0.6) {
          for (let i = 0; i < Math.min(10, DROP_N); i++) {
            const d = droplets[i]; d.m.visible = true;
            d.m.position.set(st.land.x + Math.cos(d.az) * d.spd * landAge * 0.55, Math.max(0.03, 2.4 * landAge - 5.2 * landAge * landAge), st.land.z + Math.sin(d.az) * d.spd * landAge * 0.55);
            d.m.scale.setScalar(d.sz * 0.95 * (1 - u)); d.m.material.color.set(i % 3 === 0 ? '#e11d48' : '#09090b'); d.m.material.opacity = 1 - u / 0.6;
          }
        }
      }
    }

    // ===== 8. PAINT SPLASH & POP =====
    else if (cid === 'paint') {
      const pal = ['#ff3b7f', '#fde047', '#38bdf8'];
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.19 * Math.sin(Math.PI * u) ** 0.7 * (1 - u * 0.35), '#ff3b7f', '#fde047', camPos, arcFade * 0.96);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.065 * Math.sin(Math.PI * u), '#38bdf8', '#ffffff', camPos, arcFade * 0.92);
      }
      if (age < 0.34) {
        const u = age / 0.34;
        ring1.visible = true; ring1.position.copy(st.contact); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.20 + Math.pow(u, 0.5) * 1.05); ring1.material.color.set('#ff3b7f'); ring1.material.opacity = Math.pow(1 - u, 1.3) * 0.96;
        ring2.visible = true; ring2.position.copy(st.contact).addScaledVector(st.dir, 0.20 * u); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.14 + Math.pow(u, 0.55) * 0.78); ring2.material.color.set('#fde047'); ring2.material.opacity = Math.pow(1 - u, 1.3) * 0.94;
        impactLight.color.set('#ff6b9d'); impactLight.position.copy(st.contact); impactLight.intensity = 5.8 * (1 - u);
        for (let i = 0; i < DROP_N; i++) {
          const d = droplets[i]; d.m.visible = true; d.m.position.copy(st.contact).addScaledVector(d.dir, d.spd * age * 0.76); d.m.position.y -= 2.4 * age * age;
          d.m.scale.setScalar(d.sz * 1.48 * (1 - u * 0.45)); d.m.material.color.set(pal[i % 3]); d.m.material.opacity = u < 0.7 ? 0.98 : 1 - (u - 0.7) / 0.3;
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.17 * (1 - u * 0.86), '#ff3b7f', '#38bdf8', camPos, trailFade * 0.96);
        updateRibbon(trailInner, trailPts, tCount, u => 0.065 * (1 - u), '#fde047', '#ffffff', camPos, trailFade * 0.94);
      }
      if (landAge >= 0 && landAge < 0.72) {
        const u = landAge / 0.72, pop = u < 0.12 ? (0.45 + (u / 0.12) * 0.82) : 1.27;
        floorDecal1.visible = true; floorDecal1.material.map = tex.paint1; floorDecal1.position.set(st.land.x, 0.018, st.land.z); floorDecal1.scale.setScalar(pop); floorDecal1.material.opacity = u < 0.62 ? 0.98 : 0.98 * (1 - (u - 0.62) / 0.38);
        floorDecal2.visible = true; floorDecal2.position.set(st.land.x + 0.22, 0.021, st.land.z - 0.14); floorDecal2.scale.setScalar(pop * 0.82); floorDecal2.material.opacity = floorDecal1.material.opacity * 0.94;
        floorRing1.visible = true; floorRing1.position.set(st.land.x, 0.028, st.land.z); floorRing1.rotation.set(-Math.PI / 2, 0, 0); floorRing1.scale.setScalar(0.24 + Math.pow(Math.min(1, u * 1.6), 0.5) * 1.48); floorRing1.material.color.set('#fde047'); floorRing1.material.opacity = Math.max(0, 1 - u * 1.6) * 0.96;
        if (u < 0.55) {
          for (let i = 0; i < Math.min(12, DROP_N); i++) {
            const d = droplets[i]; d.m.visible = true;
            d.m.position.set(st.land.x + Math.cos(d.az) * d.spd * landAge * 0.65, Math.max(0.05, (2.4 + (i % 3) * 0.65) * landAge - 5.2 * landAge * landAge), st.land.z + Math.sin(d.az) * d.spd * landAge * 0.65);
            d.m.scale.setScalar(d.sz * 1.42 * (1 - (u / 0.55) * 0.45)); d.m.material.color.set(pal[i % 3]); d.m.material.opacity = 1 - u / 0.55;
          }
        }
        landLight.color.set('#ff3b7f'); landLight.position.set(st.land.x, 0.45, st.land.z); landLight.intensity = Math.max(0, 6.2 * (1 - u * 1.8));
      }
    }

    // ===== 9. CRYSTAL PRISM SHATTER =====
    else if (cid === 'prism') {
      const gems = ['#a5f3fc', '#f0abfc', '#fde68a', '#99f6e4'];
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.16 * Math.sin(Math.PI * u) ** 0.75 * (1 - u * 0.4), '#a5f3fc', '#e879f9', camPos, arcFade * 0.88, true);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.045 * Math.sin(Math.PI * u), '#ffffff', '#e0f2fe', camPos, arcFade);
      }
      if (age < 0.34) {
        const u = age / 0.34, pop = u < 0.16 ? (0.4 + (u / 0.16) * 1.25) : 1.65 * (1 - (u - 0.16) * 0.75);
        spBurst.visible = true; spBurst.position.copy(st.contact); spBurst.material.map = tex.diamond; spBurst.scale.setScalar(Math.max(0.01, pop)); spBurst.material.opacity = Math.pow(1 - u, 1.3); spBurst.material.rotation = u * 0.6;
        hex1.visible = true; hex1.position.copy(st.contact); hex1.quaternion.copy(_qTmp); hex1.rotateZ(Math.PI / 4 + age * 1.5); hex1.scale.setScalar(0.18 + Math.pow(u, 0.48) * 1.12); hex1.material.color.set('#a5f3fc'); hex1.material.opacity = Math.pow(1 - u, 1.5) * 0.96;
        hex2.visible = true; hex2.position.copy(st.contact).addScaledVector(st.dir, 0.22 * u); hex2.quaternion.copy(_qTmp); hex2.rotateZ(-age * 1.8); hex2.scale.setScalar(0.14 + Math.pow(u, 0.55) * 0.78); hex2.material.color.set('#f0abfc'); hex2.material.opacity = Math.pow(1 - u, 1.5) * 0.92;
        impactLight.color.set('#bae6fd'); impactLight.position.copy(st.contact); impactLight.intensity = 7.5 * (1 - u);
        for (let i = 0; i < SHARD_N; i++) {
          const sh = shards[i]; sh.m.visible = true; sh.m.position.copy(st.contact).addScaledVector(sh.dir, sh.spd * age * 0.74); sh.m.position.y -= 1.6 * age * age;
          sh.m.rotation.set(age * sh.spin, age * sh.spin * 1.3, age * 4); sh.m.scale.set(0.85, 1.55, 0.85).multiplyScalar(1 - u * 0.55);
          sh.m.material.color.set(gems[i % 4]); sh.m.material.emissive.set(gems[i % 4]); sh.m.material.opacity = Math.pow(1 - u, 0.9);
        }
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.15 * (1 - u * 0.88), '#a5f3fc', '#f0abfc', camPos, trailFade * 0.92, true);
        updateRibbon(trailInner, trailPts, tCount, u => 0.05 * (1 - u), '#ffffff', '#e0f2fe', camPos, trailFade);
      }
      if (landAge >= 0 && landAge < 0.52) {
        const u = landAge / 0.52;
        floorHex1.visible = true; floorHex1.position.set(st.land.x, 0.025, st.land.z); floorHex1.rotation.set(-Math.PI / 2, 0, 0.3); floorHex1.scale.setScalar(0.22 + Math.pow(u, 0.45) * 1.52); floorHex1.material.color.set('#a5f3fc'); floorHex1.material.opacity = (1 - u) * 0.96;
        floorHex2.visible = true; floorHex2.position.set(st.land.x, 0.030, st.land.z); floorHex2.rotation.set(-Math.PI / 2, 0, 0.85); floorHex2.scale.setScalar(0.16 + Math.pow(u, 0.58) * 1.02); floorHex2.material.color.set('#f0abfc'); floorHex2.material.opacity = (1 - u) * 0.92;
        for (let i = 0; i < Math.min(10, SHARD_N); i++) {
          const sh = shards[i]; sh.m.visible = true;
          sh.m.position.set(st.land.x + Math.cos(sh.az) * sh.spd * landAge * 0.58, Math.max(0.04, 2.8 * landAge - 5.2 * landAge * landAge), st.land.z + Math.sin(sh.az) * sh.spd * landAge * 0.58);
          sh.m.rotation.set(landAge * sh.spin, landAge * sh.spin * 1.2, 0); sh.m.scale.set(0.9, 1.6, 0.9).multiplyScalar(1 - u * 0.55);
          sh.m.material.color.set(gems[i % 4]); sh.m.material.emissive.set(gems[i % 4]); sh.m.material.opacity = Math.pow(1 - u, 0.85);
        }
        landLight.color.set('#a5f3fc'); landLight.position.set(st.land.x, 0.5, st.land.z); landLight.intensity = 6.5 * (1 - u);
      }
    }

    // ===== 10. PHANTOM AFTERIMAGE & GRAVITY METEOR =====
    else if (cid === 'meteor') {
      if (st.swingCount >= 2 && arcFade > 0.01) {
        updateRibbon(swingArcOuter, swingPts, st.swingCount, u => 0.18 * Math.sin(Math.PI * u) ** 0.7 * (1 - u * 0.4), '#a855f7', '#4338ca', camPos, arcFade * 0.92);
        updateRibbon(swingArcInner, swingPts, st.swingCount, u => 0.06 * Math.sin(Math.PI * u), '#ffffff', '#e9d5ff', camPos, arcFade);
      }
      if (age < 0.24) {
        const gf = age < 0.08 ? 1 : 1 - (age - 0.08) / 0.16;
        for (let i = 0; i < racketGhosts.length; i++) {
          racketGhosts[i].visible = gf > 0.02;
          racketGhosts[i].material.opacity = gf * (0.65 - i * 0.13);
        }
      }
      if (age < 0.28) {
        const u = age / 0.28;
        spCore.visible = true; spCore.position.copy(st.contact); spCore.material.map = tex.glowPurp; spCore.scale.setScalar(1.5 * (1 - u * 0.42)); spCore.material.opacity = Math.pow(1 - u, 1.3) * 0.9;
        ring1.visible = true; ring1.position.copy(st.contact); ring1.quaternion.copy(_qTmp); ring1.scale.setScalar(0.18 + Math.pow(u, 0.45) * 1.32); ring1.material.color.set('#a855f7'); ring1.material.opacity = Math.pow(1 - u, 1.5) * 0.98;
        ring2.visible = true; ring2.position.copy(st.contact).addScaledVector(st.dir, 0.24 * u); ring2.quaternion.copy(_qTmp); ring2.scale.setScalar(0.12 + Math.pow(u, 0.55) * 0.88); ring2.material.color.set('#fde047'); ring2.material.opacity = Math.pow(1 - u, 1.5) * 0.92;
        impactLight.color.set('#a855f7'); impactLight.position.copy(st.contact); impactLight.intensity = 9.0 * (1 - u);
      }
      if (tCount >= 2 && trailFade > 0.01) {
        updateRibbon(trailOuter, trailPts, tCount, u => 0.16 * (1 - u * 0.88), '#a855f7', '#312e81', camPos, trailFade * 0.92);
        updateRibbon(trailInner, trailPts, tCount, u => 0.055 * (1 - u), '#ffffff', '#d8b4fe', camPos, trailFade);
        for (let i = 0; i < shuttleGhosts.length; i++) {
          const idx = Math.min(tCount - 1, (i + 1) * 2);
          if (idx >= tCount) continue;
          const sg = shuttleGhosts[i]; sg.visible = true; sg.position.copy(trailPts[idx]);
          if (trailBuf[idx].vel.lengthSq() > 0.01) sg.quaternion.setFromUnitVectors(UP, _tmp.copy(trailBuf[idx].vel).negate().normalize());
          sg.scale.setScalar(1 - i * 0.1); sg.material.opacity = trailFade * (0.65 - i * 0.11);
        }
        if (st.flying) { spHalo.visible = true; spHalo.position.copy(trailPts[0]); spHalo.material.map = tex.glowPurp; spHalo.scale.setScalar(0.68); spHalo.material.opacity = 0.88; }
      }
      if (landAge >= 0 && landAge < 0.65) {
        const u = landAge / 0.65;
        [floorRing1, floorRing2, floorRing3].forEach((r, idx) => {
          const lu = clamp((u - idx * 0.08) / 0.78, 0, 1);
          if (lu <= 0 || lu >= 1) return;
          r.visible = true; r.position.set(st.land.x, 0.024 + idx * 0.005, st.land.z); r.rotation.set(-Math.PI / 2, 0, 0);
          r.scale.setScalar(0.20 + Math.pow(lu, 0.45) * (1.95 - idx * 0.28));
          r.material.color.set(idx === 0 ? '#a855f7' : (idx === 1 ? '#fde047' : '#ffffff')); r.material.opacity = Math.pow(1 - lu, 1.2) * 0.95;
        });
        for (let i = 0; i < CUBE_N; i++) {
          const c = cubes[i]; c.m.visible = true;
          const rise = Math.pow(u, 0.55) * c.up * 0.55;
          c.m.position.set(st.land.x + Math.cos(c.az + u * 0.9) * c.r * (0.5 + u * 0.7), 0.06 + rise, st.land.z + Math.sin(c.az + u * 0.9) * c.r * (0.5 + u * 0.7));
          c.m.rotation.set(u * c.spin, u * c.spin * 1.2, 0); c.m.scale.setScalar((1 - u * 0.7) * 1.1);
          c.m.material.color.set(i % 3 === 0 ? '#fde047' : (i % 2 ? '#c084fc' : '#ffffff')); c.m.material.opacity = Math.pow(1 - u, 0.9);
        }
        landLight.color.set('#a855f7'); landLight.position.set(st.land.x, 0.6, st.land.z); landLight.intensity = 9.0 * (1 - u);
      }
    }

    return camOut;
  }

  function proj2D(v3, w, h) {
    _tmp.copy(v3).project(cam);
    return {x: (_tmp.x + 1) * 0.5 * w, y: (1 - _tmp.y) * 0.5 * h, visible: _tmp.z < 1};
  }

  function draw2D(now) {
    if (!fxCtx) return;
    const w = overlay.width, h = overlay.height;
    fxCtx.clearRect(0, 0, w, h);
    if (!st.active) return;
    const age = now - st.startAt, landAge = st.landed ? now - st.landAt : -1;
    const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5);
    const cid = st.id;
    const rm = reducedMotion() ? 0.35 : 1.0;

    if (cid === 'arcade' && age < 0.13) {
      const a = (1 - age / 0.13) * 0.22 * rm;
      const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(255,220,100,0)'); g.addColorStop(1, `rgba(251,191,36,${a.toFixed(3)})`);
      fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
    } else if (cid === 'volt') {
      let a = 0;
      if (age < 0.14) a = (1 - age / 0.14) * 0.42 * rm;
      else if (landAge >= 0 && landAge < 0.14) a = (1 - landAge / 0.14) * 0.30 * rm;
      if (a > 0.01) {
        const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.68);
        g.addColorStop(0, 'rgba(56,189,248,0)'); g.addColorStop(1, `rgba(56,189,248,${a.toFixed(3)})`);
        fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
      }
    } else if (cid === 'comic') {
      if (age < 0.22) {
        const u = age / 0.22, alpha = (1 - u) * 0.85 * rm;
        const c = proj2D(st.contact, w, h), cx = c.visible ? c.x : w * 0.52, cy = c.visible ? c.y : h * 0.45, maxR = Math.hypot(w, h) * 0.85;
        fxCtx.save(); fxCtx.translate(cx, cy);
        for (let i = 0; i < 36; i++) {
          const ang = (i / 36) * Math.PI * 2 + (hash(i * 3.7) - 0.5) * 0.06;
          const innerR = Math.min(w, h) * (0.35 + hash(i * 9.1) * 0.14), spread = 0.012 + hash(i * 5.3) * 0.014;
          fxCtx.beginPath(); fxCtx.moveTo(Math.cos(ang) * innerR, Math.sin(ang) * innerR);
          fxCtx.lineTo(Math.cos(ang - spread) * maxR, Math.sin(ang - spread) * maxR);
          fxCtx.lineTo(Math.cos(ang + spread) * maxR, Math.sin(ang + spread) * maxR);
          fxCtx.closePath();
          fxCtx.fillStyle = i % 3 === 0 ? `rgba(190,242,100,${(alpha * 0.85).toFixed(3)})` : `rgba(255,255,255,${(alpha * 0.72).toFixed(3)})`;
          fxCtx.fill();
        }
        fxCtx.restore();
        const p = proj2D(_tmp2.copy(st.contact).add(_tmp.set(0.42, 0.48, 0)), w, h);
        if (p.visible) {
          const sc = u < 0.2 ? (0.4 + (u / 0.2) * 0.75) : (1.15 - (u - 0.2) * 0.2);
          fxCtx.save(); fxCtx.translate(p.x, p.y - u * 18 * dpr); fxCtx.rotate(-0.14); fxCtx.scale(sc, sc);
          fxCtx.globalAlpha = u < 0.72 ? 1 : 1 - (u - 0.72) / 0.28;
          fxCtx.font = `italic 900 ${Math.round((mobile ? 22 : 28) * dpr)}px "Arial Black",Impact,sans-serif`;
          fxCtx.textAlign = 'center'; fxCtx.textBaseline = 'middle'; fxCtx.lineWidth = 6 * dpr; fxCtx.strokeStyle = '#0f172a';
          fxCtx.strokeText('SMASH!!', 0, 0); fxCtx.fillStyle = '#fde047'; fxCtx.fillText('SMASH!!', 0, 0); fxCtx.restore();
        }
      }
      if (landAge >= 0 && landAge < 0.36) {
        const u = landAge / 0.36, p = proj2D(_tmp2.copy(st.land).add(_tmp.set(0, 0.55, 0)), w, h);
        if (p.visible) {
          const sc = u < 0.2 ? (0.5 + (u / 0.2) * 0.65) : 1.15 - (u - 0.2) * 0.2;
          fxCtx.save(); fxCtx.translate(p.x, p.y - u * 22 * dpr); fxCtx.rotate(0.08); fxCtx.scale(sc, sc);
          fxCtx.globalAlpha = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35;
          fxCtx.font = `italic 900 ${Math.round((mobile ? 18 : 24) * dpr)}px "Arial Black",Impact,sans-serif`;
          fxCtx.textAlign = 'center'; fxCtx.textBaseline = 'middle'; fxCtx.lineWidth = 5 * dpr; fxCtx.strokeStyle = '#0f172a';
          fxCtx.strokeText('BOOM!', 0, 0); fxCtx.fillStyle = '#bef264'; fxCtx.fillText('BOOM!', 0, 0); fxCtx.restore();
        }
      }
    } else if (cid === 'blaze') {
      if (age < 0.24) {
        const env = Math.max(0, 1 - Math.max(0, age - 0.05) / 0.19) * rm;
        const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.72);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.65, `rgba(20,4,8,${(env * 0.42).toFixed(3)})`); g.addColorStop(1, `rgba(185,28,28,${(env * 0.52).toFixed(3)})`);
        fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
      } else if (landAge >= 0 && landAge < 0.22) {
        const env = (1 - landAge / 0.22) * rm;
        const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
        g.addColorStop(0, 'rgba(255,140,40,0)'); g.addColorStop(1, `rgba(251,146,60,${(env * 0.32).toFixed(3)})`);
        fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
      }
    } else if (cid === 'laser' && age < 0.14) {
      const a = (1 - age / 0.14) * 0.32 * rm;
      const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
      g.addColorStop(0, 'rgba(232,121,249,0)'); g.addColorStop(1, `rgba(232,121,249,${a.toFixed(3)})`);
      fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
    } else if (cid === 'ink' && age < 0.18) {
      const u = age / 0.18;
      if (age < 0.05) { fxCtx.fillStyle = `rgba(255,250,240,${((1 - age / 0.05) * 0.22 * rm).toFixed(3)})`; fxCtx.fillRect(0, 0, w, h); }
      const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(12,10,12,${((1 - u) * 0.45 * rm).toFixed(3)})`);
      fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
    } else if (cid === 'prism' && age < 0.16) {
      const a = (1 - age / 0.16) * 0.26 * rm;
      const g = fxCtx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, `rgba(56,189,248,${a.toFixed(3)})`); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(232,121,249,${a.toFixed(3)})`);
      fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
    } else if (cid === 'meteor' && (age < 0.26 || (landAge >= 0 && landAge < 0.22))) {
      const a = (age < 0.26 ? (1 - age / 0.26) * 0.42 : (1 - landAge / 0.22) * 0.28) * rm;
      const g = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.26, w / 2, h / 2, Math.max(w, h) * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(88,28,135,${a.toFixed(3)})`);
      fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
    }
  }

  return {trigger, recordRacket, update, draw2D, reset, get active() { return st.active; }, get effectId() { return st.id; }};
}
