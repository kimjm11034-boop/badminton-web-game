// Layered motion controller for the doubles athletes (66-bone rig, 67 clips).
//
// Layers, evaluated every frame:
//   1. lower body  - stance idle, split step, directional footwork or the stroke's own footwork
//   2. upper body  - stance arms or the stroke, so the arms can prepare while the legs still travel
//   3. contact     - the stroke is started early enough that its measured contact frame lands on
//                    the planned contact time, and the body glides so the string bed meets the shuttle
//   4. feet        - planted feet are locked to the floor with two-bone leg IK (no skating, no sinking)
//   5. head        - eyes track the shuttle
//   6. grip        - racket rolls in the fingers for forehand/backhand, fingers relax and squeeze
import * as T from 'three';
import * as R from './motion-rules.js';
import {attackCutHeight,overheadHeight} from '../rules/simulation.js';

const LOWER = /^(root|pelvis[LR]|upperleg0[12][LR]|lowerleg0[12][LR]|foot[LR])$/;
const RACKET = /^Racket/;
const boneOf = track => track.name.slice(0, track.name.lastIndexOf('.'));
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
const findRacket = model => model.children.find(o => RACKET.test(o.name)) || model.getObjectByProperty('name', 'Racket_·_woven_21__23');

function subClip(clip, keep, name) {
  return new T.AnimationClip(name, clip.duration, clip.tracks.filter(t => keep(boneOf(t))).map(t => t.clone()));
}

// Left/right mirror of a clip. The rig's bind pose is exactly symmetric under
// (x,-y,-z,w) for rotations and -x for translations (verified at 0.00 deg).
export function mirrorClip(clip, name = clip.name + '~mirror') {
  const swap = n => /[LR]$/.test(n) && n !== 'root' ? n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L') : n;
  const tracks = clip.tracks.map(t => {
    const bone = boneOf(t), prop = t.name.slice(bone.length + 1), v = t.values.slice();
    if (prop === 'quaternion') for (let i = 0; i < v.length; i += 4) { v[i + 1] = -v[i + 1]; v[i + 2] = -v[i + 2]; }
    else if (prop === 'position') for (let i = 0; i < v.length; i += 3) v[i] = -v[i];
    return new t.constructor(swap(bone) + '.' + prop, t.times.slice(), v);
  });
  return new T.AnimationClip(name, clip.duration, tracks);
}

// ---------------------------------------------------------------------------
// Library analysis: measured once per GLB, shared by every athlete.
// ---------------------------------------------------------------------------
export function analyzeLibrary(model, clips, catalog) {
  const byName = new Map(clips.map(c => [c.name, c]));
  const meta = new Map(catalog.map(c => [c.id, c]));
  const mixer = new T.AnimationMixer(model);
  const root = model.getObjectByName('root'), racket = findRacket(model), wrist = model.getObjectByName('wristR');
  const head = V(), prev = V(), q = Q(), n = V(), mInv = new T.Matrix4();
  model.updateMatrixWorld(true);
  const modelInv = model.matrixWorld.clone().invert();
  const evalAt = (action, t) => { action.time = t; mixer.update(0); model.updateMatrixWorld(true); };
  // Racket in the hand: once the grip is seated, the head follows wrist x grip instead of the clip keys.
  const seatedM = new T.Matrix4();
  const racketWorld = () => library.gripSeated ? seatedM.copy(wrist.matrixWorld).multiply(library.gripAnalysis || library.gripOffset) : racket.matrixWorld;
  const headAt = out => out.set(0, R.STRING_CENTRE, 0).applyMatrix4(racketWorld()).applyMatrix4(modelInv);
  const library = {strokes: {}, footwork: [], clips: {}, gripOffset: null};

  const wanted = new Set(['ready', 'split', 'shuffle', 'cross', 'lunge']);
  for (const s of Object.values(R.STROKES)) for (const k of ['fore', 'back', 'jump', 'low', 'high', 'highBack', 'overhead']) for (const id of s[k] || []) wanted.add(id);
  for (const p of Object.values(R.PREP)) { wanted.add(p.fore); wanted.add(p.back); }
  for (const s of Object.values(R.STANCES)) { wanted.add(s.lower.clip); wanted.add(s.upper.clip); }

  for (const id of wanted) {
    const clip = byName.get(id);
    if (!clip) continue;
    const clean = new T.AnimationClip(id, clip.duration, clip.tracks.filter(t => !RACKET.test(boneOf(t))));
    // Root path sampled at 60 Hz for root-motion playback and footwork speeds.
    mixer.stopAllAction();
    const action = mixer.clipAction(clip); action.reset().play();
    const steps = Math.max(2, Math.ceil(clip.duration * 60)), rootPath = new Float32Array((steps + 1) * 3);
    for (let i = 0; i <= steps; i++) { evalAt(action, clip.duration * i / steps); rootPath.set([root.position.x, root.position.y, root.position.z], i * 3); }
    if (!library.gripOffset) {
      library.gripOffset = mInv.copy(wrist.matrixWorld).invert().multiply(racket.matrixWorld).clone();
      // Seat the handle inside the curled fingers (user grip blueprint 2026-11-28: handshake grip,
      // handle across the palm from the little-finger side to the index side, fingers wrapped
      // round it). Tunnel centre = mean of the finger joints, axis = little-finger -> index curls.
      const joint = (f, k) => model.getObjectByName(`finger${f}-${k}R`)?.getWorldPosition(V());
      const curl = f => { const p = [1, 2, 3].map(k => joint(f, k)).filter(Boolean); return p.length ? p.reduce((a, b) => a.add(b), V()).multiplyScalar(1 / p.length) : null; };
      const index = curl(2), little = curl(5), all = [2, 3, 4, 5].map(curl);
      if (index && little && all.every(Boolean) && !globalThis.process?.env?.NO_SEAT) {
        const centre = all.reduce((a, b) => a.add(b), V()).multiplyScalar(1 / 4), across = index.clone().sub(little).normalize();
        const rq = racket.getWorldQuaternion(Q()), shaft = V(0, 1, 0).applyQuaternion(rq);
        // Diagonal across the palm: between the clip's shaft and the finger line (GRIP_TILT share).
        const axis = shaft.clone().lerp(across, R.GRIP_TILT).normalize();
        // Slide along the handle (it stays in the fingers) so the string bed keeps the clip's reach from the wrist.
        const W = wrist.getWorldPosition(V()), reach = V(0, R.STRING_CENTRE, 0).applyMatrix4(racket.matrixWorld).distanceTo(W);
        let lo = -.06, hi = .06;
        for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (centre.clone().addScaledVector(axis, R.STRING_CENTRE + m).distanceTo(W) < reach) lo = m; else hi = m; }
        const seated = new T.Matrix4().compose(centre.clone().addScaledVector(axis, (lo + hi) / 2), Q().setFromUnitVectors(shaft, axis).multiply(rq), V(1, 1, 1));
        library.gripOffset = mInv.copy(wrist.matrixWorld).invert().multiply(seated).clone();
        library.gripSeated = true;
        library.gripAuthored = library.gripOffset.clone();
        // Finger-tunnel centre in wrist space (read by the spec model lab, motion-lab/model/).
        library.gripTunnel = centre.clone().applyMatrix4(mInv.copy(wrist.matrixWorld).invert());
        // Racket on the wrist joint (user sketch 2026-11-28: elbow - wrist - racket, no joint at the hand):
        // the shaft runs from the wrist joint through the middle of the curled fingers, butt cap on the
        // joint. The racket keeps every authored direction: the hand turns by the constant gripFix
        // (applied to the wrist in the controller) so wrist x gripFix x gripOffset = wrist x authored.
        if (R.GRIP_THROUGH_WRIST) {
          const tc = centre.clone().applyMatrix4(mInv.copy(wrist.matrixWorld).invert()), gp = V(), gq = Q();
          library.gripOffset.decompose(gp, gq, V());
          const along = tc.clone().normalize(), rot = Q().setFromUnitVectors(V(0, 1, 0).applyQuaternion(gq), along).multiply(gq);
          // Same wrist -> string-bed distance as the seated grip, so every reach and contact stays put.
          const reachOld = V(0, R.STRING_CENTRE, 0).applyMatrix4(library.gripOffset).length();
          library.gripOffset = new T.Matrix4().compose(along.clone().multiplyScalar(R.GRIP_BUTT ?? reachOld - R.STRING_CENTRE), rot, V(1, 1, 1));
          library.gripFix = gq.clone().multiply(rot.clone().invert());
          library.gripAnalysis = new T.Matrix4().makeRotationFromQuaternion(library.gripFix).multiply(library.gripOffset);
        }
      }
    }
    const info = {id, duration: clip.duration, rootPath, steps, lower: subClip(clean, LOWER.test.bind(LOWER), id + ':lower'), upper: subClip(clean, b => !LOWER.test(b), id + ':upper')};
    const m = meta.get(id);
    if (m?.contact != null && R.FACE_AIM[id]) {
      // Contact = the catalogued contact pose. The racket-head speed peak is recorded for
      // reference only: in the photo-based clips it falls in the follow-through
      // (racket already descending), so it is not a reliable contact estimate.
      const c0 = m.contact * clip.duration;
      let best = -1, bestT = c0;
      const t0 = Math.max(1 / 240, c0 - .10);
      evalAt(action, t0 - 1 / 240); headAt(prev);
      for (let t = t0; t <= Math.min(clip.duration, c0 + .14); t += 1 / 240) {
        evalAt(action, t); headAt(head);
        const speed = head.distanceTo(prev) * 240; prev.copy(head);
        if (speed > best) { best = speed; bestT = t; }
      }
      const peakT = bestT; bestT = c0;
      evalAt(action, bestT);
      const racketAt = headAt(V());
      const rootAt = root.position.clone();
      // Grip roll: rotate the handle in the fingers so the face meets FACE_AIM.
      racket.getWorldQuaternion(q);
      const aim = R.FACE_AIM[id], want = V().set(-aim[0], aim[1], aim[2]).normalize();
      const roll = Q(), axis = V(0, 1, 0);
      let bestRoll = 0, bestDot = -1, baseDot = 0;
      for (let a = -.6; a <= .6001; a += .02) {
        n.set(0, 0, 1).applyQuaternion(roll.setFromAxisAngle(axis, a)).applyQuaternion(q);
        const d = Math.abs(n.dot(want));
        if (Math.abs(a) < 1e-6) baseDot = d;
        if (d > bestDot + 1e-4) { bestDot = d; bestRoll = a; }
      }
      Object.assign(info, {contactT: bestT, catalogContactT: c0, peakSpeed: best, peakT, racketAt, rootAt, gripRoll: bestRoll,
        faceErrorBefore: Math.acos(Math.min(1, baseDot)) * 180 / Math.PI, faceErrorAfter: Math.acos(Math.min(1, bestDot)) * 180 / Math.PI});
      library.strokes[id] = info;
    }
    library.clips[id] = info;
  }
  // Footwork segments: direction and natural speed from the root path.
  for (const seg of R.FOOTWORK) {
    const info = library.clips[seg.clip];
    if (!info) continue;
    const a = sampleRoot(info, seg.from), b = sampleRoot(info, seg.to);
    let dx = b.x - a.x; const dz = b.z - a.z;
    if (seg.mirror) dx = -dx;
    const dist = Math.hypot(dx, dz), time = seg.to - seg.from;
    library.footwork.push({...seg, dir: {right: -dx / dist, forward: dz / dist}, speed: dist / time, distance: dist,
      lower: seg.mirror ? (info.lowerMirror ||= mirrorClip(info.lower, seg.clip + ':lower~mirror')) : info.lower});
  }
  mixer.stopAllAction(); mixer.uncacheRoot(model);
  return library;
}

export function sampleRoot(info, t, out = V()) {
  const f = Math.min(info.steps, Math.max(0, t / info.duration * info.steps)), i = Math.min(info.steps - 1, Math.floor(f)), k = f - i, p = info.rootPath;
  return out.set(p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * k, p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * k, p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * k);
}

// ---------------------------------------------------------------------------
// Per-athlete controller
// ---------------------------------------------------------------------------
class Layer {
  constructor(mixer) { this.mixer = mixer; this.entries = []; this.key = null; }
  set(key, clip, {fade = .16, clock}) {
    if (this.key === key) { this.entries.at(-1).clock = clock; return; }
    this.key = key;
    for (const e of this.entries) e.target = 0, e.rate = 1 / Math.max(.01, fade);
    const action = this.mixer.clipAction(clip);
    action.enabled = true; action.setLoop(T.LoopOnce, 0); action.clampWhenFinished = true; action.play();
    const existing = this.entries.find(e => e.action === action);
    if (existing) { existing.target = 1; existing.rate = 1 / Math.max(.01, fade); existing.clock = clock; this.entries.splice(this.entries.indexOf(existing), 1); this.entries.push(existing); return; }
    this.entries.push({action, weight: this.entries.length ? 0 : 1, target: 1, rate: 1 / Math.max(.01, fade), clock});
  }
  apply(dt) {
    for (const e of this.entries) {
      e.weight += Math.sign(e.target - e.weight) * Math.min(Math.abs(e.target - e.weight), e.rate * dt);
      e.action.time = Math.min(e.action.getClip().duration, Math.max(0, e.clock()));
    }
    for (const e of this.entries.filter(e => e.weight <= 1e-3 && e.target === 0)) { e.action.stop(); this.entries.splice(this.entries.indexOf(e), 1); }
    const total = this.entries.reduce((s, e) => s + e.weight, 0) || 1;
    for (const e of this.entries) e.action.setEffectiveWeight(e.weight / total);
  }
}

const clamp01 = x => Math.min(1, Math.max(0, x));
const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * dt));

export function createPlayerMotion({model, library, id, toWorld = p => new T.Vector3(p.x, p.z, -p.y), seed = id * 7, features = {}}) {
  // Every layer can be switched off for inspection and A/B measurement.
  const F = {feet: true, look: true, lean: true, chain: true, wrist: true, reach: true, offArm: true, match: true, donor: true, aim: true, knees: true, straightWrist: true, faceFollow: true, gripDetail: true, mirrorHand: true, blueprintRacket: true, elbowLine: true, ...features};
  const mixer = new T.AnimationMixer(model);
  const lower = new Layer(mixer), upper = new Layer(mixer);
  const bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name] = o; });
  // Clean (mixer-only) pose of the previous frame. three's PropertyMixer writes a bone only
  // when its blended value changed, and bones without a track are never written, so the
  // additive layers below (lean, chain, IK, gaze, grip) are undone before every mixer pass
  // or they would accumulate (measured: trunk toppling to 178 deg while shuffling).
  const cleanRotation = Object.values(bones).map(b => [b, b.quaternion.clone()]);
  const root = bones.root, racket = findRacket(model), wrist = bones.wristR;
  // Bind (straight) wrist rotations: hand and forearm in one line (user 2026-11-28).
  const straight = ['wristL', 'wristR'].map(n => [bones[n], bones[n].quaternion.clone()]);
  if (racket) racket.matrixAutoUpdate = true;

  // Leg chains and bind measurements (model space).
  model.updateMatrixWorld(true);
  const modelInvQ = model.getWorldQuaternion(Q()).invert();
  const legs = ['L', 'R'].map(s => {
    const hip = bones['upperleg01' + s], knee = bones['lowerleg01' + s], ankle = bones['foot' + s];
    const H = hip.getWorldPosition(V()), K = knee.getWorldPosition(V()), A = ankle.getWorldPosition(V());
    const toe = V(0, 0, 1).applyQuaternion(model.getWorldQuaternion(Q())).applyQuaternion(ankle.getWorldQuaternion(Q()).invert());
    return {side: s, hip, knee, ankle, toe, a: H.distanceTo(K), b: K.distanceTo(A), lock: null, weight: 0, animated: V(), out: V()};
  });
  // Head forward axis in head-bone space (model faces +Z).
  const headFwd = V(0, 0, 1).applyQuaternion(model.getWorldQuaternion(Q())).applyQuaternion(bones.head.getWorldQuaternion(Q()).invert());
  const chestFwd = V(0, 0, 1).applyQuaternion(model.getWorldQuaternion(Q())).applyQuaternion(bones.spine01.getWorldQuaternion(Q()).invert());
  const headUp = V(0, 1, 0).applyQuaternion(model.getWorldQuaternion(Q())).applyQuaternion(bones.head.getWorldQuaternion(Q()).invert());
  const chestUp = V(0, 1, 0).applyQuaternion(model.getWorldQuaternion(Q())).applyQuaternion(bones.spine01.getWorldQuaternion(Q()).invert());
  // Finger curl axes from the static grip in the clips.
  // Finger curl axes, measured from the clips' grip (identical in all 67 clips):
  // the axis is normal to the plane of the bent finger, so +angle curls, -angle opens.
  const fingers = [], handAxes = {};
  const curlSetup = () => {
    for (let f = 1; f <= 5; f++) {
      const b1 = bones[`finger${f}-1R`], b2 = bones[`finger${f}-2R`], b3 = bones[`finger${f}-3R`];
      if (!b1 || !b2 || !b3) continue;
      const p1 = b1.getWorldPosition(V()), p2 = b2.getWorldPosition(V()), p3 = b3.getWorldPosition(V());
      const s1 = p2.clone().sub(p1), s2 = p3.clone().sub(p2), axisW = V().crossVectors(s1, s2);
      if (axisW.lengthSq() < 1e-12) axisW.set(1, 0, 0).applyQuaternion(b1.getWorldQuaternion(Q()));
      axisW.normalize();
      const bend = Math.max(.25, s1.angleTo(s2));
      for (const bone of [b1, b2]) fingers.push({bone, axis: axisW.clone().applyQuaternion(bone.getWorldQuaternion(Q()).invert()), bend, thumb: f === 1});
      // Palm normal (abduction / radial-ulnar axis) in finger and wrist space, for the grip details.
      const palmW = V().crossVectors(axisW, s1).normalize();
      if (f === 2) handAxes.indexSpread = palmW.clone().applyQuaternion(b1.getWorldQuaternion(Q()).invert());
      if (f === 1) handAxes.thumbSpread = palmW.clone().applyQuaternion(b1.getWorldQuaternion(Q()).invert());
      if (f === 3) { handAxes.palm = palmW.clone().applyQuaternion(wrist.getWorldQuaternion(Q()).invert()); handAxes.dir = s1.clone().normalize(); }
      if (f === 2) handAxes.index = p1.clone(); if (f === 5) handAxes.little = p1.clone();
    }
    // Sign that turns the hand toward the little finger (ulnar deviation).
    if (handAxes.palm && handAxes.index && handAxes.little) {
      const n = handAxes.palm.clone().applyQuaternion(wrist.getWorldQuaternion(Q()));
      handAxes.ulnarSign = Math.sign(V().crossVectors(n, handAxes.dir).dot(handAxes.little.clone().sub(handAxes.index))) || 1;
    }
  };
  const rng = (() => { let s = (seed * 2654435761) >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();

  const state = {clipShaft: V(0, 1, 0), clipShaftW: 0,
    mode: 'stance', stance: 'ready', stroke: null, split: null, gait: null, gaitClock: 0, idleClock: rng() * 2,
    lastSwing: null, gripRoll: 0, gripBack: 0, firm: .45, offset: V(), match: V(), yaw: 0,
    look: null, phase: null, debug: {},
  };
  let curlReady = false;

  function stanceSources(name) {
    const s = R.STANCES[name] || R.STANCES.ready;
    const src = part => {
      const info = library.clips[s[part].clip] || library.clips.ready;
      return {info, clock: s[part].loop ? () => state.idleClock % info.duration : () => s[part].time * info.duration, key: name + ':' + part};
    };
    return {lower: src('lower'), upper: src('upper'), def: s};
  }

  function beginStroke(clipId, contactAt, now, ctx, reason) {
    const info = library.strokes[clipId] || library.strokes.drive;
    const plan = R.scheduleStroke(now, contactAt, info.contactT);
    state.stroke = {clip: info.id, info, contactAt, ...plan, reason, rootStart: sampleRoot(info, plan.from), target: ctx.target || null, decided: reason === 'hit'};
  }

  function switchStroke(clipId, now) {
    const s = state.stroke, info = library.strokes[clipId];
    if (!s || !info || s.clip === clipId) return;
    // Keep the contact instant: map the clock so the new clip is at its own contact at contactAt.
    const t = R.strokeClock(s, now) - s.info.contactT + info.contactT;
    // Root motion continues from the same body position: offset the new clip's root start
    // by how far the old clip had already travelled.
    const travelled = sampleRoot(s.info, R.strokeClock(s, now)).sub(s.rootStart);
    // The new clip places the feet differently: planted feet take a quick adjusting step.
    for (const leg of legs) if (leg.lock) leg.stepping = true;
    Object.assign(s, {switchedAt: now, clip: clipId, info, from: Math.max(0, t), startAt: now, rate: 1, rootStart: sampleRoot(info, Math.max(0, t)).sub(travelled), decided: true});
  }

  function update(ctx, dt) {
    const {me, now} = ctx;
    state.dt = dt; ctxNow = now;
    state.idleClock += dt;
    const speed = Math.hypot(me.vx || 0, me.vy || 0), sideSign = R.side(me.id);
    const loc = R.toLocal(sideSign, me.vx || 0, me.vy || 0);

    // --- stroke decisions --------------------------------------------------
    const plan = ctx.plan;
    if (plan && plan.actor === me.id && plan.target && plan.target.at > now - .02 && (!state.stroke || Math.abs(state.stroke.contactAt - plan.target.at) > .03) && !(state.stroke?.decided && now < state.stroke.contactAt + .25)) {
      const fam = R.predictFamily(plan.target, ctx.length), hand = R.predictHand(plan.target, me);
      const clip = plan.jumpSmash ? 'jump-smash' : R.prepClip(fam, hand);
      beginStroke(clip, plan.target.at, now, {target: plan.target}, 'plan');
    }
    if (ctx.phase === 'serve' && ctx.server === me.id && ctx.deadline != null && !state.stroke) {
      beginStroke('short-serve', ctx.deadline, now, {target: null}, 'serve');
    }
    if (me.swing != null && me.swing !== state.lastSwing) {
      const fresh = state.lastSwing !== null && now - me.swing < .3;
      state.lastSwing = me.swing;
      if (fresh) {
        const clip = me.jumpStroke && me.shot === 'smash' ? 'jump-smash' : R.pickStroke(me.shot, me.hand, {z: me.hit?.z ?? 1.5, jump: me.jump || 0, seed: Math.floor(rng() * 97)});
        if (state.stroke && Math.abs(state.stroke.contactAt - me.swing) < .35) {
          state.stroke.contactAt = me.swing;
          if (R.keepsExpertMotion(state.stroke.clip, clip)) state.stroke.style = clip; else switchStroke(clip, now);
          state.stroke.decided = true;
        }
        else beginStroke(clip, me.swing, now - .0001, {target: me.hit ? {...me.hit, at: me.swing} : null}, 'hit');
        if (me.hit) state.stroke.target = {...me.hit, at: me.swing};
      }
    }
    // Someone else took the shuttle: abandon an undecided preparation.
    if (state.stroke && !state.stroke.decided && state.stroke.reason === 'plan' && plan?.actor !== me.id) state.stroke = null;
    const stroke = state.stroke;
    if (stroke) {
      const t = R.strokeClock(stroke, now), endT = stroke.info.duration;
      const recovered = t - stroke.info.contactT > .55 && speed > .9;
      if (t >= endT - 1e-3 || recovered || (now > stroke.contactAt + .4 && !stroke.decided)) state.stroke = null;
    }

    // --- split step ---------------------------------------------------------
    if (plan && R.team(plan.actor) !== R.team(me.id) && plan.target && (!state.stroke || now > state.stroke.contactAt + .25)) {
      const w = R.splitWindow(plan.target.at);
      if (now >= w.start && now < w.land + .38 && state.split?.land !== w.land) state.split = {start: w.start, land: w.land};
    }
    if (state.split && now > state.split.land + .40) state.split = null;

    // --- choose layer sources ----------------------------------------------
    state.stance = R.chooseStance(ctx);
    const st = stanceSources(state.stance);
    let lowerSrc = st.lower, upperSrc = st.upper, rootMode = 'cancel';
    state.mode = 'stance'; state.phase = null;
    // A hop in the air always finishes its flight, even if the travel stops mid-hop.
    const inFlight = state.gait?.id === 'hop' && state.hop?.flight;
    const moving = speed > .45 || inFlight;
    if (moving) {
      const t = plan?.actor === me.id ? plan.target : null;
      const lungeIn = !!t && Math.abs(t.y) < 2.6 && t.at - now < .75 && t.at > now;
      const since = now - (me.swing ?? -10), gaitSpan = state.gait ? state.gait.to - state.gait.from : 1;
      const pushBack = since >= 0 && since < .9 && !(/^recover-front/.test(state.gait?.id) && state.gaitClock > gaitSpan);
      // Three steps: lunge (in / push back), hop backwards, otherwise a pivoted side step.
      // BWF: chassés "normally occur singly or in pairs"; longer travel is covered with hops.
      if (/^side-/.test(state.gait?.id) && state.gaitClock > 1.8 * (state.gait.to - state.gait.from)) state.longTravel = true;
      const backward = inFlight || ((loc.forward < -.4 * speed || state.longTravel) && !lungeIn && !pushBack);
      state.pivot = lungeIn || pushBack ? 0 : R.chassePivot(loc.right, loc.forward);
      const c = Math.cos(state.yaw), sn = Math.sin(state.yaw);
      const bodyR = loc.right * c + loc.forward * sn, bodyF = -loc.right * sn + loc.forward * c;
      const seg = backward ? null : lungeIn || pushBack ? R.chooseFootwork(loc.right, loc.forward, R.allowedFootwork(library.footwork, {lungeIn, pushBack}).filter(f => !/^side-/.test(f.id)))
        : R.chooseFootwork(bodyR, bodyF, R.allowedFootwork(library.footwork));
      if (backward) {
        // A hop starts with a short push (0.06 s) then the flight, not a full ground phase.
        if (state.gait?.id !== 'hop') { state.gait = {...R.HOP, from: 0, to: R.HOP.cycle}; state.gaitClock = R.HOP.ground * R.HOP.cycle - .06; }
        state.gaitClock += dt;
        state.hop = R.hopPhase((state.gaitClock % R.HOP.cycle) / R.HOP.cycle);
        state.mode = 'footwork';
      } else if (seg) {
        if (state.gait?.id !== seg.id) { state.gait = seg; state.gaitClock = 0; }
        state.gaitClock += dt * R.footworkRate(speed, seg);
        const span = seg.to - seg.from;
        const g = seg.from + (state.gaitClock % span), cycle = Math.floor(state.gaitClock / span);
        // A new key per cycle cross-fades the seam between the end and start of the step.
        lowerSrc = {info: {lower: seg.lower, upper: null, duration: library.clips[seg.clip].duration}, clock: () => g, key: 'gait:' + seg.id + ':' + cycle, fade: .14};
        state.mode = 'footwork';
      }
    } else { state.gait = null; state.pivot = null; state.longTravel = false; }
    if (state.gait?.id !== 'hop') state.hop = null;
    // Split-step all around the court (BWF): also while drifting back to base, around the landing.
    const splitPhase = state.split && now >= state.split.land - .3 && now <= state.split.land + .12;
    if (state.split && (!moving || (splitPhase && speed < 1.8))) {
      const info = library.clips[R.SPLIT.clip];
      const landAt = state.split.land, clock = () => R.SPLIT.land + (now - landAt);
      lowerSrc = {info, clock, key: 'split:' + landAt, fade: .1};
      state.mode = 'split';
    }
    if (stroke && state.stroke) {
      const t = R.strokeClock(stroke, now);
      if (now >= stroke.startAt - 1e-4) {
        const src = {info: stroke.info, clock: () => R.strokeClock(stroke, now), key: 'stroke:' + stroke.clip + ':' + stroke.contactAt.toFixed(3), fade: stroke.decided && stroke.reason !== 'hit' ? .07 : .12};
        upperSrc = src;
        // Release the legs into the first recovery step while the racket finishes its arc.
        // A jump carries its own landing, so keep the jump's legs through weight acceptance.
        const sinceHit=t-stroke.info.contactT;
        const release=stroke.clip==='jump-smash'?.48:/hairpin|push|serve/.test(stroke.clip)?.14:.24;
        if (!moving || (sinceHit>=-.30 && sinceHit<release)) {
          lowerSrc = src;
          if (stroke.clip === 'jump-smash') {
            // The recorded feet peak about 0.23 s before the revised racket contact.
            // Delay only the lower-body clock and rejoin the original track after landing.
            const shift = .23 * Math.max(0, 1 - Math.abs(sinceHit) / .65);
            lowerSrc = {...src, clock: () => Math.max(0, t - shift)};
          }
          rootMode = 'stroke';
        }
        state.mode = 'stroke'; state.phase = R.strokePhase(t, stroke.info.contactT);
      }
    }
    lower.set(lowerSrc.key, lowerSrc.info.lower, {fade: lowerSrc.fade ?? .2, clock: lowerSrc.clock});
    upper.set(upperSrc.key, upperSrc.info.upper || library.clips.ready.upper, {fade: upperSrc.fade ?? .2, clock: upperSrc.clock});
    for (const [b, q] of cleanRotation) b.quaternion.copy(q);
    lower.apply(dt); upper.apply(dt);
    // Learned preparation: blend the expert capture's upper body into photo-based strokes.
    state.donor = 0;
    const donorId = F.donor && state.stroke && state.mode === 'stroke' ? R.donorFor(state.stroke.clip) : null, donorInfo = donorId && library.strokes[donorId];
    if (donorInfo) {
      const s = state.stroke, d = R.strokeClock(s, now) - s.info.contactT, w = R.donorWeight(d);
      const act = mixer.clipAction(donorInfo.donorUpper ||= donorInfo.upper.clone());   // own action, never the stroke's
      if (w > .001) {
        act.enabled = true; act.setLoop(T.LoopOnce, 0); act.clampWhenFinished = true; act.play();
        act.time = Math.min(donorInfo.duration, Math.max(0, donorInfo.contactT + d));
        for (const e of upper.entries) e.action.setEffectiveWeight(e.action.getEffectiveWeight() * (1 - w));
        act.setEffectiveWeight(w); state.donor = w; state.donorClip = donorId;
        // Lower body (pelvis rotation, knee bend) only while the stroke drives the legs.
        const wl = lower.key?.startsWith('stroke:') ? w * R.donorLowerShare(s.clip) : 0;
        const lact = mixer.clipAction(donorInfo.donorLower ||= donorInfo.lower.clone());
        if (wl > .001) {
          lact.enabled = true; lact.setLoop(T.LoopOnce, 0); lact.clampWhenFinished = true; lact.play(); lact.time = act.time;
          for (const e of lower.entries) e.action.setEffectiveWeight(e.action.getEffectiveWeight() * (1 - wl));
          lact.setEffectiveWeight(wl);
        } else lact.stop();
      } else { act.stop(); if (donorInfo.donorLower) mixer.existingAction(donorInfo.donorLower)?.stop(); }
    }
    if (!state.donor) for (const v of Object.values(R.DONORS)) { const i = library.strokes[v.clip]; if (i?.donorUpper) mixer.existingAction(i.donorUpper)?.stop(); if (i?.donorLower) mixer.existingAction(i.donorLower)?.stop(); }
    mixer.update(0);
    for (const [b, q] of cleanRotation) q.copy(b.quaternion);
    if (!curlReady) { model.updateMatrixWorld(true); curlSetup(); curlReady = true; }

    // --- root placement & contact matching ---------------------------------
    const rootNow = root.position;
    const want = V(-rootNow.x, 0, -rootNow.z);
    const match = V();
    let matchRate = 6;
    if (state.stroke) {
      const s = state.stroke, t = R.strokeClock(s, now), afterContact = t - s.info.contactT;
      const w = afterContact < .2 ? 1 : Math.max(0, 1 - (afterContact - .2) / .35);
      // The stroke's own footwork (lunge, scissor, recovery step) is played as root motion.
      if (rootMode === 'stroke') { want.x += w * (rootNow.x - s.rootStart.x); want.z += w * (rootNow.z - s.rootStart.z); }
      if (F.match && s.target && model.parent) {
        // Where must the body stand so the string bed reaches the shuttle at contact?
        // Applied from the moment the stroke is planned, so it is absorbed by the approach steps.
        const local = model.parent.worldToLocal(toWorld(s.target).clone());
        // With a learned-preparation donor the racket at contact is mostly the donor's (relative to the root).
        const donorInfo = F.donor ? library.strokes[R.donorFor(s.clip)] : null, rel = s.info.racketAt.clone().sub(s.info.rootAt);
        if (donorInfo) rel.lerp(donorInfo.racketAt.clone().sub(donorInfo.rootAt), R.donorWeight(0));
        const racketAt = rel.add(s.info.rootAt).sub(V(s.rootStart.x, 0, s.rootStart.z)).applyAxisAngle(V(0, 1, 0), state.yaw);
        match.set(local.x - racketAt.x, 0, local.z - racketAt.z);
        const len = match.length(); if (len > 1.5) match.multiplyScalar(1.5 / len);
        match.multiplyScalar(w);
        matchRate = now < s.startAt ? 5 : afterContact < -.15 ? 8 : 16;
        if (s.switchedAt != null && now - s.switchedAt < .15) matchRate = 30;   // catch up after a late clip change
      }
    }
    state.match.x = damp(state.match.x, match.x, matchRate, dt); state.match.z = damp(state.match.z, match.z, matchRate, dt);
    // Body turns gently toward the shuttle when not swinging.
    let yawTarget = 0;
    if (ctx.ball && !state.stroke && model.parent) {
      const b = model.parent.worldToLocal(toWorld(ctx.ball).clone());
      if (b.z > .3) yawTarget = Math.max(-.45, Math.min(.45, Math.atan2(b.x, b.z) * .45));
    }
    if (state.mode === 'footwork' && state.pivot != null && !state.stroke) yawTarget = state.pivot;
    if (!state.stroke) state.yaw = damp(state.yaw, yawTarget, 4, dt);
    model.rotation.y = state.yaw;
    const crouch = (R.STANCES[state.stance]?.crouch || 0) * (state.mode === 'stance' ? 1 : 0);
    state.crouch = damp(state.crouch || 0, crouch, 6, dt);
    want.applyAxisAngle(V(0, 1, 0), state.yaw);
    model.position.set(want.x + state.match.x, -state.crouch, want.z + state.match.z);
    model.updateMatrixWorld(true);

    // Blueprint racket direction (user 2026-11-28, "match the drawing"): the clip's own wrist with the
    // seated grip gives the drawing's racket for the ready stance and the overhead t1-t4 stages; it is
    // kept in the forearm frame so the straight-wrist and arm layers below carry it with the arm.
    // Hand sliding down the handle for a high backhand (racket on the wrist joint loses the old
    // grip's sideways lever, 2026-11-28): the racket slides out along its shaft during those strokes.
    if (library.gripOffset) {
      state.gripSlide = damp(state.gripSlide || 0, library.gripFix && state.stroke && R.BACKHAND_SLIDE_CLIPS.includes(state.stroke.clip) ? R.BACKHAND_SLIDE : 0, 10, dt);
      gripNow.copy(library.gripOffset).multiply(pm.makeTranslation(0, state.gripSlide, 0));
    }
    if (racket && library.gripOffset) {
      const s = state.stroke, ov = s && R.BLUEPRINT_RACKET.includes(s.clip);
      let w = 0;
      if (ov) { const d = R.strokeClock(s, now) - s.info.contactT; w = clamp01((d + 1.05) / .2) * clamp01((.75 - d) / .2); }
      else if (!s && state.mode === 'stance') w = 1;
      state.clipShaftW = damp(state.clipShaftW || 0, w, ov ? 30 : 8, dt);
      state.clipShaft.set(0, 1, 0).transformDirection(reachM.copy(wrist.matrixWorld).multiply(library.gripAuthored || library.gripOffset)).applyQuaternion(bones.lowerarm01R.getWorldQuaternion(Q()).invert());
    }
    updateGrip(dt, now);
    dynamics(ctx, dt, loc);
    if (F.feet) plantFeet(dt);
    if (F.knees) for (const leg of legs) alignKnee(leg);
    if (F.look) lookAt(ctx.ball ? toWorld(ctx.ball) : null, dt);
    grip();
    state.debug = {mode: state.mode, stance: state.stance, phase: state.phase, clip: state.stroke ? (state.stroke.style ? state.stroke.style + ' ← ' + state.stroke.clip : state.stroke.clip) : null, gait: state.mode === 'footwork' ? state.gait.id : null,
      legs: lower.key, gripRoll: state.gripRoll, gripHand: state.gripBack > .5 ? 'back' : 'fore', firm: state.firm, locks: legs.map(l => l.weight > .5), match: state.match.length()};
    return state.debug;
  }

  // --- trunk & limb dynamics -------------------------------------------------
  // Additive rotations on top of the clips, expressed in the athlete's own axes.
  const UP = V(0, 1, 0), LATERAL = V(1, 0, 0), FORWARD = V(0, 0, 1);
  const spineShare = [['spine04', .15], ['spine03', .25], ['spine02', .30], ['spine01', .30]];
  const arm = (() => {
    const s = bones.upperarm01L, e = bones.lowerarm01L, w = bones.wristL;
    const S = s.getWorldPosition(V()), E = e.getWorldPosition(V()), W = w.getWorldPosition(V());
    return {hip: s, knee: e, ankle: w, a: S.distanceTo(E), b: E.distanceTo(W), keepEnd: false};
  })();
  const racketArm = (() => {
    const s = bones.upperarm01R, e = bones.lowerarm01R;
    const S = s.getWorldPosition(V()), E = e.getWorldPosition(V()), W = wrist.getWorldPosition(V());
    return {hip: s, knee: e, ankle: wrist, a: S.distanceTo(E), b: E.distanceTo(W)};
  })();
  const gripNow = new T.Matrix4(), reachM = new T.Matrix4(), reachR = new T.Matrix4(), gripRot = new T.Matrix4(), gripQ = Q();
  const strings = new T.Object3D();
  wrist.add(strings);
  const strikingArm = {...racketArm, ankle:strings};
  const dyn = state.dyn = {pitch: 0, roll: 0, pitchV: 0, rollV: 0, vPrev: null, drop: 0, dropV: 0, wasAir: false, landed: null, off: 0};
  const axisW = V(), qa = Q(), pq = Q();
  function addRotation(bone, axisModel, angle) {
    if (!angle) return;
    axisW.copy(axisModel).applyQuaternion(model.getWorldQuaternion(qa));
    qa.setFromAxisAngle(axisW, angle);
    bone.parent.getWorldQuaternion(pq);
    bone.quaternion.premultiply(pq.clone().invert().multiply(qa).multiply(pq));
  }
  function spring(x, v, target, k, c, dt) {
    const a = -k * (x - target) - c * v;
    v += a * dt; return [x + v * dt, v];
  }
  function dynamics(ctx, dt, loc) {
    const me = ctx.me, now = ctx.now, s = state.stroke;
    // 1. Momentum: the trunk leans into acceleration and settles with a damped spring.
    const vr = loc.right, vf = loc.forward;
    const prev = dyn.vPrev || {r: vr, f: vf};
    const ar = (vr - prev.r) / Math.max(dt, 1e-3), af = (vf - prev.f) / Math.max(dt, 1e-3);
    dyn.vPrev = {r: vr, f: vf};
    const lim = x => Math.max(-.24, Math.min(.24, x));
    const tp = lim(af * .03 + vf * .035), tr = lim(ar * .03 + vr * .03);
    [dyn.pitch, dyn.pitchV] = spring(dyn.pitch, dyn.pitchV, tp, 70, 13, dt);
    [dyn.roll, dyn.rollV] = spring(dyn.roll, dyn.rollV, tr, 70, 13, dt);
    // 2. Landing: knees absorb the split step and jump landings (the leg IK bends them).
    const air = (me.jump || 0) > .02;
    if (dyn.wasAir && !air) dyn.dropV -= .9;
    dyn.wasAir = air;
    if (state.split && state.split.land !== dyn.landed && now >= state.split.land) { dyn.landed = state.split.land; dyn.dropV -= .55; }
    if (s && s.clip === 'jump-smash') {
      const land = s.info.contactT + .38, t = R.strokeClock(s, now);
      if (t >= land && dyn.jumpLanded !== s.contactAt) { dyn.jumpLanded = s.contactAt; dyn.dropV -= 1.0; }
    }
    [dyn.drop, dyn.dropV] = spring(dyn.drop, dyn.dropV, 0, 160, 17, dt);
    dyn.drop = Math.max(-.11, Math.min(.02, dyn.drop));
    model.position.y += dyn.drop;
    // Hop step: lift, and the racket leg tucks while the non-racket leg carries the hop.
    if (state.hop) {
      model.position.y += state.hop.lift;
      const free = R.HOP.support === 'L' ? 'R' : 'L';
      addRotation(bones['upperleg01' + free], LATERAL, -R.HOP.hip * state.hop.tuck);
      addRotation(bones['lowerleg01' + free], LATERAL, R.HOP.knee * state.hop.tuck);
    }
    // Pelvis carries the lean, the chest counters half of it so the head stays steady.
    if (F.lean) {
    addRotation(root, LATERAL, dyn.pitch);
    addRotation(root, FORWARD, dyn.roll);
    for (const [name, share] of spineShare) { addRotation(bones[name], LATERAL, -dyn.pitch * .45 * share); addRotation(bones[name], FORWARD, -dyn.roll * .45 * share); }
    }
    // 3. Kinetic chain: pelvis leads, chest follows, forearm pronates through contact.
    state.chain = null;
    if (F.chain && s && now >= s.startAt - 1e-4) {
      const t = R.strokeClock(s, now), d = t - s.info.contactT, p = R.chainProfile(s.style || s.clip);
      const P = p.pelvis * R.swingCurve(d + p.lead, p.sigma);           // pelvis yaw (world)
      const C = p.chest * R.swingCurve(d, p.sigma);                    // chest yaw (world), zero at contact
      const E = p.flex * R.swingCurve(d, p.sigma * 1.15);              // back arch -> crunch
      const B = p.side * R.swingCurve(d, p.sigma * 1.15);              // side bend toward the off side
      addRotation(root, UP, P);
      for (const [name, share] of spineShare) {
        addRotation(bones[name], UP, (C - P) * share);
        addRotation(bones[name], LATERAL, E * share);
        addRotation(bones[name], FORWARD, -B * share);
      }
      model.updateMatrixWorld(true);
      // Forearm pronation (supination for the backhand) sweeps through contact.
      const fore = bones.lowerarm02R, wr = bones.wristR;
      const axis = wr.getWorldPosition(V()).sub(fore.getWorldPosition(V())).normalize();
      const pr = -p.pron * R.swingCurve(d, .065);
      fore.parent.getWorldQuaternion(pq);
      fore.quaternion.premultiply(pq.clone().invert().multiply(qa.setFromAxisAngle(axis, pr)).multiply(pq));
      state.chain = {kind: p.kind, pelvis: P, chest: C, separation: C - P, flex: E, pron: pr};
    }
    // 4. Follow-through toward the shot (user 2026-11-28: a different return per angle). After the
    //    hit the chest turns toward where the shuttle was actually sent, cross-court or straight.
    state.aimTurn = 0;
    const since = now - (me.swing ?? -10);
    if (F.aim && ctx.ball && since >= 0 && since < .45) {
      const v = V(ctx.ball.vx || 0, 0, -(ctx.ball.vy || 0));
      if (v.lengthSq() > 1) {
        v.applyQuaternion(model.getWorldQuaternion(Q()).invert());
        const angle = Math.max(-.6, Math.min(.6, Math.atan2(v.x, v.z)));
        const w = since < .1 ? since / .1 : Math.max(0, 1 - (since - .1) / .35);
        state.aimTurn = angle * .55 * w;
        for (const [name, share] of spineShare) addRotation(bones[name], UP, state.aimTurn * share);
      }
    }
    model.updateMatrixWorld(true);
    // Straight wrists (user 2026-11-28): hand and forearm in one line; the arm, not the wrist,
    // brings the racket to the shuttle (4b), and the face comes from the grip roll alone.
    // Straight = bind, plus the blueprint's slight ulnar deviation on the racket wrist, so the reach
    // below already works with the tilted hand and racket.
    const straighten = () => { for (const [b, q] of straight) b.quaternion.copy(q);
      if (library.gripFix) wrist.quaternion.multiply(library.gripFix);   // racket on the wrist joint, same racket direction
      if (F.gripDetail && handAxes.palm) wrist.quaternion.multiply(Q().setFromAxisAngle(handAxes.palm, R.GRIP_DETAIL.ulnar * handAxes.ulnarSign));
      model.updateMatrixWorld(true);
      // Blueprint racket direction: turn the hand so the held shaft points along the drawing's racket.
      if (F.blueprintRacket && state.clipShaftW > .01 && library.gripOffset) {
        const cur = V(0, 1, 0).transformDirection(reachM.copy(wrist.matrixWorld).multiply(library.gripOffset));
        const goal = state.clipShaft.clone().applyQuaternion(bones.lowerarm01R.getWorldQuaternion(Q()));
        const turn = Q().slerp(Q().setFromUnitVectors(cur, goal), state.clipShaftW);
        wrist.parent.getWorldQuaternion(pq);
        wrist.quaternion.premultiply(pq.clone().invert().multiply(turn).multiply(pq));
        wrist.updateMatrixWorld(true);
      } };
    if (F.straightWrist) straighten();
    // 4a. Wrist sets the face: just before impact the wrist turns the string bed toward the
    //     intended direction (on top of the grip roll), limited to 34 degrees.
    state.wristFix = 0;
    if (F.wrist && !F.straightWrist && s && now >= s.startAt - 1e-4 && R.FACE_AIM[s.style || s.clip]) {
      const d = R.strokeClock(s, now) - s.info.contactT, w = Math.exp(-((d / .12) ** 2));
      if (w > .02) {
        const rq = wrist.getWorldQuaternion(Q()).multiply(gripQ.setFromRotationMatrix(gripRot.extractRotation(library.gripOffset))).multiply(Q().setFromAxisAngle(UP, state.gripRoll));
        const n = V(0, 0, 1).applyQuaternion(rq), aim = R.FACE_AIM[s.style || s.clip];
        const want = V(-aim[0], aim[1], aim[2]).normalize().applyQuaternion(model.getWorldQuaternion(Q()));
        if (n.dot(want) < 0) n.negate();
        const fix = Q().setFromUnitVectors(n, want), angle = 2 * Math.acos(Math.min(1, Math.abs(fix.w)));
        const k = w * (angle > .6 ? .6 / angle : 1);
        const applied = Q().slerp(fix, k);
        wrist.parent.getWorldQuaternion(pq);
        wrist.quaternion.premultiply(pq.clone().invert().multiply(applied).multiply(pq));
        wrist.updateMatrixWorld(true);
        state.wristFix = angle * k;
      }
    }
    // 4b. Racket arm reach: around impact the shoulder and elbow extend so the string bed
    //    meets the shuttle; the wrist keeps its orientation, so the face angle is unchanged.
    state.reach = 0;
    // Blueprint overheads (user 2026-11-28): the elbow keeps the drawing's slight bend at contact.
    racketArm.minBend = strikingArm.minBend = s && R.BLUEPRINT_RACKET.includes(s.clip) ? R.REACH_MIN_ELBOW : 0;
    if (F.reach && s && s.target && now >= s.startAt - 1e-4) {
      const d = R.strokeClock(s, now) - s.info.contactT, w = Math.exp(-((d / .15) ** 2));
      if (w > .02) for (let pass = 0; pass < (F.straightWrist ? 4 : 1); pass++) {
        const sc = V(0, R.STRING_CENTRE, 0).applyMatrix4(reachM.copy(wrist.matrixWorld).multiply(gripNow).multiply(reachR.makeRotationY(state.gripRoll)));
        const delta = toWorld(s.target).sub(sc), L = delta.length();
        if (L > .85) delta.multiplyScalar(.85 / L);
        solveLeg(racketArm, wrist.getWorldPosition(V()).add(delta.multiplyScalar(w)));
        if (F.straightWrist) straighten();
        if (pass === 0) state.reach = L * w;
      }
      // The string bed sits almost half a metre beyond the wrist. Closing the wrist
      // position alone can leave the strings beside the shuttle when the wrist is straight.
      if (F.straightWrist && w > .15) {
        strings.position.set(0, R.STRING_CENTRE, 0).applyMatrix4(gripNow);
        let bed = strings.getWorldPosition(V());
        strikingArm.b = racketArm.knee.getWorldPosition(V()).distanceTo(bed);
        const goal = toWorld(s.target);
        if (s.clip === 'back-drop') {
          // Protract the racket shoulder and incline the trunk for a high backhand
          // just beyond the arm's reach. The planted hips and feet stay in place.
          for (const [joint, limit] of [[bones.clavicleR,.32],[bones.spine04,.22]]) {
            const shoulder = racketArm.hip.getWorldPosition(V());
            const toward = goal.clone().sub(shoulder);
            const excess = toward.length() - strikingArm.a - strikingArm.b;
            if (excess <= 0) break;
            const lever = shoulder.sub(joint.getWorldPosition(V()));
            const desired = lever.clone().add(toward.setLength(excess));
            const aim = Q().setFromUnitVectors(lever.normalize(), desired.normalize());
            const angle = 2 * Math.acos(Math.min(1, Math.abs(aim.w)));
            if (angle < 1e-5) continue;
            const rot = Q().slerp(aim, w * Math.min(1, limit / angle));
            const parent = joint.parent.getWorldQuaternion(Q());
            joint.quaternion.premultiply(parent.clone().invert().multiply(rot).multiply(parent));
            joint.updateMatrixWorld(true);
          }
          bed = strings.getWorldPosition(bed);
        }
        const delta = goal.sub(bed).clampLength(0, .66);
        solveLeg(strikingArm, bed.addScaledVector(delta, w));
      }
      // Elbow in the shoulder line (user 2026-11-28, overhead blueprint): a nearly straight arm leaves
      // the IK bend plane free and the elbow could fold back behind the shoulders. Swivel the arm
      // about the shoulder -> string-bed axis (the strings stay on the shuttle) until the elbow sits
      // in the frontal plane, as drawn.
      if (F.elbowLine && R.BLUEPRINT_RACKET.includes(s.clip) && w > .02) {
        strings.position.set(0, R.STRING_CENTRE, 0).applyMatrix4(gripNow);
        const S = racketArm.hip.getWorldPosition(V()), P = strings.getWorldPosition(V()).sub(S).normalize();
        const e = racketArm.knee.getWorldPosition(V()).sub(S), fwd = V(0, 0, 1).applyQuaternion(model.getWorldQuaternion(Q()));
        // Only an elbow behind the shoulder line is corrected: it is brought forward into that line.
        const behind = -e.dot(fwd) / Math.max(1e-6, e.length()), side = e.clone().addScaledVector(fwd, -e.dot(fwd));
        e.addScaledVector(P, -e.dot(P)); side.addScaledVector(P, -side.dot(P));
        if (behind > .05 && e.lengthSq() > 1e-6 && side.lengthSq() > 1e-4) {
          const angle = Math.atan2(P.dot(V().crossVectors(e, side)), e.dot(side)) * Math.min(1, w * 1.5);
          const turn = Q().setFromAxisAngle(P, angle), parent = racketArm.hip.parent.getWorldQuaternion(Q());
          racketArm.hip.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
          model.updateMatrixWorld(true);
          if (F.straightWrist) straighten();
        }
      }
    }
    // The prepared backhand is shared. After contact a clear carries the hand up;
    // a drop finishes outward into court with a shorter, flatter path.
    const intendedBackhand = s?.decided ? me.shot : ctx.plan?.hand === 'back' ? ctx.plan.overhead : null;
    if (s?.clip === 'back-drop' && (intendedBackhand === 'clear' || intendedBackhand === 'drop')) {
      const elapsed = now - s.contactAt;
      const phase = elapsed / (elapsed < 0 ? .16 : .38);
      if (Math.abs(phase) < 1) {
        const weight = Math.sin(Math.PI * phase) ** 2 * (phase < 0 ? -.45 : 1);
        const finish = intendedBackhand === 'clear' ? V(0, .19, .045) : V(-.075, -.035, .11);
        finish.applyQuaternion(model.getWorldQuaternion(Q())).multiplyScalar(weight);
        solveLeg(racketArm,wrist.getWorldPosition(V()).add(finish));
        if(F.straightWrist)straighten();
      }
    }
    // 5. Off arm: points at the shuttle while the overhead is prepared, then tucks in.
    let offW = 0;
    if (s && now >= s.startAt - 1e-4) {
      const p = R.chainProfile(s.style || s.clip), d = R.strokeClock(s, now) - s.info.contactT;
      offW = p.offArm * Math.min(1, Math.max(0, (d + .62) / .2)) * Math.min(1, Math.max(0, (-.06 - d) / .16));
    }
    // Blueprint overheads (user 2026-11-28, "match the drawing"): the clip already holds the drawn
    // front arm (forward at t2, forward-up at t3, out to the side at t4), so it is not re-aimed.
    if (s && R.BLUEPRINT_RACKET.includes(s.clip)) offW = 0;
    dyn.off = damp(dyn.off, offW, 12, dt);
    if (F.offArm && dyn.off > .01 && ctx.ball) {
      const S = arm.hip.getWorldPosition(V()), Wn = arm.ankle.getWorldPosition(V());
      const aim = toWorld(ctx.ball).sub(S); aim.y = Math.max(aim.y, aim.length() * .55);
      const target = S.clone().add(aim.normalize().multiplyScalar((arm.a + arm.b) * .92));
      solveLeg(arm, Wn.lerp(target, dyn.off));
    }
    // 6. Breathing while waiting.
    if (state.mode === 'stance') addRotation(bones.spine02, LATERAL, .012 * Math.sin(now * 2.2 + id));
    model.updateMatrixWorld(true);
  }

  // --- feet: lock planted feet, never sink into the floor -------------------
  const tmp = {H: V(), K: V(), A: V(), q: Q(), p: Q(), u: V(), v: V(), m: V(), fq: Q()};
  function solveLeg(leg, target) {
    const {H, K, A, q, p, u, v, m, fq} = tmp;
    leg.ankle.getWorldQuaternion(fq);
    leg.hip.getWorldPosition(H); leg.knee.getWorldPosition(K); leg.ankle.getWorldPosition(A);
    // minBend (rad): the joint never straightens past it (the blueprint overhead keeps a slight elbow bend).
    const reach = leg.minBend ? Math.sqrt(leg.a * leg.a + leg.b * leg.b + 2 * leg.a * leg.b * Math.cos(leg.minBend)) : (leg.a + leg.b) * .999;
    const c = Math.min(Math.max(target.distanceTo(H), Math.abs(leg.a - leg.b) + 1e-3), reach);
    u.subVectors(H, K); v.subVectors(A, K);
    const cur = u.angleTo(v), des = Math.acos(Math.min(1, Math.max(-1, (leg.a * leg.a + leg.b * leg.b - c * c) / (2 * leg.a * leg.b))));
    m.crossVectors(u, v);
    if (m.lengthSq() > 1e-10) {
      m.normalize(); q.setFromAxisAngle(m, des - cur);
      leg.knee.parent.getWorldQuaternion(p);
      leg.knee.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p));
      leg.knee.updateMatrixWorld(true);
    }
    leg.ankle.getWorldPosition(A);
    q.setFromUnitVectors(u.subVectors(A, H).normalize(), v.subVectors(target, H).normalize());
    leg.hip.parent.getWorldQuaternion(p);
    leg.hip.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p));
    leg.hip.updateMatrixWorld(true);
    // Keep the animated foot orientation.
    leg.ankle.parent.getWorldQuaternion(p);
    leg.ankle.quaternion.copy(p.invert().multiply(fq));
    leg.ankle.updateMatrixWorld(true);
  }
  // Knee over toes (user 2026-11-28: legs straight, no caved-in knee): turn the leg about the
  // hip-ankle line so the bent knee points the way the foot points. The ankle stays put.
  function alignKnee(leg) {
    const {H, K, A, q, p, u, v, fq} = tmp;
    leg.hip.getWorldPosition(H); leg.knee.getWorldPosition(K); leg.ankle.getWorldPosition(A);
    const axis = A.clone().sub(H).normalize();
    u.subVectors(K, H); u.addScaledVector(axis, -u.dot(axis));
    if (u.length() < .02) return;                       // leg nearly straight: nothing to align
    leg.ankle.getWorldQuaternion(fq);
    v.copy(leg.toe).applyQuaternion(fq); v.addScaledVector(axis, -v.dot(axis));
    if (v.lengthSq() < 1e-6) return;
    u.normalize(); v.normalize();
    const angle = Math.atan2(u.clone().cross(v).dot(axis), u.dot(v)) * .85;
    q.setFromAxisAngle(axis, angle);
    leg.hip.parent.getWorldQuaternion(p);
    leg.hip.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p));
    leg.hip.updateMatrixWorld(true);
    leg.ankle.parent.getWorldQuaternion(p);
    leg.ankle.quaternion.copy(p.invert().multiply(fq));
    leg.ankle.updateMatrixWorld(true);
  }
  function plantFeet(dt) {
    const H = V();
    for (const leg of legs) {
      leg.ankle.getWorldPosition(leg.animated);
      const groundY = (model.parent?.getWorldPosition(V()).y || 0) + R.GROUND_ANKLE;
      const contact = leg.animated.y < groundY + .014;
      const reach = leg.hip.getWorldPosition(H).distanceTo(leg.lock || leg.animated);
      if (contact && !leg.lock && !leg.stepping) leg.lock = leg.animated.clone();
      let lift = 0;
      if (leg.lock) {
        const drift = Math.hypot(leg.lock.x - leg.animated.x, leg.lock.z - leg.animated.z);
        if (!leg.stepping && contact && (drift > .24 || reach > (leg.a + leg.b) * .985)) leg.stepping = true;
        const release = !contact || leg.stepping;
        leg.weight = release ? Math.max(0, leg.weight - dt / (leg.stepping ? .13 : .1)) : Math.min(1, leg.weight + dt / .05);
        // A forced release while the clip foot is still down becomes a quick catch-up step.
        if (leg.stepping) lift = .07 * Math.sin(Math.PI * (1 - leg.weight));
        if (release && leg.weight === 0) { leg.lock = null; leg.stepping = false; }
      }
      const target = leg.out.copy(leg.animated);
      if (leg.lock && leg.weight > 0) { target.x += (leg.lock.x - target.x) * leg.weight; target.z += (leg.lock.z - target.z) * leg.weight; }
      target.y += lift;
      if (target.y < groundY) target.y = groundY;
      if (target.distanceToSquared(leg.animated) > 1e-8) solveLeg(leg, target);
    }
  }

  // --- head: eyes on the shuttle ---------------------------------------------
  function lookAt(target, dt) {
    const want = state.stroke ? (state.phase === 'impact' || state.phase === 'forward' ? .25 : .5) : .8;
    state.lookW = damp(state.lookW || 0, target ? want : .5, 6, dt);
    // With no shuttle the head still returns into the cone (clip outliers are corrected).
    if (!target) target = bones.head.getWorldPosition(V()).add(chestFwd.clone().applyQuaternion(bones.spine01.getWorldQuaternion(Q())).multiplyScalar(5));
    if (state.lookW < .01) return;
    if (!state.look) state.look = target.clone(); else state.look.lerp(target, 1 - Math.exp(-14 * dt));
    // Neck kinematics in the chest frame: rotation about the chest's up axis, then
    // flexion/extension about the ear-to-ear axis. Measuring yaw against the world
    // vertical would turn into a roll whenever the face points upward (overheads).
    // Targets behind the chest are ignored: a player turns the body for those.
    const hp = bones.head.getWorldPosition(V()), f = headFwd.clone().applyQuaternion(bones.head.getWorldQuaternion(Q()));
    const d = state.look.clone().sub(hp).normalize();
    const cq = bones.spine01.getWorldQuaternion(Q());
    const cF = chestFwd.clone().applyQuaternion(cq), cU = chestUp.clone().applyQuaternion(cq), cL = V().crossVectors(cU, cF).normalize();
    const facing = Math.min(1, Math.max(0, (d.dot(cF) + .15) / .35));
    const yawOf = v => Math.atan2(v.dot(cL), v.dot(cF)), pitchOf = v => Math.asin(Math.max(-1, Math.min(1, v.dot(cU))));
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const k = state.lookW * facing;
    // Anatomical range relative to the chest: rotation +-69 deg, flexion 49 / extension 69 deg.
    const dyaw = (clamp(yawOf(d), -1.2, 1.2) - yawOf(f)) * k;
    const dpitch = (clamp(pitchOf(d), -.85, 1.2) - pitchOf(f)) * k;
    const qYaw = Q().setFromAxisAngle(cU, dyaw), fy = f.clone().applyQuaternion(qYaw);
    const ear = V().crossVectors(fy, cU);
    const total = ear.lengthSq() > 1e-8 ? Q().setFromAxisAngle(ear.normalize(), dpitch).multiply(qYaw) : qYaw;
    // Righting reflex: players keep the eyes level, so lateral neck flexion cancels most
    // of the head tilt inherited from trunk lean, side bend and neck rotation (max 25 deg).
    const hq = bones.head.getWorldQuaternion(Q()), fAfter = f.clone().applyQuaternion(total);
    const uAfter = headUp.clone().applyQuaternion(hq).applyQuaternion(total);
    const earAfter = V().crossVectors(uAfter, fAfter).normalize();
    const tilt = Math.asin(Math.max(-1, Math.min(1, earAfter.y)));
    if (Math.abs(fAfter.y) < .97) total.premultiply(Q().setFromAxisAngle(fAfter, clamp(-tilt * .85, -.44, .44) * Math.max(.6, state.lookW)));
    for (const [bone, share] of [[bones.neck02, .4], [bones.head, .6]]) {
      const qq = Q().slerp(total, share), p = bone.parent.getWorldQuaternion(Q());
      bone.quaternion.premultiply(p.clone().invert().multiply(qq).multiply(p));
      bone.updateMatrixWorld(true);
    }
  }

  // --- grip: fingers and racket roll in the hand -----------------------------
  const rollQ = Q(), mtx = new T.Matrix4(), pm = new T.Matrix4();
  // Grip targets: the handle turns in the fingers during the preparation (forehand
  // <-> backhand / face roll), the hand squeezes through impact and relaxes after.
  function updateGrip(dt, now) {
    const s = state.stroke;
    let roll = 0, back = R.STANCES[state.stance]?.grip === 'back' ? 1 : 0, firm = .45, rate = 14;
    if (s && now >= s.startAt - .3) {
      const t = R.strokeClock(s, now), d = t - s.info.contactT;
      const handBack = R.isBackhandClip(s.clip) ? 1 : 0;
      const k = clamp01((d + .65) / .25) * (d > .35 ? clamp01(1 - (d - .35) / .25) : 1);
      roll = s.info.gripRoll * k; back = back * (1 - k) + handBack * k;
      firm = R.gripFirmness(t, s.info.contactT);
      if (Math.abs(d) < .2) rate = 45;   // a late shot decision still meets the ball square
    }
    state.gripRoll = damp(state.gripRoll, roll, rate, dt);
    state.gripBack = damp(state.gripBack, back, 10, dt);
    state.firm = damp(state.firm, firm, 18, dt);
  }
  let ctxNow = 0;
  function grip() {
    // Fingers: open slightly when relaxed, thumb extends along the handle for the backhand.
    for (const f of fingers) {
      // Thumb: kept off the index finger (it pressed into it and left a ring-shaped fold); it lies along
      // the handle in the thumb-index V of the grip blueprint.
      const open = f.thumb ? R.GRIP_DETAIL.thumbOpen + .15 * (1 - state.firm) + .55 * state.gripBack : .32 * (1 - state.firm);
      f.bone.quaternion.multiply(Q().setFromAxisAngle(f.axis, -open * f.bend));
    }
    // Grip details from the user's handshake-grip blueprint (2026-11-28): the index finger sits a
    // little apart and higher on the handle like a trigger, and the wrist keeps a slight ulnar
    // deviation (toward the little finger) instead of a dead-straight line with the shaft.
    if (F.gripDetail && handAxes.indexSpread) {
      bones['finger2-1R']?.quaternion.multiply(Q().setFromAxisAngle(handAxes.indexSpread, R.GRIP_DETAIL.indexSpread));
      // Thumb swung sideways off the index finger into the thumb-index V (it ran through the index).
      if (handAxes.thumbSpread && R.GRIP_DETAIL.thumbSpread) bones['finger1-1R']?.quaternion.multiply(Q().setFromAxisAngle(handAxes.thumbSpread, R.GRIP_DETAIL.thumbSpread));
    }
    // Free hand: the same hand shape without the racket (mirrored finger pose of the racket hand).
    if (F.mirrorHand) for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
      const r = bones[`finger${f}-${k}R`], l = bones[`finger${f}-${k}L`];
      if (r && l) l.quaternion.set(r.quaternion.x, -r.quaternion.y, -r.quaternion.z, r.quaternion.w);
    }
    wrist.updateMatrixWorld(true);
    if (!racket || !library.gripOffset) return;
    mtx.copy(wrist.matrixWorld).multiply(gripNow).multiply(pm.makeRotationFromQuaternion(rollQ.setFromAxisAngle(V(0, 1, 0), state.gripRoll)));
    // Racket face follows the swing (user racket blueprint 2026-11-28: frame edge leads in the
    // preparation, the string face turns square to the swing at impact, forearm rotation carries
    // on after it). Roll about the shaft (racket +Y) from the racket head's own velocity.
    if (F.faceFollow) {
      const head = V(0, R.STRING_CENTRE, 0).applyMatrix4(mtx), dt = Math.max(1e-3, state.dt || 1 / 60);
      const shaft = V(0, 1, 0).transformDirection(mtx), normal = V(0, 0, 1).transformDirection(mtx);
      let want = 0, weight = 0;
      if (state.headPrev && state.stroke) {
        const v = head.clone().sub(state.headPrev).multiplyScalar(1 / dt); v.addScaledVector(shaft, -v.dot(shaft));
        const speed = v.length(), d = R.strokeClock(state.stroke, ctxNow) - state.stroke.info.contactT;
        if (speed > 2.5) {
          v.normalize();
          // Square (normal along the travel) from 0.12 s before to 0.25 s after contact, edge leading before.
          const square = d > -.12 && d < .25, target = square ? v : V().crossVectors(shaft, v).normalize();
          const n = normal.clone().addScaledVector(shaft, -normal.dot(shaft)).normalize();
          let a = Math.atan2(shaft.dot(V().crossVectors(n, target)), n.dot(target));
          if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;   // either face may lead
          // Cut: the face is turned across the swing at contact to slice the shuttle (blueprint text).
          if (square && /cut/.test(state.stroke.style || state.stroke.clip)) a += R.CUT_SLICE;
          want = a; weight = Math.min(1, (speed - 2.5) / 4) * (square ? 1 : .7);
        }
      } else if (!state.stroke) {
        // Ready stance (user 2026-11-28): the frame edge faces forward, the strings face sideways
        // across the upper body, not the net.
        const fwd = V(0, 0, 1).transformDirection(model.matrixWorld), target = V().crossVectors(shaft, fwd);
        if (target.lengthSq() > 1e-4) {
          target.normalize();
          const n = normal.clone().addScaledVector(shaft, -normal.dot(shaft)).normalize();
          let a = Math.atan2(shaft.dot(V().crossVectors(n, target)), n.dot(target));
          if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
          want = a; weight = 1;
        }
      }
      state.headPrev = head.clone();
      state.faceRoll = (state.faceRoll || 0) + (want * weight - (state.faceRoll || 0)) * Math.min(1, dt * 18);
      state.faceRoll = Math.max(-1.4, Math.min(1.4, state.faceRoll));
      mtx.multiply(pm.makeRotationFromQuaternion(rollQ.setFromAxisAngle(V(0, 1, 0), state.faceRoll)));
      // Shaft flex (racket blueprint P4): while the head accelerates before contact it lags behind,
      // then springs forward and is straight at impact. Shown as a small tilt about the grip.
      const vel = state.headPrev2 ? head.clone().sub(state.headPrev2).multiplyScalar(.5 / dt) : V();
      const acc = state.velPrev ? vel.clone().sub(state.velPrev).multiplyScalar(1 / dt) : V();
      state.headPrev2 = state.headPrevFlex || head.clone(); state.headPrevFlex = head.clone(); state.velPrev = vel.clone();
      let lag = 0;
      if (state.stroke) { const d = R.strokeClock(state.stroke, ctxNow) - state.stroke.info.contactT; lag = d > -.3 && d < -.02 ? Math.sin(Math.PI * (d + .3) / .28) : 0; }
      acc.addScaledVector(shaft, -acc.dot(shaft));
      const flex = Math.min(R.SHAFT_FLEX, acc.length() * .0006) * lag;
      state.flex = damp(state.flex || 0, flex, 30, dt);
      if (state.flex > 1e-4) { const axis = V().crossVectors(shaft, acc).normalize().transformDirection(pm.copy(mtx).invert()); mtx.multiply(pm.makeRotationFromQuaternion(rollQ.setFromAxisAngle(axis, -state.flex))); }
    }
    racket.parent.updateMatrixWorld(true);
    mtx.premultiply(pm.copy(racket.parent.matrixWorld).invert());
    mtx.decompose(racket.position, racket.quaternion, racket.scale);
    racket.updateMatrixWorld(true);
  }

  return {update, state, mixer, legs, racket, bones,
    stringCentre: (out = V()) => out.set(0, R.STRING_CENTRE, 0).applyMatrix4(racket.matrixWorld),
    faceNormal: (out = V()) => out.set(0, 0, 1).applyQuaternion(racket.getWorldQuaternion(Q()))};
}

// The original court.js behaviour, kept for side-by-side comparison and benchmarks.
const LEGACY = {clear: 'high-clear', drive: 'drive', drop: 'drop', smash: 'smash', net: 'hairpin', crossNet: 'hairpin', slice: 'cut', block: 'defence', lift: 'under', short: 'short-serve', long: 'high-serve'};
export function createLegacyMotion({model, clips}) {
  const mixer = new T.AnimationMixer(model), root = model.getObjectByName('root'), byName = new Map(clips.map(c => [c.name, c]));
  const racket = findRacket(model);
  const st = {active: null, tag: null, swung: -20};
  function update(ctx, dt) {
    const q = ctx.me, age = ctx.now - q.swing;
    let tag = age < .53 ? (LEGACY[q.shot] || 'drive') : Math.hypot(q.vx, q.vy) > .6 ? 'shuffle' : 'ready';
    if (age < .53 && q.hand === 'back' && byName.has('back-' + tag)) tag = 'back-' + tag;
    if (st.tag !== tag || age < .53 && st.swung !== q.swing) {
      const next = mixer.clipAction(byName.get(tag)); if (st.active && st.active !== next) st.active.fadeOut(.09);
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play(); if (st.tag !== null) next.fadeIn(.08);
      if (age < .53) { next.time = next.getClip().duration * .50; st.swung = q.swing; }
      st.active = next; st.tag = tag;
    }
    mixer.update(dt); model.position.set(-root.position.x, 0, -root.position.z); model.updateMatrixWorld(true);
    return {mode: 'legacy', clip: tag};
  }
  return {update, state: st, mixer, racket,
    stringCentre: (out = V()) => out.set(0, R.STRING_CENTRE, 0).applyMatrix4(racket.matrixWorld),
    faceNormal: (out = V()) => out.set(0, 0, 1).applyQuaternion(racket.getWorldQuaternion(Q()))};
}

// Visual preparation only. Camera-local X chooses the racket side; shuttle height
// in court coordinates chooses the stroke family even when the player looks up.
export function createRacketReady() {
 const grip=V(),shaft=V(),targetGrip=V(),targetShaft=V();
 const state={grip,shaft,roll:.15,side:'fore',band:null};
 function reset(){
  grip.set(.24,-.35,-.56);shaft.set(.40,.90,-.21).normalize();
  state.side='fore';state.band=null;state.roll=.15;
 }
 reset();
 function sample(s,local,held,dt,aspect=16/9,bed=.455){
  const p=s.players[0],b=s.ball;
  const incoming=local && b && s.phase==='rally' && s.last>=2 && (!s.serviceFlight || s.receiver===0);
  const range=incoming?Math.hypot(b.x-p.x,b.y-p.y):Infinity;
  const weight=incoming?(1-T.MathUtils.smoothstep(range,3,8))*(1-T.MathUtils.smoothstep(local.z,-.12,.62)):0;
  const side=held?.hand ?? (weight && Math.abs(local.x)>.12 ? (local.x<0?'back':'fore') : state.side);
  const sign=side==='back'?-1:1, height=b ? b.z-p.jump : 0;
  const low=1-T.MathUtils.smoothstep(height,attackCutHeight-.18,attackCutHeight+.10);
  const high=T.MathUtils.smoothstep(height,overheadHeight+.02,overheadHeight+.52);
  const x=weight ? T.MathUtils.clamp(local.x/Math.max(.65,-local.z),-1,1) : 0;
  const y=weight ? T.MathUtils.clamp(local.y/Math.max(.65,-local.z),-.8,.8) : 0;
  targetGrip.set(.24,-.35,-.56);
  targetShaft.set(.40,.90,-.21);
  targetGrip.x+=(sign*(.23+.10*high)+.095*x-.24)*weight;
  targetGrip.y+=(.12+.25*high-.11*low+.07*y)*weight;
  targetGrip.z-=(.08-.16*high)*weight;
  targetShaft.x+=(sign*(.55-.12*high)-.40)*weight;
  targetShaft.y+=(-.55+.48*high-.83*low)*weight;
  targetShaft.z+=(-.62+.56*high+.10*low)*weight;
  let roll=.15+(sign*(.25+.37*low-.30*high)-.15)*weight;
  if(held){
   const pull=Math.min(1,.22+held.distance/100),arc=sign<0?s.settings.backArc:s.settings.arc;
   targetGrip.x+=(sign<0?-.43:.18)*pull*arc*(1-.65*weight);
   targetGrip.y+=.08*pull;targetShaft.x+=sign*.30*pull;roll+=sign*.55*pull;
  }
  targetShaft.normalize();
  if(weight>0){
   // Aim the bed partway toward the shuttle in screen space. Keep the preparation
   // inside the view even at the extreme heights, with room for the racket rim.
   const spread=Math.tan(T.MathUtils.degToRad(s.settings.fov ?? 78)*.5);
   const depth=Math.max(.2,-targetGrip.z-bed*targetShaft.z);
   const headX=targetGrip.x+bed*targetShaft.x,headY=targetGrip.y+bed*targetShaft.y;
   const preferredX=T.MathUtils.lerp(headX,x*depth,.38);
   const preferredY=T.MathUtils.lerp(headY,y*depth,.25);
   const hx=.70*depth*spread*aspect,hy=.64*depth*spread;
   targetGrip.x+=weight*(T.MathUtils.clamp(preferredX,-hx,hx)-headX);
   targetGrip.y+=weight*(T.MathUtils.clamp(preferredY,-hy,hy)-headY);
  }
  const k=1-Math.exp(-18*Math.max(0,dt));
  grip.lerp(targetGrip,k);shaft.lerp(targetShaft,k).normalize();state.roll=T.MathUtils.lerp(state.roll,roll,k);
  state.side=side;state.band=weight>.02?(low>.5?'under':high>.5?'overhead':'drive'):null;
  return state;
 }
 return {sample,reset,state};
}
