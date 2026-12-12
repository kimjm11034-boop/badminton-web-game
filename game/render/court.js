import * as T from 'three';
import {buildStands,arenaScoreboard} from './arena.js';
import {GLTFLoader} from '/vendor/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '/vendor/jsm/libs/meshopt_decoder.module.js';
import {clone} from '/vendor/jsm/utils/SkeletonUtils.js';
import {analyzeLibrary,createPlayerMotion} from './player-motion.js';
import {createFigure,poseLimbs,PELVIS,dressHead,paintFigure} from './figure.js';
import {createRacketModel,MATCH_RACKET_SCALE} from './racket-model.js';
import {racketById,shoeById,uniformById} from '../rules/gear.js';
import {createRacketMotion,floatGrip,LEAVE} from '../racket/swing.js';
import {createCrowd} from './crowd.js';
import {createSmashVfx} from './smash-vfx.js';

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
export async function createCourt(canvas,settings){
 const gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});gl.setPixelRatio(Math.min(devicePixelRatio,1.5));gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;
 // Third-person view (user 2026-11-30): the same match, court, colours and rules as first person, seen
 // from a fixed camera behind and above the player (court-facing, like a sports-game singles view).
 // The player's view anchor faces the net and carries the racket; articulated figures stand in for
 // the athletes, the shuttle is 3x and the rackets bigger.
 // Mobile (user 2026-11-30): bigger racket and shuttle, slightly bigger figures. Third person is the only view
 // (12-03: the first-person game was removed; its code is kept in archive/first-person/).
 // Racket scale (user 12-06): one size for everyone - mine and every other player's - on PC and phone, the bigger one.
 const mobile=Boolean(settings.mobile),RS=MATCH_RACKET_SCALE;
 gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.22;const scene=new T.Scene();scene.background=new T.Color('#111b26');scene.fog=new T.FogExp2('#101c2b',.012);
 const cam=new T.PerspectiveCamera(settings.fov,1,.035,90);cam.rotation.order='YXZ';scene.add(cam);
 const eye=new T.Object3D();eye.rotation.order='YXZ';scene.add(eye);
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
 buildStands(scene);const scoreboard=arenaScoreboard(scene,!!settings.singles);
 for(let i=-2;i<=2;i++){
  box(scene,3.35,.68,.12,V(i*3.48,.34,-9.8),mat('#293648'));
  banner(scene,i===0?'Shuttle Park':i%2?(settings.singles?'SINGLES    /    01':'DOUBLES    /    01'):'SHUTTLE PARK',3.26,.42,i*3.48,.35,-9.73,'#1c2d3d','#d2dddb');
 }
 const shadow=new T.Mesh(new T.CircleGeometry(.075,20),new T.MeshBasicMaterial({color:'#18382e',transparent:true,opacity:.55,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
 const ringGeometry=new T.RingGeometry(.338,.357,64);
 const playerRings=['#81efd2','#ffb36e'].map(color=>{
  const ring=new T.Mesh(ringGeometry,new T.MeshBasicMaterial({color,transparent:true,opacity:.86,depthWrite:false,toneMapped:false}));
  ring.rotation.x=-Math.PI/2;scene.add(ring);return ring;
 });
 // 12-07 (slow-connection tests): the players' 67 motion clips were 7.3 MB of the 8 MB model (1.8 MB even with brotli).
 // player.meshopt.glb is the same model with only the animation data packed by EXT_meshopt_compression (body mesh,
 // skin and racket byte-identical; rotation error under 0.8 degrees) - 0.7 MB over the wire. tools/compress-player.mjs
 // rebuilds it from game/assets/player.glb, which stays the source the tests and motion tools read.
 const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
 const [glb,racketAsset,shuttleAsset,clubAsset,liteShuttleAsset]=await Promise.all([
  loader.loadAsync('/game/assets/player.meshopt.glb'),
  loader.loadAsync('/game/assets/racket.glb'),
  loader.loadAsync('/game/assets/shuttle.glb'),
  loader.loadAsync('/game/assets/club-player.glb'),
  loader.loadAsync('/game/assets/shuttle-lite.glb'),
 ]);
 const shuttle=shuttleAsset.scene;scene.add(shuttle);
 const own=racketAsset.scene.getObjectByName('FirstPersonRacket');
 const stringBedHeight=own.userData.stringBedHeight;
 // 12-04: the player's racket is drawn from the equipped racket's design (reference sheet) and grip colour.
 const kit=settings.equipment??{},myRacket=racketById(kit.racket);
 own.traverse(o=>{if(o.isMesh)o.visible=false;});
 own.add(createRacketModel({bed:stringBedHeight,frame:myRacket.frame,accent:myRacket.accent,grip:kit.grip||myRacket.frame}));
 eye.add(own);own.scale.setScalar(RS);
 // Landing marker (third-person only): shown for the whole flight so the player can take position early.
 const landing=new T.Group(),landRing=new T.Mesh(new T.RingGeometry(.3,.4,56),new T.MeshBasicMaterial({color:'#ffe14d',transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));
 const landDisc=new T.Mesh(new T.CircleGeometry(.3,48),new T.MeshBasicMaterial({color:'#fff6b0',transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide}));
 landing.add(landDisc,landRing);landing.rotation.x=-Math.PI/2;landing.visible=false;scene.add(landing);
 const JERSEY=['#2f7de1','#27b3a6','#e0663a','#e0663a'];
 // Cheering crowd in the stands (12-01; settings.crowd turns it off). Fewer people on phones.
 const crowd=createCrowd(scene,{density:mobile?.38:.55});
 let nextCrowdUpdate=0;
 // Team colours on the same club player mesh.
 // 12-03 (user): the figures are smaller overall (88%; phones 97%) so they hide less of the court and the shuttle.
 const FIGURE=mobile?.97:.88;
 const figures=[0,1,2,3].map(i=>{const f=createFigure(clubAsset.scene,{jersey:JERSEY[i],shadow:false});scene.add(f.root);
  f.body.scale.setScalar(FIGURE);for(const foot of f.feet)foot.scale.setScalar(mobile?1.05:.92);f.hand.scale.setScalar(mobile?1.1:.95);
  f.meshes=[];
  f.root.traverse(o=>{if(o.isMesh){o.userData.alpha=o.material.opacity;f.meshes.push(o);}});f.fade=1;return f;});
 // Static arena shadows are baked once. A soft footprint follows each moving athlete.
 const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
 const ink=stamp.getContext('2d'),soft=ink.createRadialGradient(32,32,0,32,32,32);
 soft.addColorStop(0,'rgba(8,25,18,.48)');soft.addColorStop(.55,'rgba(8,25,18,.25)');soft.addColorStop(1,'rgba(8,25,18,0)');
 ink.fillStyle=soft;ink.fillRect(0,0,64,64);
 const shadeTex=new T.CanvasTexture(stamp),shadePlane=new T.PlaneGeometry(1.03,.68);
 for(const f of figures){
  f.groundShade=new T.Mesh(shadePlane,new T.MeshBasicMaterial({map:shadeTex,transparent:true,depthWrite:false}));
  f.groundShade.rotation.x=-Math.PI/2;scene.add(f.groundShade);
 }
 // My uniform, shoes and costume (12-04, shop).
 {const u=uniformById(kit.uniform),sh=shoeById(kit.shoes);paintFigure(figures[0].root,{jersey:u.jersey,trim:u.trim,shorts:u.shorts,shoe:sh.color,shoeAccent:sh.accent});
  dressHead(figures[0].head,[kit.head,kit.face].filter(Boolean));}
 // A figure standing between the camera and the shuttle turns see-through so the shuttle never disappears behind it.
 // E-2 (12-12): reuse scratch Vector3s and cached f.meshes instead of allocating ~10 Vector3s + traversing every frame.
 const shuttleW=V(),shuttleNdc=V(),figNdc=V(),figTop=V(),figFoot=V(),figMid=V(),figEdge=V();
 function seeShuttle(b){
  let shuttleDist=0;
  if(b){shuttleW.set(b.x,b.z,-b.y);shuttleNdc.copy(shuttleW).project(cam);shuttleDist=cam.position.distanceTo(shuttleW);}
  for(const f of figures){
   let want=1;
   if(b&&f.root.visible&&shuttleNdc.z<1){
    f.body.getWorldPosition(figNdc);const dist=cam.position.distanceTo(figNdc);
    if(dist<shuttleDist-.8){
     f.head.getWorldPosition(figTop);figTop.y+=.3;figTop.project(cam);
     figFoot.set(figNdc.x,0,figNdc.z).project(cam);
     figMid.copy(figNdc).project(cam);
     figEdge.set(figNdc.x+.32,figNdc.y,figNdc.z).project(cam);
     const halfW=Math.abs(figEdge.x-figMid.x);
     if(Math.abs(shuttleNdc.x-figMid.x)<halfW+.02&&shuttleNdc.y<figTop.y+.02&&shuttleNdc.y>figFoot.y-.02)want=.3;
    }
   }
   const next=f.fade+(want-f.fade)*.25;
   if(Math.abs(next-f.fade)<.002&&(f.fade===1||f.fade===want))continue;
   f.fade=Math.abs(next-want)<.01?want:next;
   for(const o of f.meshes){const base=o.userData.alpha??1;o.material.transparent=f.fade<1||base<1;o.material.opacity=base*f.fade;o.material.depthWrite=f.fade>=1;}
  }
 }
 const gait=[0,0,0];
 // Layered motion controller (game/render/player-motion.js): stroke timing on the planned contact,
 // directional footwork with walk/run pace, reaching for the contact point, planted feet,
 // head on the shuttle. Contact fractions come from the clip catalog.
 const library=analyzeLibrary(clone(glb.scene),glb.animations,await fetch('/game/assets/clip-contacts.json').then(r=>r.json()));
 const actors=[];
 const finishes=[];
 const pearl=new T.MeshStandardMaterial({color:'#e5e7e4',roughness:.48,metalness:.08});
 const kits=[mat('#8caeb7',.69),mat('#bca693',.69)];
 for(let i=1;i<=3;i++){
  const group=new T.Group(),model=clone(glb.scene);group.add(model);scene.add(group);
  // QA-04 (12-11 hotfix): the rig's own meshes are never shown in a match (the figures are drawn instead), so they cast
  // no shadow - with castShadow on, the shader warm-up below drew them at the origin into the static shadow map and a
  // person's shadow stayed in the middle of the court all game.
  model.traverse(o=>{if(!o.isMesh)return;o.frustumCulled=false;o.castShadow=false;const m=o.material;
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
   if(racketNode){bigRacket=racketNode.clone();scene.add(bigRacket);bigRacket.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});}
   model.traverse(o=>{if(o.isMesh)o.visible=false;});
   bones={};model.traverse(o=>{if(o.isBone)bones[o.name]=o;});
   const pelvis=mid(bones.upperleg01L,bones.upperleg01R,V());rest={pelvis:pelvis.y,foot:bones.footL.getWorldPosition(V()).y};
  actors.push({group,model,ctl,racketNode,bigRacket,bones,rest,flip:0});
 }
 // 12-03 (user): no hit or swing effects any more - only a faint streak behind the flying shuttle.
 const samples=[],trailGeometry=new T.BufferGeometry();
 const trailPositions=new T.Float32BufferAttribute(new Float32Array(12*3),3);
 trailGeometry.setAttribute('position',trailPositions);
 const trail=new T.Line(trailGeometry,new T.LineBasicMaterial({color:'#e3f5e1',transparent:true,opacity:.36,depthWrite:false}));
 trail.frustumCulled=false;scene.add(trail);
 let trailShot=null;
 function updateTrail(s){
  trail.visible=s.phase==='rally'&&Boolean(s.ball);
  if(!trail.visible||trailShot!==s.lastShot){samples.length=0;trailShot=s.lastShot;}
  if(!trail.visible)return;
  while(samples.length && samples[0].time<s.time-.16)samples.shift();
  if(!samples.length||s.time-samples.at(-1).time>=1/55)samples.push({time:s.time,x:s.ball.x,y:s.ball.z,z:-s.ball.y});
  samples.forEach((p,i)=>trailPositions.setXYZ(i,p.x,p.y,p.z));
  trailPositions.setXYZ(samples.length,s.ball.x,s.ball.z,-s.ball.y);
  trailGeometry.setDrawRange(0,samples.length+1);trailPositions.needsUpdate=true;
 }
 const smashVfx=createSmashVfx({scene,cam,canvas,mobile});
 const vfxHeadTmp=V(),vfxQuatTmp=new T.Quaternion(),vfxCamBase=V();
 const BASE_EXPOSURE=1.22;
 let zoom=0,twist=0,pendingDir=null,lastToySwing=-10;
 const toyMotion=createRacketMotion(stringBedHeight*RS);
 const faceLocal=V(),leaveLocal=V(),toyAnchor=V(),toyYaw=new T.Quaternion(),toyInvYaw=new T.Quaternion(),toyFace=new T.Euler(0,0,0,'YXZ');
 const toyUp=V(0,1,0),contactLocal=V(),targetLocal=V(),eyeInv=new T.Quaternion();
 function inToySpace(out,point){
  return out.set(point.x,point.z,-point.y).sub(toyAnchor).applyQuaternion(toyInvYaw);
 }
 let yaw=0,lookPitch=0,previousTime=0;const point=V(),aim=V(),grip=V(),dir=V();
 let targetYaw=0,targetPitch=0,turnToShuttle=false,previousPhase=null;
 const serviceOffset=V();
 const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
 let lastSurface,lastInReach=null,lastCourtW=0,lastCourtL=0;
 const COLOR_REACH=new T.Color('#d7f65a'),COLOR_IDLE=new T.Color('#81efd2'),shuttleVelTmp=V(),serviceTmp=V(),aimTmp=V();
 // E-2 (12-12): removed duplicate adaptResolution() which fought with adaptQuality() below and ignored ?quality=.
 function render(s,held,_handOffset,winding=false){
  const renderStart=performance.now();
  if(settings.surface!==lastSurface){
   for(const f of finishes)f.mesh.material=settings.surface==='study'?f.study:f.uniform;
   lastSurface=settings.surface;
  }
  const p=s.players[0],b=s.ball,dt=Math.min(.08,Math.max(0,s.time-previousTime));previousTime=s.time;
  const contactPlan=s.plan?.human;
  for(const [i,ring] of playerRings.entries()){
   const player=s.players[i];
   ring.visible=s.phase!=='ready'&&s.phase!=='over'&&(!i||!s.settings.singles);
   ring.position.set(player.x,.016,-player.y);
  }
  const inReach=Boolean(contactPlan&&s.last>=2&&Math.hypot(p.x-contactPlan.x,p.y-contactPlan.y)<=.55);
  if(inReach!==lastInReach){lastInReach=inReach;playerRings[0].material.color.copy(inReach?COLOR_REACH:COLOR_IDLE);}
  scoreboard(s.score);
  if(settings.width!==lastCourtW||settings.length!==lastCourtL){lastCourtW=settings.width;lastCourtL=settings.length;court.scale.set(settings.width/6.10,1,settings.length/13.40);}
  const walking=Math.min(1,Math.hypot(p.vx,p.vy)/4.65)*(p.jump>0?0:1);
  const eyeY=settings.eye+p.jump+.014*walking*Math.sin(s.time*15);
  if(previousPhase==='point'&&s.phase==='serve')serviceOffset.copy(eye.position).sub(serviceTmp.set(p.x,eyeY,-p.y));
  previousPhase=s.phase;
  serviceOffset.multiplyScalar(Math.exp(-6*dt));
  eye.position.set(p.x,eyeY,-p.y).add(serviceOffset);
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
  chase(p,b,dt,s);
  for(const [i,actor] of actors.entries()){
   // Singles: players 1 and 3 sit out and are not drawn.
   const q=s.players[i+1],out=Boolean(s.settings.singles)&&q.id%2===1;
   actor.group.visible=!out;if(figures.length)figures[i+1].root.visible=!out;if(actor.bigRacket)actor.bigRacket.visible=!out;
   if(out)continue;
   actor.group.position.set(q.x,0,-q.y);actor.group.rotation.y=i===0?Math.PI:0;
   actor.group.updateMatrixWorld(true);
   actor.ctl.update({me:q,now:s.time,phase:s.phase,server:s.server,receiver:s.receiver,plan:s.plan,ball:s.ball,deadline:s.deadline,length:s.settings.length},dt);
   {poseFigure(figures[i+1],actor,s.time);
    // A partner behind us can come right up to the camera: hide it there instead of filling the screen.
    const close=cam.position.distanceTo(figures[i+1].body.position)<2.6;figures[i+1].root.visible=!close;if(actor.bigRacket)actor.bigRacket.visible=!close;}
  }
  shuttle.visible=shadow.visible=!!b;
  updateTrail(s);
  if(b){shuttle.position.set(b.x,b.z,-b.y);const distance=shuttle.position.distanceTo(cam.position);
   const metresPerPixel=2*distance*Math.tan(T.MathUtils.degToRad(cam.fov/2))/Math.max(1,canvas.clientHeight);
   const visibilityScale=T.MathUtils.clamp(12*metresPerPixel/.065,1,4);
   shuttle.scale.setScalar(settings.bird*(mobile?4:3)*T.MathUtils.clamp(visibilityScale/2,1,1.6));shuttleVelTmp.set(-b.vx,-b.vz,b.vy);if(shuttleVelTmp.lengthSq()>.01)shuttle.quaternion.setFromUnitVectors(UP,shuttleVelTmp.normalize());
   shadow.position.set(b.x,.012,-b.y);shadow.scale.setScalar(2.2);}
  showLanding(s);groundShuttles(s,b);
  if(crowd){const on=settings.crowd!=='off';crowd.visible=on;const now=performance.now();if(on&&now>=nextCrowdUpdate){crowd.update(s.time,s.phase==='point'?1:0);nextCrowdUpdate=now+1000/(mobile?20:30);}}
   // Use the same body-relative transform for tracking, wind-up, contact and recovery.
   // Camera zoom, a partner's hit and the previous stroke cannot move the grip off the toy.
   poseOwn(p,dt,s.phase!=='over',s.time);
   const f=figures[0];
   f.body.localToWorld(toyAnchor.set(0,.48,0));
   toyYaw.setFromAxisAngle(toyUp,yaw);toyInvYaw.copy(toyYaw).invert();
   const target=s.phase==='rally'&&(s.last>>1)===1?s.plan?.human:null;
   if(target){inToySpace(targetLocal,target);targetLocal.at=target.at;}
   // Shuttle travel direction in toy space: the strings square up to it around the impact (game/racket/swing.js).
   const faceLook=s.ball&&Math.hypot(s.ball.vx,s.ball.vy,s.ball.vz)>.5?faceLocal.set(s.ball.vx,s.ball.vz,-s.ball.vy).applyQuaternion(toyInvYaw):null;
   // Where this stroke will leave the strings: across the net (+y), sideways by the chosen aim, at the stroke's
   // measured launch elevation. Expressed in toy space so a turned camera does not skew it.
   const leaveE=LEAVE[p.shot==='long'?'short':p.shot]??.1,leaveX=T.MathUtils.clamp(p.aim??0,-1,1)*.45,leaveH=Math.hypot(leaveX,1);
   leaveLocal.set(leaveX/leaveH*Math.cos(leaveE),Math.sin(leaveE),-Math.cos(leaveE)/leaveH).applyQuaternion(toyInvYaw);
   const pose=toyMotion.update(s,p,dt,target?targetLocal:null,p.hit?inToySpace(contactLocal,p.hit):null,winding,pendingDir,{incoming:faceLook,leave:leaveLocal});
   if(p.swing!==lastToySwing){lastToySwing=p.swing;pendingDir=null;}
   twist=pose.twist;
   q2.setFromAxisAngle(UP,yaw+twist);f.body.quaternion.multiplyQuaternions(q2,q1);
   f.body.localToWorld(toyAnchor.set(0,.48,0));
   f.hand.position.set(pose.x,pose.y,pose.z).applyQuaternion(toyYaw).add(toyAnchor);
   own.position.copy(f.hand.position);eye.worldToLocal(own.position);
   toyFace.set(pose.elevation-Math.PI/2,-pose.heading,0,'YXZ');
   own.quaternion.setFromEuler(toyFace).multiply(q2.setFromAxisAngle(toyUp,pose.roll)).premultiply(toyYaw);
   eye.getWorldQuaternion(eyeInv);own.quaternion.premultiply(eyeInv.invert());
  own.updateMatrix();keepOffFloor(own,ownRing);
  for(const f of figures){
    f.groundShade.visible=f.root.visible;
    if(!f.root.visible)continue;
    poseLimbs(f);
    const [left,right]=f.feet, height=Math.max(0,Math.min(left.position.y,right.position.y));
    f.groundShade.position.copy(left.position).lerp(right.position,.5);
    f.groundShade.position.y=.007;f.groundShade.position.x+=.072;
    f.groundShade.scale.setScalar(1+height*.4);f.groundShade.material.opacity=.74/(1+height*3);
   }
  seeShuttle(b);
  const vfxNow=performance.now()/1000;
  own.localToWorld(vfxHeadTmp.set(0,stringBedHeight,0));
  own.getWorldQuaternion(vfxQuatTmp);
  smashVfx.recordRacket(vfxHeadTmp,vfxQuatTmp,vfxNow);
  const fxCam=smashVfx.update({s,now:vfxNow,camPos:cam.position});
  vfxCamBase.copy(cam.position);const baseFov=cam.fov;
  if(fxCam.shakeX||fxCam.shakeY||fxCam.punchZ||fxCam.fovKick){
   cam.position.set(vfxCamBase.x+fxCam.shakeX,vfxCamBase.y+fxCam.shakeY,vfxCamBase.z+fxCam.punchZ);
   if(fxCam.fovKick){cam.fov=baseFov+fxCam.fovKick;cam.updateProjectionMatrix();}
   cam.updateMatrixWorld();
  }
  gl.toneMappingExposure=BASE_EXPOSURE+(fxCam.exposureDelta||0);
  if(gpuTimer)gpuTimer.begin();
  gl.render(scene,cam);adaptQuality(renderStart);
  if(gpuTimer)gpuTimer.end();
  smashVfx.draw2D(vfxNow);
  if(fxCam.shakeX||fxCam.shakeY||fxCam.punchZ||fxCam.fovKick){
   cam.position.copy(vfxCamBase);
   if(cam.fov!==baseFov){cam.fov=baseFov;cam.updateProjectionMatrix();}
   cam.updateMatrixWorld();
  }
  if(fxCam.exposureDelta)gl.toneMappingExposure=BASE_EXPOSURE;
 }
 // Fixed lens and downward pitch. Widen the shot by moving back along its
 // optical axis: the court lines keep their orientation throughout the rally.
 const portraitCamera={height:8.25,back:7.6,fov:78,pitch:32};
 const landscapeCamera={height:4.63,back:5.8,fov:58,pitch:21};
 const desktopCamera={height:4.11,back:5.4,fov:54,pitch:20};
 let anchorX=0,anchorZ=0,camReady=false,holdUntil=-Infinity,lift=0;

 // Camera smoothing (12-04): every camera quantity moves on a critically damped spring (position and speed carried
 // over), so serve -> rally -> point changes glide instead of snapping. w is the spring rate (higher = quicker).
 const camVel={x:0,z:0,lift:0,zoom:0};
 function spring(key,cur,target,w,dt){
  const h=Math.min(dt,.05),v=camVel[key],a=w*w*(target-cur)-2*w*v;
  camVel[key]=v+a*h;return cur+camVel[key]*h;
 }
 function chase(p,b,dt,s){
  const m=mobile?(cam.aspect<.95?portraitCamera:landscapeCamera):desktopCamera;
  const mate=s.settings.singles?null:s.players[1];
  // Leave room in the centre to move independently of the camera. In front/back
  // formation the rear player's baseline remains visible when the lead player advances.
  const midX=mate?(p.x+mate.x)*.5:p.x;
  // Singles: one player covers the whole width, so the frame follows them sooner (dead zone 0.5 m, not 0.8 m).
  const x=Math.sign(midX)*Math.max(0,Math.abs(midX)-(mate?.8:.5))*(mate?.7:.78);
  const rearY=mate?Math.min(p.y,mate.y):p.y;
  const z=-rearY;
  if(camReady){anchorX=spring('x',anchorX,x,3.6,dt);anchorZ=spring('z',anchorZ,z,3.6,dt);}
  else{anchorX=x;anchorZ=z;camVel.x=camVel.z=0;}

  const pitch=T.MathUtils.degToRad(m.pitch),sin=Math.sin(pitch),cos=Math.cos(pitch);
  const vertical=Math.tan(T.MathUtils.degToRad(m.fov)*.5),horizontal=vertical*cam.aspect;
  const baseZ=anchorZ+m.back;
  const shot=s.lastShot;
  if(s.phase!=='rally')holdUntil=-Infinity;
  else if(shot){
   const defence=shot.id<2?['clear','lift','long'].includes(shot.type):['smash','drive','push'].includes(shot.type);
   if(defence)holdUntil=s.time+.32;
  }
  const holding=s.time<holdUntil;
  // Raise the rig with the same pitch before dollying out. A high clear can
  // then fit without making both defenders tiny for the whole next exchange.
  let rise=0;
  if(b){
   const t=T.MathUtils.clamp(b.vz/9.81,0,.25);
   const dy=b.z+b.vz*t-4.905*t*t-m.height,dz=-b.y-b.vy*t-baseZ;
   const top=vertical*.84;
   rise=T.MathUtils.clamp((dy*cos-dz*sin+top*(dy*sin+dz*cos))/(cos+top*sin),0,2.4);
  }
  if(holding)rise=Math.max(lift,rise);
  if(camReady)lift=Math.max(0,spring('lift',lift,rise,rise>lift?5:2.2,dt));else{lift=rise;camVel.lift=0;}
  const rigHeight=m.height+lift;
  // For a fixed orientation, retreating by d adds exactly d to a point's
  // camera depth without changing its camera-space x or y.
  function retreat(x,height,y,margin){
   const dy=height-rigHeight,dz=-y-baseZ;
   const depth=-dy*sin-dz*cos,up=dy*cos-dz*sin;
   return Math.max(0,Math.abs(x-anchorX)/(horizontal*margin)-depth,Math.abs(up)/(vertical*margin)-depth);
  }
  function fitPlayer(q){
   const feet=q.jump||0,head=feet+1.95;
   return Math.max(retreat(q.x-.4,feet,q.y,.88),retreat(q.x+.4,feet,q.y,.88),
    retreat(q.x-.4,head,q.y,.88),retreat(q.x+.4,head,q.y,.88));
  }
  let needed=Math.max(fitPlayer(p),mate?fitPlayer(mate):0);
  let wanted=needed;
  if(b){
   needed=Math.max(needed,retreat(b.x,b.z,b.y,.96));
   wanted=Math.max(needed,retreat(b.x,b.z,b.y,.84));
   if(b.vz>0){
    const t=Math.min(.25,b.vz/9.81);
    wanted=Math.max(wanted,retreat(b.x+b.vx*t,b.z+b.vz*t-4.905*t*t,b.y+b.vy*t,.84));
   }
  }
  // While defending, keep the distance already gained on the lift. A wider
  // frame is still allowed when a player or the shuttle approaches the edge.
  if(holding)wanted=Math.max(zoom,wanted);
  // Pull back quickly when something is about to leave the frame (needed), smoothly otherwise - no hard jump.
  if(camReady){const target=Math.max(wanted,needed),w=zoom<needed?9:target>zoom?5.5:2;zoom=Math.max(0,spring('zoom',zoom,target,w,dt));}
  else{zoom=Math.max(wanted,needed);camVel.zoom=0;}
  camReady=true;
  cam.position.set(anchorX,rigHeight+sin*zoom,baseZ+cos*zoom);
  cam.rotation.set(-pitch,0,0,'YXZ');
  if(cam.fov!==m.fov){cam.fov=m.fov;cam.updateProjectionMatrix();}
  cam.updateMatrixWorld();
 }
 // Shuttles on the floor (12-04, user): a shuttle that comes down keeps sliding a little, further the faster it
 // came in, then lies there until the next serve (in a lesson: the coach's next feed). 12-07 (user): lessons no longer
 // keep every shuttle on the floor. Drawn instanced from a simplified copy of the model (shuttle-lite.glb).
 const grounded=[],SLIDE_DECEL=7,MAX_GROUND=8;const lastAirBuf={x:0,y:0,z:0,vx:0,vy:0};let hasLastAir=false,groundClock=performance.now(),groundDirty=false;
 const groundParts=[];liteShuttleAsset.scene.updateMatrixWorld(true);
 liteShuttleAsset.scene.traverse(o=>{if(!o.isMesh)return;const im=new T.InstancedMesh(o.geometry,o.material,MAX_GROUND);im.count=0;im.castShadow=false;im.frustumCulled=false;
  im.instanceMatrix.setUsage(T.DynamicDrawUsage);im.userData.local=o.matrixWorld.clone();scene.add(im);groundParts.push(im);});
 const groundM=new T.Matrix4(),groundP=new T.Matrix4();
 function drawGrounded(){
  groundDirty=false;
  grounded.forEach((g,k)=>{groundM.compose(g.pos,g.quat,shuttle.scale);for(const im of groundParts){groundP.multiplyMatrices(groundM,im.userData.local);im.setMatrixAt(k,groundP);}});
  for(const im of groundParts){im.count=grounded.length;im.instanceMatrix.needsUpdate=true;}
 }
 function groundShuttles(s,b){
  const now=performance.now(),dt=Math.min(.1,(now-groundClock)/1000);groundClock=now;
  if(b){lastAirBuf.x=b.x;lastAirBuf.y=b.y;lastAirBuf.z=b.z;lastAirBuf.vx=b.vx;lastAirBuf.vy=b.vy;hasLastAir=true;}
  else if(hasLastAir){
   const a=lastAirBuf;hasLastAir=false;
   const vh=Math.hypot(a.vx,a.vy),dir=vh>1e-3?{x:a.vx/vh,y:a.vy/vh}:{x:0,y:1};
   // Down on the floor: slide in its travel direction; caught by the net: drops at the foot of the net.
   const floor=a.z<.6,quat=new T.Quaternion().setFromUnitVectors(UP,shuttleVelTmp.set(-dir.x,.12,dir.y).normalize());
   const at={x:a.x,y:floor?a.y:a.y-Math.sign(a.vy||1)*.12};
   grounded.push({pos:V(at.x,.03,-at.y),quat,v:floor?Math.min(5,vh*.32):0,dir});
   while(grounded.length>MAX_GROUND)grounded.shift();
   groundDirty=true;
  }
  if((s.phase==='serve'||s.phase==='feed')&&grounded.length)clearGrounded();
  for(const g of grounded){
   if(g.v<=0)continue;const step=Math.min(g.v*dt,g.v*g.v/(2*SLIDE_DECEL));
   g.pos.x+=g.dir.x*step;g.pos.z-=g.dir.y*step;g.v=Math.max(0,g.v-SLIDE_DECEL*dt);groundDirty=true;
  }
  if(groundDirty)drawGrounded();
 }
 function clearGrounded(){grounded.length=0;drawGrounded();}
 function showLanding(s){
  const b=s.ball,L=s.landing,on=s.phase==='rally'&&b&&L;landing.visible=Boolean(on);
  if(!on)return;
  // Pulse quickens in the last 0.9 m of the fall.
  landing.position.set(L.x,.014,-L.y);landRing.material.opacity=.62+.3*Math.sin(s.time*(b.z<.9?16:6))**2;
 }
 // Figure parts from the athlete skeleton: hips give the heading, the head gives the lean, foot bones
 // place the shoes, and the hand holds the scaled racket's grip.
 const hipL=V(),hipR=V(),pel=V(),headP=V(),across=V(),fwd=V(),lean=V(),UP=V(0,1,0),SIDE=V(1,0,0),q1=new T.Quaternion(),q2=new T.Quaternion();
 const bedP=V(),baseP=V(),axis=V(),wq=new T.Quaternion(),ws=V(),actorChest=V(),gripOffset=V();
 // Rackets never touch the floor (user 12-07, motion lab): when the lowest point of the head would come within
 // FLOOR_CLEAR of the floor, the racket tips up about its grip. Head outline in the racket's own units.
 const FLOOR_CLEAR=.05,headRing=L=>Array.from({length:16},(_,i)=>V(.205*L*Math.sin(i*Math.PI/8),L+.26*L*Math.cos(i*Math.PI/8),0));
 const ownRing=headRing(stringBedHeight),aiRing=headRing(.49);
 ownRing.reach=1.27*stringBedHeight;aiRing.reach=1.27*.49;   // farthest head point from the grip, racket units
 const lowP=V(),gripW=V(),toLow=V(),tipAxis=V(),tipQ=new T.Quaternion(),worldQ=new T.Quaternion(),parentQ=new T.Quaternion();
 function keepOffFloor(obj,ring){
  // Cheap test first: the whole head is out of reach of the floor in almost every frame. Only the racket's own world
  // matrix is refreshed here (not its mesh children); the renderer updates those once per frame anyway.
  obj.updateMatrix();obj.updateWorldMatrix(true,false);
  if(gripW.setFromMatrixPosition(obj.matrixWorld).y-ring.reach*obj.getWorldScale(toLow).x>=FLOOR_CLEAR)return;
  for(let n=0;n<3;n++){
   if(n){obj.updateMatrix();obj.updateWorldMatrix(false,false);}
   let min=Infinity;for(const point of ring){obj.localToWorld(toLow.copy(point));if(toLow.y<min){min=toLow.y;lowP.copy(toLow);}}
   if(min>=FLOOR_CLEAR)return;
   obj.getWorldPosition(gripW);toLow.subVectors(lowP,gripW);const r=toLow.length();
   tipAxis.crossVectors(toLow,UP);if(tipAxis.lengthSq()<1e-10)return;
   tipQ.setFromAxisAngle(tipAxis.normalize(),Math.asin(T.MathUtils.clamp((FLOOR_CLEAR-gripW.y)/r,-1,1))-Math.asin(T.MathUtils.clamp(toLow.y/r,-1,1)));
   obj.getWorldQuaternion(worldQ).premultiply(tipQ);obj.parent.getWorldQuaternion(parentQ);obj.quaternion.copy(parentQ.invert().multiply(worldQ));
  }
  obj.updateMatrix();obj.updateWorldMatrix(false,false);
 }
 // AI strokes in the motion-lab shapes (user 12-07, motion-lab/club): forehand clips only. Keys: [s from the contact,
 // shaft, grip offset from the chest or null to keep the string centre where the clip puts it]; directions in the
 // player's frame (+x right, +y up, -z toward the net). in/out: blend into the shape and back to the clip.
 // square: the body turns square to the net by the impact and back to the clip's turn (left) after it.
 const LEANED=[Math.sin(.1745),Math.cos(.4363)*Math.cos(.1745),-Math.sin(.4363)*Math.cos(.1745)],UPRIGHT=[Math.sin(.1745),Math.cos(.1745),0],FLAT=[.82,0,-.57];
 const overhead=shaft=>({keys:[[0,shaft,null]],face:[0,0,-1],in:[-.25,0],out:[0,.15],square:true});
 const AI_LAB={smash:overhead(LEANED),'jump-smash':overhead(LEANED),'high-clear':overhead(UPRIGHT),'flat-clear':overhead(UPRIGHT),drop:overhead(UPRIGHT),cut:overhead(UPRIGHT),
  hairpin:{keys:[[0,FLAT,null]],face:[0,1,0],in:[-.25,-.1],out:[.25,.35]},
  under:{keys:[[0,[.6,-.15,-.78],null],[.15,[.35,.55,-.76],[.30,-.05,-.33]],[.30,[.25,.85,-.46],[.22,.10,-.40]],[.45,[.25,.85,-.46],[.22,.10,-.40]]],face:[0,1,0],in:[-.15,0],out:[.45,.65]}};
 const labShaft=V(),labHand=V(),labFace=V(),labSide=V(),labBasis=new T.Matrix4(),labQ=new T.Quaternion(),labV=V(),netF=V(),netR=V();
 const smooth01=x=>{const u=T.MathUtils.clamp(x,0,1);return u*u*(3-2*u);};
 const inFrame=(out,v)=>out.copy(netR).multiplyScalar(v[0]).addScaledVector(UP,v[1]).addScaledVector(netF,-v[2]);
 function poseFigure(f,a,now){
  const B=a.bones;B.upperleg01L.getWorldPosition(hipL);B.upperleg01R.getWorldPosition(hipR);pel.addVectors(hipL,hipR).multiplyScalar(.5);
  across.subVectors(hipL,hipR).setY(0);fwd.crossVectors(across,UP).normalize();
  const heading=Math.atan2(-fwd.x,-fwd.z)+a.flip;
  const st=a.ctl.state.stroke,rule=st&&AI_LAB[st.clip],fromContact=rule?now-st.contactAt:0;
  netF.set(0,0,a.group.rotation.y?-1:1);netR.set(-netF.z,0,netF.x);
  let bodyHeading=heading;
  if(rule?.square){
   const front=fromContact<0?smooth01(1+fromContact/.3):1-smooth01(fromContact/.25),toNet=Math.atan2(-netF.x,-netF.z);
   bodyHeading+=Math.atan2(Math.sin(toNet-heading),Math.cos(toNet-heading))*front;
  }
  B.head.getWorldPosition(headP);lean.subVectors(headP,pel).normalize().lerp(UP,.45).normalize();
  q1.setFromUnitVectors(UP,lean);q2.setFromAxisAngle(UP,bodyHeading);f.body.quaternion.multiplyQuaternions(q1,q2);
  f.body.position.set(pel.x,Math.max(PELVIS-.45,PELVIS+pel.y-a.rest.pelvis),pel.z);
  ['footL','footR'].forEach((n,i)=>{B[n].getWorldPosition(baseP);f.feet[i].position.set(baseP.x,Math.max(0,baseP.y-a.rest.foot),baseP.z);f.feet[i].rotation.y=heading;});
  if(a.bigRacket){
   a.racketNode.updateWorldMatrix(true,false);a.racketNode.matrixWorld.decompose(baseP,wq,ws);
   a.racketNode.localToWorld(bedP.set(0,.49,0));axis.subVectors(bedP,baseP);
   // Same length as my racket: grip-to-string-bed = stringBedHeight × RS (the model's own bed sits at .49).
   const k=RS*stringBedHeight/(axis.length()||.49);
   a.bigRacket.position.copy(bedP).addScaledVector(axis,-k);a.bigRacket.quaternion.copy(wq);a.bigRacket.scale.copy(ws).multiplyScalar(k);
   f.body.updateWorldMatrix(true,false);f.body.localToWorld(actorChest.set(0,.48,0));
   const w=rule?smooth01((fromContact-rule.in[0])/Math.max(.01,rule.in[1]-rule.in[0]))*(1-smooth01((fromContact-rule.out[0])/Math.max(.01,rule.out[1]-rule.out[0]))):0;
   if(w>0){
    // Shape at this moment: the keys interpolated in time.
    const K=rule.keys;let i=0;while(i<K.length-1&&fromContact>K[i+1][0])i++;
    const A=K[i],Bk=K[Math.min(i+1,K.length-1)],u=Bk===A?0:T.MathUtils.clamp((fromContact-A[0])/(Bk[0]-A[0]),0,1);
    inFrame(labShaft,A[1]).lerp(inFrame(labV,Bk[1]),u).normalize();
    const len=RS*stringBedHeight;
    if(A[2]&&Bk[2])inFrame(labHand,A[2]).lerp(inFrame(labV,Bk[2]),u).add(actorChest);
    else if(Bk[2]&&u>0)inFrame(labHand,Bk[2]).add(actorChest).lerp(labV.copy(bedP).addScaledVector(labShaft,-len),1-u);
    else labHand.copy(bedP).addScaledVector(labShaft,-len);
    // Strings toward the shape's side, on whichever face the clip's racket already shows.
    inFrame(labFace,rule.face).addScaledVector(labShaft,-inFrame(labV,rule.face).dot(labShaft)).normalize();
    if(labV.set(0,0,1).applyQuaternion(wq).dot(labFace)<0)labFace.negate();
    labQ.setFromRotationMatrix(labBasis.makeBasis(labSide.crossVectors(labShaft,labFace),labShaft,labFace));
    a.bigRacket.quaternion.slerp(labQ,w);a.bigRacket.position.lerp(labHand,w);
    axis.lerp(labV.copy(labShaft).multiplyScalar(axis.length()),w);
   }
   f.hand.position.copy(a.bigRacket.position).addScaledVector(axis,.06);
   gripOffset.subVectors(f.hand.position,actorChest);
   floatGrip(gripOffset);
   gripOffset.add(actorChest).sub(f.hand.position);
   f.hand.position.add(gripOffset);a.bigRacket.position.add(gripOffset);
   keepOffFloor(a.bigRacket,aiRing);
  }
 }
 // The player's own figure: body under the eye along the view heading, procedural steps while moving,
 // The racket controller places the hand after the body has been posed.
 // Dash steps (user 12-07, motion lab): a dash toward the net (within 45 deg) is a lunge - the right foot reaches far
 // ahead in the dash direction while the left trails and the body sinks; to either side a quick side step (lead foot
 // out, the other closing); backward the existing dash stride. Directions relative to the body (x right, y forward).
 let dashStep=null;
 const LUNGE={out:.22,hold:.32,back:.23},SIDE_STEP={out:.26,hold:.26,back:.24};
 const stepF=V(),stepR=V(),stepD=V(),stepBase=V(),stepAt=V();
 function stepFeet(f,p,now){
  if(!dashStep)return;
  if(dashStep.start==null)dashStep.start=now;
  const u=now-dashStep.start,T_=dashStep.kind==='lunge'?LUNGE:SIDE_STEP;
  if(u<0||u>T_.hold+T_.back){dashStep=null;return;}
  const e=smooth01(u/T_.out),w=1-smooth01((u-T_.hold)/T_.back);
  stepF.set(-Math.sin(yaw),0,-Math.cos(yaw));stepR.set(Math.cos(yaw),0,-Math.sin(yaw));
  const base=stepBase.set(p.x,0,-p.y),[left,right]=f.feet,lift=Math.sin(Math.PI*smooth01(u/T_.out));
  if(dashStep.kind==='lunge'){
   stepD.copy(stepR).multiplyScalar(dashStep.x).addScaledVector(stepF,dashStep.y).normalize();
   right.position.lerp(stepAt.copy(base).addScaledVector(stepR,.12).addScaledVector(stepD,.55*e).setY(p.jump+.14*lift*(u<T_.out?1:0)),w);
   left.position.lerp(stepAt.copy(base).addScaledVector(stepR,-.2).addScaledVector(stepD,-.45*e).setY(p.jump),w);
   f.body.position.y-=.12*e*w;
  }else{
   const sg=Math.sign(dashStep.x),lead=sg>0?right:left,trail=sg>0?left:right,h=u/T_.out;
   lead.position.lerp(stepAt.copy(base).addScaledVector(stepR,sg*(.221+.25*e)).setY(p.jump+.10*Math.sin(Math.PI*T.MathUtils.clamp(2*h,0,1))),w);
   trail.position.lerp(stepAt.copy(base).addScaledVector(stepR,-sg*(.221-.12*e)).setY(p.jump+.08*Math.sin(Math.PI*T.MathUtils.clamp(2*h-1,0,1))),w);
   f.body.position.y-=.05*e*w;
  }
 }
 function poseOwn(p,dt,visible,now){
  const f=figures[0],speed=Math.hypot(p.vx,p.vy),walk=Math.min(1,speed/3)*(p.jump>0?0:1);
  f.root.visible=visible;
  gait[0]+=dt*(5+speed*2.2)*(walk>.05?1:0);gait[1]+=(walk-gait[1])*(1-Math.exp(-8*dt));
  // Dash (12-04): faster than a run, the body leans further forward and the strides lengthen, both eased.
  gait[2]=(gait[2]??0)+(T.MathUtils.clamp((speed-4.7)/4.5,0,1)-(gait[2]??0))*(1-Math.exp(-10*dt));
  const w=gait[1],ph=gait[0],rush=gait[2];
  f.body.position.set(p.x,PELVIS+p.jump+.025*w*Math.abs(Math.sin(ph))-.04*rush,-p.y);
  q1.setFromAxisAngle(SIDE,-.07*w-.16*rush);q2.setFromAxisAngle(UP,yaw+twist);f.body.quaternion.multiplyQuaternions(q2,q1);
  const mx=p.vx/(speed||1),my=p.vy/(speed||1);
  f.feet.forEach((foot,i)=>{const sgn=i?1:-1,swing=Math.sin(ph+(i?Math.PI:0));
   const stride=.2+.14*rush;
   foot.position.set(p.x+Math.cos(yaw)*sgn*.221+mx*stride*swing*w,p.jump+Math.max(0,swing)*(.09+.04*rush)*w,-p.y-Math.sin(yaw)*sgn*.221-my*stride*swing*w);foot.rotation.y=yaw;});
  stepFeet(f,p,now);

 }
 new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){gl.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}}).observe(canvas);
 // ?gputime=1 (diagnostics): GPU time of each frame's draw via EXT_disjoint_timer_query_webgl2, kept for glStats().
 const gpuTimer=(()=>{
  if(!new URLSearchParams(location.search).has('gputime'))return null;
  const g=gl.getContext(),ext=g.getExtension('EXT_disjoint_timer_query_webgl2');if(!ext)return null;
  const pending=[],done=[],slow=[];let q=null;
  return {begin(){q=g.createQuery();q.at=performance.now();g.beginQuery(ext.TIME_ELAPSED_EXT,q);},
   end(){g.endQuery(ext.TIME_ELAPSED_EXT);pending.push(q);
    while(pending.length&&g.getQueryParameter(pending[0],g.QUERY_RESULT_AVAILABLE)){const r=pending.shift();if(!g.getParameter(ext.GPU_DISJOINT_EXT)){const ms=+(g.getQueryParameter(r,g.QUERY_RESULT)/1e6).toFixed(2);done.push(ms);if(ms>6)slow.push({at:Math.round(r.at),ms});}g.deleteQuery(r);}
    if(done.length>240)done.splice(0,done.length-240);if(slow.length>200)slow.splice(0,slow.length-200);},
   get recent(){return done.slice(-12);},get slow(){return slow.slice();}};
 })();
 // 12-07 (slow-PC tests): automatic quality. Averaged over 2 s, frames slower than 21 ms (under ~48 fps) step the
 // drawing resolution down (1.5x -> 1.25x -> 1x -> 0.8x of CSS pixels); clearly fast frames (under 12.5 ms) for 8 s step
 // it back up. Pauses and tab switches (gaps over 100 ms) are ignored. ?quality=low|high pins it for testing.
 const QUALITY=[.8,1,1.25,1.5],pinned=new URLSearchParams(location.search).get('quality');
 const quality={level:pinned==='low'?0:QUALITY.length-1,last:0,sum:0,n:0,cpu:0,since:performance.now(),changed:0};
 function applyQuality(){gl.setPixelRatio(Math.min(devicePixelRatio,QUALITY[quality.level]));const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h)gl.setSize(w,h,false);quality.changed=performance.now();}
 if(pinned==='low')applyQuality();
 // Only when the frames are slow while this side's own work per frame is small - the graphics card is the bottleneck.
 // A slow CPU (measured: 4x throttled) is not helped by fewer pixels, so then the picture stays sharp.
 function adaptQuality(start){
  if(pinned)return;
  const now=performance.now(),d=now-quality.last;quality.last=now;
  if(d>0&&d<100){quality.sum+=d;quality.n++;quality.cpu+=now-start;}
  if(now-quality.since<2000)return;
  const avg=quality.n>20?quality.sum/quality.n:0,cpu=quality.n?quality.cpu/quality.n:0;quality.sum=quality.n=quality.cpu=0;quality.since=now;
  if(avg>21&&cpu<avg*.45&&quality.level>0){quality.level--;applyQuality();}
  else if(avg&&avg<12.5&&quality.level<QUALITY.length-1&&now-quality.changed>8000&&Math.min(devicePixelRatio,QUALITY[quality.level+1])>Math.min(devicePixelRatio,QUALITY[quality.level])){quality.level++;applyQuality();}
 }
 // 12-07 (live play tests: one or two 0.15-0.4 s stalls per game, mid-rally, mostly just after a smash). A Chrome
 // trace showed the GPU process blocked in a flush: Windows' Direct3D driver finishes compiling a shader the first time
 // something is actually drawn with it - typically a player turning see-through when the shuttle passes behind them
 // (figure fade switches its materials to transparent), or effects that are hidden until the first rally. So while
 // the court is still loading (behind the intro / the park's entry), everything is drawn once on the canvas itself -
 // every object shown, nothing culled - and once more with the players see-through; then everything goes back as it
 // was. (Drawn on the canvas, not an off-screen target: three.js builds different programs for a render target -
 // no tone mapping, linear output - so warming those did not help the real frames.)
 // QA-04: the static shadow map is not baked during the warm-up (everything, hidden things included, is shown then);
 // it is baked once on the last draw below, after everything went back as it was.
 gl.shadowMap.needsUpdate=false;
 try{
  const undo=[];for(const im of groundParts)im.count=1;
  scene.traverse(o=>{undo.push([o,o.visible,o.frustumCulled]);o.visible=true;o.frustumCulled=false;});
  const faded=[];for(const f of figures)f.root.traverse(o=>{if(o.isMesh)faded.push([o.material,o.material.transparent,o.material.depthWrite,o.material.opacity]);});
  gl.setRenderTarget(null);
  if(gl.compileAsync)await Promise.race([gl.compileAsync(scene,cam),new Promise(r=>setTimeout(r,3000))]);
  gl.render(scene,cam);
  for(const [m] of faded){m.transparent=true;m.depthWrite=false;m.opacity=.6;m.needsUpdate=true;}
  if(gl.compileAsync)await Promise.race([gl.compileAsync(scene,cam),new Promise(r=>setTimeout(r,3000))]);
  gl.render(scene,cam);
  for(const [m,t,d,a] of faded){m.transparent=t;m.depthWrite=d;m.opacity=a;m.needsUpdate=true;}
  for(const [o,v,c] of undo){o.visible=v;o.frustumCulled=c;}
  for(const im of groundParts)im.count=grounded.length;
  gl.shadowMap.needsUpdate=true;
  gl.render(scene,cam);
 }catch(e){console.warn('shader warm-up skipped:',e.message);gl.shadowMap.needsUpdate=true;}
 return {
  glStats:()=>({gpu:gpuTimer?.recent,gpuSlow:gpuTimer?.slow,programs:gl.info.programs?.length??0,textures:gl.info.memory.textures,geometries:gl.info.memory.geometries,calls:gl.info.render.calls,triangles:gl.info.render.triangles}),
  render,actorCount:actors.length,quality:()=>QUALITY[quality.level],
  // A dash just started (match.js): x right, y forward relative to the body. Backward keeps the dash stride.
  dash(x,y){const a=Math.atan2(x,y);dashStep=Math.abs(a)>=Math.PI*.75?null:{kind:Math.abs(a)<=Math.PI/4+1e-6?'lunge':'side',x,y,start:null};},
  get handDistance(){return figures[0].hand.position.distanceTo(toyAnchor);},
  get yaw(){return mobile?0:yaw;},
  // Racket string-bed centre in court coordinates (x across, y along, z up) for the shot labels in match.js.
  ownHead(){const w=own.localToWorld(V(0,stringBedHeight,0));return {x:w.x,y:-w.z,z:w.y};},
  // String-face normal of the player's racket in match coordinates (checks only; the model's strings lie in local XY).
  ownNormal(){const n=V(0,0,1).applyQuaternion(own.getWorldQuaternion(new T.Quaternion()));return {x:n.x,y:-n.z,z:n.y};},
  // Screen-space read-out for the swing comparison (checks only): toy head centre and radius, racket head and grip, px.
  // Where a hypothetical toy racket pose (third-person racket space) would appear on screen, in head radii from the
  // toy's head centre (+x right, +y up) and the shaft's screen angle (deg, 0-180). Used to fit the swing keyframes.
  toyCamera(){
   const W=canvas.clientWidth,H=canvas.clientHeight,m=cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
   return {W,H,m:[...m.elements],anchor:toyAnchor.toArray(),yaw:toyYaw.toArray(),len:stringBedHeight*RS,view:this.swingView()};
  },
  toyProject(pose){
   const W=canvas.clientWidth,H=canvas.clientHeight,toPx=v=>{const q=v.clone().project(cam);return {x:(q.x+1)*W/2,y:(1-q.y)*H/2};};
   const ch=Math.cos(pose.heading),sh=Math.sin(pose.heading),ce=Math.cos(pose.elevation),se=Math.sin(pose.elevation);
   const hand=V(pose.x,pose.y,pose.z).applyQuaternion(toyYaw).add(toyAnchor);
   const tip=hand.clone().add(V(ce*sh,se,-ce*ch).applyQuaternion(toyYaw).multiplyScalar(stringBedHeight*RS));
   const f=figures[0],c=f.head.getWorldPosition(V()),right=V(1,0,0).applyQuaternion(cam.quaternion);
   const head=toPx(c),edge=toPx(c.clone().addScaledVector(right,.3*f.head.getWorldScale(V()).x)),r=Math.hypot(edge.x-head.x,edge.y-head.y);
   const a=toPx(hand),b=toPx(tip);
   return {rx:(b.x-head.x)/r,ry:-(b.y-head.y)/r,ang:((Math.atan2(-(b.y-a.y),b.x-a.x)*180/Math.PI)%180+180)%180};
  },
  swingView(){
   const W=canvas.clientWidth,H=canvas.clientHeight,toPx=v=>{const q=v.clone().project(cam);return {x:(q.x+1)*W/2,y:(1-q.y)*H/2};};
   const f=figures[0],c=f.head.getWorldPosition(V()),r=.3*f.head.getWorldScale(V()).x;
   const right=V(1,0,0).applyQuaternion(cam.quaternion),head=toPx(c),edge=toPx(c.clone().addScaledVector(right,r));
   return {head,radius:Math.hypot(edge.x-head.x,edge.y-head.y),racket:toPx(own.localToWorld(V(0,stringBedHeight,0))),grip:toPx(own.localToWorld(V(0,0,0)))};
  },
  ownShaft(){const n=V(0,1,0).applyQuaternion(own.getWorldQuaternion(new T.Quaternion()));return {x:n.x,y:-n.z,z:n.y};},swingDir(dx,dy){const n=Math.hypot(dx,dy);pendingDir=n>6?{x:dx/n,y:dy/n}:null;},get pitch(){return lookPitch;},get twist(){return twist;},get windW(){return toyMotion?.wind??0;},get turn(){return 0;},get turnGoal(){return 0;},get zoom(){return zoom;},get lookUp(){return 0;},
  look(dx,dy){
   if(!dx&&!dy)return;
   if(turnToShuttle){targetYaw=yaw;targetPitch=lookPitch;turnToShuttle=false;}
   const rate=Math.min(.0022*settings.sensitivity,.45/Math.hypot(dx,dy));
   targetYaw=wrap(targetYaw-dx*rate);targetPitch=T.MathUtils.clamp(targetPitch-dy*rate,-1.44,1.54);
  },
  clearShuttles(){clearGrounded();hasLastAir=false;},get groundedCount(){return grounded.length;},
  triggerSmashVfx(effectId,contact,vel,landing,seq){
   if(!contact)return;
   const c=world(contact),v=vel?V(vel.x,vel.z,-vel.y):null;
   smashVfx.trigger({effectId,contact:c,vel:v,landing,seq,now:performance.now()/1000});
  },
  smashVfxState(){return {active:smashVfx.active,effectId:smashVfx.effectId};},
  resetView(){camReady=false;zoom=0;lift=0;holdUntil=-Infinity;toyMotion?.reset();smashVfx.reset();lastToySwing=-10;pendingDir=null;twist=0;targetYaw=targetPitch=yaw=lookPitch=0;turnToShuttle=false;serviceOffset.set(0,0,0);previousPhase=null;},
  faceShuttle(p){
   const v=world(p).sub(eye.position);turnToShuttle=true;
   targetYaw=Math.atan2(-v.x,-v.z);
   targetPitch=T.MathUtils.clamp(lookPitch+Math.atan2(v.y,Math.hypot(v.x,v.z))-eye.rotation.x,-1.44,1.54);
  },
  third:true,
  // project(): the rendered camera (HUD placement). aim(): the player's own line of sight, which sets
  // the centre-distance impact rule in both views (the same game rule as first person).
  project(p){
   point.set(p.x,p.z,-p.y).applyMatrix4(cam.matrixWorldInverse);
   const ax=point.x,ay=point.y,behind=point.z>=0;
   point.applyMatrix4(cam.projectionMatrix);
   return {x:point.x,y:point.y,visible:!behind&&point.z<=1,ax,ay,behind};
  },
  aim(p){const local=eye.worldToLocal(aimTmp.set(p.x,p.z,-p.y));return {ax:local.x,ay:local.y,behind:local.z>=0};}
 };
}
