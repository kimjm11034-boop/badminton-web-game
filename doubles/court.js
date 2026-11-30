import * as T from 'three';
import {buildStands,arenaScoreboard} from './arena.js';
import {GLTFLoader} from '/vendor/jsm/loaders/GLTFLoader.js';
import {clone} from '/vendor/jsm/utils/SkeletonUtils.js';
import {impactTrailCapacity,gradeContact} from './simulation.js';
import {analyzeLibrary,createPlayerMotion,createRacketReady} from './player-motion.js';
import {createFigure,PELVIS} from '../third/figure.js';
import {createCrowd} from '../third/crowd.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const mat=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness});
const world=p=>V(p.x,p.z,-p.y);
const mid=(a,b,out)=>{a.getWorldPosition(out);return out.add(b.getWorldPosition(V())).multiplyScalar(.5);};
function box(parent,w,h,d,position,material){
 const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.copy(position);m.receiveShadow=true;parent.add(m);return m;
}
function pole(parent,start,end,r,m){
 const dir=end.clone().sub(start),o=new T.Mesh(new T.CylinderGeometry(r,r,dir.length(),10),m);
 o.position.copy(start).lerp(end,.5);o.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());parent.add(o);return o;
}
function banner(parent,words,w,h,x,y,z,bg,fg){
 const c=document.createElement('canvas');c.width=1600;c.height=230;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);
 g.fillStyle=fg;g.font='italic 800 132px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(words,800,125,1520);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));plane.position.set(x,y,z);parent.add(plane);
}
// Swing trail: a ribbon swept by the racket head that only shows while the head moves fast and
// fades within 0.16 s, so the arc of each swing reads at a glance (user reference 2026-11-28).
function swingTrail(parent){
 const size=28,samples=[],geo=new T.BufferGeometry();
 const pos=new Float32Array(size*2*3),col=new Float32Array(size*2*4),index=[];
 for(let i=0;i<size-1;i++){const a=2*i;index.push(a,a+1,a+2,a+1,a+3,a+2);}
 geo.setIndex(index);geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('color',new T.BufferAttribute(col,4));
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false}));
 mesh.frustumCulled=false;parent.add(mesh);
 const color=new T.Color();let last=null;
 return {update(time,inner,outer,tint){
  const speed=last&&time>last.time?outer.distanceTo(last.outer)/(time-last.time):0;
  if(last&&time<last.time)samples.length=0;
  last={time,outer:outer.clone()};
  samples.push({time,inner:inner.clone(),outer:outer.clone(),strength:T.MathUtils.clamp((speed-5)/11,0,1),tint});
  while(samples.length>size||samples.length&&samples[0].time<time-.16)samples.shift();
  for(let i=0;i<size;i++){
   const q=samples[Math.min(i,samples.length-1)],fade=q?Math.max(0,1-(time-q.time)/.16)**1.5*q.strength*(i<samples.length?1:0):0;
   color.set(q?.tint??'#ffffff');
   if(q){q.inner.toArray(pos,6*i);q.outer.toArray(pos,6*i+3);}
   col.set([color.r,color.g,color.b,fade*.2,color.r,color.g,color.b,fade*.75],8*i);
  }
  geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;mesh.visible=samples.some(q=>q.strength>0);
 }};
}
function impactTrail(scene){
 const colors={PERFECT:'#66ff41',GOOD:'#ff9b20',BAD:'#ff3347'};
 const cylinder=new T.CylinderGeometry(1,1,1,8,1,true);
 function layer(){
  const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false,fog:false});
  const mesh=new T.InstancedMesh(cylinder,material,impactTrailCapacity);
  mesh.frustumCulled=false;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
  return mesh;
 }
 const halo=layer(),core=layer(),segment=new T.Object3D(),up=V(0,1,0),a=V(),b=V(),delta=V();
 core.renderOrder=2;halo.renderOrder=1;
 return function draw(trail,time,camera){
  const fade=trail?.endedAt==null?1:1-T.MathUtils.smoothstep(time-trail.endedAt,0,.36);
  const count=trail&&fade>0?trail.points.length-1:0;
  core.count=halo.count=count;
  if(!count)return;
  core.material.color.set(colors[trail.grade]);halo.material.color.copy(core.material.color);
  core.material.opacity=.88*fade;halo.material.opacity=.15*fade;
  for(let i=0;i<count;i++){
   const from=trail.points[i],to=trail.points[i+1];
   a.set(from.x,from.z,-from.y);b.set(to.x,to.z,-to.y);
   delta.subVectors(b,a);
   const length=delta.length();
   segment.position.copy(a).lerp(b,.5);
   segment.quaternion.setFromUnitVectors(up,delta.normalize());
   const radius=T.MathUtils.clamp(camera.position.distanceTo(segment.position)*.0018,.006,.016);
   segment.scale.set(radius,length,radius);segment.updateMatrix();core.setMatrixAt(i,segment.matrix);
   segment.scale.set(radius*2.4,length,radius*2.4);segment.updateMatrix();halo.setMatrixAt(i,segment.matrix);
  }
  core.instanceMatrix.needsUpdate=halo.instanceMatrix.needsUpdate=true;
 };
}
export async function createCourt(canvas,settings){
 const gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});gl.setPixelRatio(Math.min(devicePixelRatio,1.5));gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;
 // Third-person view (user 2026-11-30): the same match, court, colours and rules as first person, seen
 // from a fixed camera behind and above the player (court-facing, like a sports-game singles view).
 // The player's head ("eye") faces the net and carries the racket; floating-parts figures stand in for
 // the athletes, the shuttle is 3x and the rackets bigger.
 // Mobile (user 2026-11-30): third person only, bigger racket and shuttle, slightly bigger figures.
 const third=settings.view==='third',mobile=Boolean(settings.mobile),RS=third?(mobile?1.9:1.75):1;   // racket scale (user 2026-11-30, 5th round: bigger again)
 gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.22;const scene=new T.Scene();scene.background=new T.Color('#111b26');scene.fog=new T.FogExp2('#101c2b',third?.012:.019);
 const cam=new T.PerspectiveCamera(settings.fov,1,.035,third?90:60);cam.rotation.order='YXZ';scene.add(cam);
 const eye=third?new T.Object3D():cam;if(third){eye.rotation.order='YXZ';scene.add(eye);}
 scene.add(new T.HemisphereLight('#fff0cd','#759c95',1.8));const sun=new T.DirectionalLight('#fff3de',2.6);sun.position.set(-4,9,3);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-10,right:10,top:12,bottom:-12});sun.shadow.normalBias=.016;scene.add(sun);
 const fill=new T.DirectionalLight('#bfe6ff',1.3);fill.position.set(5,5,-5);scene.add(fill);
 const floor=mat('#117c52'),line=mat('#f4f3d6'),hall=mat('#921c2b'),blue=mat('#1a514e');
 const weave=document.createElement('canvas');weave.width=weave.height=128;
 const brush=weave.getContext('2d'),pix=brush.createImageData(128,128);let seed=73;
 for(let i=0;i<128*128;i++){seed=(1664525*seed+1013904223)>>>0;const v=215+(seed>>>28)+(i%4===0?7:0);pix.data.set([v,v,v,255],i*4);}
 brush.putImageData(pix,0,0);const grain=new T.CanvasTexture(weave);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(12,25);grain.colorSpace=T.SRGBColorSpace;floor.map=grain;
 box(scene,48,.16,52,V(0,-.125,0),hall);
 const court=new T.Group();scene.add(court);
 box(court,7.5,.025,15.5,V(0,-.028,0),floor);box(court,6.1,.019,13.4,V(0,-.010,0),floor);
 for(const x of [-3.05,-2.59,2.59,3.05])box(court,.04,.004,13.4,V(x,.002,0),line);
 for(const z of [-6.7,-5.94,-1.98,1.98,5.94,6.7])box(court,6.1,.004,.04,V(0,.002,z),line);
 for(const z of [-4.34,4.34])box(court,.04,.004,4.72,V(0,.002,z),line);
 for(const x of [-3.05,3.05]){pole(court,V(x,0,0),V(x,1.55,0),.034,mat('#db9d52'));box(court,.26,.12,.33,V(x,.06,0),blue);}
 const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.strokeStyle='#344541';ctx.lineWidth=1.8;ctx.strokeRect(0,0,32,32);
 const netTex=new T.CanvasTexture(c);netTex.wrapS=netTex.wrapT=T.RepeatWrapping;netTex.repeat.set(280,34);
 const net=new T.Mesh(new T.PlaneGeometry(6.1,.76),new T.MeshBasicMaterial({map:netTex,transparent:true,side:T.DoubleSide,depthWrite:false,opacity:.43}));net.position.y=1.14;court.add(net);
 pole(court,V(-3.05,1.55,0),V(0,1.524,0),.014,line);pole(court,V(0,1.524,0),V(3.05,1.55,0),.014,line);
 buildStands(scene);const scoreboard=arenaScoreboard(scene);
 for(let i=-2;i<=2;i++){
  box(scene,3.35,.68,.12,V(i*3.48,.34,-9.8),mat('#293648'));
  banner(scene,i===0?'Minton Web Game':i%2?'DOUBLES    /    01':'MINTON',3.26,.42,i*3.48,.35,-9.73,'#1c2d3d','#d2dddb');
 }
 const shadow=new T.Mesh(new T.CircleGeometry(.075,20),new T.MeshBasicMaterial({color:'#18382e',transparent:true,opacity:.55,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
 const loader=new GLTFLoader();
 const [glb,racketAsset,shuttleAsset]=await Promise.all([
  loader.loadAsync('/doubles/assets/player.glb'),
  loader.loadAsync('/doubles/assets/racket.glb'),
  loader.loadAsync('/doubles/assets/shuttle.glb'),
 ]);
 const shuttle=shuttleAsset.scene;scene.add(shuttle);
 const own=racketAsset.scene.getObjectByName('FirstPersonRacket');
 const stringBedHeight=own.userData.stringBedHeight;
 eye.add(own);own.scale.setScalar(RS);
 // Landing marker (third-person only): shown for the whole flight so the player can take position early.
 const landing=new T.Group(),landRing=new T.Mesh(new T.RingGeometry(.3,.4,56),new T.MeshBasicMaterial({color:'#ffe14d',transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));
 const landDisc=new T.Mesh(new T.CircleGeometry(.3,48),new T.MeshBasicMaterial({color:'#fff6b0',transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide}));
 landing.add(landDisc,landRing);landing.rotation.x=-Math.PI/2;landing.visible=false;scene.add(landing);
 const JERSEY=['#2f7de1','#27b3a6','#e0663a','#e0663a'];
 // Cheering crowd in the stands (12-01; settings.crowd turns it off). Fewer people on phones.
 const crowd=third?createCrowd(scene,{density:mobile?.38:.55}):null;
 // 12-01: figures a little narrower (width .86) and without shadows.
 const figures=third?[0,1,2,3].map(i=>{const f=createFigure({jersey:JERSEY[i],racket:false,width:.86,shadow:false});scene.add(f.root);
  if(mobile){f.body.scale.setScalar(1.1);for(const foot of f.feet)foot.scale.setScalar(1.1);f.hand.scale.setScalar(1.15);}return f;}):[];
 const gait=[0,0];
 // Layered motion controller (doubles/player-motion.js): stroke timing on the planned contact,
 // directional footwork with walk/run pace, reaching for the contact point, planted feet,
 // head on the shuttle. Contact fractions come from the clip catalog.
 const library=analyzeLibrary(clone(glb.scene),glb.animations,await fetch('/doubles/assets/clip-contacts.json').then(r=>r.json()));
 const actors=[];
 const finishes=[];
 const pearl=new T.MeshStandardMaterial({color:'#e5e7e4',roughness:.48,metalness:.08});
 const kits=[mat('#8caeb7',.69),mat('#bca693',.69)];
 for(let i=1;i<=3;i++){
  const group=new T.Group(),model=clone(glb.scene);group.add(model);scene.add(group);
  model.traverse(o=>{if(!o.isMesh)return;o.frustumCulled=false;o.castShadow=true;const m=o.material;
   // Mannequin player (user 2026-11-28: white or grey). 동작 관찰용: partner white, opponents grey.
   // 경기 유니폼: stronger team contrast in the same family (light grey vs dark grey).
   if(m.name==='Mannequin'){
    const plain=m.clone(),team=m.clone();if(i>1)plain.color.set('#7f878e');team.color.set(i===1?'#d4d8dc':'#555c63');o.material=plain;
    finishes.push({mesh:o,study:plain,uniform:team});return;
   }
   if(i>1 && m.name?.includes('jersey')){
    const team=m.clone();
    team.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
       float cloth = smoothstep(0.012, 0.20, dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07)));
       diffuseColor.rgb = mix(vec3(0.19, 0.029, 0.018), vec3(0.83, 0.27, 0.115), cloth);`);
    };
    o.material=team;
   }
   if(o.isSkinnedMesh&&/jersey|athlete skin|athlete hands/i.test(m.name)){
    finishes.push({mesh:o,uniform:o.material,study:/jersey/i.test(m.name)?kits[i===1?0:1]:pearl});
   }
  });
  group.rotation.y=i===1?Math.PI:0;group.updateMatrixWorld(true);
  const ctl=createPlayerMotion({model,library,id:i,toWorld:world});
  let racketNode=null;model.traverse(o=>{if(!racketNode&&/^Racket/.test(o.name))racketNode=o;});
  // Third person: the skeleton keeps running (it drives the figure parts); its meshes are hidden and a
  // scaled copy of its racket is drawn with the string bed kept on the same contact point.
  let bigRacket=null,bones=null,rest=null;
  if(third){
   if(racketNode){bigRacket=racketNode.clone();scene.add(bigRacket);bigRacket.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});}
   model.traverse(o=>{if(o.isMesh)o.visible=false;});
   bones={};model.traverse(o=>{if(o.isBone)bones[o.name]=o;});
   const pelvis=mid(bones.upperleg01L,bones.upperleg01R,V());rest={pelvis:pelvis.y,foot:bones.footL.getWorldPosition(V()).y};
  }
  actors.push({group,model,ctl,racketNode,bigRacket,bones,rest,flip:0,trail:swingTrail(scene)});
 }
 const drawImpactTrail=impactTrail(scene);
 // Ungraded flights keep a faint tracking streak.
 const samples=[],trailGeometry=new T.BufferGeometry();
 const trailPositions=new T.Float32BufferAttribute(new Float32Array(12*3),3);
 trailGeometry.setAttribute('position',trailPositions);
 const trail=new T.Line(trailGeometry,new T.LineBasicMaterial({color:'#e3f5e1',transparent:true,opacity:.36,depthWrite:false}));
 trail.frustumCulled=false;scene.add(trail);
 let trailShot=null;
 function updateTrail(s){
  const feedback=s.lastShot?.trail;
  drawImpactTrail(s.phase==='rally'||s.phase==='point'?feedback:null,s.time,cam);
  trail.visible=s.phase==='rally'&&Boolean(s.ball)&&!feedback;
  if(!trail.visible||trailShot!==s.lastShot){samples.length=0;trailShot=s.lastShot;}
  if(!trail.visible)return;
  while(samples.length && samples[0].time<s.time-.16)samples.shift();
  if(!samples.length||s.time-samples.at(-1).time>=1/55)samples.push({time:s.time,x:s.ball.x,y:s.ball.z,z:-s.ball.y});
  samples.forEach((p,i)=>trailPositions.setXYZ(i,p.x,p.y,p.z));
  trailPositions.setXYZ(samples.length,s.ball.x,s.ball.z,-s.ball.y);
  trailGeometry.setDrawRange(0,samples.length+1);trailPositions.needsUpdate=true;
 }
 // The first-person racket rides on the camera: its trail lives in camera space, so turning
 // the head does not smear it across the court.
 const ownTrail=swingTrail(eye);
 const preparation=createRacketReady(), windupGrip=V(),windupQ=new T.Quaternion();
 let winding=false;
 let zoom=0,idleQ=false;const holdG=V(.27,-.5,-.42),trackG=V(),holdQ=new T.Quaternion(),readyQ=new T.Quaternion(),eyeQ=new T.Quaternion(),basis=new T.Matrix4();
 const OVERHEAD=new Set(['clear','smash','drop','slice','push']),OVER_T=.46;
 let ohSwing=null,faceOpen=0;const ohGrip=V(),ohHead=V(),shoulder=V(),tmpA=V(),tmpB=V(),tmpC=V(),tmpD=V();
 const camR=V(),camU=V(),camF=V(),rX=V(),rY=V(),rZ=V(),chest=V(),gW=V(),dW=V(),hW=V(),zG=V(),zD=V(),toBall=V();
 // Zone of the coming contact around the character: side (fore = right of the body) and row by height
 // (0 high >= 1.55 m, 1 middle >= 0.8 m, 2 low), with a weight that grows as the contact gets close in time.
 function readyZone(s,p){
  const c=s.phase==='rally'&&(s.last>>1)===1?s.plan?.human:null;
  if(!c)return {w:0};
  const left=c.at-s.time;
  return {fore:c.x-p.x>=-.12,row:c.z>=1.55?0:c.z>=.8?1:2,w:T.MathUtils.clamp((1-left)/.6,0,1)};
 }
 let yaw=0,lookPitch=0,previousTime=0;const point=V(),aim=V(),grip=V(),dir=V();
 let targetYaw=0,targetPitch=0,turnToShuttle=false,previousPhase=null;
 const serviceOffset=V();
 const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
 let lastSurface;
 function render(s,held,hand2={x:0,y:0}){
  if(settings.surface!==lastSurface){
   for(const f of finishes)f.mesh.material=settings.surface==='study'?f.study:f.uniform;
   lastSurface=settings.surface;
  }
  const p=s.players[0],b=s.ball,dt=Math.min(.08,Math.max(0,s.time-previousTime));previousTime=s.time;
  scoreboard(s.score);court.scale.set(settings.width/6.10,1,settings.length/13.40);
  const walking=Math.min(1,Math.hypot(p.vx,p.vy)/4.65)*(p.jump>0?0:1);
  const eyeY=settings.eye+p.jump+.014*walking*Math.sin(s.time*15);
  if(previousPhase==='point'&&s.phase==='serve')serviceOffset.copy(eye.position).sub(V(p.x,eyeY,-p.y));
  if(previousPhase!==s.phase && s.phase!=='rally')preparation.reset();
  previousPhase=s.phase;
  serviceOffset.multiplyScalar(Math.exp(-6*dt));
  if(!third){cam.fov=settings.fov;cam.updateProjectionMatrix();}eye.position.set(p.x,eyeY,-p.y).add(serviceOffset);
  const restPitch=Math.atan2(1.524-settings.eye,Math.max(1.1,eye.position.z))+T.MathUtils.degToRad(settings.pitch);
  // Consume look input over frames. A delayed mouse event or a shuttle behind the
  // player can request a big turn, but cannot rotate the rendered view in a single frame.
  const viewDt=Math.min(.032,dt/settings.pace);
  const blend=1-Math.exp(-(turnToShuttle?10:55)*viewDt);
  const limit=(turnToShuttle?5:11)*viewDt;
  yaw=wrap(yaw+T.MathUtils.clamp(wrap(targetYaw-yaw)*blend,-limit,limit));
  lookPitch+=T.MathUtils.clamp((targetPitch-lookPitch)*blend,-limit,limit);
  eye.rotation.set(T.MathUtils.clamp(restPitch+lookPitch,-1.48,1.52),yaw,0,'YXZ');
  own.visible=s.phase!=='over';
  eye.updateMatrixWorld();
  if(third)chase(p,b,dt,s);
  for(const [i,actor] of actors.entries()){
   // Singles: players 1 and 3 sit out and are not drawn.
   const q=s.players[i+1],out=Boolean(s.settings.singles)&&q.id%2===1;
   actor.group.visible=!out;if(figures.length)figures[i+1].root.visible=!out;if(actor.bigRacket)actor.bigRacket.visible=!out;
   if(out)continue;
   actor.group.position.set(q.x,0,-q.y);actor.group.rotation.y=i===0?Math.PI:0;
   actor.group.updateMatrixWorld(true);
   actor.ctl.update({me:q,now:s.time,phase:s.phase,server:s.server,receiver:s.receiver,plan:s.plan,ball:s.ball,deadline:s.deadline,length:s.settings.length},dt);
   if(actor.racketNode){actor.group.updateMatrixWorld(true);
    actor.trail.update(s.time,actor.racketNode.localToWorld(V(0,.40,0)),actor.racketNode.localToWorld(V(0,.58,0)),q.shot==='smash'&&s.time-q.swing<.5?'#ff9a4d':'#dff1ff');}
   if(third){poseFigure(figures[i+1],actor);
    // A partner behind us can come right up to the camera: hide it there instead of filling the screen.
    const close=cam.position.distanceTo(figures[i+1].body.position)<2.6;figures[i+1].root.visible=!close;if(actor.bigRacket)actor.bigRacket.visible=!close;}
  }
  shuttle.visible=shadow.visible=!!b;
  updateTrail(s);
  if(b){shuttle.position.copy(world(b));const distance=shuttle.position.distanceTo(cam.position);
   const metresPerPixel=2*distance*Math.tan(T.MathUtils.degToRad(cam.fov/2))/Math.max(1,canvas.clientHeight);
   const visibilityScale=T.MathUtils.clamp(12*metresPerPixel/.065,1,4);
   shuttle.scale.setScalar(third?settings.bird*(mobile?4:3)*T.MathUtils.clamp(visibilityScale/2,1,1.6):settings.bird*visibilityScale);const v=V(-b.vx,-b.vz,b.vy);if(v.lengthSq()>.01)shuttle.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());
   shadow.position.set(b.x,.012,-b.y);shadow.scale.setScalar(third?2.2:1);}
  showLanding(s);showBurst(s);
  if(crowd){const on=settings.crowd!=='off';crowd.visible=on;if(on)crowd.update(s.time,s.phase==='point'?1:0,mobile?2:1);}
  const elapsed=s.time-p.strikeAt,hand=held?.hand||p.hand,sign=hand==='back'?-1:1;
  const back=hand==='back',arc=back?settings.backArc:settings.arc,overhead=['clear','smash','drop','slice','push'].includes(p.shot);
  const low=['lift','block','net','crossNet','short','long'].includes(p.shot),cut=p.shot==='slice'||p.shot==='block';
  let roll=sign*.15;
  // Camera-local grip path. The string-bed centre passes through the world contact
  // at release, then the forehand crosses left and the backhand opens right.
  grip.set(.24,-.35,-.56);dir.set(.40,.90,-.21).normalize();
  const preparing=!third && (held || elapsed<-.07 || elapsed>=.42);
  const blendWindup=!third && !held && elapsed<0 && elapsed>=-.07;
  if(blendWindup && !winding){windupGrip.copy(own.position);windupQ.copy(own.quaternion);}
  winding=blendWindup;
  if(preparing){
   const pose=preparation.sample(s,b?eye.worldToLocal(world(b)):null,held,dt,cam.aspect,stringBedHeight);
   grip.copy(pose.grip);dir.copy(pose.shaft);roll=pose.roll;
  }else if(held){const pull=Math.min(1,.22+held.distance/100);grip.x+=(back?-.43:.18)*pull*arc;grip.y+=(back?.035:.10)*pull;dir.set(sign*(.50+.48*pull),back?.55:.77,-.14).normalize();roll=sign*(.25+pull*.6);}
  else if(elapsed<0&&elapsed>=-.07){
   const u=T.MathUtils.smootherstep(1+elapsed/.065,0,1);
   const target=p.hit?eye.worldToLocal(world(p.hit)):(!third && s.pending && b ? eye.worldToLocal(world(b)) : V(sign*.26,overhead?.34:-.09,-.81));
   dir.set(sign*(.91-.49*u),.79,-.33).normalize();
   if(blendWindup)grip.copy(windupGrip);
   else grip.set(.24+(back?-.43:.18)*arc,low?-.39:-.25,-.56);
   grip.lerp(target.addScaledVector(dir,-stringBedHeight*RS),u);roll=sign*(.85-.65*u);
  }else if(elapsed>=0&&elapsed<.42){
   const u=elapsed/.42,decay=(1-u)*(1-u),sweep=Math.sin(Math.PI*u)*arc;
   const impact=p.hit?eye.worldToLocal(world(p.hit)):V(sign*.26,overhead?.34:-.09,-.81);
   aim.set(sign*.24,overhead?.32:-.05,-.94);
   const rise=p.shot==='smash'?-.53:p.shot==='clear'?-.17:overhead?-.28:p.shot==='lift'?.49:low?.18:.08;
   point.copy(impact).lerp(aim,Math.min(1,u*3)).add(V((back?.52:-.72)*sweep+(p.aim||0)*.22*sweep,rise*sweep+(cut?.10*Math.sin(2*Math.PI*u):0),.10*sweep));
   dir.set(sign*(.42-(back?1.14:1.42)*sweep),.79-(overhead?.72:.10)*sweep,-.33).normalize();
   grip.lerp(point.addScaledVector(dir,-stringBedHeight*RS),decay);
   roll=sign*(.15+(back?-.68:1.06)*sweep)+(cut?.50*sweep*(p.cutSign||1):0);
  }
  if(third){
   // Overhead strokes (user 2026-12-01 drawing): the racket is raised, meets the shuttle high, then sweeps all the
   // way DOWN - the same visible motion for clear, smash and drop so the receiver cannot read it early. The
   // follow-through ends on the side of the swing: straight = down by the right side, left = low across to the
   // left, right = low to the right.
   const overhead=!held&&OVERHEAD.has(p.shot)&&elapsed>=-.07&&elapsed<OVER_T;
   const idle=!held&&!overhead&&!(elapsed>=-.07&&elapsed<.42);idleQ=false;
   camR.setFromMatrixColumn(cam.matrixWorld,0);camU.setFromMatrixColumn(cam.matrixWorld,1);camF.setFromMatrixColumn(cam.matrixWorld,2).negate();
   if(overhead){
    const L=stringBedHeight*RS;eye.getWorldQuaternion(eyeQ);
    if(ohSwing!==p.swing){
     // Start from where the racket is now.
     ohSwing=p.swing;ohGrip.copy(holdG);eye.localToWorld(ohGrip);rY.set(0,1,0).applyQuaternion(holdQ).applyQuaternion(eyeQ);ohHead.copy(ohGrip).addScaledVector(rY,L);
    }
    shoulder.set(p.x,1.45+p.jump,-p.y).addScaledVector(camR,.18);
    const h0=p.hit?world(p.hit):tmpA.copy(shoulder).addScaledVector(camU,.95).addScaledVector(camF,.35);
    hW.copy(h0);const d0=tmpB.subVectors(hW,shoulder).normalize(),a=T.MathUtils.clamp((p.aim||0)*1.8,-1,1);
    if(elapsed<0){
     // Raise (tiny window before the contact): from the ready pose, up over the shoulder, into the contact.
     const u=T.MathUtils.smootherstep((elapsed+.07)/.07,0,1);
     tmpC.copy(shoulder).addScaledVector(camU,L+.2).addScaledVector(camF,-.25);
     hW.copy(ohHead).multiplyScalar((1-u)*(1-u)).addScaledVector(tmpC,2*u*(1-u)).addScaledVector(h0,u*u);
     gW.copy(ohGrip).lerp(tmpD.copy(h0).addScaledVector(d0,-L),u);
    }else{
     // Follow-through: the head sweeps down in front of the body to the side of the aim.
     const u=Math.min(1,elapsed/OVER_T),e=1-(1-u)**2.2;
     zG.copy(shoulder).addScaledVector(camR,.12+.3*a).addScaledVector(camU,-(.78-.12*Math.abs(a))).addScaledVector(camF,.15);
     zD.copy(camU).multiplyScalar(-1).addScaledVector(camR,.7*a).addScaledVector(camF,.15).normalize();
     tmpC.copy(zG).addScaledVector(zD,L);                                    // end head
     tmpD.copy(h0).lerp(tmpC,.5).addScaledVector(camF,.45).addScaledVector(camU,.1);   // arc in front
     hW.copy(h0).multiplyScalar((1-e)*(1-e)).addScaledVector(tmpD,2*e*(1-e)).addScaledVector(tmpC,e*e);
     gW.copy(h0).addScaledVector(d0,-L).lerp(zG,e);
    }
    // Keep the racket length; the face looks forward along the swing.
    rY.subVectors(hW,gW).normalize();gW.copy(hW).addScaledVector(rY,-L);
    rZ.copy(camF).addScaledVector(rY,-camF.dot(rY));if(rZ.lengthSq()<1e-4)rZ.copy(camU);rZ.normalize();rX.crossVectors(rY,rZ).normalize();
    readyQ.setFromRotationMatrix(basis.makeBasis(rX,rY,rZ));readyQ.premultiply(eyeQ.clone().invert());
    holdG.copy(gW);eye.worldToLocal(holdG);holdQ.copy(readyQ);grip.copy(holdG);idleQ=true;
   }else if(idle){
    // Ready poses (user 2026-11-30, 6th-7th rounds), seen from the camera, racket edge-on (face only in a swing):
    //   far from the shuttle: head up-left, grip down-right, leaning a little toward the shuttle;
    //   as the shuttle closes in, the pose of its zone around the character -
    //     forehand (right) / backhand (left)  x  high: head up-right / up-left
    //                                            middle: head right / left (flat)
    //                                            low: head down-right / down-left
    // The mouse moves mostly the racket head (the grip a little), so a drag swings the head.
    chest.set(p.x,1.2+p.jump,-p.y);const L=stringBedHeight*RS,z=readyZone(s,p);
    gW.copy(chest).addScaledVector(camR,.27).addScaledVector(camU,-.05);dW.copy(camR).multiplyScalar(-.55).addScaledVector(camU,.83);
    if(b&&s.phase==='rally'){toBall.copy(world(b)).sub(gW).normalize();dW.normalize().lerp(toBall,.18);}
    if(z.w>0){
     const sg=z.fore?1:-1,row=z.row;
     zG.copy(chest).addScaledVector(camR,sg*(row===0?.32:row===1?.2:.3)).addScaledVector(camU,row===0?.3:row===1?-.02:-.36);
     zD.copy(camR).multiplyScalar(sg*(row===1?1:row===0?.55:.6)).addScaledVector(camU,row===0?.83:row===1?0:-.8);
     gW.lerp(zG,z.w);dW.normalize().lerp(zD.normalize(),z.w);
    }
    // 8th round: a wide, free head travel (up to about 1.1 m each way); the grip follows a third of it.
    dW.normalize();hW.copy(gW).addScaledVector(dW,L).addScaledVector(camR,hand2.x*1.1).addScaledVector(camU,hand2.y*1.1);
    gW.addScaledVector(camR,hand2.x*.3).addScaledVector(camU,hand2.y*.3);
    // Racket face (user 2026-12-01): while a shuttle coming to us is above the shoulder the face is square to the
    // front (toward the net); as it falls below the shoulder it turns smoothly back to edge-on.
    const shoulderH=1.45+p.jump,high=b&&s.phase==='rally'&&(s.last>>1)===1?T.MathUtils.smoothstep(b.z,shoulderH-.12,shoulderH+.18):0;
    faceOpen+=(high-faceOpen)*(1-Math.exp(-7*dt));
    rY.subVectors(hW,gW).normalize();
    rZ.crossVectors(rY,camF).normalize();                                      // edge-on: normal across the view
    tmpA.copy(camF).addScaledVector(rY,-camF.dot(rY));                        // face-on: normal toward the front
    if(tmpA.lengthSq()>1e-4)rZ.lerp(tmpA.normalize(),faceOpen).normalize();
    rX.crossVectors(rY,rZ).normalize();rZ.crossVectors(rX,rY).normalize();
    readyQ.setFromRotationMatrix(basis.makeBasis(rX,rY,rZ));eye.getWorldQuaternion(eyeQ);readyQ.premultiply(eyeQ.invert());
    trackG.copy(gW);eye.worldToLocal(trackG);
    holdG.lerp(trackG,1-Math.exp(-16*dt));holdQ.slerp(readyQ,1-Math.exp(-13*dt));grip.copy(holdG);idleQ=true;
   }else holdG.copy(grip);
  }
  own.position.copy(grip);own.quaternion.setFromUnitVectors(V(0,1,0),dir);own.rotateY(roll);
  if(blendWindup)own.quaternion.slerp(windupQ,1-T.MathUtils.smootherstep(1+elapsed/.065,0,1));
  if(!third && !preparing && elapsed>=0)preparation.reset();
  if(third){if(idleQ)own.quaternion.copy(holdQ);else holdQ.copy(own.quaternion);}
  // Own trail: gold for a PERFECT contact, white for GOOD, grey-blue for BAD.
  own.updateMatrix();
  const grade=s.lastShot?.id===0&&s.time-s.lastShot.at<.5?gradeContact(s.lastShot.error??1):null;
  ownTrail.update(s.time,V(0,stringBedHeight-.05,0).applyMatrix4(own.matrix),V(0,stringBedHeight+.13,0).applyMatrix4(own.matrix),{PERFECT:'#ffc04d',BAD:'#8fa3b8'}[grade]??'#ffffff');
  if(third)poseOwn(p,dt,s.phase!=='over');
  gl.render(scene,cam);
 }
 // Court-facing camera (user 2026-11-30 reference: sports-game singles view). Zoom follows the shuttle: a
 // high shuttle pulls the camera back and up so the top of the flight stays in view; a low shuttle close to
 // the player pulls it in.
 const smooth=x=>{const t=T.MathUtils.clamp(x,0,1);return t*t*(3-2*t);};
 const flat=V(),aimAt=V(),camLook=V();let camReady=false;
 // Framing presets: desktop, mobile landscape and mobile portrait (taller screen: higher and wider view).
 function preset(){
  const portrait=cam.aspect<.95;
  // Portrait: the narrow width limits the view across the court, so the camera sits higher and further back.
  // Player-centred (user 2026-11-30, 8th round): the camera follows the player fully (xf 1), a little closer,
  // instead of holding the court.
  // Defence view (9th round): hd = camera height and pd = pitch (deg, + up) when fully lowered.
  if(mobile&&portrait)return {h:7.6,back:6.6,ahead:3.2,xf:1,fov:74,dh:1,db:2.2,df:8,noNear:true,hd:4.6,pd:-14};
  if(mobile)return {h:3.9,back:4.4,ahead:2.2,xf:1,fov:54,dh:1.2,db:2.6,df:12,hd:2.2,pd:-2};
  return {h:3.4,back:4,ahead:2,xf:1,fov:50,dh:1.2,db:2.6,df:12,hd:2,pd:0};
 }
 function pose(p,z,M,u=0){
  // Steady camera: no roll and no turning; it slides sideways, dollies/zooms, and - for the defence view (user
  // drawing, 9th round) - goes DOWN while its view tips UP (u = 0 normal ... 1 fully lowered, looking up).
  const cx=p.x*M.xf+slide,base=Math.atan2(.35-M.h,M.back+M.ahead),pitch=base+(T.MathUtils.degToRad(M.pd)-base)*u;
  // Mobile (user 2026-11-30): the camera swings around the player to look from the player toward the shuttle
  // (yaw `face`), staying behind the player, so the player and the shuttle share the screen's centre line.
  const sn=Math.sin(face),cs=Math.cos(face),ox=cx-p.x,oz=M.back+M.db*z;
  flat.set(p.x+ox*cs+oz*sn,M.h+(M.hd-M.h)*u+M.dh*z,-p.y-ox*sn+oz*cs);
  aimAt.set(flat.x-sn*Math.cos(pitch)*10,flat.y+Math.sin(pitch)*10,flat.z-cs*Math.cos(pitch)*10);
  return M.fov+M.df*Math.max(0,z);
 }
 // Diagonal look (user 2026-11-30, 5th round correction): only after MY shot, while the shuttle goes to the
 // opponent, the view turns a little toward where the opponent will hit it (I stand right and the shuttle goes
 // left -> look left; to my outer side -> front; from the middle -> toward the shuttle). When the shuttle comes
 // up to our court (the opponent's shot) or the partner hits, the view stays centred.
 const MAX_TURN=.17;let theta=0,turnShot=null,turnGoal=0;
 function turnTarget(s,p){
  if(s.phase!=='rally'||s.last!==0||!s.landing){turnShot=null;return 0;}
  if(turnShot!==s.lastShot){
   turnShot=s.lastShot;const tx=((s.plan?.actor??0)>>1)===1&&s.plan.target?s.plan.target.x:s.landing.x;
   const dx=tx-p.x,outer=Math.sign(dx)===Math.sign(p.x)?T.MathUtils.clamp(1-(Math.abs(p.x)-.3)/.6,0,1):1;
   turnGoal=-T.MathUtils.clamp(dx/2.5,-1,1)*outer*MAX_TURN;
  }
  return turnGoal;
 }
 // Zoom by shuttle height as in the earlier version, at a moderate even pace with no step changes (the frame
 // solver made it stutter). A high shuttle also tilts the view up - like lifting the head to watch a lifted
 // shuttle when defending - just enough to keep it in the upper part of the frame.
 // Framing (user 2026-11-30, 6th round): the player and the shuttle are always on screen together. For a zoom z
 // the camera pose is fixed; every point of interest (feet, head, shuttle, the shuttle 0.4 s ahead while it
 // rises) gives an elevation and a side angle. The smallest z whose vertical and side spread fit the lens is
 // found by bisection (continuous - no steps, no snaps), and the look elevation is clamped into the window that
 // keeps every point inside the frame. On top, small live movements: the view leans toward the shuttle, the
 // camera trails the player a little, it pushes in when a fast shot comes at us, and rolls slightly when running.
 let lookUp=0,viewLean=0;const toB=V(),feet=V(),headPt=V(),aheadPt=V();
 const hd={x:0,z:-1};
 function spread(pts,margin,fov){
  const dH=Math.hypot(aimAt.x-flat.x,aimAt.z-flat.z);hd.x=(aimAt.x-flat.x)/dH;hd.z=(aimAt.z-flat.z)/dH;
  const hv=T.MathUtils.degToRad(fov)/2,hh=Math.atan(Math.tan(hv)*cam.aspect),e0=Math.atan2(aimAt.y-flat.y,dH);let lo=Infinity,hi=-Infinity,side=0;
  for(const q of pts){toB.set(q.x-flat.x,0,q.z-flat.z);const along=Math.max(.6,toB.x*hd.x+toB.z*hd.z),e=Math.atan2(q.y-flat.y,along);
   lo=Math.min(lo,e);hi=Math.max(hi,e);side=Math.max(side,Math.abs(Math.atan2(toB.x*-hd.z+toB.z*hd.x,along)));}
  // The view direction is fixed, so every point must sit inside the frame around it.
  return {lo,hi,hv,hh,dH,side,fits:hi<=e0+margin*hv&&lo>=e0-margin*hv&&side<=margin*.98*hh};
 }
 let slide=0,lead=0,low=0,pitchS=null,defShot=null,defending=false,face=0;const ZOOM_MAX=1.4,FACE_MAX=.6;
 function chase(p,b,dt,s){
  // The my-shot diagonal look is now a small sideways slide toward that side, plus a slide toward the shuttle.
  const goal=turnTarget(s,p);theta+=(goal-theta)*(1-Math.exp(-(goal===0?3.5:2)*dt));
  const M=preset(),incoming=s.phase==='rally'&&(s.last>>1)===1,fast=incoming&&['smash','drive'].includes(s.lastShot?.type);
  const near=b?(1-smooth((Math.hypot(b.x-p.x,b.y-p.y)-1)/4)):0;
  viewLean+=((b?T.MathUtils.clamp((b.x-p.x*M.xf)*.18,-.6,.6):0)-viewLean)*(1-Math.exp(-2.5*dt));
  // A small lead in the running direction makes the follow feel alive.
  lead+=(T.MathUtils.clamp(p.vx*.12,-.5,.5)-lead)*(1-Math.exp(-3*dt));
  slide=viewLean-theta*4+lead;
  if(mobile){
   // Look along player -> shuttle (up to 34 degrees either way); weak while the shuttle is right at the player.
   let goalFace=0;
   if(b&&s.phase!=='point'){const dx=b.x-p.x,ahead=b.y-p.y,len=Math.hypot(dx,ahead);goalFace=T.MathUtils.clamp(Math.atan2(-dx,Math.max(1.5,ahead)),-FACE_MAX,FACE_MAX)*smooth((len-1)/2);}
   face+=(goalFace-face)*(1-Math.exp(-2.6*dt));slide=lead;   // the turn replaces the sideways leans
  }
  // Defence (user drawing, 9th round): once our side lifts the shuttle high to the opponents (clear, lift, long
  // serve) we are defending - the camera goes down and looks up - until our side next hits a non-lifting stroke.
  if(s.lastShot!==defShot){defShot=s.lastShot;if(s.lastShot&&(s.lastShot.id>>1)===0)defending=['clear','lift','long'].includes(s.lastShot.type);}
  if(s.phase!=='rally')defending=false;
  feet.set(p.x,0,-p.y);headPt.set(p.x,1.95+p.jump,-p.y);
  const now=[feet,headPt],plan=[feet,headPt];
  if(b){const t=.25;now.push(world(b));plan.push(world(b));if(b.vz>0){aheadPt.set(b.x+b.vx*t,b.z+b.vz*t-4.9*t*t,-(b.y+b.vy*t));plan.push(aheadPt);}}
  const base=(M.noNear?0:-.25*near)-(fast?.2:0);
  // Defence: the camera goes down (and its default view tips up) over about half a second.
  low+=((defending?1:0)-low)*(1-Math.exp(-(defending?2.4:1.6)*dt));
  // Tight framing (user drawing): the view is aimed between the player (bottom) and the shuttle (top); zoom is
  // used only when the two cannot fit in the picture at all, and never beyond ZOOM_MAX.
  const span=(pts,m,z)=>{const r=spread(pts,m,pose(p,z,M,low));return r.hi-r.lo<=2*m*r.hv&&r.side<=m*.98*r.hh;};
  const zNeed=(pts,m)=>{let a=base;if(span(pts,m,a))return a;let c=ZOOM_MAX;if(!span(pts,m,c))return c;
   for(let n=0;n<12;n++){const q=(a+c)/2;if(span(pts,m,q))c=q;else a=q;}return c;};
  const want=zNeed(plan,.9),floor=zNeed(now,.96);
  zoom+=(want-zoom)*(1-Math.exp(-2*dt));zoom=Math.min(ZOOM_MAX,Math.max(zoom,floor));
  const fov=pose(p,zoom,M,low),sp=spread(now,.9,fov),e0=Math.atan2(aimAt.y-flat.y,sp.dH);
  let target=T.MathUtils.clamp(e0,sp.hi-.9*sp.hv,sp.lo+.9*sp.hv);if(sp.hi-sp.lo>1.8*sp.hv)target=(sp.hi+sp.lo)/2;
  pitchS=pitchS===null?target:pitchS+(target-pitchS)*(1-Math.exp(-4*dt));
  if(sp.hi-sp.lo<=1.94*sp.hv)pitchS=T.MathUtils.clamp(pitchS,sp.hi-.97*sp.hv,sp.lo+.97*sp.hv);
  aimAt.y=flat.y+Math.tan(T.MathUtils.clamp(pitchS,-1.2,1.2))*sp.dH;
  const k=camReady?1-Math.exp(-4.5*dt):1;camReady=true;lookUp=low;
  // Sideways follow trails a little; height, distance and the up-tilt follow their smoothed values exactly.
  cam.position.x+=(flat.x-cam.position.x)*k;cam.position.y=flat.y;cam.position.z=flat.z;
  camLook.copy(cam.position).add(aimAt).sub(flat);cam.lookAt(camLook);
  cam.fov=fov-punch*2.5;cam.updateProjectionMatrix();cam.updateMatrixWorld();
 }
 // Hit effects (user 2026-12-01, from the reference sheet): PERFECT = a bright double ring with long thin rays,
 // GOOD = a ring of flame-like spikes around an empty centre, BAD = only part of that ring (a crescent) with the
 // missing side toward the mis-hit. Ice-white glow; about the size of the racket head at the contact; with the
 // short hit-stop in match.js. A power shot uses the PERFECT ring in red, larger.
 function effectTexture(kind){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),C=128;
  g.globalCompositeOperation='lighter';g.shadowColor='rgba(170,230,255,.95)';g.shadowBlur=14;
  const rnd=(a=>()=>(a=(a*16807)%2147483647)/2147483647)(kind.length*7919+11);
  if(kind==='perfect'){
   for(const [r,w,a] of [[70,7,.9],[86,4,.75]]){g.strokeStyle=`rgba(235,250,255,${a})`;g.lineWidth=w;g.beginPath();g.arc(C,C,r,0,Math.PI*2);g.stroke();}
   for(let k=0;k<420;k++){const a=rnd()*Math.PI*2,r=62+rnd()*34,l=2+rnd()*7;g.strokeStyle=`rgba(220,245,255,${.25+rnd()*.5})`;g.lineWidth=1;g.beginPath();g.moveTo(C+Math.cos(a)*r,C+Math.sin(a)*r);g.lineTo(C+Math.cos(a)*(r+l),C+Math.sin(a)*(r+l));g.stroke();}
   for(let k=0;k<12;k++){const a=k/12*Math.PI*2+rnd()*.2,l=k%3?92:124;g.fillStyle='rgba(240,252,255,.95)';g.beginPath();g.moveTo(C+Math.cos(a)*l,C+Math.sin(a)*l);g.lineTo(C+Math.cos(a+.035)*52,C+Math.sin(a+.035)*52);g.lineTo(C+Math.cos(a-.035)*52,C+Math.sin(a-.035)*52);g.fill();}
  }else{
   // GOOD: full ring of spikes; BAD: about 210 degrees of it (the gap is turned toward the mis-hit when shown).
   const span=kind==='good'?Math.PI*2:Math.PI*1.17,start=kind==='good'?0:-span/2;
   g.fillStyle='rgba(225,247,255,.9)';
   for(let k=0;k<(kind==='good'?44:26);k++){const a=start+rnd()*span,base=48+rnd()*6,l=base+20+rnd()*(kind==='good'?52:40),w=.05+rnd()*.07;
    g.beginPath();g.moveTo(C+Math.cos(a-w)*base,C+Math.sin(a-w)*base);g.lineTo(C+Math.cos(a)*l,C+Math.sin(a)*l);g.lineTo(C+Math.cos(a+w)*base,C+Math.sin(a+w)*base);g.fill();}
   g.strokeStyle='rgba(235,250,255,.95)';g.lineWidth=10;g.beginPath();g.arc(C,C,50,start,start+span);g.stroke();
   for(let k=0;k<60;k++){const a=start+rnd()*span,r=80+rnd()*40;g.fillStyle=`rgba(220,245,255,${.3+rnd()*.5})`;g.fillRect(C+Math.cos(a)*r,C+Math.sin(a)*r,2,2);}
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
 }
 const effects={};
 for(const kind of ['perfect','good','bad']){
  const sp=new T.Sprite(new T.SpriteMaterial({map:effectTexture(kind),transparent:true,opacity:0,depthWrite:false,depthTest:false,blending:T.AdditiveBlending}));
  sp.visible=false;sp.renderOrder=6;scene.add(sp);effects[kind]=sp;
 }
 // 12-01 (2nd): a light 3D layer on top of the flat flare - a thin ring square to the shot's direction and twelve
 // small spikes flying out in that plane - so the hit reads as a burst in space, not just a sticker.
 const burst3d=new T.Group(),ringMat=new T.MeshBasicMaterial({color:'#e8f8ff',transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
 const ring3d=new T.Mesh(new T.TorusGeometry(.2,.01,6,48),ringMat);burst3d.add(ring3d);
 const spikeMat=ringMat.clone(),spikes=[];
 for(let i=0;i<12;i++){const sp=new T.Mesh(new T.ConeGeometry(.014,.15,5),spikeMat),a=i/12*Math.PI*2+(i%2)*.12;sp.userData.dir=V(Math.cos(a),Math.sin(a),0);
  sp.quaternion.setFromUnitVectors(V(0,1,0),sp.userData.dir);burst3d.add(sp);spikes.push(sp);}
 burst3d.visible=false;burst3d.renderOrder=6;scene.add(burst3d);
 let burstShot=null,burstAt=0,burstKind=null,burstPower=false,punch=0;
 function showBurst(s){
  const sh=s.lastShot;
  if(third&&sh&&sh!==burstShot){
   burstShot=sh;
   if(sh.id===0&&!['short','long'].includes(sh.type)){
    const g=gradeContact(sh.error??1);burstKind=sh.boost||g==='PERFECT'?'perfect':g==='GOOD'?'good':'bad';burstPower=Boolean(sh.boost);
    for(const k in effects)effects[k].visible=false;
    const e=effects[burstKind];e.visible=true;e.position.copy(world(s.players[0].hit||s.ball||sh));
    e.material.color.set(burstPower?'#ff5a4a':'#ffffff');
    // BAD: the open side faces the mis-hit - early to the right, late to the left (seen from behind).
    e.material.rotation=burstKind==='bad'?((sh.error??0)<0?0:Math.PI):Math.random()*.6;
    burstAt=s.time;
    // 3D layer: the ring lies square to where the shuttle is going; BAD shows only half of the spikes.
    burst3d.position.copy(e.position);const b=s.ball;if(b)burst3d.quaternion.setFromUnitVectors(V(0,0,1),V(b.vx,b.vz,-b.vy).normalize());
    ringMat.color.set(burstPower?'#ff5a4a':'#e8f8ff');spikeMat.color.copy(ringMat.color);
    spikes.forEach((sp,i)=>sp.visible=burstKind!=='bad'||sp.userData.dir.x>=0===((sh.error??0)>=0));
    burst3d.visible=true;
   }
  }
  if(!burstKind)return;
  const e=effects[burstKind],u=(s.time-burstAt)/(burstPower?.45:.34);
  if(u>1){e.visible=false;burst3d.visible=false;burstKind=null;punch=0;return;}
  {const k=burstPower?1.6:burstKind==='perfect'?1.15:burstKind==='good'?1:.85,grow=(1+1.6*(1-(1-u)**2))*k*RS/1.75;
   ring3d.scale.setScalar(grow);ringMat.opacity=(1-u)**1.5*.9;spikeMat.opacity=(1-u)**1.2;
   for(const sp of spikes)sp.position.copy(sp.userData.dir).multiplyScalar((.16+.34*(1-(1-u)**2))*k*RS/1.75);}
  // Racket-head sized (about 0.32 m x racket scale) at the contact, opening up a little as it fades.
  const size=.32*RS*(burstPower?1.7:burstKind==='perfect'?1.15:1)*(1+.45*u);
  e.scale.set(size,size,1);e.material.opacity=(1-u)**1.3*(burstKind==='bad'?.8:1);
  punch=burstKind==='perfect'?1-u:0;
 }
 function showLanding(s){
  const b=s.ball,L=s.landing,on=third&&s.phase==='rally'&&b&&L;landing.visible=Boolean(on);
  if(!on)return;
  // Pulse quickens in the last 0.9 m of the fall.
  landing.position.set(L.x,.014,-L.y);landRing.material.opacity=.62+.3*Math.sin(s.time*(b.z<.9?16:6))**2;
 }
 // Figure parts from the athlete skeleton: hips give the heading, the head gives the lean, foot bones
 // place the shoes, and the floating hand holds the scaled racket's grip.
 const hipL=V(),hipR=V(),pel=V(),headP=V(),across=V(),fwd=V(),lean=V(),UP=V(0,1,0),SIDE=V(1,0,0),q1=new T.Quaternion(),q2=new T.Quaternion();
 const bedP=V(),baseP=V(),axis=V(),wq=new T.Quaternion(),ws=V();
 function poseFigure(f,a){
  const B=a.bones;B.upperleg01L.getWorldPosition(hipL);B.upperleg01R.getWorldPosition(hipR);pel.addVectors(hipL,hipR).multiplyScalar(.5);
  across.subVectors(hipL,hipR).setY(0);fwd.crossVectors(across,UP).normalize();
  const heading=Math.atan2(-fwd.x,-fwd.z)+a.flip;
  B.head.getWorldPosition(headP);lean.subVectors(headP,pel).normalize().lerp(UP,.45).normalize();
  q1.setFromUnitVectors(UP,lean);q2.setFromAxisAngle(UP,heading);f.body.quaternion.multiplyQuaternions(q1,q2);
  f.body.position.set(pel.x,Math.max(PELVIS-.45,PELVIS+pel.y-a.rest.pelvis),pel.z);
  ['footL','footR'].forEach((n,i)=>{B[n].getWorldPosition(baseP);f.feet[i].position.set(baseP.x,Math.max(0,baseP.y-a.rest.foot),baseP.z);f.feet[i].rotation.y=heading;});
  if(a.bigRacket){
   a.racketNode.updateWorldMatrix(true,false);a.racketNode.matrixWorld.decompose(baseP,wq,ws);
   a.racketNode.localToWorld(bedP.set(0,.49,0));axis.subVectors(bedP,baseP);
   a.bigRacket.position.copy(bedP).addScaledVector(axis,-RS);a.bigRacket.quaternion.copy(wq);a.bigRacket.scale.copy(ws).multiplyScalar(RS);
   f.hand.position.copy(a.bigRacket.position).addScaledVector(axis,.06);
  }
 }
 // The player's own figure: body under the eye along the view heading, procedural steps while moving,
 // hand on the first-person racket's grip (the same racket path as the first-person view).
 function poseOwn(p,dt,visible){
  const f=figures[0],speed=Math.hypot(p.vx,p.vy),walk=Math.min(1,speed/3)*(p.jump>0?0:1);
  f.root.visible=visible;
  gait[0]+=dt*(5+speed*2.2)*(walk>.05?1:0);gait[1]+=(walk-gait[1])*(1-Math.exp(-8*dt));
  const w=gait[1],ph=gait[0];
  f.body.position.set(p.x,PELVIS+p.jump+.025*w*Math.abs(Math.sin(ph)),-p.y);
  q1.setFromAxisAngle(SIDE,-.07*w);q2.setFromAxisAngle(UP,yaw);f.body.quaternion.multiplyQuaternions(q2,q1);
  const mx=p.vx/(speed||1),my=p.vy/(speed||1);
  f.feet.forEach((foot,i)=>{const sgn=i?1:-1,swing=Math.sin(ph+(i?Math.PI:0));
   foot.position.set(p.x+Math.cos(yaw)*sgn*.17+mx*.2*swing*w,p.jump+Math.max(0,swing)*.09*w,-p.y-Math.sin(yaw)*sgn*.17-my*.2*swing*w);foot.rotation.y=yaw;});
  own.updateMatrixWorld();own.getWorldPosition(f.hand.position);
 }
 new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){gl.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}}).observe(canvas);
 return {
  render,actorCount:actors.length,
  get preparation(){return third?null:{band:preparation.state.band,side:preparation.state.side,grip:own.position.toArray(),shaft:V(0,1,0).applyQuaternion(own.quaternion).toArray()};},
  get yaw(){return third&&mobile?face:yaw;},
  // Racket string-bed centre in court coordinates (x across, y along, z up) for the shot labels in match.js.
  ownHead(){const w=own.localToWorld(V(0,stringBedHeight,0));return {x:w.x,y:-w.z,z:w.y};},get pitch(){return lookPitch;},get turn(){return theta;},get turnGoal(){return turnGoal;},get zoom(){return zoom;},get lookUp(){return lookUp;},
  look(dx,dy){
   if(!dx&&!dy)return;
   if(turnToShuttle){targetYaw=yaw;targetPitch=lookPitch;turnToShuttle=false;}
   const rate=Math.min(.0022*settings.sensitivity,.45/Math.hypot(dx,dy));
   targetYaw=wrap(targetYaw-dx*rate);targetPitch=T.MathUtils.clamp(targetPitch-dy*rate,-1.44,1.54);
  },
  resetView(){targetYaw=targetPitch=yaw=lookPitch=0;turnToShuttle=false;serviceOffset.set(0,0,0);previousPhase=null;},
  faceShuttle(p){
   const v=world(p).sub(eye.position);turnToShuttle=true;
   targetYaw=Math.atan2(-v.x,-v.z);
   targetPitch=T.MathUtils.clamp(lookPitch+Math.atan2(v.y,Math.hypot(v.x,v.z))-eye.rotation.x,-1.44,1.54);
  },
  third,
  // project(): the rendered camera (HUD placement). aim(): the player's own line of sight, which sets
  // the centre-distance impact rule in both views (the same game rule as first person).
  project(p){point.copy(world(p));const local=cam.worldToLocal(point.clone());point.project(cam);return {x:point.x,y:point.y,visible:local.z<0&&point.z<=1,ax:local.x,ay:local.y,behind:local.z>=0};},
  aim(p){const local=eye.worldToLocal(world(p));return {ax:local.x,ay:local.y,behind:local.z>=0};}
 };
}
