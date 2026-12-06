import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,defaults,readFlick,keyShot} from '../game/rules/simulation.js';
import {createRacketMotion,GRIP_CLEARANCE,GRIP_REACH} from '../game/racket/swing.js';

test('toy racket keeps the hand within reach even on extreme assists and a missed overhead',()=>{
  for(const hz of [30,60,120]){
    const motion=createRacketMotion(.8),p={swing:-10,shot:'smash'},s={time:0,plan:{actor:0}};
    const dt=1/hz,target={x:-.8,y:2,z:-1,at:.5};
    for(let i=0;i<hz*2;i++){
      s.time=i*dt;
      if(i===hz/2){p.swing=s.time;p.strikeAt=s.time+.1;}
      const hit=i<hz*.6?target:null;
      const pose=motion.update(s,p,dt,target,hit,i<hz/2,{x:1,y:-1});
      assert.ok(Object.values(pose).every(Number.isFinite));
      const distance=Math.hypot(pose.x,pose.y,pose.z);
      assert.ok(distance>=GRIP_CLEARANCE-1e-10 && distance<=GRIP_REACH+1e-10);
    }
  }
});

test('confirmation of a pending stroke continues the same path and a second stroke starts from the current pose',()=>{
  const a=createRacketMotion(.8),b=createRacketMotion(.8),dt=1/120;
  const pa={swing:0,strikeAt:.10,shot:'drive'},pb={...pa},hit={x:.65,y:.09,z:-.52};
  let previous;
  for(let i=0;i<56;i++){
    const s={time:i*dt,lastShot:null};
    if(i>=12){pa.swing=.10;s.lastShot={id:0,at:.10};}
    const left=a.update(s,pa,dt,null,hit,false,null);
    const right=b.update(s,pb,dt,null,hit,false,null);
    assert.deepEqual(left,right);
    previous={...left};
  }
  pa.swing=.47;pa.strikeAt=.55;
  const next=a.update({time:.47},pa,dt,null,hit,false,{x:-1,y:0});
  for(const k of Object.keys(previous))assert.ok(Math.abs(previous[k]-next[k])<1e-8,k);
});

// Third-person swing table (user 2026-11-30): the swing alone picks the stroke (game/guide/guide.js).
const path=(dx,dy,n=6)=>Array.from({length:n+1},(_,i)=>({x:dx*i/n,y:dy*i/n,t:i*25}));
const read=(points,z,front=false)=>readFlick(points,.15,z,front).type;

test('third person: seven strokes from the swing direction and the shuttle height', () => {
  assert.equal(read(path(0,-30),1.0,true),'net');            // hairpin: small flick at the net
  assert.equal(read(path(40,5),.9,true),'crossNet');         // sideways small at the net
  assert.equal(read(path(0,-100),.9),'lift');                // under: up on a low shuttle
  assert.equal(read(path(0,-110),2.4),'clear');              // clear: up on a high shuttle
  assert.equal(read(path(0,110),2.4),'smash');               // smash: big down from 2.0 m
  assert.equal(read(path(0,110),1.8),'drive');               // big down below 2.0 m: attacking drive
  assert.equal(read(path(0,45),2.2),'drop');                 // drop: short down on a high shuttle
  assert.equal(read(path(40,35),2.0),'slice');               // cut: small diagonal, upper-left to lower-right
  assert.equal(read(path(-40,35),2.0),'slice');              // mirrored small diagonal
  assert.equal(read(path(45,5),1.6),'slice');                // small sideways
  assert.equal(read(path(40,30),1.0),'block');               // small diagonal on a low shuttle: defensive cut
  assert.equal(read(path(100,10),1.4),'drive');              // drive: big sideways
  assert.equal(read(path(-90,70),1.8),'drive');              // drive: big diagonal
  assert.equal(read(path(0,60),2.0,true),'push');            // push: top row at the net, downward
  assert.equal(read(path(0,-90),.5),'lift');                 // bottom row: under lift
  assert.equal(read(path(100,10),.5),'block');               // bottom row: no drive, defensive cut
  assert.equal(readFlick(path(0,-90),.15,.5,false).row,2);   // rows by contact height
  assert.equal(readFlick(path(0,-90),.15,1.2,false).row,1);
  assert.equal(readFlick(path(0,-90),.15,2.2,false).row,0);
});

test('third person: singles keeps two players and its own service rules', () => {
  const settings={...defaults,singles:true,view:'third'};
  const g=createMatch(settings,()=>.5,false);g.start(0);
  assert.equal(g.s.receiver,2);
  for(let i=0;i<120*20;i++)g.tick(1/120,{x:0,y:0});
  assert.ok(Math.abs(g.s.players[1].y)>settings.length/2&&Math.abs(g.s.players[3].y)>settings.length/2,'players 1 and 3 sit out');
});

test('third person: smash / drive timing fills the power gauge; full gauge makes a faster shot that still lands in', () => {
  const settings={...defaults,view:'third',singles:true};
  const g=createMatch(settings,()=>.5,false),s=g.s;
  const strike=(gauge,z,pts)=>{
    g.start(0);s.phase='rally';s.last=2;s.serviceFlight=false;Object.assign(s.players[0],{x:0,y:-3});
    Object.assign(s.ball,{x:.3,y:-2.6,z,vx:0,vy:-1,vz:0});s.gauge=gauge;s.plan={actor:0,human:{at:s.time+.065}};
    g.swing('fore',pts,.12,{distance:0});
    let call=null,after=null;for(let i=0;i<900&&!call;i++){g.tick(1/120,{});if(after===null&&s.lastShot)after=s.gauge;if(s.phase!=='rally')call=s.feedback;}
    return {shot:s.lastShot,after,call};
  };
  const down=[{x:0,y:0,t:0},{x:0,y:60,t:60},{x:0,y:130,t:120}],side=[{x:0,y:0,t:0},{x:70,y:4,t:60},{x:140,y:8,t:120}];
  const plain=strike(0,2.6,down),power=strike(100,2.6,down);
  assert.equal(plain.shot.type,'smash');assert.ok(plain.after>0,'a smash adds to the gauge');
  assert.ok(power.shot.boost&&power.after===0,'a full gauge is spent on the smash');
  assert.ok(power.shot.speed>plain.shot.speed*1.25,`power smash ${power.shot.speed} vs ${plain.shot.speed}`);
  assert.match(power.call,/코트 안/);
  const drive=strike(0,1.3,side),powerDrive=strike(100,1.3,side);
  assert.equal(drive.shot.type,'drive');assert.ok(drive.after>0);assert.equal(powerDrive.after,100);assert.equal(powerDrive.shot.boost,false);assert.equal(powerDrive.shot.speed,drive.shot.speed);
  assert.match(powerDrive.call,/코트 안/);
});

test('12-01: an upward diagonal is still a clear and steers it; dash and serve wait work', () => {
  const straight=readFlick(path(0,-100),.15,2.4,false),left=readFlick(path(-70,-95),.15,2.4,false),right=readFlick(path(70,-95),.15,2.4,false);
  assert.equal(straight.type,'clear');assert.equal(left.type,'clear');assert.equal(right.type,'clear');
  assert.ok(left.aim< -.3&&right.aim>.3&&Math.abs(straight.aim)<.05,`aims ${left.aim} ${straight.aim} ${right.aim}`);
  assert.equal(readFlick(path(-70,-95),.15,.9,false).type,'lift');
  // Diagonal smash / drop: downward up to ~40 degrees, steered to that side.
  const dsm=readFlick(path(60,110),.15,2.4,false),ddr=readFlick(path(-28,45),.15,2.2,false);
  assert.equal(dsm.type,'smash');assert.ok(dsm.aim>.25);assert.equal(ddr.type,'drop');assert.ok(ddr.aim<-.2);
  // Dash: the same input moves twice as far with boost 2.
  const run=boost=>{const g=createMatch({...defaults,singles:true},()=>.5,false);g.start(0);g.swing('fore',[],.1,{force:{type:'long',power:.8}});const p=g.s.players[0],x0=p.x;
    for(let i=0;i<12;i++)g.tick(1/120,{x:-1,y:0,boost});return Math.abs(p.x-x0);};
  assert.ok(run(2)>run(1)*1.6);
  // Serve wait: the opponent serves after the set wait.
  const h=createMatch({...defaults,singles:true,serveWait:1.5},()=>.5,true);h.start(0);
  h.swing('fore',[{x:0,y:0,t:0},{x:0,y:-60,t:80}],.08);
  for(let i=0;i<2400&&h.s.phase!=='point';i++)h.tick(1/120);
  for(let i=0;i<400&&h.s.phase==='point';i++)h.tick(1/120);
  assert.equal(h.s.server,2);assert.ok(Math.abs(h.s.deadline-h.s.time-1.5)<.02);
});

test('12-01: opponents keep feeding the human at high tiers, pushed hits come out short, close smashes are harder to return', async () => {
  const {trace} = await import('../game/rules/physics.js');
  // (a) Top tier, doubles: most opponent shots land near the human, not only in gaps.
  // 12-04: rally pressure shortens matches, so three seeded matches are pooled (one match was only ~16 shots).
  let mine = 0, total = 0;
  for (const seed0 of [7, 11, 23]) {
  let seed = seed0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = createMatch({...defaults}, rnd, true); g.start(7, 7); const s = g.s;
  for (let i = 0; i < 120 * 400; i++) {
    const before = s.lastShot;
    if (s.phase === 'serve' && s.server === 0) g.swing('fore', [{x:0,y:0,t:0},{x:0,y:-60,t:80}], .08);
    g.tick(1/120, {});
    if (s.lastShot && s.lastShot !== before && s.lastShot.id >= 2 && !s.serviceFlight && s.landing) {
      total++; const me = s.players[0], mate = s.players[1];
      if (Math.abs(s.landing.x - me.x) <= Math.abs(s.landing.x - mate.x)) mine++;
    }
  }
  }
  assert.ok(total >= 10 && mine / total > .5, `human got ${mine}/${total}`);
  // (b) Same clean clear: contact behind the body lands shorter than contact in front.
  const clear = by => { const m = createMatch({...defaults, view:'third', singles:true}, () => .5, false), q = m.s; m.start(0);
    Object.assign(q.players[0], {x:0, y:-3}); Object.assign(q, {phase:'rally', last:2, serviceFlight:false, ball:{x:0, y:by, z:2.3, vx:0, vy:0, vz:0}, plan:{actor:0, human:{at:.065}}});
    m.swing('fore', [{x:0,y:0,t:0},{x:0,y:-60,t:60},{x:0,y:-120,t:120}], .12); for (let i = 0; i < 12 && !q.lastShot; i++) m.tick(1/120, {});
    return {land: trace(q.ball).y, pushed: q.lastShot.pushed}; };
  const front = clear(-2.5), behind = clear(-3.35);
  assert.equal(front.pushed, false); assert.equal(behind.pushed, true);
  assert.ok(behind.land < front.land - .6, `front ${front.land} behind ${behind.land}`);
  // (c) The AI misses a full smash from near the net more often than one from the back line.
  const missRate = hitY => { let miss = 0, n = 0, r = 3; const rr = () => (r = (r * 48271) % 2147483647) / 2147483647;
    for (let k = 0; k < 300; k++) { const m = createMatch({...defaults, singles:true}, rr, false), q = m.s; m.start(3);
      Object.assign(q.players[0], {x:0, y:hitY - .4}); Object.assign(q, {phase:'rally', last:2, serviceFlight:false, ball:{x:0, y:hitY, z:2.4, vx:0, vy:0, vz:0}, plan:{actor:0, human:{at:.065}}});
      m.swing('fore', [{x:0,y:0,t:0},{x:0,y:70,t:60},{x:0,y:140,t:120}], .12); for (let i = 0; i < 12 && !q.lastShot; i++) m.tick(1/120, {});
      if (q.lastShot?.type === 'smash' && q.plan) { n++; if (q.plan.miss) miss++; } }
    return n ? miss / n : 0; };
  const near = missRate(-1.6), far = missRate(-5.6);
  assert.ok(near > far + .15, `miss near ${near} far ${far}`);
});

test('12-02 keyboard: one key per shot, impossible shots fall back, a forced swing plays the chosen stroke', () => {
  assert.equal(keyShot('smash', 2.4, false), 'smash'); assert.equal(keyShot('smash', 1.8, false), 'drive');
  assert.equal(keyShot('clear', 1.0, false), 'lift'); assert.equal(keyShot('drop', 1.0, false), 'block');
  assert.equal(keyShot('net', 1.0, false), 'block'); assert.equal(keyShot('net', .6, true), 'net');
  assert.equal(keyShot('push', 1.8, true), 'push'); assert.equal(keyShot('push', 1.8, false), 'drive');
  assert.equal(keyShot('net', 1.4, true), 'push'); assert.equal(keyShot('drive', .5, false), 'block'); assert.equal(keyShot('drive', 1.1, false), 'drive');
  const g = createMatch({...defaults, view: 'third', singles: true}, () => .5, false), s = g.s; g.start(0);
  Object.assign(s.players[0], {x: 0, y: -3});
  Object.assign(s, {phase: 'rally', last: 2, serviceFlight: false, ball: {x: .3, y: -2.6, z: 2.5, vx: 0, vy: -1, vz: 0}, plan: {actor: 0, human: {at: s.time + .065}}});
  g.swing('fore', [{x: 0, y: 0, t: 0}], .3, {distance: 0, force: {type: 'smash', power: .9, aim: .75}});
  for (let i = 0; i < 12 && !s.lastShot; i++) g.tick(1 / 120, {});
  assert.equal(s.lastShot.type, 'smash'); assert.ok(Math.abs(s.lastShot.power - .9) < 1e-9);
  assert.ok(s.ball.vx > 0, 'aim right sends it right');
});
