import {COURT,clamp,integrate,shotVelocity,gestureMetrics,judgeTiming} from './physics.js';
import {tiers,practiceSkill} from './ranks.js';

// The first-person court adds lateral playing room while retaining the existing shot depths.
// Pace scales the match clock; trajectory, drag and contact are integrated in simulation time.
export const defaults={serveWait:3.5,target:21,width:7.60,length:13.40,eye:1.69,pitch:2,fov:78,bird:.75,arc:1,backArc:1,sensitivity:1,swingLook:.30,volume:.8,pace:.75};
export const shotNames={push:'푸시',drive:'드라이브',clear:'클리어',drop:'드롭',smash:'스매시',lift:'언더 클리어',block:'수비 커트',slice:'공격 커트',net:'헤어핀',crossNet:'크로스 헤어핀',short:'쇼트 서브',long:'롱 서브'};
const side=id=>id<2?-1:1, team=id=>id>>1;
export const overheadHeight=1.55;
// Power gauge (third person): gain per smash / drive by timing grade, and the power-shot speed factors.
// 6th round (user 2026-11-30): lower gains.
export const POWER_GAIN={BAD:3,GOOD:8,PERFECT:15},POWER_SHOT={smash:1.35};
export const smashThreshold=.60;
// Contact-height bands (user 2026-11-28): smash 2.0-2.5 m; drive and attacking cut 1.25-2.0 m.
// Below 1.25 m a curved swing is a defensive cut. Between 1.55 and 2.0 m a hard downward
// swing is a flat attacking drive, not a smash.
export const smashHeight=2.0;
export const attackCutHeight=1.25;
// `release` is the shuttle height when the swing is released: a smash swung at a shuttle at or
// above 2.0 m stays a smash even if it has dropped a little by the contact (user 2026-11-28).
export function readSwing(points,seconds,height,front,release=height){
 const g=gestureMetrics(points,seconds);
 let turn=0,absolute=0,maxTurn=0,bends=0,prev=null,angle=null,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const p of points){
  minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
  if(prev){const x=p.x-prev.x,y=p.y-prev.y;if(Math.hypot(x,y)<3)continue;
   const a=Math.atan2(y,x);if(angle!==null){const d=Math.atan2(Math.sin(a-angle),Math.cos(a-angle));turn+=d;absolute+=Math.abs(d);maxTurn=Math.max(maxTurn,Math.abs(d));if(Math.abs(d)>.035)bends++;}angle=a;}
  prev=p;
 }
 const curve=g.distance>32&&maxX-minX>12&&maxY-minY>10&&bends>=3&&maxTurn<1.28&&Math.abs(turn)>1.85&&Math.abs(turn)>.68*absolute&&g.distance>1.16*Math.hypot(g.dx,g.dy);
 const tap=g.distance<9, horizontal=Math.abs(g.dx)>Math.abs(g.dy)*2.8;
 const power=clamp((curve?g.distance*2/Math.PI:Math.hypot(g.dx,g.dy))/120,0,1);
 let type='drive';
 if(curve)type=height>=attackCutHeight?'slice':'block';
 else if(front&&(tap||horizontal))type=tap?'net':'crossNet';
 else if(!tap&&!horizontal&&g.dy<0)type=height>=overheadHeight?'clear':power>=.40?'lift':'block';
 else if(!tap&&!horizontal&&g.dy>0)type=height>=overheadHeight?(power>=smashThreshold?(Math.max(height,release)>=smashHeight?'smash':'drive'):'drop'):'block';
 const aim=tap?0:clamp(g.dx/Math.max(35,Math.hypot(g.dx,g.dy)),-1,1)*Math.min(1,.36+g.distance/100);
 return {...g,type,aim,curve,power};
}
// Third-person swing reading (user 2026-11-30, 7th round: by row around the character). The contact height picks
// the row - a late swing meets the shuttle lower, so a falling shuttle offers the top row first, then the middle,
// then the bottom - and the swing picks the stroke in that row (forehand right / backhand left by the shuttle side):
//   top    (>= 1.55 m): smash (big down, from 2.0 m), drop (short down), clear (up), drive (big sideways/diagonal),
//                       push (down at the net), cut (small sideways/diagonal)
//   middle (>= 0.8 m):  cut (small sideways/diagonal; cross hairpin at the net), drive (big sideways/diagonal),
//                       under (up), hairpin (small at the net, not downward)
//   bottom (< 0.8 m):   defence - under lift (up) and defensive cut (anything else)
// "Sideways or diagonal" is more than ~27 degrees off vertical; small = under 50% power.
export const LOW_ROW=.8;
// Keyboard controls (user 2026-12-02): one key per shot. A shot that cannot be played at this contact turns into
// the nearest one that can (e.g. a smash below 2.0 m is an attacking drive, a hairpin away from the net a block).
// Three keys (user 12-03): attack / lift / place, each resolved by where the shuttle is met.
//   attack: at the net with a high shuttle = push; overhead from 2.0 m = smash; otherwise (side, low, defence) = drive.
//   lift:   overhead = clear; below = underarm lift (also the long serve).
//   place:  at the net = hairpin (cross-court with ←/→); overhead from the rear court = drop, from mid-court
//           forward = cut (faster) (user 12-04); chest height = attacking cut; lower = defensive cut (short serve).
export function keyShot(type,height,front,release=height,aim=0,rear=false){
 const top=height>=overheadHeight;
 if(type==='attack'){
  if(front&&height>=attackCutHeight)return 'push';
  return top&&Math.max(height,release)>=smashHeight?'smash':'drive';
 }
 if(type==='place'){
  if(front)return aim?'crossNet':'net';
  if(top)return rear?'drop':'slice';
  return height>=attackCutHeight?'slice':'block';
 }
 if(type==='smash')return top?(Math.max(height,release)>=smashHeight?'smash':'drive'):'drive';
 if(type==='clear')return top?'clear':'lift';
 if(type==='drop')return top?'drop':'block';
 if(type==='slice')return height>=attackCutHeight?'slice':'block';
 if(type==='lift')return top?'clear':'lift';
 if(type==='push')return front&&height>=attackCutHeight?'push':height>=attackCutHeight?'drive':'block';
 // 12-02 keyboard D (net key): in front of the net a high shuttle is pushed down, a low one is a hairpin.
 if(type==='net'||type==='crossNet')return front?(height>=attackCutHeight?'push':type):'block';
 // keyboard A (drive) on a shuttle below the waist row is a flat block.
 if(type==='drive')return height>=.8?'drive':'block';
 return type;   // block
}
// Stroke families for the sensitivity profile (tutorial drills -> in-game strokes).
export function strokeFamily(type){return ['smash','clear','drop','slice','push'].includes(type)?'overhead':['net','crossNet'].includes(type)?'net':['lift','block'].includes(type)?'under':type==='drive'?'drive':'all';}
export function readFlick(points,seconds,height,front,release=height){
 const g=readSwing(points,seconds,height,front,release);
 // 12-01: an upward swing up to ~50 degrees off vertical stays a clear / lift and steers it (straight = straight,
 // up-left = left, up-right = right); sideways or downward diagonals are drives / cuts.
 // 12-01 (2nd): a downward diagonal up to ~40 degrees stays a smash / drop (diagonal smash) and steers it.
 const up=g.dy<0&&Math.abs(g.dx)<=Math.abs(-g.dy)*1.2,lateral=!up&&Math.abs(g.dx)>Math.abs(g.dy)*(g.dy>0?.85:.5),down=!lateral&&!up&&g.dy>0,small=g.power<.5,tap=g.distance<9;
 const row=height>=overheadHeight?0:height>=LOW_ROW?1:2;
 let type;
 if(row===0){
  if(tap)type=front?'push':'drop';
  else if(lateral)type=small?'slice':'drive';
  else if(up)type='clear';
  else type=front?'push':g.power>=smashThreshold?(Math.max(height,release)>=smashHeight?'smash':'drive'):'drop';
 }else if(row===1){
  if(tap)type=front?'net':'block';
  else if(lateral)type=small?(front?'crossNet':height>=attackCutHeight?'slice':'block'):'drive';
  else if(front&&small&&!down)type='net';
  else if(up)type='lift';
  else type=g.power>=.45?'drive':front?'net':'block';
 }else type=up?'lift':'block';
 return {...g,type,row};
}
// Use the same forgiving clock for the aiming ring, scoring and shot flight.
const adjustedError=seconds=>seconds/1.6;
export const gradeContact=error=>judgeTiming(adjustedError(error));
// Five timing grades for human strokes (user 12-04), from early to late: EARLY · GOOD · PERFECT · BAD · LATE.
//   PERFECT  within 0.07 s       - full power, never a mishit
//   GOOD     0.07-0.18 s early   - decent power, a small chance of a mishit
//   BAD      0.07-0.18 s late    - decent power, a small chance of a mishit
//   EARLY / LATE  beyond 0.18 s  - weak, a good chance of a mishit
// A mishit (삑샷) spoils accuracy: the course wanders and the shuttle comes off short and soft.
export const GRADE_WINDOW={perfect:.07,fair:.18};
export function gradeFive(error,widen=1){
 const e=Number.isFinite(error)?error:1;
 return Math.abs(e)<=GRADE_WINDOW.perfect*widen?'PERFECT':Math.abs(e)<=GRADE_WINDOW.fair*widen?(e<0?'GOOD':'BAD'):e<0?'EARLY':'LATE';
}
// Kill chance of an attack by where it is struck (user 12-04): ~95% within 1.2 m of the net, ~65% from mid-court
// (3.3 m) with a smash or push, falling to ~30% at the back. Drives keep 80% of it, drops and cuts 35%.
export function killChance(dist,type){
 const near=dist<=1.2?.95:dist<=3.3?.95-(dist-1.2)/2.1*.30:Math.max(.2,.65-(dist-3.3)/2.2*.35);
 return near*({smash:1,push:1,drive:.8,drop:.35,slice:.35}[type]??0);
}
// Equipment (user 12-04, game/rules/gear.js): stats 0-100, 50 neutral, as factors. k = (stat - 50) / 50 in -1..1.
//   power    stronger shots (power pulled toward full, or cut back)      speed    wider timing window, longer late reach
//   control  fewer mishits                                                defense  more reach against smashes and fast drives
//   shoes: stability fewer mishits · forward front-back pace · lateral side-to-side pace
export function gearEffect(stats){
 const k=name=>stats&&Number.isFinite(stats[name])?clamp((stats[name]-50)/50,-1,1):0;
 return {power:k('power'),window:1+.18*k('speed'),lookback:1+.3*k('speed'),
  mishit:clamp(1-.55*k('control')-.35*k('stability'),.15,1.9),reach:1+.08*k('defense'),
  forward:1+.07*k('forward'),lateral:1+.07*k('lateral')};
}
export const GRADE_EFFECT={PERFECT:{power:1,mishit:0,gauge:15},GOOD:{power:.85,mishit:.15,gauge:8},BAD:{power:.85,mishit:.15,gauge:8},
 EARLY:{power:.62,mishit:.45,gauge:3},LATE:{power:.62,mishit:.45,gauge:3}};
// Contact ring (user 12-07: "matched the circle but got EARLY / GOOD"): the inner ring meets the 20 px target at the
// graded moment and moves RING_SPEED px a second, so the grade windows are visible - PERFECT (0.07 s) is within 2.8 px,
// EARLY (beyond 0.18 s) over 7 px short. It used to move 14 px a second: GOOD and even EARLY sat inside the 2.5 px stroke.
export const RING_SPEED=40;
export const contactRing=error=>clamp(20+error*RING_SPEED,2,34);
export function contactQuality(error){
 const outsideSweetSpot=Math.max(0,Math.abs(error)-.06);
 return .32+.68*Math.exp(-((outsideSweetSpot/.39)**2));
}
export const impactTrailLength=2;
const trailSampleSpacing=.08;
export const impactTrailCapacity=Math.ceil(impactTrailLength/trailSampleSpacing)+2;

// Sample only travelled flight, including a partial final physics step at a collision or distance limit.
function recordImpactTrail(trail,from,to,time,fraction=1){
 if(!trail||trail.endedAt!=null)return;
 const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
 const step=Math.hypot(dx,dy,dz);
 if(!step)return;
 const advance=Math.min(fraction*step,impactTrailLength-trail.distance);
 const t=advance/step;
 trail.distance+=advance;
 const done=trail.distance>=impactTrailLength||fraction<1;
 if(trail.distance-trail.sampled>=trailSampleSpacing||done){
  trail.points.push({x:from.x+dx*t,y:from.y+dy*t,z:from.z+dz*t});
  trail.sampled=trail.distance;
 }
 if(done)trail.endedAt=time;
}
// Aim (user 2026-11-28): at the swing, the distance in metres from the line of sight through the
// screen centre to the shuttle. Hitting a centred shuttle (about 0 m) gives the full impact; the
// impact fades smoothly outside the central 25 cm down to 55% at 1.2 m and beyond.
export const focus={sharp:.25,blur:1.2,floor:.55};
export function focusFactor(distance){
 if(distance===undefined||distance===null||Number.isNaN(distance))return 1;
 const t=clamp((distance-focus.sharp)/(focus.blur-focus.sharp),0,1);
 return 1-(1-focus.floor)*t*t*(3-2*t);
}
// Doubles rotation (BWF doubles tactics, user 2026-11-28). A side that hits the shuttle up
// (clear, lift, long serve) defends side by side; a side that hits down or plays at the net
// attacks front and back. In front-back the front player owns the net, the rear player the
// back court, and both may take the mid court. Side by side each player owns their half.
// distances are metres from the net on a 6.7 m half court.
export const rotation={front:2.6,rear:4.2,frontSpot:2.15,rearSpot:4.45,defenceSpot:3.75};
const lifts=new Set(['clear','lift','long']);
// Formation of the hitter's side right after a shot. `hitter`/`mate` are the two players of that
// side (distance from the net = |y|).
export function formationAfter(type,hitter,mate,scale=1){
 const h=Math.abs(hitter.y),m=Math.abs(mate.y),front=rotation.front*scale;
 if(lifts.has(type))return {mode:'defence',front:null};
 if(type==='short'||type==='net'||type==='crossNet'||type==='push')return {mode:'attack',front:hitter.id};
 // A smash from the back keeps the hitter at the back; a smash at the net (kill) keeps them in front.
 if(type==='smash')return {mode:'attack',front:h<front?hitter.id:mate.id};
 // Drop and attacking cut: in front of the partner -> take the net; behind -> stay back.
 if(type==='drop'||type==='slice')return {mode:'attack',front:h<m-.3*scale?hitter.id:mate.id};
 // A drive from the mid or back court is a side-by-side exchange; from the front it presses.
 if(type==='drive')return h<front?{mode:'attack',front:hitter.id}:{mode:'defence',front:null};
 // Defensive cut (block): the side switches to attack once someone follows it in to the net.
 if(type==='block')return {mode:'transition',front:null,blocker:hitter.id};
 return {mode:'defence',front:null};
}
// 0 when the shuttle at `b` is in player p's own zone, 1 when it is the partner's.
export function duty(form,p,mate,b,scale=1){
 const d=Math.abs(b.y);
 if(form.mode==='attack'&&form.front!==null){
  const isFront=form.front===p.id;
  if(d<rotation.front*scale)return isFront?0:1;
  if(d>rotation.rear*scale)return isFront?1:0;
  return 0;
 }
 const mid=(p.x+mate.x)/2;
 if(Math.abs(b.x-mid)<.3*scale||Math.abs(p.x-mate.x)<.2)return 0;
 return (b.x-mid)*(p.x-mate.x)>0?0:1;
}
// Where an AI player waits when it is not the one hitting. Partners stand on opposite diagonals
// (user 2026-11-28): the waiting player takes the other side of the court from its teammate and,
// side by side, the other depth too. `followMate` is set for the human's partner, which reads the
// human's real position; an AI pair anchors on its front player (which follows the shuttle).
export function homeSpot(form,p,mate,ball,half,scale=1,followMate=false,attackX=0,viewX=0,lane=null){
 const dir=side(p.id),bx=ball?ball.x:0,offCentre=Math.abs(mate.x)>half*.10;
 const opposite=-Math.sign(mate.x);
 // Shift toward the shuttle within the free lane while leaving its centre line clear.
 const across=()=>opposite*clamp(Math.abs(mate.x)*.85+opposite*bx*.2,half*.12,half*.55);
 if(form.mode==='attack'&&form.front!==null){
  if(form.front===p.id)return {x:followMate&&offCentre?across():clamp(bx*.55,-half*.55,half*.55),y:dir*rotation.frontSpot*scale};
  const netFollow=followMate&&(mate.shot==='net'||mate.shot==='crossNet')
   ?clamp((rotation.front*scale-Math.abs(mate.y))/(1.4*scale),0,1):0;
  let lateral=offCentre?across():clamp(bx*.40,-half*.45,half*.45);
  if(lane?.id===p.id)lateral=.55*lateral+.45*lane.x;
  return {x:lateral*(1-.25*netFollow),y:dir*(rotation.rearSpot+.65*netFollow)*scale};
 }
 // side by side: keep to the half away from the partner; the human's partner also mirrors depth
 const laneOrder=Math.abs(mate.x-p.x)>.25?Math.sign(p.x-mate.x):(mate.x>0?-1:1);
 const laneSide=lane?Math.sign(lane.x)*(p.id===lane.id?1:-1):0;
 const sideSign=followMate&&offCentre?opposite:laneSide||laneOrder;
 const base=rotation.defenceSpot*scale;
 const depth=followMate?clamp(base+(base-Math.abs(mate.y))*.7,3.0*scale,4.7*scale):base;
 if(!followMate||form.mode!=='defence')return {x:sideSign*half*.5,y:dir*depth};
 // The straight defender covers the sideline. Their partner closes the seam from the free half.
 const flank=clamp(Math.abs(attackX)/half,0,1);
 const watching=clamp(viewX*Math.sign(attackX),0,1);
 const pressure=flank*(.6+.4*watching);
 const spacing=half*(.80-.23*pressure);
 const fromMate=sideSign*(mate.x+sideSign*spacing);
 const guardingSide=attackX*sideSign>0;
 const x=guardingSide?sideSign*clamp(Math.abs(attackX)*.92,half*.42,half*.87):sideSign*clamp(fromMate,half*.04,half*(.50-.15*pressure));
 const level=clamp(Math.abs(mate.y),2.9*scale,4.6*scale);
 return {x,y:dir*(depth+(level-depth)*.55*pressure)};
}

function player(id){return {id,x:0,y:0,vx:0,vy:0,jump:0,jumpV:0,swing:-10,hand:'fore',shot:'drive'};}
export function createMatch(settings={...defaults},random=Math.random,practice=false){
 const s={settings,players:Array.from({length:4},(_,i)=>player(i)),phase:'ready',score:[0,0],server:0,receiver:2,
  right:[0,2],time:0,ball:null,rally:0,last:0,serviceFlight:false,plan:null,quality:null,feedback:'',event:0,swings:0,
  landing:null,gauge:0,gauges:{},lanes:[null,null],form:[{mode:'defence',front:null},{mode:'defence',front:null}]};
 // Singles (user 2026-11-30): players 1 and 3 sit out; the singles sidelines (5.18 of 6.10 m) bound play.
 const singles=()=>!!settings.singles,active=p=>!singles()||p.id===0||p.id===2;
 // Human seats (multiplayer, 12-02): settings.humans lists the players driven by people - [0] for single play,
 // [0, 2] for an online 1:1. Every other seat is AI. Player 0's behaviour is unchanged.
 const HUMANS=new Set(settings.humans??[0]),isHuman=id=>HUMANS.has(id);
 const half=()=>settings.width/2*(singles()?5.18/6.10:1),deep=()=>settings.length/2,scale=()=>deep()/6.7;
 // Rear court (12-04): behind about 4.1 m from the net a placed overhead is a drop, in front of it a cut.
 const rearLine=()=>4.1*deep()/6.7;
 const shortLine=()=>1.98*deep()/6.7,longLine=()=>(settings.singles?6.7:5.94)*deep()/6.7;
 function signal(msg){s.feedback=msg;s.event++;}
 function setup(){
  // Tutorial (12-01): a lesson - the player waits mid-court, the coach on the far side feeds the next shuttle.
  if(settings.tutorial){
   const me=s.players[0],coach=s.players[2];Object.assign(me,{x:0,y:-deep()*.55,vx:0,vy:0,jump:0,jumpV:0,swing:-10,strikeAt:-10,hit:null});
   Object.assign(coach,{x:0,y:deep()*.5,vx:0,vy:0});for(const q of [s.players[1],s.players[3]]){q.x=0;q.y=side(q.id)*(deep()+6);}
   s.phase='feed';s.ball=null;s.plan=null;s.pending=null;s.landing=null;s.serviceFlight=false;signal('다음 공 준비');return;
  }
  const serving=team(s.server),rightCourt=s.score[serving]%2===0;
  s.receiver=singles()?2-s.server:rightCourt?s.right[1-serving]:(s.right[1-serving]^1);
  for(const p of s.players){
   const servingOrReceiving=p.id===s.server||p.id===s.receiver;
   // Singles: server and receiver stand in the right court on an even server score, the left on odd.
   const serviceSide=(rightCourt?1:-1)*-side(p.id);
   p.x=servingOrReceiving?serviceSide*half()*.22:0;
   p.y=side(p.id)*deep()*(singles()?.72:servingOrReceiving?.375:.78);p.vx=p.vy=p.jump=p.jumpV=0;p.swing=p.strikeAt=-10;p.hit=null;p.jumpStroke=false;p.lag=null;
   if(!active(p)){p.x=0;p.y=side(p.id)*(deep()+6);}
  }
  s.form=[{mode:'defence',front:null},{mode:'defence',front:null}];s.roleClock=0;s.lanes=[null,null];s.landing=null;
  // AI serve wait is a setting (user 2026-12-01: 서브 시간 텀); the partner's serve stays quick.
  s.press=[freshPress(),freshPress()];
  s.phase='serve';s.deadline=s.time+(s.server>=2?(settings.serveWait??3.5):1.15);s.rally=0;s.quality=null;s.serviceFlight=false;s.plan=null;s.pending=null;
  followServer();signal(s.server===0?'내 서브 · 클릭하면 시작':s.receiver===0?'리시브 준비':s.server===1?'파트너 서브':'상대 서브');
 }
 function followServer(){const p=s.players[s.server];s.ball={x:p.x+.14*-side(p.id),y:p.y-side(p.id)*.94,z:1.10,vx:0,vy:0,vz:0};}
 // Opponent tier (aiTier) and, separately, the partner's tier (user 2026-12-01; set in AI practice).
 let aiTier=null,mateTier=null;const seatTier={};
 const tierFor=id=>seatTier[id]??(id===1?mateTier:aiTier);
 // Online doubles (user 12-06): a player who leaves mid-game is replaced by the AI at the given tier.
 function release(id,rank){if(!HUMANS.delete(id))return;seatTier[id]=tiers[rank]??aiTier;const p=s.players[id];if(p)p.dash=false;}
 // Reconnect (12-06): a player who dropped and came back within the grace time takes their seat back from the AI.
 function claim(id){if(HUMANS.has(id))return;HUMANS.add(id);const p=s.players[id];if(p)p.dash=false;}
 function start(rank=null,mateRank=rank){aiTier=tiers[rank]??null;if(practice&&aiTier)aiTier=practiceSkill(aiTier);s.aiSkill=aiTier;mateTier=tiers[mateRank]??aiTier;s.rank=aiTier&&!practice?rank:null;s.score=[0,0];s.gauge=0;s.gauges={};s.server=0;s.right=[0,2];s.lastShot=null;setup();}
 function point(winner,why){
  s.landing=null;
  if(s.lastShot?.trail)s.lastShot.trail.endedAt??=s.time;
  // 12-07: a lesson moves on sooner after a shuttle is down (0.55 s of match time, was 0.9 s).
  if(settings.tutorial){s.phase='point';s.deadline=s.time+.55;s.plan=null;s.ball=null;s.pending=null;signal(why);return;}
  s.score[winner]++;const serving=team(s.server);
  if(singles())s.server=winner*2;
  else if(winner===serving)s.right[winner]^=1;
  else s.server=s.score[winner]%2===0?s.right[winner]:(s.right[winner]^1);
  // Game to the target (AI practice: 11 / 15 / 21; ranked games always 21), two clear, capped.
  const target=practice?(settings.target??21):(settings.parkTarget===15?15:21),cap={11:15,15:21,21:30}[target]??30;
  s.phase=(s.score[winner]>=target&&s.score[winner]-s.score[1-winner]>=2)||s.score[winner]>=cap?'over':'point';
  signal((winner?'상대 득점':'우리 팀 득점')+' · '+why);s.deadline=s.time+1.25;s.plan=null;s.ball=null;s.pending=null;
 }
 const gearOf=id=>gearEffect(settings.gears?.[id]??(id===0?settings.gear:null));
 function reachable(p,b,assisted=isHuman(p.id)){
  const shot=s.lastShot;
  const defending=assisted&&isHuman(p.id)&&team(s.last)!==team(p.id)&&!s.serviceFlight
   &&(shot?.type==='smash'||(shot?.type==='drive'&&shot.speed>=60));
  const reach=assisted?1.43:1.23;
  const guard=defending?gearOf(p.id).reach:1;
  const lateral=defending?1.95*guard:reach,forward=defending?1.60*guard:reach/1.05;
  const behind=defending?.72:assisted?.54:.43,height=assisted?2.67:2.54;
  const dy=b.y-p.y;
  return side(p.id)*b.y>.04&&b.z>.12+p.jump*.55&&b.z<height+p.jump
   &&side(p.id)*dy<behind&&Math.hypot((b.x-p.x)/lateral,dy/forward)<1;
 }
 function forecast(feedReceiver=null){
  const b={...s.ball},receiving=1-team(s.last),options=[];
  const dt=1/120;
  s.landing=null;
  for(let t=dt;t<=7;t+=dt){
   const x=b.x,y=b.y,z=b.z;
   integrate(b,dt);
   if(y*b.y<=0&&y!==b.y&&z+(b.z-z)*y/(y-b.y)<COURT.net)break;
   if(b.z<=0){
    const f=z/(z-b.z);
    s.landing={x:x+(b.x-x)*f,y:y+(b.y-y)*f};
    break;
   }
   if(b.y*(receiving?1:-1)<.20||b.z>2.52||b.z<=.12)continue;
   options.push({x:b.x,y:b.y,z:b.z,vz:b.vz,at:s.time+t});
  }
  const F=s.form[receiving],lane=s.lanes[receiving],depth=Math.abs(s.landing?.y??0);
  const lifted=lifts.has(s.lastShot?.type);
  const deepLift=lifted&&F.mode==='attack'&&F.front!==null&&depth>=rotation.rear*scale();
  const midBall=depth>=rotation.front*scale()&&depth<=rotation.rear*scale();
  if(!s.serviceFlight&&!lifted&&(s.lastShot?.type==='drive'||midBall))Object.assign(F,{mode:'defence',front:null});
  const candidates=s.players.filter(p=>active(p)&&team(p.id)===receiving&&(!s.serviceFlight||p.id===s.receiver)&&(feedReceiver===null||p.id===feedReceiver));
  const best=candidates.map(p=>{
   let cost=Infinity,chosen=null,priority=Infinity;
   for(const b of options){
    const x=clamp(b.x,-half()-.25,half()+.25),y=side(p.id)*clamp(side(p.id)*b.y+.48,.34,deep()+.38);
    const dist=Math.hypot(x-p.x,y-p.y),time=b.at-s.time;
    const skill=isHuman(p.id)?null:tierFor(p.id);
    const travel=Math.max(0,time-(skill?.reaction??.10))*(isHuman(p.id)?4.65:skill?.speed??4.4);
    const fraction=dist>0?Math.min(1,travel/dist):1;
    const canReach=time>=(skill?.reaction??0)&&reachable({id:p.id,x:p.x+(x-p.x)*fraction,y:p.y+(y-p.y)*fraction,jump:0},b);
    const late=Math.max(0,dist-.76-travel);
    const mate=s.players[p.id^1];
    const rearBall=deepLift&&F.front!==p.id&&Math.abs(b.y)>=rotation.rear*scale();
    const partnerChannel=receiving===0&&!singles()&&!isHuman(1)&&!s.serviceFlight&&Math.abs(b.x)>half()*.42&&Math.abs(b.x-s.players[1].x)+.25<Math.abs(b.x-s.players[0].x);
    const inLane=F.mode==='defence'&&lane&&Math.abs(b.x-lane.x)<half()*.55;
    const zoneCost=inLane?(p.id===lane.id?0:1):duty(F,p,mate,b,scale());
    const order=canReach?(rearBall?0:1):2;
    const c=(partnerChannel&&p.id===0?1.5:0)+late*4+dist*.24+Math.abs(b.z-1.8)*.40+time*.19+zoneCost*.85;
    if(order<priority||order===priority&&c<cost){cost=c;priority=order;chosen={...b,standX:x,standY:y};}
   }
   return {id:p.id,cost,priority,chosen};
  }).filter(c=>c.chosen).sort((a,b)=>a.priority-b.priority||(a.cost-(isHuman(a.id)?.24:0))-(b.cost-(isHuman(b.id)?.24:0)));
  s.plan=best.length?{actor:best[0].id,target:best[0].chosen,human:best.find(c=>c.id===0)?.chosen,humans:Object.fromEntries(best.filter(c=>isHuman(c.id)).map(c=>[c.id,c.chosen]))}:null;
  // Lifted to: the player going back to hit is the rear attacker, the partner takes the net.
  if(s.plan&&F.mode==='attack'&&(F.front===null||
   deepLift&&F.front===s.plan.actor&&best[0].priority===1&&Math.abs(s.plan.target.y)>=rotation.rear*scale()))F.front=s.plan.actor^1;
  if(s.plan&&deepLift&&best[0].priority===0)s.plan.rearCover=true;
  if(s.plan && !isHuman(s.plan.actor) && tierFor(s.plan.actor)){
   const t=tierFor(s.plan.actor);
   // 12-01: a hard shot from close to the net (smash, push, drive) is harder to return - steeper, sooner.
   const sh=s.lastShot,from=sh&&s.players[sh.id]?.hit,hard={smash:1,push:.9,drive:.7}[sh?.type]??0;
   const close=from&&team(sh.id)===0?clamp((deep()-Math.abs(from.y))/(deep()-1.2),0,1):0,threat=close*hard*clamp(sh?.power??.7,.3,1);
   s.plan.moveAt=s.time+t.reaction+.06*threat;
   const kill=sh?.kill??0;
   s.plan.miss=random()<Math.max(t.miss+.15*threat,kill*(1.1-.2*t.placement));
  }
  if(lifted && s.plan?.actor>0 && !s.plan.miss){
   const athlete=s.players[s.plan.actor],dir=side(athlete.id);
   // Search the descending flight before the default, chest-height interception.
   // A player still running at the takeoff instant plays the grounded stroke instead.
   for(const b of options){
    if(b.at>s.plan.target.at)break;
    if(b.vz>=0||b.z<2.18||b.z>2.48||dir*b.y<rotation.rear*scale())continue;
    const backhand=(b.x-athlete.x)*-dir<-.65;
    const standX=clamp(b.x+dir*(backhand?-.32:.32),-half()-.25,half()+.25);
    const standY=dir*clamp(dir*b.y+.35,.34,deep()+.38);
    const tier=tierFor(athlete.id),approach=Math.hypot(standX-athlete.x,standY-athlete.y)/(tier?.speed??4.4);
    if(b.at-s.time-approach-(tier?.reaction??.10)<.40)continue;
    const attack=tier?.attack??.26;
    const roll=random();
    const variation=(roll-attack)/(1-attack);
    s.plan.overhead=roll<attack?'smash':variation<.35?'drop':variation<.58?'slice':'clear';
    s.plan.jumpSmash=s.plan.overhead==='smash'&&!backhand;
    s.plan.hand=backhand?'back':'fore';
    s.plan.target={...b,standX,standY};
    break;
   }
  }
 }
 function launch(id,type,target,hand,error=0,serve=false,power=.7,aim=1,boost=false,fx=null,feedReceiver=null){
  const p=s.players[id],b=s.ball;
  // Rally pressure (12-04): attacks from the same side build pressure; defenders' lifts come up shorter.
  if(!serve){fx??=pressure(id,type);power*=fx.power;target={...target,y:target.y*fx.depth};}
  const mapped={short:'serveShort',long:'serveLong',crossNet:'net',push:'drive'}[type]||type;
  const stretch=Math.hypot(b.x-p.x,b.y-p.y-.46);
  const quality=isHuman(id)&&!serve?contactQuality(error)*(1-.15*clamp((stretch-.50)/.72,0,1))*aim:1;
  // Shorten the intended landing before solving. Scaling a solved drop velocity
  // afterwards destroys the clearance it was selected for.
  const shaped=['drive','smash','slice','block','drop','clear'].includes(mapped);
  const targetWithTiming=shaped?target:{x:target.x,y:target.y*(.70+.30*quality)};
  const origin={...b,drag:COURT.drag};
  let v=shotVelocity(origin,targetWithTiming,mapped,shaped?power:power*quality,shaped?{quality,error:adjustedError(error)}:null);
  if(!shaped&&(v.prediction.netHeight??0)<1.58&&mapped!=='drop'){
   const loft=shotVelocity(origin,targetWithTiming,'block');
   if((loft.prediction.netHeight??0)>(v.prediction.netHeight??0))v=loft;
  }
  if(boost)v=boosted(origin,v,targetWithTiming,POWER_SHOT.smash);
  Object.assign(b,{vx:v.vx,vy:v.vy,vz:v.vz,drag:v.drag??COURT.drag,brake:v.brake??0,early:v.early??false,dir:v.dir??0});
  const hitterSide=team(id),shot=formationAfter(type,p,s.players[id^1],scale());
  // Remember the rear stroke's course through the opponent's reply and the flat exchange.
  const rearStroke=['smash','drop','slice','clear'].includes(type)&&Math.abs(p.y)>=rotation.rear*scale();
  if(rearStroke&&(type!=='clear'||s.lanes[hitterSide]?.id!==id)){
   const course=v.prediction.x;
   s.lanes[hitterSide]={id,x:Math.abs(course)>.2?clamp(course,-half(),half()):p.x*.5};
  }else if(!rearStroke&&(type!=='drive'||shot.mode==='attack'||s.lanes[hitterSide]?.id!==id))s.lanes[hitterSide]=null;
  // An AI that blocks follows its block in to the net; after the human's block the partner
  // waits side by side until the human steps in (or stays back).
  if(shot.mode==='transition'&&id!==0)Object.assign(shot,{mode:'attack',front:id});
  s.form[hitterSide]=shot;
  if(lifts.has(type)){
   const receiving=s.form[1-hitterSide];
   const front=receiving.mode==='attack'?receiving.front:null;
   s.form[1-hitterSide]={mode:'attack',front};
  }
  s.last=id;s.serviceFlight=serve;s.phase='rally';s.rally++;s.quality=isHuman(id)&&!serve?quality:null;
  Object.assign(p,{swing:s.time,strikeAt:s.time,shot:type,hand,hit:{x:b.x,y:b.y,z:b.z}});
  // seq: a running shot number, the one identity that survives being copied through online snapshots (12-04).
  s.shotSeq=(s.shotSeq??0)+1;
  s.lastShot={id,type,hand,power,speed:v.speed*3.6,angle:v.angle,error,at:s.time,boost,kill:fx?.kill??0,pressure:fx?.streak??0,seq:s.shotSeq};
  if(isHuman(id)&&!serve){
   const timing=gradeContact(error);
   let grade='GOOD';
   if(timing==='BAD'||quality<.60)grade='BAD';
   else if(timing==='PERFECT'&&quality>=.82)grade='PERFECT';
   s.lastShot.trail={grade,distance:0,sampled:0,endedAt:null,points:[{x:b.x,y:b.y,z:b.z}]};
  }
  forecast(feedReceiver);
  signal((id===0?'나':id===1?'파트너':'상대 '+(id-1))+' · '+shotNames[type]);
 }
 // Power shot: the same direction k times faster, then lowered step by step until it lands back near the planned
 // depth while still clearing the net - faster and harder, but a well-timed defence can still reach it.
 function boosted(origin,v,target,K){
  const fly=(k,vz,brake)=>{const q={...origin,vx:v.vx*k,vy:v.vy*k,vz,drag:v.drag??COURT.drag,brake,early:v.early??false,dir:v.dir??Math.sign(v.vy)};let net=Infinity;
   for(let i=0;i<1600&&q.z>0;i++){const y0=q.y;integrate(q,1/240);if(y0*q.y<=0&&y0!==q.y)net=q.z;}return {x:q.x,y:q.y,net};};
  const ok=r=>r.net>=COURT.net+.05&&Math.abs(r.y)<=Math.min(deep(),Math.abs(target.y)+.3)&&Math.abs(r.x)<=half();
  for(let k=K;k>=1.1-1e-9;k-=.05)for(let i=0;i<=24;i++){
   const vz=v.vz*k-i*.3;let brake=v.brake??0,r=fly(k,vz,brake);if(r.net<COURT.net+.05)break;
   // A braked stroke (drive) turns over sooner with a stronger brake, as the physics solver does.
   if(!ok(r)&&brake>0){let lo=brake,hi=brake+8;for(let n=0;n<18;n++){const m=(lo+hi)/2;if(Math.abs(fly(k,vz,m).y)>Math.abs(target.y))lo=m;else hi=m;}brake=hi;r=fly(k,vz,brake);}
   if(ok(r)){const vx=v.vx*k,vy=v.vy*k;return {...v,vx,vy,vz,brake,speed:Math.hypot(vx,vy,vz)};}
  }
  return v;
 }
 function serve(id,hand='fore',long=false,power=.7){
  const p=s.players[id],r=s.players[s.receiver],dir=-side(id);
  // Target the diagonal service box even if the human receiver has moved away.
  const rx=singles()?Math.sign((s.score[team(id)]%2===0?1:-1)*-side(r.id)):Math.sign((s.receiver===s.right[team(r.id)]?1:-1)*-side(r.id));
  const target={x:rx*half()*.45,y:dir*(long?longLine()-(1-power)*1.25-.1:shortLine()+.32+power*.55)};
  s.serviceSign=rx;followServer();launch(id,long?'long':'short',target,hand,0,true,power);
 }
 // Recent shuttle positions since the last hit (12-03): a swing that arrives a moment late - a keyboard release or
 // an online swing delayed by the network - can still meet the shuttle where the player saw it.
 const trace=[];
 function remember(b){
  if(trace.length&&trace.at(-1).shot!==s.lastShot)trace.length=0;
  trace.push({t:s.time,shot:s.lastShot,b:{...b}});
  while(trace.length&&trace[0].t<s.time-.32)trace.shift();
 }
 function rewind(p,back){
  for(let i=trace.length-1;i>=0;i--){const e=trace[i];if(e.t<s.time-back)break;if(e.shot===s.lastShot&&reachable(p,e.b))return e.b;}
  return null;
 }
 function contactSample(id=0,aheadTicks=12){
  const b={...s.ball};
  const p=s.players[id],incoming=team(s.last)!==team(id);
  let crossing;
  // A fast smash can enter and leave the extended reach within the swing wind-up.
  // Check the same fixed ticks used by the live match and strike at a real intermediate position.
  for(let i=1;i<=8;i++){
   integrate(b,1/120);
   if(i<8&&incoming&&reachable(p,b))crossing={ball:{...b},delay:i/120};
  }
  const normal={ball:b,delay:.065};
  if(!incoming||reachable(p,b))return normal;
  // A late release can still meet the real shuttle before it leaves arm's reach.
  if(reachable(p,s.ball))return {ball:s.ball,delay:0};
  if(crossing)return crossing;
  // Keep an early release briefly, only if the incoming shuttle actually enters reach.
  const ahead={...b};
  for(let i=1;i<=aheadTicks&&ahead.z>.12;i++){
   integrate(ahead,1/120);
   if(reachable(p,ahead))return {ball:ahead,delay:(8+i)/120};
  }
  return normal;
 }
 // Ideal contact time for the human (user 2026-12-01: meet a long drive early, mid-air). Standing near the planned
 // contact spot keeps the planned time (same cue as before); intercepting somewhere else, the shuttle's path is
 // scanned for the window it is inside the player's reach and the early-middle of that window is ideal.
 // Timing error of a stroke struck at strikeAt (+ late, - early): the same value grades the stroke and drives the
 // contact ring (timing()), so a ring that meets the target is graded PERFECT.
 // Sensitivity profile from the tutorial (12-01): the player's own average timing for this kind of stroke is taken
 // as their "on time", so a player who always swings a little late is not graded late every time.
 function timingError(p,strikeAt,type=null){
  const learned=p.id===0?(type&&settings.calib?.timing?.[strokeFamily(type)])??settings.calib?.timing?.all??0:0;
  return strikeAt-idealContact(p)-clamp(learned,-.12,.12)*.8;
 }
 function idealContact(p){
  const plan=s.plan?.humans?.[p.id]??(p.id===0?s.plan?.human:null);
  if(plan&&(plan.standX===undefined||Math.hypot(p.x-plan.standX,p.y-plan.standY)<.9))return plan.at;
  const b={...s.ball};let from=reachable(p,b)?p.reachFrom??s.time:null,to=null;
  for(let i=1;i<=96&&b.z>.05;i++){integrate(b,1/120);const r=reachable(p,b),t=s.time+i/120;if(r&&from===null)from=t;if(!r&&from!==null){to=t;break;}}
  if(from===null)return plan?.at??s.time+.065;
  to??=s.time+.8;
  return from+Math.min(.18,(to-from)*.45);
 }
 // Tutorial feed (12-01): the coach (player 2) sends the shuttle for one drill. pace 0..1 makes it faster.
 const FEEDS={
  smash:{type:'lift',y:.62,z:1.1,power:.7},clear:{type:'lift',y:.8,z:1.1,power:.8},drop:{type:'lift',y:.7,z:1.1,power:.75},
  cut:{type:'lift',y:.42,z:1.1,power:.62},push:{type:'block',y:.3,z:1.75,power:.85},
  // 12-04 lessons: defence = the coach smashes at varied courses.
  defence:{type:'smash',y:.5,z:2.6,power:.8,coachY:.45},
  drive:{type:'drive',y:.8,z:1.35,power:.35,ramp:.6},hairpin:{type:'net',y:.12,z:.7,power:.6,coachY:.25},
  under:{type:'drop',y:.25,z:2.3,power:.3,ramp:.6}};
 // Lessons (user 12-04): after the player's shot the coach - who never misses - plays the drill's return from
 // wherever the shuttle is: lifts for the overhead drills, smashes for defence, drives for drive, hairpins for
 // hairpin, drops for underarm. rally=false: hand-fed, one shot at a time (the first five drives, cuts, hairpins).
 const LESSON_RETURN={smash:'lift',clear:'lift',drop:'lift',cut:'lift',drive:'drive',hairpin:'net',under:'drop',defence:'smash'};
 function lesson(drill,rally){s.lesson=drill?{drill,rally:Boolean(rally)}:null;}
 function coachTarget(f){
  const lane=[-1,0,1][Math.floor(random()*3)],tx=clamp(lane*half()*.62+(random()-.5)*.4,-half()+.35,half()-.35);
  return {lane,x:tx,depth:clamp(f.y*(.82+.36*random()),.08,.98)};
 }
 // While the player's shot flies in a rally lesson, the coach runs to where it is going (6 m/s), so the course the
 // player chose is plain to see; the return then meets it there.
 function coachChase(dt){
  const L=s.lesson,b=s.ball,coach=s.players[2];
  if(!L?.rally||!b||team(s.last)!==0||b.y<0)return;
  const to=s.landing??b;
  move(coach,clamp(to.x,-half()-.2,half()+.2),clamp(to.y+.45,.6,deep()+.3),6,dt);
 }
 function coachReturn(){
  const L=s.lesson,b=s.ball,coach=s.players[2];
  if(!L?.rally||!b||s.pending||team(s.last)!==0||b.y<.05)return;
  // Meet it once it is well into the coach's court (or low by the net), coming down.
  let type=LESSON_RETURN[L.drill]??'lift';
  // Drives are met mid-court like a real drive exchange; the rest once past the service line, or low by the net.
  const deepEnough=type==='drive'?b.y>deep()*.45:b.y>1.6;
  if(!(b.vz<0&&((b.z<2.4&&deepEnough)||b.z<.9)))return;
  if(type==='smash'&&b.z<2)type='drive';
  const f=FEEDS[L.drill]??FEEDS.clear,t=coachTarget(f);
  coach.x=b.x;coach.y=b.y+.35;s.feedCourse=t;
  launch(2,type,{x:t.x,y:-deep()*t.depth},'fore',0,false,clamp(f.power+.1,0,1));
 }
 function feed(drill,pace=0){
  const f=FEEDS[drill]??FEEDS.clear,coach=s.players[2],me=s.players[0];
  // 12-02: every feed goes to a random course - left, centre or right - at a slightly random depth, from a random
  // spot on the coach's side, so each drill is practised from different places.
  coach.x=(random()-.5)*half()*.9;coach.y=f.coachY!==undefined?deep()*f.coachY+.6:deep()*(.4+.2*random());
  s.ball={x:coach.x+.2,y:coach.y-.4,z:f.z,vx:0,vy:0,vz:0};s.phase='rally';s.serviceFlight=false;s.pending=null;
  const lane=[-1,0,1][Math.floor(random()*3)],tx=clamp(lane*half()*.62+(random()-.5)*.4,-half()+.35,half()-.35);
  const ty=clamp(f.y*(.82+.36*random()),.08,.98);
  s.feedCourse={lane,x:tx,depth:ty};
  launch(2,f.type,{x:tx,y:-deep()*ty},'fore',0,false,clamp(f.power+(f.ramp??.15)*pace,0,1),1,false,null,0);
  signal('코치 · '+shotNames[f.type]);
 }
 function preview(points,seconds,projected,id=0){
  const b=s.ball,p=s.players[id];
  if(!b)return null;
  const contact=projected??(s.phase==='rally'?contactSample(id).ball:b);
  const g=(settings.view==='third'?readFlick:readSwing)(points,seconds,contact.z,Math.abs(contact.y)<shortLine()&&Math.abs(p.y)<shortLine()+.48,b.z);
  if(s.phase==='serve')g.type=g.dy< -25?'long':'short';
  return g;
 }
 function swing(hand,points,seconds,view={}){
  if(!['serve','rally'].includes(s.phase)||s.pending)return;
  // view.id: which human swings (default 0). view.at: the match time the swing was made on the player's screen
  // (online play) - timing is judged from it, up to 0.2 s back, so network delay does not turn PERFECT into LATE.
  // Keyboard swings look a little further ahead and back than mouse swings (user 12-03: keyboard players timing it
  // right were missing). view.lookback (online) adds the network delay, up to 0.3 s.
  const fin=(v,fb=0)=>Number.isFinite(v)?v:fb;
  const id=view.id??0,p=s.players[id],b=s.ball;
  if(!p||!b)return;
  const sample=s.phase==='rally'?contactSample(id,view.force?24:12):{ball:b,delay:0};
  let projected=sample.ball;const t0=Number.isFinite(view.at)?clamp(view.at,s.time-.2,s.time):s.time;
  if(s.phase==='rally'&&team(s.last)!==team(id)&&!reachable(p,projected)&&!reachable(p,b)){
   const back=clamp((Number.isFinite(view.lookback)?view.lookback:view.force?.12:.06)*gearOf(id).lookback,0,.32),seen=rewind(p,back);
   // Meet the shuttle where it was: it goes back to that point and is struck now.
   if(seen){Object.assign(b,seen);projected=b;sample.ball=b;sample.delay=0;}
  }
  // view.force = {type, power, aim}: a keyboard shot - the stroke is chosen by key, not read from a gesture.
  // QA-07: guard against non-finite inputs (NaN/Infinity) so bad caller data can never poison ball velocity.
  const f=view.force,front=Math.abs(projected.y)<shortLine()&&Math.abs(p.y)<shortLine()+.48;
  const fAim=f?clamp(fin(f.aim,0),-1,1):0,fPow=f?clamp(fin(f.power,.7),0,1):0;
  const safePts=Array.isArray(points)&&points.length?points.map(q=>({x:fin(q?.x,0),y:fin(q?.y,0),t:fin(q?.t,0)})):[{x:0,y:0,t:0}];
  const g=f?{type:s.phase==='serve'?(f.type==='long'?'long':'short'):keyShot(f.type,projected.z,front,b.z,fAim,Math.abs(p.y)>rearLine()),power:fPow,aim:fAim,
   dx:fAim||(f.type==='crossNet'?1:.001),dy:0,distance:60,curve:false,keyboard:true,lane:Boolean(f.lane)}:preview(safePts,Math.max(.001,fin(seconds,.1)),projected,id);
  if(!g)return;
  g.power=clamp(fin(g.power,.7),0,1);g.aim=clamp(fin(g.aim,0),-1,1);g.dx=fin(g.dx,.001)||.001;
  p.aim=g.aim;p.cutSign=Math.sign(g.dx)||1;
  if(s.phase==='serve'){if(s.server===id){s.swings++;serve(id,hand,g.type==='long',g.power);}return;}
  p.swing=s.time;p.strikeAt=t0+.065;p.hand=hand;p.shot=g.type;p.hit=null;s.swings++;
  if(team(s.last)===team(id)||s.serviceFlight&&s.receiver!==id||!reachable(p,projected)&&!reachable(p,b)){if(id===0)signal(team(s.last)===0?'상대 코트로 넘어가는 중':s.serviceFlight&&s.receiver!==0?'파트너 리시브':'헛스윙 · 콕 가까이 이동');return;}
  p.hit={x:projected.x,y:projected.y,z:projected.z};
  const error=timingError(p,p.strikeAt,g.type);
  // Keyboard (user 12-04): power from the timing and the reach - within 0.04 s of the ideal moment and with the
  // shuttle at a comfortable distance from the body (about 0.75 m) is full power; it falls off to 45% by 0.26 s early
  // or late, and by up to 30% more when the shuttle is too close or at full stretch.
  if(f?.auto){
   g.power=clamp(GRADE_EFFECT[gradeFive(error,gearOf(id).window)].power,.3,1);
  }
  p.strikeAt=s.time+sample.delay;
  s.pending={id,hand,g,at:p.strikeAt,error,centre:view.distance};
  if(sample.delay===0)strike();
 }
 // Course by lane (user drawing 12-04), seen from the hitter: left = between the left opponent and the left side line,
 // middle = between the two opponents, right = between the right opponent and the right side line. Opponents standing
 // one behind the other (or a single opponent) give the plain left / middle / right of the court.
 function laneX(id,lane){
  const dir=-side(id),H=half(),opp=s.players.filter(q=>active(q)&&team(q.id)!==team(id)).map(q=>q.x*dir).sort((a,b)=>a-b);
  const L=opp[0]??0,R=opp.at(-1)??0;
  // Singles (user 12-04): always the court's left / middle / right, whatever the one opponent does.
  const t=singles()||!opp.length||R-L<.9?lane*H*.62:lane<0?(L-H)/2:lane>0?(R+H)/2:(L+R)/2;
  return clamp(t,-H+.08,H-.08)*dir;
 }
 // ---- Rally pressure (user 12-04) ----
 // Attacking from the same side again (or from the middle) builds the attacker's streak: the defender's lifts come up
 // shorter and the defender mishits a little more the longer they only defend. Making the attacker hit from the left
 // and the right in turn breaks the streak and wears the attack down (less pace and bite). Mixing smashes and drops
 // shakes the defence too. Every attack carries a kill chance by how close to the net it is struck - about 95% at the
 // net, 65% from mid-court with a smash or push, less further back - which the defender beats with good timing (humans)
 // or by level (AI).
 const ATTACKS=new Set(['smash','push','drive','drop','slice']),OVERHEAD=new Set(['smash','drop','slice']);
 function freshPress(){return {lane:null,streak:0,swing:0,mix:0,last:null,defend:0};}
 function pressure(id,type){
  if(settings.tutorial||!s.press)return {power:1,depth:1,mishit:0,kill:0,streak:0};
  const T=team(id),P=s.press[T],O=s.press[1-T],p=s.players[id],dir=-side(id),H=half(),b=s.ball;
  const hx=p.x*dir,lane=hx<-H/3?-1:hx>H/3?1:0;
  if(ATTACKS.has(type)){
   if(P.lane===null||lane===0||P.lane===0||lane===P.lane){P.streak++;P.swing=Math.max(0,P.swing-1);}
   else{P.swing++;P.streak=Math.max(0,P.streak-1);}
   if(OVERHEAD.has(type)&&OVERHEAD.has(P.last))P.mix=(type==='smash')!==(P.last==='smash')?Math.min(4,P.mix+1):Math.max(0,P.mix-1);
   P.lane=lane;P.last=type;P.defend=0;
   // The other side's attack is over.
   Object.assign(O,{streak:0,swing:0,mix:0,lane:null,last:null});
   const kill=clamp(killChance(Math.abs(b.y),type)*(1+.06*Math.min(P.streak,5))*(1-.12*Math.min(P.swing,4)),0,.97);
   return {power:1-.07*Math.min(P.swing,4),depth:1,mishit:0,kill,streak:P.streak};
  }
  // A defensive or neutral shot: lifts and blocks come up shorter under the attacker's streak and mix; the longer this
  // side only defends, the likelier a mishit.
  P.defend++;
  return {power:1,depth:clamp(1-.06*Math.min(O.streak,5)-.04*O.mix,.62,1),mishit:.025*Math.min(P.defend,6)+.05*O.mix,kill:0,streak:0};
 }
 // Course pressed a moment after the shot key (user 12-04): until the stroke actually meets the shuttle, the keyboard
 // course can still change; at the net it also switches between the straight and the cross-court hairpin.
 function aimShot(id,lane){
  const P=s.pending;if(!P||(P.id??0)!==id||!P.g.keyboard)return false;
  const g=P.g;g.aim=Number.isFinite(lane)?clamp(lane,-1,1):0;g.dx=g.aim||.001;s.players[id].aim=g.aim;
  if(g.type==='net'&&g.aim)g.type='crossNet';else if(g.type==='crossNet'&&!g.aim)g.type='net';
  return true;
 }
 function strike(){
  const {id=0,hand,g,error,centre}=s.pending,p=s.players[id],b=s.ball,aim=focusFactor(centre),dir=-side(id);s.pending=null;
  if(team(s.last)===team(id)||!reachable(p,b)){p.hit=null;if(id===0)signal('헛스윙 · 타점에 닿지 않았습니다');return;}
  // Hit zone (user drawing 12-01): right = forehand, left = backhand; contact in FRONT of the body hits hard with
  // a good angle, contact BEHIND the body means the player was pushed - even a clean hit comes out short.
  const fwd=(b.y-p.y)*dir,zone=fwd>=0?clamp(fwd/1.1,0,1):-clamp(-fwd/.5,0,1),pushed=zone<-.15;
  let x=g.lane?laneX(id,g.aim):b.x+dir*g.aim*half()*1.42*(zone>0?1+.2*zone:1-.25*Math.min(1,-zone));
  // Five grades (user 12-04), human strokes only. Keyboard power already carries the grade; a mouse swing keeps its
  // own power and loses a little off-time. A mishit (chance by grade, never on PERFECT) wanders off the chosen course
  // and comes off short and soft.
  const gear=gearOf(id),graded=isHuman(id)?gradeFive(error,gear.window):'PERFECT',effect=GRADE_EFFECT[graded];
  // Rally pressure on this stroke (12-04): under a long attack a defender mishits more (never on PERFECT).
  const incoming=s.lastShot,fx=pressure(id,g.type);
  const mishit=isHuman(id)&&random()<effect.mishit*gear.mishit+(graded==='PERFECT'?0:fx.mishit);
  if(g.type==='crossNet')x=b.x+dir*Math.sign(g.dx)*half()*(.8+Math.abs(g.aim)*.75);
  // The chosen course stays inside the lines. Aimed right at the edge (|aim| > 0.85) with the timing badly off
  // (EARLY / LATE), it can carry up to 0.4 m out; a mishit then wanders from there and can go out too (12-04: no invisible
  // side wall).
  {const wild=graded!=='EARLY'&&graded!=='LATE'?0:.4*clamp((Math.abs(g.aim)-.85)/.15,0,1),edge=half()-.08+wild;x=clamp(x,-edge,edge);}
  if(mishit)x+=(random()-.5)*half()*1.1;
  const timingPower=g.keyboard?1:.6+.4*effect.power;
  let power=Math.min(1,g.power*(zone>0&&['smash','drive','push'].includes(g.type)?1+.08*zone:1))*timingPower*(mishit?.85:1);
  // Footwork (user 12-04): the closer the player's feet are to the spot under the contact, the more power and pace -
  // within 0.55 m is full, 1.45 m away costs 22%. Same for keyboard, mouse and touch, offline and online.
  if(isHuman(id)){const foot=Math.hypot(b.x-p.x,b.y-p.y);power*=.78+.22*clamp(1-Math.max(0,foot-.55)/.9,0,1);}
  // Racket power: a power frame pulls every shot toward full power; a light defensive frame gives a little away.
  if(isHuman(id))power=gear.power>0?power+(1-power)*.3*gear.power:power*(1+.12*gear.power);
  // Landing past the net (user 2026-11-28), in metres on a 6.7 m half court. Power and a clean
  // impact spread every stroke over its whole range from any contact position:
  // smash / clear 4-6, drop 1-2, drive 3-6 (4-6 from below the tape), attacking cut 1-3.5,
  // defensive cut 1-3. A weak or mistimed stroke lands at the short end.
  const impact=(.35+.65*clamp((contactQuality(error)-.58)/.42,0,1))*aim;
  const span=(near,far,amount)=>(near+(far-near)*clamp(amount,0,1)*impact)/6.7;
  // Push (third person): a flat downward push from the net into the mid court, 2.5-4.5 m.
  const depth={push:span(2.5,4.5,power),net:.11+.10*power,crossNet:.12+.12*power,lift:.57+.38*power,
   smash:span(4,6,(power-smashThreshold)/(1-smashThreshold)),clear:span(4,6,power),drop:span(1,2,power/smashThreshold),
   drive:span(b.z<COURT.net+.05?4:3,6,power),
   // The smallest semicircle the game reads as a cut is about 20% power.
   slice:span(1,3.5,(power-.2)/.8),block:span(1,3,(power-.2)/.8)}[g.type]*(pushed&&['clear','lift','smash','drive','push'].includes(g.type)?1-.3*Math.min(1,-zone):1)
   *(mishit?.74+.14*random():1);
  // Power gauge (third person, user 2026-11-30): smash and drive timing fills it (BAD a little, GOOD more,
  // PERFECT most); when full, the next smash is a power shot and empties it.
  const gauge=id===0?s.gauge:(s.gauges[id]??0);
  const gauged=settings.view==='third'&&['smash','drive'].includes(g.type),powerShot=gauged&&g.type==='smash'&&gauge>=100;
  // 12-04: no invisible side wall - the target is where the stroke really goes. Chosen lanes stay just inside the lines
  // (laneX); a mishit, a wild angle or a cross-court hairpin from the edge can now land out.
  launch(id,g.type,{x:clamp(x,-half()-1.2,half()+1.2),y:dir*deep()*depth},hand,error,false,power,aim,powerShot,fx);
  // Returning a killing attack (12-04): good timing saves it more often; otherwise the return dies in the net or short.
  if(isHuman(id)&&incoming?.kill&&team(incoming.id)!==team(id)){
   const beaten=random()<incoming.kill*({PERFECT:.35,GOOD:.6,BAD:.6,EARLY:.9,LATE:.9}[graded]??.6);
   if(beaten){const B=s.ball;B.vx*=.4;B.vy*=.4;B.vz=Math.min(B.vz*.4,.6);s.lastShot.mishit=true;s.lastShot.beaten=true;}
  }
  // The in-front bonus only shapes the flight; the shot keeps the swing's own power for the HUD and the gauge.
  s.lastShot.centre=Number.isFinite(centre)?centre:null;s.lastShot.pushed=pushed;s.lastShot.power=g.power;
  if(isHuman(id)){s.lastShot.grade=graded;s.lastShot.mishit=mishit;}
  const setGauge=v=>{if(id===0)s.gauge=v;else s.gauges[id]=v;};
  if(powerShot){setGauge(0);signal('POWER '+shotNames[g.type]+'!');}
  else if(gauged)setGauge(Math.min(100,gauge+effect.gauge));
 }
 function move(p,x,y,speed,dt){
  const dx=x-p.x,dy=y-p.y,n=Math.hypot(dx,dy),step=Math.min(n,speed*dt);
  p.vx=n>1e-5?dx/n*step/dt:0;p.vy=n>1e-5?dy/n*step/dt:0;p.x+=p.vx*dt;p.y+=p.vy*dt;
 }
 function jump(id=0){const p=s.players[id];if(['serve','rally'].includes(s.phase)&&p.jump<=0)p.jumpV=3.65;}
 function tick(dt,input={},others={}){
  if(!Number.isFinite(dt)||dt<=0)return;
  if(s.phase==='ready'||s.phase==='over')return;s.time+=dt;
  if(s.phase==='point'){if(s.time>=s.deadline)setup();return;}
  // input.boost: dash (user 2026-12-01, double-tap a direction) - a short burst of extra speed.
  // others: {id: input} for the other human seats (online play); input is in court coordinates.
  const p=s.players[0];
  for(const id of HUMANS){
   const q=s.players[id];
   if(s.phase==='serve'&&(id===s.server||id===s.receiver)){q.vx=q.vy=q.jump=q.jumpV=0;continue;}
   const inp=id===0?(input??{}):(others?.[id]??{}),dx=Number.isFinite(inp.x)?inp.x:0,dy=Number.isFinite(inp.y)?inp.y:0,n=Math.max(1,Math.hypot(dx,dy)),boost=Number.isFinite(inp.boost)?clamp(inp.boost,1,2.5):1,sd=side(id);
   const shoes=gearOf(id);   // shoes: side-to-side and front-back pace
   let x=clamp(q.x+dx/n*4.65*boost*shoes.lateral*dt,-half()-.36,half()+.36),y=q.y+dy/n*4.65*boost*shoes.forward*dt;
   y=sd<0?clamp(y,-deep()-.43,-.35):clamp(y,.35,deep()+.43);
   move(q,x,y,5*boost,dt);q.dash=boost>1;q.jumpV-=9.81*dt;q.jump=Math.max(0,q.jump+q.jumpV*dt);if(!q.jump)q.jumpV=0;
  }
  if(s.phase==='feed')return;
  if(s.phase==='serve'){followServer();if(!isHuman(s.server)&&s.time>s.deadline)serve(s.server,'back',random()<.28);return;}
  const b=s.ball,old={...b};integrate(b,dt);remember(b);
  const trail=s.lastShot?.trail;
  if(old.y*b.y<=0&&old.y!==b.y){const u=old.y/(old.y-b.y);if(old.z+(b.z-old.z)*u<1.524){recordImpactTrail(trail,old,b,s.time,u);point(1-team(s.last),'네트');return;}}
  if(b.z<=0){
   const k=old.z/(old.z-b.z),lx=old.x+(b.x-old.x)*k,ly=old.y+(b.y-old.y)*k;
   const legal=Math.abs(lx)<=half()+.02&&Math.abs(ly)<=deep()+.02&&ly*side(s.last)<0&&(!s.serviceFlight||(lx*s.serviceSign>=-.02&&Math.abs(ly)>=shortLine()-.02&&Math.abs(ly)<=longLine()+.02));
   recordImpactTrail(trail,old,b,s.time,k);
   point(legal?team(s.last):1-team(s.last),legal?'코트 안 착지':'아웃');return;
  }
  recordImpactTrail(trail,old,b,s.time);
  // When the shuttle entered the human's reach (for idealContact).
  for(const id of HUMANS){const q=s.players[id],inReach=team(s.last)!==team(id)&&reachable(q,b);if(inReach&&!q.wasInReach)q.reachFrom=s.time;q.wasInReach=inReach;}
  if(s.pending&&s.time+1e-9>=s.pending.at){const who=s.pending.id??0;strike();if(s.last===who)return;}
  if(settings.tutorial){coachChase(dt);coachReturn();}
  // The human moves freely; the partner reads where the human actually is. Stepping in to the
  // net makes the human the front player (partner drops back); retreating deep hands the net back.
  const F=s.form[0],d=Math.abs(p.y),k=scale();
  // A front player standing a little deep has not overtaken the rear attacker.
  const rearAttacking=F.front===0&&s.lanes[0]?.id===1;
  const rearBoundary=rearAttacking?Math.max(rotation.rear*k+.1,Math.abs(s.players[1].y)+.35*k):rotation.rear*k+.1;
  const wantFront=F.mode==='transition'?d<rotation.front*k:F.mode==='attack'&&F.front!==null?(F.front===0?d<rearBoundary:d<rotation.front*k-.2):null;
  if(wantFront!==null&&(F.mode==='transition'||wantFront!==(F.front===0))&&s.plan?.actor!==1){
   s.roleClock+=dt;
   if(s.roleClock>.25){s.form[0]={mode:'attack',front:wantFront?0:1};s.roleClock=0;}
  }else s.roleClock=0;
  // Use the opponent's projected contact on our outgoing flight, then their actual contact on the return.
  const attackX=s.last>=2?s.players[s.last].hit?.x:s.plan?.target?.x;
  for(const a of s.players){   // seat 0 too: online, a player who left is played by the AI (release)
   if(!active(a)||settings.tutorial||isHuman(a.id))continue;   // the tutorial coach only feeds; humans move themselves
   const same=team(a.id)===0,dir=side(a.id),other=s.players[a.id^1],respond=s.plan?.actor===a.id;
   // Singles: the lone player recovers to the middle of its half, leaning toward the shuttle.
   const home=singles()?{x:clamp((attackX??b.x)*.22,-half()*.4,half()*.4),y:dir*deep()*.5}:homeSpot(s.form[team(a.id)],a,other,b,half(),scale(),a.id===1,attackX??b.x,input.viewX??0,s.lanes[team(a.id)]);
   const late=respond&&s.time>s.plan.target.at+.045&&dir*b.y>.2;
   // 12-04 (user): the AI partner does not shadow every step of the human. Its home spot is re-read every 0.3 s and
   // only followed when it moved more than 0.35 m, so it settles into position a beat later, like a real partner.
   let homeX=home.x,homeY=home.y;
   if(a.id===1&&!singles()&&!respond&&!settings.tutorial){
    const L=a.lag;
    if(!L||s.time-L.at>=.3){if(!L||Math.hypot(home.x-L.x,home.y-L.y)>.35)a.lag={x:home.x,y:home.y,at:s.time};else L.at=s.time;}
    homeX=a.lag.x;homeY=a.lag.y;
   }else a.lag=null;
   const tx=late?clamp(b.x,-half()-.25,half()+.25):respond?s.plan.target.standX:homeX;
   const ty=late?dir*clamp(dir*b.y+.48,.34,deep()+.38):respond?s.plan.target.standY:homeY;
   const skill=tierFor(a.id);
   const moving=!(respond&&s.time<s.plan.moveAt);
   move(a,tx,ty,moving?(respond?(skill?.speed??4.4):(skill?.speed??4.4)*.60):0,dt);
   if(!respond||!moving||s.time<s.plan.target.at-(s.plan.overhead?0:.045)||!reachable(a,b)||same&&s.pending)continue;
   if(s.plan.miss)continue;
   if(same&&!s.serviceFlight&&!s.plan.rearCover&&Math.abs(b.x-p.x)<=Math.abs(b.x-a.x)+.15&&reachable(p,b,false)&&s.time<s.plan.target.at+.18)continue;
   const t=random(),underAttack=s.lastShot?.type==='smash';
   let type=b.z>2.0&&t<(skill?.attack??.26)?'smash':Math.abs(b.y)<shortLine()&&t<.38?'net':b.z<1.48?'lift':t<.46?'drive':t<.65?'drop':'clear';
   if(s.plan.overhead&&b.z>=2)type=s.plan.overhead;
   else if(underAttack&&b.z<overheadHeight&&t<.55)type='block';
   else if(type==='drop'&&b.z>=overheadHeight&&Math.abs(b.y)>=shortLine())type='slice';
   const humanLane=p.x*.65+(random()-.5)*half()*.88;
   let destX=!same&&random()<.63?humanLane:(random()-.5)*half()*1.65;   // half() is the singles width in singles
   // 12-01: at every tier a fair share of the opponents' shots comes to the human (all of them in singles); more
   // skill places it better AROUND the human - still in reach - instead of into gaps away from them.
   const toHuman=!same&&(singles()||random()<.62);
   if(toHuman){const reach=.35+.95*(skill?.placement??.4);destX=clamp(p.x+(random()<.5?-1:1)*reach*(.4+.6*random()),-half()+.2,half()-.2);}
   else if(skill){
    const defenders=(same?s.players.slice(2):s.players.slice(0,2)).filter(active);
    if(random()<skill.placement){
     const edges=[-half()+.24,0,half()-.24];
     const gap=x=>Math.min(...defenders.map(q=>Math.hypot(x-q.x,(-dir*deep()*.65-q.y)*.40)));
     destX=edges.reduce((best,x)=>gap(x)>gap(best)?x:best);
    }else destX=destX*skill.placement+defenders[0].x*(1-skill.placement);
   }
   const cpuPower=type==='smash'?.62+.37*(skill?.attack??.35):.40+.47*(skill?.placement??.5);
   const depth={net:.16,drop:.21,smash:.83,drive:.65,lift:.88,clear:.89,block:.24,slice:.30}[type];
   a.jumpStroke=type==='smash'&&!!s.plan.jumpSmash;
   const hand=s.plan.overhead&&b.z>=2?s.plan.hand:(b.x-a.x)*-dir<0?'back':'fore';
   launch(a.id,type,{x:clamp(destX,-half()+.12,half()-.12),y:-dir*deep()*depth},hand,0,false,cpuPower);break;
  }
 }
 function resize(w,l){const rx=w/settings.width,ry=l/settings.length;settings.width=w;settings.length=l;
  if(s.lastShot?.trail&&(rx!==1||ry!==1))delete s.lastShot.trail;
  for(const q of [...s.players,...(s.ball?[s.ball]:[])]){q.x*=rx;q.y*=ry;if('vx' in q){q.vx*=rx;q.vy*=ry;}}
  for(const lane of s.lanes)if(lane)lane.x*=rx;
  if(s.phase==='rally')forecast();
 }
 return {s,start,tick,jump,swing,preview,resize,reachable,feed,lesson,aimShot,isHuman,release,claim,timing:()=>s.plan?.human?timingError(s.players[0],s.time+.065):null,grade:gradeContact};
}
