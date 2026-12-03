// Third-person singles (user prompt 2026-11-30): WASD + Space, no-click mouse swing, floating-parts figures,
// shuttle physics with drag, a landing marker late in the fall, PERFECT / GOOD / EARLY / LATE shot quality.
// Uses the existing difficulty tiers, promotion record and impact sounds (doubles/ranks.js, impact-audio.js).
import * as THREE from 'three';
import {CONFIG} from './config.js';
import {createShuttle, launchToward, inCourt, netHeightAt} from './shuttle.js';
import {createFigure,PELVIS} from './figure.js';
import {createSwing} from './swing.js';
import {createTiming} from './timing.js';
import {tiers, career, recordResult, selectable} from '../doubles/ranks.js';
import {createImpactAudio} from '../doubles/impact-audio.js';

const C = CONFIG, $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const params = new URLSearchParams(location.search), practice = params.get('mode') === 'practice';
// ---------------------------------------------------------------- scene
const canvas = $('court'), renderer = new THREE.WebGLRenderer({canvas, antialias: true});
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1a22'); scene.fog = new THREE.Fog('#0d1a22', 24, 60);
const camera = new THREE.PerspectiveCamera(58, 1, .05, 120);
scene.add(new THREE.HemisphereLight('#e8f4ff', '#203038', 1.15));
const sun = new THREE.DirectionalLight('#ffffff', 1.9); sun.position.set(4, 14, 6); sun.castShadow = true;
Object.assign(sun.shadow.camera, {left: -9, right: 9, top: 9, bottom: -9}); sun.shadow.mapSize.set(2048, 2048); scene.add(sun);
{ // court: floor, surround, lines, net
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({color: '#7a2b2b', roughness: .9})); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(C.court.doublesHalfWidth * 2 + .8, C.court.halfLength * 2 + .8), new THREE.MeshStandardMaterial({color: '#1f7a55', roughness: .85}));
  court.rotation.x = -Math.PI / 2; court.position.y = .002; court.receiveShadow = true; scene.add(court);
  const lineMat = new THREE.MeshBasicMaterial({color: '#f4f4f0'}), line = (x0, z0, x1, z1) => {
    const w = .04, len = Math.hypot(x1 - x0, z1 - z0), m = new THREE.Mesh(new THREE.PlaneGeometry(x0 === x1 ? w : len, x0 === x1 ? len : w), lineMat);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, .004, (z0 + z1) / 2); scene.add(m); };
  const L = C.court.halfLength, D = C.court.doublesHalfWidth, S = C.court.singlesHalfWidth, SS = C.court.shortServe;
  for (const x of [-D, -S, S, D]) line(x, -L, x, L);
  for (const z of [-L, -L + .76, -SS, SS, L - .76, L]) line(-D, z, D, z);
  line(0, SS, 0, L); line(0, -L, 0, -SS);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(D * 2 + .3, .76), new THREE.MeshStandardMaterial({color: '#111', transparent: true, opacity: .55, side: THREE.DoubleSide}));
  net.position.set(0, C.court.netHeightCentre - .38, 0); scene.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(D * 2 + .3, .05, .02), new THREE.MeshStandardMaterial({color: '#f4f4f0'})); tape.position.set(0, C.court.netHeightCentre, 0); scene.add(tape);
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, C.court.netHeightPost, 10), new THREE.MeshStandardMaterial({color: '#c9d1d6'})); post.position.set(s * (D + .15), C.court.netHeightPost / 2, 0); scene.add(post); }
}
const blob = (r, o = .35) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({color: '#000', transparent: true, opacity: o, depthWrite: false})); m.rotation.x = -Math.PI / 2; m.position.y = .006; scene.add(m); return m; };
// Figures.
const me = createFigure(), rival = createFigure({jersey: '#e2493b', trim: '#ffd7a0', shorts: '#2a1a1a', hair: '#151515', accent: '#ffb84d'});
scene.add(me.root, rival.root);   // facing is set per part in pose() (rotating the root would mirror the court position)
const meShadow = blob(.42), rivalShadow = blob(.42), cockShadow = blob(.05, .45);
// Shuttle mesh: cork + skirt (cone), pointing along its velocity.
const cock = new THREE.Group(); scene.add(cock);
{ const cork = new THREE.Mesh(new THREE.SphereGeometry(.014, 12, 10), new THREE.MeshStandardMaterial({color: '#f6f1e6'})); cork.position.y = -.035; cock.add(cork);
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(.033, .065, 16, 1, true), new THREE.MeshStandardMaterial({color: '#ffffff', side: THREE.DoubleSide, transparent: true, opacity: .92})); skirt.rotation.x = Math.PI; skirt.position.y = .0; cock.add(skirt); }
// Landing marker (late in the fall only) and racket trail.
const marker = new THREE.Group(); scene.add(marker); marker.visible = false;
const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .36, 40), new THREE.MeshBasicMaterial({color: '#ddff58', transparent: true, depthWrite: false})); ring.rotation.x = -Math.PI / 2; ring.position.y = .01; marker.add(ring);
const dot = new THREE.Mesh(new THREE.CircleGeometry(.06, 20), new THREE.MeshBasicMaterial({color: '#ddff58', transparent: true, depthWrite: false})); dot.rotation.x = -Math.PI / 2; dot.position.y = .011; marker.add(dot);
const TRAIL = 16, trailPts = Array.from({length: TRAIL}, () => V()), trailGeo = new THREE.BufferGeometry().setFromPoints(trailPts);
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({color: '#ddff58', transparent: true, opacity: .55})); scene.add(trail);
// ---------------------------------------------------------------- state
const audio = createImpactAudio(), shuttle = createShuttle(), swing = createSwing(), timing = createTiming();
const standing = career(localStorage);
let rank = Math.min(standing.rank, tiers.length - 1);
const player = {x: .4, z: 3.4, y: 0, vy: 0, vx: 0, vz: 0, yaw: 0, step: 0};
const ai = {x: -.4, z: -3.4, y: 0, vx: 0, vz: 0, target: null, react: 0, step: 0};
const score = {me: 0, ai: 0}; let server = 'player', phase = 'intro', hitStop = 0, callTimer = 0, aiServeAt = 0, lastQuality = null;
const keys = new Set();
const handPos = V(.3, 1.1, 2.9), racketDir = V(0, 1, 0);
// ---------------------------------------------------------------- UI
const tierSelect = $('tier');
tiers.forEach((t, i) => { const o = document.createElement('option'); o.value = i; o.textContent = `${String(i + 1).padStart(2, '0')} · ${t.name}`; o.disabled = !selectable(i, standing, practice); tierSelect.append(o); });
tierSelect.value = rank; tierSelect.onchange = () => { rank = +tierSelect.value; $('tier-blurb').textContent = tiers[rank].blurb; };
$('tier-blurb').textContent = tiers[rank].blurb;
$('mode-label').textContent = practice ? 'AI 연습 · 3인칭' : '싱글 플레이 · 3인칭';
function call(text, color = '#f4f4f0', sub = '') { $('call').textContent = text; $('call').style.color = color; $('sub').textContent = sub; callTimer = 1.1; }
function hud() { $('ours').textContent = score.me; $('theirs').textContent = score.ai; $('score').hidden = practice; }
function start() {
  audio.activate(); phase = 'serve'; $('intro').hidden = true; canvas.requestPointerLock?.(); resetRally(practice ? 'ai' : 'player'); hud();
}
$('start').onclick = start;
document.addEventListener('pointerlockchange', () => { const locked = document.pointerLockElement === canvas; $('paused').hidden = locked || phase === 'intro' || phase === 'over'; });
$('paused').onclick = () => canvas.requestPointerLock?.();
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) swing.onMove(e.movementX, e.movementY, performance.now() / 1000); });
addEventListener('keydown', e => { keys.add(e.code); if (e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code));
// ---------------------------------------------------------------- rally
function resetRally(who) {
  server = who; shuttle.state.flying = false; timing.reset(); marker.visible = false;
  const even = (who === 'player' ? score.me : score.ai) % 2 === 0;
  player.x = who === 'player' ? (even ? .6 : -.6) : (even ? -.6 : .6); player.z = 2.7; player.vx = player.vz = 0;
  ai.x = who === 'ai' ? (even ? -.6 : .6) : (even ? .6 : -.6); ai.z = -2.7; ai.vx = ai.vz = 0; ai.target = null;
  phase = 'serve'; aiServeAt = performance.now() / 1000 + 1.1;
  if (who === 'player') call('서브', '#ddff58', '마우스를 흔들어 서브 · 위로 흔들면 롱 서브');
}
function pointTo(who, why) {
  if (!practice) score[who === 'player' ? 'me' : 'ai']++;
  hud(); call(who === 'player' ? '득점' : '실점', who === 'player' ? '#ddff58' : '#ff7a59', why);
  phase = 'between';
  const done = !practice && ((score.me >= C.match.pointsToWin || score.ai >= C.match.pointsToWin) && Math.abs(score.me - score.ai) >= 2 || score.me >= C.match.cap || score.ai >= C.match.cap);
  setTimeout(() => done ? finish() : resetRally(practice ? 'ai' : who), 1100);
}
function finish() {
  phase = 'over'; document.exitPointerLock?.();
  const won = score.me > score.ai, after = recordResult(localStorage, 'third-' + Date.now(), rank, won);
  $('result-title').textContent = won ? '승리' : '패배';
  $('result-text').textContent = `${score.me} : ${score.ai} · ${tiers[rank].name} · 현재 등급 ${tiers[after.rank].name} (${after.wins}승)`;
  $('result').hidden = false;
}
$('again').onclick = () => { score.me = score.ai = 0; $('result').hidden = true; start(); };
// Shot from a swing: type by contact height and swing direction, target by the swing's left/right, then
// the timing quality changes speed, spread, depth and height.
function playerShot(contact, quality) {
  const dir = swing.direction(), power = swing.power, Q = C.quality[quality];
  const high = contact.y > 2.05, mid = contact.y > 1.0, nearNet = player.z < 2.3;
  let type;
  if (phase === 'serve') type = dir.y > .35 ? 'serveLong' : 'serveShort';
  else if (high) type = dir.y < -.45 ? (power > .55 ? 'smash' : 'drop') : dir.y > .35 ? 'clear' : 'drive';
  else if (mid) type = dir.y > .45 ? 'clear' : power < .4 ? 'drop' : 'drive';
  else type = nearNet && power < .5 ? 'net' : 'lift';
  const shot = C.shots[type];
  let tx = Math.max(-2.35, Math.min(2.35, dir.x * 2.4 + (Math.random() - .5) * 2 * Q.spread));
  if (phase === 'serve') tx = player.x > 0 ? -1.2 : 1.2;
  const depth = Math.min(1, shot.depth * Q.depth), tz = -C.court.halfLength * depth;
  const elevation = shot.elevation + (Q.apexAdd > 0 ? Q.apexAdd * 9 : Q.apexAdd * 6) * (shot.elevation >= 0 ? 1 : 0);
  const aim = launchToward(contact, {x: tx, z: tz}, elevation), speed = shot.speed * Q.speed * (.7 + .3 * power);
  let v = aim(speed);
  if (shot.elevation >= 0) { const s = Math.hypot(v.x, v.y, v.z) * (type === 'net' || type === 'drop' ? 1 : .96 + .1 * power) * (quality === 'LATE' ? .92 : 1); const l = Math.hypot(v.x, v.y, v.z) || 1; v = {x: v.x * s / l, y: v.y * s / l, z: v.z * s / l}; }
  return {type, v};
}
const SHOT_KO = {clear: '클리어', lift: '언더 리프트', drive: '드라이브', smash: '스매시', drop: '드롭', net: '헤어핀', serveShort: '쇼트 서브', serveLong: '롱 서브'};
function hitByPlayer(now, contact) {
  const shuttleState = shuttle.state, spot = sweetSpot();
  const quality = phase === 'serve' ? 'GOOD' : timing.judge(timing.offsetMs(now, shuttleState, spot));
  const {type, v} = playerShot(contact, quality);
  shuttle.launch(contact, v, 'player'); phase = 'rally'; timing.reset(); lastQuality = quality;
  const Q = C.quality[quality]; if (quality === 'PERFECT') hitStop = C.timing.hitStopMs / 1000;
  call(Q.label, Q.color, `${SHOT_KO[type]} · ${Math.round(Math.hypot(v.x, v.y, v.z) * 3.6)} km/h`);
  $('last-shot').textContent = SHOT_KO[type]; $('speed').textContent = `${Math.round(Math.hypot(v.x, v.y, v.z) * 3.6)} km/h · ${Q.label}`;
  audio.strike({type: type.startsWith('serve') ? 'drive' : type, speed: Math.hypot(v.x, v.y, v.z) * 3.6}, {x: camera.position.x, y: camera.position.z}, {x: contact.x, y: contact.z}, 0, .9);
}
function aiShot(contact) {
  const T = tiers[rank], high = contact.y > 2.0, low = contact.y < 1.0, nearNet = ai.z > -2.3;
  let type = high ? (Math.random() < T.attack ? 'smash' : Math.random() < .35 ? 'drop' : 'clear') : low ? (nearNet && Math.random() < .5 ? 'net' : 'lift') : 'drive';
  if (phase === 'serve') type = Math.random() < .6 ? 'serveShort' : 'serveLong';
  const shot = C.shots[type], away = player.x > 0 ? -1 : 1;
  let tx = Math.random() < T.placement ? away * (1.2 + Math.random() * 1.1) : (Math.random() - .5) * 3.6;
  if (phase === 'serve') tx = ai.x > 0 ? -1.2 : 1.2;   // diagonal service court (mirrored side)
  const tz = C.court.halfLength * shot.depth * (.9 + Math.random() * .15);
  const err = Math.random() < T.miss;
  const aim = launchToward(contact, {x: err ? tx * 1.6 : tx, z: err ? tz * 1.25 : tz}, shot.elevation + (err ? -8 : 0));
  return {type, v: aim(shot.speed * (.85 + .2 * T.attack))};
}
function hitByAI(contact) {
  const {type, v} = aiShot(contact); shuttle.launch(contact, v, 'ai'); phase = 'rally'; timing.reset();
  audio.strike({type: type.startsWith('serve') ? 'drive' : type, speed: Math.hypot(v.x, v.y, v.z) * 3.6}, {x: camera.position.x, y: camera.position.z}, {x: contact.x, y: contact.z}, 0, .7);
}
// Racket shoulder and the ideal contact spot in front of it.
const shoulder = () => V(player.x + .26, C.player.shoulderHeight + player.y, player.z);
const sweetSpot = () => shoulder().add(V(0, .3, -C.player.contactAhead));
// ---------------------------------------------------------------- update
let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000, dt0 = Math.min(.05, (nowMs - last) / 1000); last = nowMs;
  let dt = dt0; if (hitStop > 0) { hitStop -= dt0; dt = 0; }
  const live = phase === 'rally' || phase === 'serve';
  swing.update(dt0, now);
  // Player movement (camera looks toward -z: W = toward the net).
  if (live) {
    const ix = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), iz = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
    const len = Math.hypot(ix, iz) || 1, P = C.player, tx = ix / len * P.walkSpeed, tz = iz / len * P.walkSpeed;
    player.vx += (tx - player.vx) * Math.min(1, P.accel * dt / P.walkSpeed); player.vz += (tz - player.vz) * Math.min(1, P.accel * dt / P.walkSpeed);
    if (phase === 'serve' && server === 'player') { player.vx = player.vz = 0; }
    player.x = Math.max(-3.6, Math.min(3.6, player.x + player.vx * dt)); player.z = Math.max(.35, Math.min(8, player.z + player.vz * dt));
    if (keys.has('Space') && player.y === 0 && phase === 'rally') player.vy = P.jumpSpeed;
    player.vy -= P.jumpGravity * dt; player.y = Math.max(0, player.y + player.vy * dt); if (player.y === 0) player.vy = Math.max(0, player.vy);
    const moving = Math.hypot(player.vx, player.vz) > .4, want = moving ? Math.max(-P.maxBodyTurn, Math.min(P.maxBodyTurn, Math.atan2(-player.vx, -player.vz) * .6)) : 0;
    player.yaw += (want - player.yaw) * Math.min(1, P.turnRate * dt); player.step += Math.hypot(player.vx, player.vz) * dt * 3.2;
  }
  // Hand and racket: idle tracking toward the shuttle (or the serve hold), plus the mouse swing offset.
  const S = shoulder(), cp = shuttle.state.p, off = swing.offset;
  let aimP;
  if (phase === 'serve' && server === 'player') aimP = V(player.x + .35, 1.0, player.z - .45);
  else if (shuttle.state.flying && shuttle.state.lastHitter !== 'player') aimP = V(cp.x, cp.y, cp.z);
  else aimP = V(player.x + .3, 1.35 + player.y, player.z - .6);
  const toward = aimP.clone().sub(S); toward.setLength(Math.min(toward.length(), .62));
  const handGoal = S.clone().add(toward).add(V(off.x, off.y, 0));
  handPos.lerp(handGoal, Math.min(1, dt0 * C.swing.trackRate * (swing.swinging ? 2.5 : 1)));
  const rd = handPos.clone().sub(S).add(V(0, .35, 0)).normalize(); racketDir.lerp(rd, Math.min(1, dt0 * 10)).normalize();
  me.hand.position.copy(handPos); me.hand.quaternion.setFromUnitVectors(V(0, 1, 0), racketDir);
  // Serve hold: the shuttle sits in front of the hand until the swing.
  if (phase === 'serve' && server === 'player') { shuttle.state.p = {x: player.x + .3, y: 1.0, z: player.z - .75}; shuttle.state.v = {x: 0, y: 0, z: 0}; }
  if (phase === 'serve' && server === 'ai' && now > aiServeAt) hitByAI({x: ai.x - .25, y: 1.05, z: ai.z + .6});
  // Shuttle.
  const ev = shuttle.update(dt);
  if (ev?.type === 'land' && phase === 'rally') {
    const {x, z} = ev, side = z > 0 ? 'player' : 'ai', other = side === 'player' ? 'ai' : 'player';
    if (shuttle.state.netHit) pointTo(shuttle.state.lastHitter === 'player' ? 'ai' : 'player', '네트');
    else if (inCourt(x, z)) pointTo(other, side === 'player' ? '내 코트에 떨어짐' : '상대 코트에 꽂힘');
    else pointTo(shuttle.state.lastHitter === 'player' ? 'ai' : 'player', '아웃');
  }
  // Player hit: shuttle in the zone, racket swinging.
  if (shuttle.state.flying && shuttle.state.lastHitter !== 'player' && cp.z > -.2) {
    timing.track(now, cp, sweetSpot());
    const reach = C.hitZone.radius + (player.y > .05 ? C.hitZone.jumpBonus : 0), d = Math.hypot(cp.x - S.x, cp.y - S.y, cp.z - S.z);
    if (d < reach && cp.y > C.hitZone.minHeight && cp.y < C.hitZone.maxHeight + player.y && swing.swinging && hitStop <= 0) hitByPlayer(now, {...cp});
  }
  if (phase === 'serve' && server === 'player' && swing.swinging) hitByPlayer(now, {...shuttle.state.p});
  // AI: chase the predicted contact, then return.
  if (live && dt > 0) {
    const T = tiers[rank];
    if (shuttle.state.flying && shuttle.state.lastHitter === 'player' && shuttle.state.v.z < 0) {
      if (!ai.target) { ai.react = now + T.reaction; const pr = shuttle.predict(); const l = pr.landing; ai.target = l ? {x: l.x, z: Math.max(-C.court.halfLength - .4, Math.min(-.5, l.z - .35))} : null; }
    } else ai.target = null;
    const goal = ai.target && now > ai.react ? ai.target : {x: player.x * -.15, z: -3.0};
    const dx = goal.x - ai.x, dz = goal.z - ai.z, dl = Math.hypot(dx, dz), sp = Math.min(T.speed, dl * 6);
    ai.vx = dl > .02 ? dx / dl * sp : 0; ai.vz = dl > .02 ? dz / dl * sp : 0;
    ai.x += ai.vx * dt; ai.z += ai.vz * dt; ai.step += Math.hypot(ai.vx, ai.vz) * dt * 3.2;
    if (shuttle.state.flying && shuttle.state.lastHitter === 'player' && cp.z < .2) {
      const A = V(ai.x - .26, C.player.shoulderHeight, ai.z), d = Math.hypot(cp.x - A.x, cp.y - A.y, cp.z - A.z);
      if (d < 1.2 && cp.y > .15 && cp.y < 2.7 && !(Math.random() < T.miss * dt * 3)) hitByAI({...cp});
    }
  }
  // Landing marker: only late in the fall (below a height or within a time of landing), shrinking ring.
  marker.visible = false;
  if (shuttle.state.flying && shuttle.state.v.y < 0) {
    const pr = shuttle.predict(), l = pr.landing;
    if (l && (cp.y < C.marker.showBelowHeight || l.t < C.marker.showWithinTime)) {
      const k = Math.min(1, l.t / C.marker.showWithinTime); marker.visible = true; marker.position.set(l.x, 0, l.z);
      const s = C.marker.minScale + (1 - C.marker.minScale) * k; ring.scale.setScalar(s); ring.material.opacity = .45 + .55 * (1 - k); dot.material.opacity = .4 + .6 * (1 - k);
    }
  }
  // Figures: torso floats above the shoes; shoes step while moving; jump lifts the whole figure.
  pose(me, player, player.yaw); pose(rival, ai, Math.PI);
  rival.hand.position.set(ai.x - .32, 1.15, ai.z + .45); rival.hand.quaternion.setFromUnitVectors(V(0, 1, 0), V(-.25, 1, .25).normalize());
  meShadow.position.set(player.x, .006, player.z); meShadow.scale.setScalar(1 - Math.min(.5, player.y)); rivalShadow.position.set(ai.x, .006, ai.z);
  cock.position.set(cp.x, cp.y, cp.z); const vv = shuttle.state.v; if (Math.hypot(vv.x, vv.y, vv.z) > .5) cock.quaternion.setFromUnitVectors(V(0, 1, 0), V(-vv.x, -vv.y, -vv.z).normalize());
  cockShadow.position.set(cp.x, .007, cp.z);
  // Racket trail.
  const head = me.headWorld(V()); trailPts.pop(); trailPts.unshift(head); trailGeo.setFromPoints(trailPts); trail.material.opacity = Math.min(.8, swing.speed / C.swing.fullSpeed);
  // Camera: behind the player, looking toward the net; the racket stays in view in front.
  const camGoal = V(player.x * .8, C.camera.up + player.y * .4, player.z + C.camera.back);
  camera.position.lerp(camGoal, Math.min(1, dt0 * C.camera.follow));
  camera.lookAt(player.x * .5, C.camera.lookUp + player.y * .3, player.z - C.camera.lookAhead);
  if (callTimer > 0 && (callTimer -= dt0) <= 0) { $('call').textContent = ''; $('sub').textContent = ''; }
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
function pose(f, s, yaw) {
  f.body.position.set(s.x, PELVIS + s.y + Math.abs(Math.sin(s.step * Math.PI)) * .03, s.z); f.body.rotation.y = yaw;
  f.feet.forEach((foot, i) => {
    const side = foot.userData.side, ph = Math.sin(s.step * Math.PI + (i ? Math.PI : 0)), c = Math.cos(yaw), si = Math.sin(yaw);
    const lx = side * .17, lz = ph * .12, lift = Math.max(0, ph) * .06 * (Math.hypot(s.vx, s.vz) > .3 ? 1 : 0);
    foot.position.set(s.x + lx * c + lz * si, s.y + lift, s.z - lx * si + lz * c); foot.rotation.y = yaw;
  });
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize(); hud();
camera.position.set(0, C.camera.up, player.z + C.camera.back); camera.lookAt(0, 1, 0);
$('start').disabled = false; $('start').querySelector('span').textContent = '경기 시작';
requestAnimationFrame(frame);
window.third = {CONFIG, shuttle, player, ai, score, get phase() { return phase; }, swing, camera, me, rival};
