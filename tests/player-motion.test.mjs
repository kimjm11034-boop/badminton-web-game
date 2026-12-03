import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../game/render/motion-rules.js';
import {createRacketReady} from '../game/render/player-motion.js';

test('a descending incoming shuttle changes preparation without requesting a swing', () => {
  const s={phase:'rally',last:2,receiver:0,players:[{x:0,y:-3,jump:0}],ball:{x:.55,y:-2,z:2.4},settings:{arc:1,backArc:1}};
  const controller=createRacketReady();
  function settle(height, x, held=null) {
    s.ball.z=height;
    const original=structuredClone(s);
    let pose;
    for (let i=0;i<30;i++) pose=controller.sample(s,{x,y:height-1.7,z:-1},held,1/60);
    assert.deepEqual(s,original);
    return {side:pose.side,band:pose.band,head:pose.grip.y+.48*pose.shaft.y};
  }
  const high=settle(2.4,.5),mid=settle(1.45,.5),low=settle(.65,.5);
  assert.deepEqual([high.band,mid.band,low.band],['overhead','drive','under']);
  assert(high.head>mid.head+.15 && mid.head>low.head+.15);
  assert.equal(settle(.65,-.5).side,'back');
  assert.equal(settle(.65,-.5,{hand:'fore',distance:40}).side,'fore');
  s.last=1;
  assert.equal(settle(2.4,.5).band,null);
  s.last=3;s.serviceFlight=true;s.receiver=1;
  assert.equal(settle(2.4,.5).band,null);
});

test('match GLB gives backhand clear and drop different exits and preserves the jump landing', async () => {
  const T = await import('three');
  const {clone} = await import('three/examples/jsm/utils/SkeletonUtils.js');
  const {loadGlb} = await import('../tools/glb-node.mjs');
  const {analyzeLibrary, createPlayerMotion} = await import('../game/render/player-motion.js');
  const glb = await loadGlb('game/assets/player.glb');
  const catalog = JSON.parse(await readFile('game/assets/clip-contacts.json', 'utf8'));
  const library = analyzeLibrary(clone(glb.scene), glb.animations, catalog);
  function sample(shot, jump) {
    const model = clone(glb.scene), group = new T.Group();
    group.add(model);
    const ctl = createPlayerMotion({model, library, id:2});
    const target = {x:jump?-.36:.36,y:4.5,z:2.28,standX:0,standY:4.85,at:1.5};
    const hand = jump ? 'fore' : 'back';
    const me = {id:2,x:0,y:4.85,swing:-10,shot,hand,jump:0,jumpStroke:jump};
    const plan = {actor:2, target, overhead:shot, hand, jumpSmash:jump};
    const samples = {};
    for (let i=0; i<=244; i++) {
      const now=i/120;
      if (i===180) Object.assign(me,{swing:now,hit:target});
      if (i>180) { me.vx=1.1; me.x+=(1.1/120); }
      group.position.set(me.x,0,-me.y);
      group.updateMatrixWorld(true);
      const debug=ctl.update({me,now,phase:'rally',plan:i<180?plan:null,ball:target,length:13.4},1/120);
      if ([167,180,202,220,244].includes(i)) {
        const wrist=model.getObjectByName('wristR').getWorldPosition(new T.Vector3());
        const gap=ctl.stringCentre().distanceTo(new T.Vector3(target.x,target.z,-target.y));
        samples[i]={wrist,gap,legs:debug.legs,clip:ctl.state.stroke?.clip,feet:ctl.legs.map(l=>l.ankle.getWorldPosition(new T.Vector3()).y)};
      }
    }
    return samples;
  }
  const clear=sample('clear',false), drop=sample('drop',false), smash=sample('smash',true);
  assert.equal(clear[180].clip,'back-drop');
  assert.equal(drop[180].clip,'back-drop');
  assert.ok(clear[180].wrist.distanceTo(drop[180].wrist)<.025);
  assert.ok(clear[202].wrist.y-drop[202].wrist.y>.045);
  assert.ok(clear[180].gap<.05 && drop[180].gap<.05);
  assert.match(clear[220].legs,/^gait:/);
  assert.equal(smash[167].clip,'jump-smash');
  assert.ok(smash[180].gap<.025);
  assert.ok(Math.min(...smash[180].feet)>.4 && Math.min(...smash[220].feet)<.15);
  assert.match(smash[220].legs,/^stroke:jump-smash/);
  assert.match(smash[244].legs,/^gait:/);
  for (const poses of [clear,drop,smash]) for (const {feet} of Object.values(poses)) assert.ok(feet.every(y=>Number.isFinite(y)&&y>.04));
});

test('stroke selection follows shot, hand, height and jump', () => {
  assert.equal(R.pickStroke('smash', 'fore', {z: 2.3}), 'smash');
  assert.equal(R.pickStroke('smash', 'fore', {z: 2.3, jump: .3}), 'jump-smash');
  assert.equal(R.pickStroke('smash', 'back', {z: 2.3}), 'back-smash');
  assert.equal(R.pickStroke('clear', 'fore', {z: 2.0}), 'flat-clear');
  assert.equal(R.pickStroke('drop', 'fore', {z: 1.7}), 'drive');            // chest-height drop is side-arm
  assert.match(R.pickStroke('clear', 'fore', {z: 2.4}), /clear/);
  assert.match(R.pickStroke('drive', 'back', {z: 1.8}), /^capture-drive-/);
  assert.equal(R.pickStroke('drive', 'fore', {z: 2.1}), 'flat-clear');
  assert.equal(R.pickStroke('net', 'fore', {z: 1.6}), 'push');
  assert.equal(R.pickStroke('net', 'back', {z: .9}), 'back-hairpin');
  assert.equal(R.pickStroke('short', 'back'), 'short-serve');
  assert.equal(R.pickStroke('long', 'back'), 'flick');
  assert.equal(R.predictFamily({x: 0, y: -1.2, z: 1.0}), 'net-low');
  assert.equal(R.predictFamily({x: 0, y: -4.5, z: 2.4}), 'overhead');
  assert.equal(R.predictHand({x: .1, y: -4, standX: 0}, {id: 1, x: 0}), 'fore');      // dead zone
  assert.equal(R.predictHand({x: -.6, y: -4, standX: 0}, {id: 1, x: 0}), 'back');
  assert.equal(R.predictHand({x: .6, y: 4, standX: 0}, {id: 2, x: 0}), 'back');      // far team mirrors
});

test('the contact frame is scheduled onto the planned contact time', () => {
  const full = R.scheduleStroke(0, 1.5, .8);
  assert.equal(full.from, 0); assert.equal(full.rate, 1);
  assert.ok(Math.abs(R.strokeClock(full, 1.5) - .8) < 1e-9);
  const late = R.scheduleStroke(1.2, 1.5, .8);
  assert.ok(late.rate <= 1.3 && late.from <= .8 - .12 + 1e-9);
  assert.ok(Math.abs(R.strokeClock(late, 1.5) - .8) < .03);
  const order = [-.5, -.2, -.05, 0, .1, .5].map(d => R.strokePhase(.8 + d, .8));
  assert.deepEqual(order, ['prep', 'backswing', 'forward', 'impact', 'follow', 'recover']);
  assert.ok(R.gripFirmness(.8, .8) === 1 && R.gripFirmness(0, .8) < .5);
});

test('kinetic chain: zero at contact, wind-up before, release after, backhand mirrored', () => {
  assert.equal(R.swingCurve(0, .15), 0);
  assert.ok(Math.abs(R.swingCurve(.15, .15) - 1) < 1e-9 && Math.abs(R.swingCurve(-.15, .15) + 1) < 1e-9);
  const fore = R.chainProfile('smash'), back = R.chainProfile('back-smash');
  assert.ok(fore.pelvis > 0 && back.pelvis < 0 && fore.chest > fore.pelvis && fore.lead > 0);
  assert.equal(back.offArm, 0);
  assert.equal(R.chainProfile('hairpin').kind, 'net');
});

test('situations: stance, split timing and footwork direction', () => {
  const me = {id: 1, x: 0, y: -3};
  assert.equal(R.chooseStance({me, phase: 'serve', server: 1, receiver: 2}), 'serve');
  assert.equal(R.chooseStance({me, phase: 'serve', server: 2, receiver: 1}), 'receive');
  assert.equal(R.chooseStance({me, phase: 'rally', plan: {actor: 2, target: {z: 2.5}}}), 'defend');
  assert.equal(R.chooseStance({me: {...me, y: -1}, phase: 'rally', plan: {actor: 1, target: {z: 1}}}), 'net');
  const w = R.splitWindow(2);
  assert.ok(Math.abs(w.land - 2.04) < 1e-9 && Math.abs(w.start - (2.04 - R.SPLIT.land)) < 1e-9);
  const segs = [{id: 'r', dir: {right: 1, forward: 0}, speed: 1}, {id: 'f', dir: {right: 0, forward: 1}, speed: 1}];
  assert.equal(R.chooseFootwork(1, .1, segs).id, 'r');
  assert.equal(R.chooseFootwork(.1, 1, segs).id, 'f');
  assert.equal(R.footworkRate(10, {speed: 1}), 3);
});

test('runtime: layered controller on the 66-bone athlete keeps feet, racket and contact', async () => {
  const T = await import('three');
  const {clone} = await import('three/examples/jsm/utils/SkeletonUtils.js');
  const {loadGlb} = await import('../tools/glb-node.mjs');
  const {analyzeLibrary, createPlayerMotion, mirrorClip} = await import('../game/render/player-motion.js');
  const glb = await loadGlb('court-studio/athlete.glb');
  const catalog = JSON.parse(await readFile('court-studio/catalog.json', 'utf8'));
  const lib = analyzeLibrary(clone(glb.scene), glb.animations, catalog);
  for (const s of Object.values(R.STROKES)) for (const k of ['fore', 'back']) for (const id of s[k]) assert.ok(lib.strokes[id]?.contactT > 0, id);
  assert.equal(lib.footwork.length, R.FOOTWORK.length);
  assert.ok(lib.footwork.find(f => f.id === 'side-right').dir.right > .9);
  assert.ok(lib.footwork.find(f => f.id === 'front-left').dir.right < -.4);

  // Mirror: left/right swapped joints land on the mirrored positions (within 1 cm).
  const lunge = glb.animations.find(c => c.name === 'lunge');
  const pose = (clip, t) => { const m = clone(glb.scene), mx = new T.AnimationMixer(m), a = mx.clipAction(clip); a.play(); a.time = t; mx.update(0); m.updateMatrixWorld(true); return n => m.getObjectByName(n).getWorldPosition(new T.Vector3()); };
  const a = pose(lunge, 1.2), b = pose(mirrorClip(lunge), 1.2);
  for (const [l, r] of [['footL', 'footR'], ['lowerleg01L', 'lowerleg01R'], ['wristL', 'wristR']]) {
    const p = a(l), q = b(r); assert.ok(Math.hypot(p.x + q.x, p.y - q.y, p.z - q.z) < .01, l);
  }

  // One planned forehand drive: contact on time, string bed near the shuttle, feet above the floor.
  const scene = new T.Scene(), group = new T.Group(), model = clone(glb.scene);
  group.add(model); scene.add(group); group.rotation.y = Math.PI;
  const ctl = createPlayerMotion({model, library: lib, id: 1});
  const target = {x: .6, y: -3.1, z: 1.35, at: 1.3, standX: .15, standY: -3.58};
  const me = {id: 1, x: .15, y: -3.58, vx: 0, vy: 0, jump: 0, swing: -10, shot: 'drive', hand: 'fore', hit: null};
  const wrist = model.getObjectByName('wristR'), racket = ctl.racket, rel = () => wrist.getWorldPosition(new T.Vector3()).distanceTo(racket.getWorldPosition(new T.Vector3()));
  let minAnkle = Infinity, gripSpan = [Infinity, -Infinity];
  for (let now = 0; now <= 1.3 + 1e-9; now += 1 / 120) {
    if (now >= 1.3 - 1e-9) Object.assign(me, {swing: 1.3, hit: {x: target.x, y: target.y, z: target.z}});
    group.position.set(me.x, 0, -me.y); group.updateMatrixWorld(true);
    ctl.update({me, now: Math.min(now, 1.3), phase: 'rally', plan: now < 1.3 ? {actor: 1, target} : null, ball: target, length: 13.4}, 1 / 120);
    for (const leg of ctl.legs) minAnkle = Math.min(minAnkle, leg.ankle.getWorldPosition(new T.Vector3()).y);
    const d = rel(); gripSpan = [Math.min(gripSpan[0], d), Math.max(gripSpan[1], d)];
  }
  assert.equal(ctl.state.debug.phase, 'impact');
  assert.equal(ctl.state.stroke.clip, 'drive');
  const err = ctl.stringCentre(new T.Vector3()).distanceTo(new T.Vector3(target.x, target.z, -target.y));
  assert.ok(err < .3, 'contact error ' + err.toFixed(3));
  assert.ok(minAnkle > R.GROUND_ANKLE - .01, 'ankle sank to ' + minAnkle.toFixed(3));
  assert.ok(gripSpan[1] - gripSpan[0] < .002, 'racket left the hand');

  // Gaze stays inside an anatomical cone even for a shuttle high behind the athlete.
  const axis = name => { const b = model.getObjectByName(name); return {b, f: new T.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new T.Quaternion())).applyQuaternion(b.getWorldQuaternion(new T.Quaternion()).invert())}; };
  const head = axis('head'), chest = axis('spine01');
  const headUp = new T.Vector3(0, 1, 0).applyQuaternion(model.getWorldQuaternion(new T.Quaternion())).applyQuaternion(head.b.getWorldQuaternion(new T.Quaternion()).invert());
  let worst = 0, worstRoll = 0;
  for (let i = 0; i < 90; i++) {
    const now = 2 + i / 60;
    ctl.update({me: {...me, swing: 1.3}, now, phase: 'rally', plan: null, ball: {x: 1.5, y: -6.5, z: 6}, length: 13.4}, 1 / 60);
    const hf = head.f.clone().applyQuaternion(head.b.getWorldQuaternion(new T.Quaternion())), cf = chest.f.clone().applyQuaternion(chest.b.getWorldQuaternion(new T.Quaternion()));
    worst = Math.max(worst, hf.angleTo(cf) * 180 / Math.PI);
    const hu = headUp.clone().applyQuaternion(head.b.getWorldQuaternion(new T.Quaternion()));
    worstRoll = Math.max(worstRoll, Math.abs(Math.asin(hu.cross(hf).normalize().y)) * 180 / Math.PI);
  }
  assert.ok(worst < 95, 'neck twisted ' + worst.toFixed(0) + ' degrees');
  assert.ok(worstRoll < 6, 'head tilted sideways ' + worstRoll.toFixed(1) + ' degrees');

  // Moving sideways for 3 s (clips without root-rotation tracks): additive layers must not accumulate.
  const side = clone(glb.scene), g2 = new T.Group(); g2.add(side); g2.rotation.y = Math.PI;
  const walker = createPlayerMotion({model: side, library: lib, id: 1});
  let bend = 0;
  for (let i = 0; i < 180; i++) {
    const x = -Math.sin(i / 30) * 1.2, vx = -Math.cos(i / 30) * 1.2 * 2;
    g2.position.set(x, 0, 3); g2.updateMatrixWorld(true);
    walker.update({me: {id: 1, x, y: -3, vx, vy: 0, jump: 0, swing: -10, shot: 'drive', hand: 'fore', hit: null}, now: i / 60, phase: 'rally', plan: null, ball: null, length: 13.4}, 1 / 60);
    const up = side.getObjectByName('neck01').getWorldPosition(new T.Vector3()).sub(side.getObjectByName('root').getWorldPosition(new T.Vector3()));
    bend = Math.max(bend, up.angleTo(new T.Vector3(0, 1, 0)) * 180 / Math.PI);
  }
  assert.ok(bend < 40, 'trunk bent ' + bend.toFixed(0) + ' degrees while shuffling');
});

test('learned preparation: expert donor leads overhead strokes through contact, not jumps', () => {
  // Forehand overheads show the user's reference loading pose instead of the donor (2026-11-28).
  assert.equal(R.donorFor('smash'), null);
  assert.equal(R.donorFor('drop'), null);
  assert.equal(R.PREP.overhead.fore, 'high-clear');
  assert.equal(R.donorFor('capture-clear-1'), null);          // a capture is never its own donor
  assert.equal(R.donorFor('hairpin'), null);
  assert.ok(R.donorWeight(-.5) > .8 && R.donorWeight(0) > .8 && R.donorWeight(.2) > .8);
  assert.ok(R.donorWeight(-1.2) === 0 && R.donorWeight(.8) === 0);
  assert.equal(R.donorLowerShare('jump-smash'), 0);
  assert.ok(R.donorLowerShare('smash') > 0);
});

test('three steps only (side, lunge, hop) as in the BWF movement chapter; split all around', () => {
  const segs = R.FOOTWORK.map(s => ({...s}));
  const ids = o => R.allowedFootwork(segs, o).map(s => s.id);
  assert.deepEqual(ids({}).sort(), ['side-left', 'side-right']);                          // side step (chassé)
  assert.ok(ids({lungeIn: true}).includes('front-right') && ids({pushBack: true}).includes('recover-front'));   // lunge step
  const ground = R.hopPhase(.1), air = R.hopPhase(.68);                                    // hop step
  assert.ok(!ground.flight && ground.lift === 0 && air.flight && Math.abs(air.lift - R.HOP.height) < .01 && R.HOP.support === 'L');
  assert.ok(Math.abs(R.chassePivot(0, 1) - 1.1) < 1e-9 && Math.abs(R.chassePivot(1, 0)) < 1e-9);   // forward travel pivots, racket leg leads
  const w = R.splitWindow(2.0); assert.ok(w.land >= 2.0 && w.land <= 2.1);              // lands with/after the opponent's hit
});
