import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,defaults,readFlick} from '../doubles/simulation.js';

// Third-person swing table (user 2026-11-30): the swing alone picks the stroke (third/guide.js).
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
  assert.equal(drive.shot.type,'drive');assert.ok(powerDrive.shot.boost&&powerDrive.shot.speed>drive.shot.speed*1.15);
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
  const run=boost=>{const g=createMatch({...defaults,singles:true},()=>.5,false);g.start(0);const p=g.s.players[0],x0=p.x;
    for(let i=0;i<12;i++)g.tick(1/120,{x:-1,y:0,boost});return Math.abs(p.x-x0);};
  assert.ok(run(2)>run(1)*1.6);
  // Serve wait: the opponent serves after the set wait.
  const h=createMatch({...defaults,singles:true,serveWait:1.5},()=>.5,true);h.start(0);
  h.swing('fore',[{x:0,y:0,t:0},{x:0,y:-60,t:80}],.08);
  for(let i=0;i<2400&&h.s.phase!=='point';i++)h.tick(1/120);
  for(let i=0;i<400&&h.s.phase==='point';i++)h.tick(1/120);
  assert.equal(h.s.server,2);assert.ok(Math.abs(h.s.deadline-h.s.time-1.5)<.02);
});
