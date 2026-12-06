// Third-person racket animation and the mouse gesture tracker used to select a shot.
import {CONFIG} from './config.js';

// Metres from the toy's upper chest to the centre of its floating racket hand.
export const GRIP_REACH = .48;
export const GRIP_CLEARANCE = .36;
// Ease into both ends of the floating hand's envelope measured from the upper chest.
export function floatGrip(v){
  const radius=Math.hypot(v.x,v.y,v.z);
  if(radius<1e-8){v.x=0;v.y=0;v.z=-GRIP_CLEARANCE;return;}
  const scale=gripReachScale(radius);
  v.x*=scale;v.y*=scale;v.z*=scale;
}
function gripReachScale(radius){
  const edge=GRIP_REACH-.04;
  if(radius<GRIP_CLEARANCE+.025){
    return (GRIP_CLEARANCE+.025*Math.exp((radius-GRIP_CLEARANCE-.025)/.025))/radius;
  }
  return radius>edge ? (GRIP_REACH-.04*Math.exp(-(radius-edge)/.04))/radius : 1;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = v => { const u=clamp(v,0,1); return u*u*(3-2*u); };
const nearestAngle = (a, from) => from + Math.atan2(Math.sin(a-from),Math.cos(a-from));
const channels = ['x','y','z','heading','elevation','roll','twist'];
// Ready stance as in the Wii Sports Tennis reference (user choice 12-03, replacing the earlier drawn stance across
// the body): the racket held up beside the body on the right, strings to the camera behind - the same pose the
// racket tracks a mid-height shuttle with (WII.trackHigh).
export const READY = {x:.403,y:-.02,z:-.119,heading:.125,elevation:.177,roll:-2.882,twist:0};
// Seconds to blend from the ready stance into tracking once a shuttle is coming to us, and back.
export const FOLLOW_IN=.12, FOLLOW_OUT=.4;
// Follow-through timing (s after the impact), traced from the user's Wii Sports Tennis reference (12-03, video
// uLHEfbE7hds 30.6-32.6 s and 34.3-36.0 s): the racket sweeps across to high on the far side by 0.17 s, wraps
// round by the head until 0.40 s, drops to a level hold low on the far side at 0.60 s, holds it to 1.10 s and
// comes back over the top in about 0.17 s. Net touches stay short.
export const FOLLOW_TIME=.60, HOLD_TIME=.50, FOLLOW_SHORT=.16, HOLD_SHORT=.12, RECOVER_TIME=.133;
// Earliest moment (s after the impact) the next incoming shuttle may cut the follow-through short.
export const CUT_AFTER=.30;
// Short-stroke finish (forehand; mirrored for the backhand).
export const FINISH={short:{x:.22,y:-.08,z:-.26,heading:.36,elevation:.23,roll:.21}};
// Poses fitted frame by frame to the reference's projected racket (head-radius units from the head, shaft angle),
// seen through this game's camera, for a forehand: [x, y, z, heading, elevation, roll] in racket space; the
// timed tables start with t (s). Mirrored in x, heading and roll for the backhand side.
const WII={
  follow:[[0.134,-0.388,0.121,0.088,-0.626,0.603,2.81],[0.167,-0.399,0.13,0.036,-1.038,1.063,2.39],[0.2,-0.41,0.086,0.04,-0.81,1.184,2.561],[0.233,-0.414,0.049,0.048,-0.548,1.363,2.766],[0.267,-0.416,0.048,0.031,0.096,1.015,-2.941],[0.3,-0.411,0.086,0.005,0.176,0.649,-2.804],[0.334,-0.402,0.12,-0.017,0.204,0.367,-2.613],[0.366,-0.384,0.166,-0.054,0.173,0.07,-2.591],[0.4,-0.322,0.256,-0.102,0.048,-0.32,-2.333],[0.433,-0.325,0.134,-0.049,-0.066,-0.469,-2.61],[0.467,-0.355,0.042,-0.084,-0.28,-0.569,1.833],[0.5,-0.354,0.006,-0.064,-0.487,-0.593,1.825],[0.534,-0.347,-0.087,-0.054,-0.689,-0.52,2.063],[0.567,-0.354,-0.136,-0.024,-0.81,-0.417,2.398]],
  hold:[[-0.366,-0.158,-0.01,-0.902,-0.244,-2.686],[-0.359,-0.198,0.008,-0.882,-0.311,-2.743]],
  recover:[[0.033,-0.344,-0.118,-0.028,-0.897,0.075,-2.961],[0.067,-0.296,-0.074,-0.054,-0.701,0.315,-2.756],[0.1,-0.176,-0.027,-0.088,-0.488,0.624,-1.971],[0.133,0.174,0.036,-0.103,-0.029,0.893,-1.874]],
  trackHigh:[0.403,-0.02,-0.119,0.125,0.177,-2.882],
  trackLow:[0.339,-0.226,0.103,1.193,0.355,-2.146],
  backMid:[0.273,-0.253,0.197,1.623,0.153,-2.052],
  backHigh:[0.408,-0.011,0.041,2.912,0.731,-0.576],
  // 0.08 s after the impact the racket passes level through the front of the body (hidden behind it in the reference).
  cross:[0.08,-0.186,-0.157,-0.265,-0.1,-0.01,0],
};
// Contact shapes from the motion lab (user 12-06/07, motion-lab/club): the shaft direction at the impact for a
// forehand in racket space (+X right, +Y up, -Z forward; mirrored for the backhand) and the side the strings face.
// Smash: the racket leans 25 deg forward and 10 deg out over the racket shoulder; clear, drop and cut: upright
// (10 deg out) so the strings meet the shuttle straight above; hairpin: lying flat, out to the right and toward
// the net; underhand lift: low in front-right with the strings open, then the swing rises straight
// up from there. The string centre still sits on the real contact point.
const OUT=10*Math.PI/180,LEAN=25*Math.PI/180;
const LAB={
  smash:{shaft:[Math.sin(OUT),Math.cos(LEAN)*Math.cos(OUT),-Math.sin(LEAN)*Math.cos(OUT)],face:[0,0,-1],turn:true},
  clear:{shaft:[Math.sin(OUT),Math.cos(OUT),0],face:[0,0,-1],turn:true},
  drop:{shaft:[Math.sin(OUT),Math.cos(OUT),0],face:[0,0,-1],turn:true},
  slice:{shaft:[Math.sin(OUT),Math.cos(OUT),0],face:[0,0,-1],turn:true},
  net:{shaft:[.82,0,-.57],face:[0,1,0],flat:true},
  crossNet:{shaft:[.82,0,-.57],face:[0,1,0],flat:true},
  lift:{shaft:[.6,-.15,-.78],face:[0,1,0],rise:true},
};
// Underhand follow-through: [t after the impact, hand, shaft] - up in front to head height, then held briefly.
const RISE=[[.15,[.30,-.05,-.33],[.35,.55,-.76]],[.30,[.22,.10,-.40],[.25,.85,-.46]],[.45,[.22,.10,-.40],[.25,.85,-.46]]];
// After an overhead the body turns this far to the left with the follow-through (it is square at the impact).
export const FOLLOW_TURN=25*Math.PI/180;
function aimPose(hand,shaft,face,m){
  const l=Math.hypot(...shaft),dx=shaft[0]*m/l,dy=shaft[1]/l,dz=shaft[2]/l;
  const pose={x:hand[0]*m,y:hand[1],z:hand[2],heading:Math.atan2(dx,-dz),elevation:Math.atan2(dy,Math.hypot(dx,dz)),roll:0,twist:0};
  pose.roll=squareRoll(pose,{x:face[0]*m,y:face[1],z:face[2]})??0;
  return pose;
}
const asPose=a=>({x:a[0],y:a[1],z:a[2],heading:a[3],elevation:a[4],roll:a[5],twist:0});
const mirror=(q,m)=>m>0?{...q}:{...q,x:-q.x,heading:-q.heading,roll:-q.roll,twist:-q.twist};
const restPose = READY;
const zeroRate = Object.fromEntries(channels.map(k=>[k,0]));
// Either face of the strings looks the same: keep roll within a quarter turn of the previous key.
const nearestHalf = (a, from) => from + Math.atan2(Math.sin(2*(a-from)),Math.cos(2*(a-from)))/2;

// Coordinates relative to the player's upper chest: +X right, +Y up, -Z forward.
// Interpolate shaft angles as well as hand travel. Constructing the face from a cross
// product each frame used to flip its normal as the shaft swung through the camera axis.
export function createRacketMotion(length) {
  let pose={...restPose}, rate={...zeroRate}, stroke=null, recover=null, landed=-10, seen=-10, side=1, wind=0, impactAt=-10, follow=0, squareFace=true;
  const visible={...restPose};
  // Keyframes [{t, pose}] -> shape-preserving cubic tangents (no overshoot between keys); the first key starts
  // with the racket's current velocity, the last one comes to rest.
  function keyed(keys, v0) {
    for(let i=1;i<keys.length;i++){
      const a=keys[i-1].pose,b=keys[i].pose;
      b.heading=nearestAngle(b.heading,a.heading);b.roll=nearestHalf(b.roll,a.roll);
    }
    keys[0].v={...v0};keys.at(-1).v={...zeroRate};
    for(let i=1;i<keys.length-1;i++){
      const v={};
      for(const k of channels){
        const before=(keys[i].pose[k]-keys[i-1].pose[k])/(keys[i].t-keys[i-1].t),after=(keys[i+1].pose[k]-keys[i].pose[k])/(keys[i+1].t-keys[i].t);
        v[k]=before*after>0 ? 2*before*after/(before+after) : 0;
      }
      keys[i].v=v;
    }
    return keys;
  }
  function play(keys, t) {
    let i=0;
    while(i<keys.length-2 && t>keys[i+1].t)i++;
    const a=keys[i],b=keys[i+1];
    spline(a.pose,b.pose,a.v,b.v,b.t-a.t,t-a.t);
  }
  function begin(s, p, contact, flick, face) {
    // A right-handed player: forehand unless the contact is clearly on the left (12-03, ready stance now tracks the
    // shuttle early, so a centred contact must not inherit the tracking side).
    const sideAtHit=contact ? (contact.x<-.12 ? -1 : 1) : side;
    // Serves (user 12-07): the long serve is the short-serve motion - only the length of the shot differs.
    const shot=p.shot==='long'?'short':p.shot;
    const short=['net','crossNet','block','short'].includes(shot);
    const low=['lift','short','net','crossNet','block'].includes(shot);
    const high=!low && shot!=='drive' && (contact ? contact.y>.35 : shot!=='push');
    const c=contact??{x:sideAtHit*(high?.42:.65),y:high?.92:low?-.45:.10,z:-.48};
    const hand={x:.27*sideAtHit,y:high?.31:low?-.25:.02,z:-.16};
    const dx=c.x-hand.x,dy=c.y-hand.y,dz=c.z-hand.z,d=Math.hypot(dx,dy,dz)||1;
    let nx=dx/d,ny=dy/d,nz=dz/d;
    // Square face at contact (user 12-03): lay the shaft across the direction the shot leaves in, so the strings
    // face that direction while their centre stays on the shuttle. Overheads tilt the shaft back, drives lay it
    // out to the side, lifts hang the head down.
    const out=face?.leave??shotDirection(shot,short?null:flick);
    const lab=LAB[shot];
    if(lab){
      // Motion-lab contact shape (user 12-07) instead of laying the shaft across the shot.
      const l=Math.hypot(...lab.shaft);nx=lab.shaft[0]*sideAtHit/l;ny=lab.shaft[1]/l;nz=lab.shaft[2]/l;
    }else{
      let along=nx*out.x+ny*out.y+nz*out.z,qx=nx-along*out.x,qy=ny-along*out.y,qz=nz-along*out.z,ql=Math.hypot(qx,qy,qz);
      if(ql<.25){
        // Contact straight down the shot line: stand the shaft up (or hang it down for a low stroke) instead.
        const fx=low?0:.5*sideAtHit,fy=low?-1:.85,fz=0,fa=fx*out.x+fy*out.y+fz*out.z;
        qx=fx-fa*out.x;qy=fy-fa*out.y;qz=fz-fa*out.z;ql=Math.hypot(qx,qy,qz)||1;
      }
      nx=qx/ql;ny=qy/ql;nz=qz/ql;
    }
    // A reachable contact is the intersection of the grip sphere and a shaft of
    // fixed length. Tilt the shaft before taking any reach away from the player.
    const radius=Math.hypot(c.x,c.y,c.z);
    if(radius>1e-5){
      const ax=c.x/radius,ay=c.y/radius,az=c.z/radius;
      const dot=clamp(ax*nx+ay*ny+az*nz,-1,1);
      const minDot=clamp((radius*radius+length*length-GRIP_REACH**2)/(2*radius*length),-1,1);
      const maxDot=clamp((radius*radius+length*length-GRIP_CLEARANCE**2)/(2*radius*length),-1,1);
      if(dot<minDot || dot>maxDot){
        const coneDot=clamp(dot,minDot,maxDot);
        // Out of reach: the shaft must lie on the cone around the chest->shuttle axis. Of those shafts, take the
        // one that keeps the strings most square to the shot, staying near the preferred shaft (12-03).
        const ux0=Math.abs(ay)<.9?0:1,uy0=Math.abs(ay)<.9?1:0;
        let ux=uy0*az-0*ay,uy=0*ax-ux0*az,uz=ux0*ay-uy0*ax;const ul=Math.hypot(ux,uy,uz);ux/=ul;uy/=ul;uz/=ul;
        const vx=ay*uz-az*uy,vy=az*ux-ax*uz,vz=ax*uy-ay*ux,sinT=Math.sqrt(1-coneDot*coneDot);
        let best=null,bestCost=Infinity;
        for(let i=0;i<72;i++){
          const f=i/72*Math.PI*2,cf=Math.cos(f),sf=Math.sin(f);
          const cx=ax*coneDot+sinT*(cf*ux+sf*vx),cy=ay*coneDot+sinT*(cf*uy+sf*vy),cz=az*coneDot+sinT*(cf*uz+sf*vz);
          const cost=lab?1-(cx*nx+cy*ny+cz*nz):Math.abs(cx*out.x+cy*out.y+cz*out.z)+.15*(1-(cx*nx+cy*ny+cz*nz));
          if(cost<bestCost){bestCost=cost;best=[cx,cy,cz];}
        }
        [nx,ny,nz]=best;
      }
    }
    const strike={x:c.x-length*nx,y:c.y-length*ny,z:c.z-length*nz,roll:0,twist:0};
    // In the assisted outer range the head can only point towards the shuttle.
    boundGrip(strike);
    strike.heading=nearestAngle(Math.atan2(c.x-strike.x,strike.z-c.z),pose.heading);
    strike.elevation=Math.atan2(c.y-strike.y,Math.hypot(c.x-strike.x,c.z-strike.z));
    if(lab)strike.roll=squareRoll(strike,{x:lab.face[0]*sideAtHit,y:lab.face[1],z:lab.face[2]})??0;
    // The stroke reaches the contact pose exactly when the simulation launches the shuttle (p.strikeAt).
    // A long travel used to stretch this time, so the shuttle left before the strings arrived (12-03).
    const advance=clamp(p.strikeAt-s.time,.012,.24),m=sideAtHit;
    // Before the contact (reference): the racket stays where it was tracking the shuttle, then drops back in the
    // last ~0.05 s - down and back for a drive or lift, back behind the shoulder for an overhead - and whips through.
    const keys=[{t:-advance,pose:{...pose}}];
    if(advance>.1)keys.push({t:-.09,pose:{...pose}});
    if(advance>=.03){
      const overhead=high||['smash','clear','drop','slice'].includes(p.shot);
      const back=mirror(asPose(overhead?WII.backHigh:WII.backMid),m),bt=Math.min(.06,advance*.7);
      keys.push({t:-bt,pose:back});
    }
    keys.push({t:0,pose:strike});
    if(short&&lab?.flat){
      // Hairpin: the racket stays lying flat, easing a little forward and up.
      const fin={...strike,y:strike.y+.03,z:strike.z-.04};
      keys.push({t:FOLLOW_SHORT,pose:fin},{t:FOLLOW_SHORT+HOLD_SHORT,pose:{...fin}});
    }else if(short){
      const F=mirror(FINISH.short,m),fin={...F,twist:0};
      keys.push({t:FOLLOW_SHORT,pose:fin},{t:FOLLOW_SHORT+HOLD_SHORT,pose:{...fin}});
    }else if(lab?.rise){
      for(const [t,hand,shaft] of RISE)keys.push({t,pose:aimPose(hand,shaft,lab.face,m)});
    }else{
      keys.push({t:WII.cross[0],pose:mirror(asPose(WII.cross.slice(1)),m)});
      for(const f of WII.follow)keys.push({t:f[0],pose:mirror(asPose(f.slice(1)),m)});
      keys.push({t:FOLLOW_TIME,pose:mirror(asPose(WII.hold[0]),m)},{t:FOLLOW_TIME+HOLD_TIME,pose:mirror(asPose(WII.hold[1]),m)});
      // Overheads: square to the net at the impact, then the body turns left with the follow-through.
      if(lab?.turn)for(const k of keys)if(k.t>0)k.pose.twist=m*FOLLOW_TURN*smooth(k.t/.25);
    }
    for(const k of keys)k.t+=advance;
    stroke={start:s.time,advance,side:m,short,keys:keyed(keys,rate)};
    recover=null;
    impactAt=s.time+advance;
    // Motion-lab shapes keep their own string direction through the impact (12-07); only the drive squares to the shuttle.
    squareFace=!lab;
  }
  function boundGrip(v) {
    const r=Math.hypot(v.x,v.y,v.z);
    if(r>GRIP_REACH){const k=GRIP_REACH/r;v.x*=k;v.y*=k;v.z*=k;}
  }
  function spline(from,to,v0,v1,duration,t) {
    const u=clamp(t/duration,0,1),u2=u*u,u3=u2*u;
    for(const k of channels) {
      pose[k]=(2*u3-3*u2+1)*from[k]+(u3-2*u2+u)*duration*v0[k]+(-2*u3+3*u2)*to[k]+(u3-u2)*duration*v1[k];
      rate[k]=(6*u2-6*u)*(from[k]-to[k])/duration+(3*u2-4*u+1)*v0[k]+(3*u2-2*u)*v1[k];
    }
  }
  // Back over the top (reference 1.10-1.27 s): the racket rises from the far side, passes upright in front of
  // the face and lands in the ready or tracking pose. Cut short from higher up, it only takes the last part.
  function beginRecovery(s, m, fromHold) {
    const keys=[{t:0,pose:{...pose}}];
    const R=fromHold?WII.recover:WII.recover.slice(2).map((r,i)=>[.05+.04*i,...r.slice(1)]);
    for(const r of R)keys.push({t:r[0],pose:mirror(asPose(r.slice(1)),m)});
    recover={start:s.time,keys:keyed(keys,rate)};
  }
  function update(s,p,dt,target,contact,winding,flick,face) {
    dt=clamp(dt,0,.08);
    if(p.swing<0){stroke=null;seen=p.swing;}
    if(p.swing>=0 && p.swing!==seen) {
      // launch() restamps the same pending swing on contact. A confirmation must
      // not restart the backswing or replace its already committed direction.
      const confirmation=stroke && s.lastShot?.id===0 && s.lastShot.at===p.swing &&
        !stroke.confirmed && Math.abs(p.swing-stroke.expected)<.055;
      if(confirmation)stroke.confirmed=true;
      else if(s.time-p.swing<.30){
        begin(s,p,contact,flick,face);stroke.expected=p.strikeAt;stroke.confirmed=s.lastShot?.id===0&&s.lastShot.at===p.swing;
      }
      seen=p.swing;
    }
    // Like the reference, the racket follows the shuttle as soon as it is ours to take (user choice 12-03).
    follow=target ? Math.min(1,follow+dt/FOLLOW_IN) : Math.max(0,follow-dt/FOLLOW_OUT);
    const track=smooth(follow);
    if(!target)side=1;
    else if(track>.1){
      // Right-handed like the reference: the racket stays on the forehand side for overhead and centred shuttles
      // and only moves over for a shuttle clearly to the left.
      const over=Math.atan2(target.y,Math.hypot(target.x,target.z)||.4)>.7;
      if(target.x>.15||over)side=1;else if(target.x<-.3)side=-1;
    }
    // Only a held button winds the racket up; the reference has no early backswing (12-03).
    wind+=((winding?1:0)-wind)*(1-Math.exp(-14*dt));
    let free=dt;
    if(stroke){
      const t=s.time-stroke.start,keys=stroke.keys,end=keys.at(-1).t;
      // Straight back to ready after CUT_AFTER (user 12-07): won point or not, the finish is never held - a racket
      // frozen in its finish while the shuttle lands gave the point away. (Until 12-07 only the next shuttle cut it.)
      const cut=t>stroke.advance+(stroke.short?FOLLOW_SHORT:CUT_AFTER);
      if(t<end && !cut){play(keys,t);free=0;}
      else{
        play(keys,Math.min(t,end));
        const m=stroke.side,fromHold=!stroke.short&&t>=stroke.advance+FOLLOW_TIME-.02;
        const short=stroke.short;stroke=null;
        // Net touches just settle back; full strokes come back over the top.
        if(short)recover=null;else beginRecovery(s,m,fromHold);
        free=dt;
      }
    }
    if(!stroke&&recover){
      const t=s.time-recover.start,end=recover.keys.at(-1).t;
      play(recover.keys,Math.min(t,end));
      if(t<end)free=0;else{free=clamp(t-end,0,dt);recover=null;landed=s.time;}
    }
    if(!stroke && free>0){
      pose.heading=Math.atan2(Math.sin(pose.heading),Math.cos(pose.heading));
      const elev=target?clamp(Math.atan2(target.y,Math.hypot(target.x,target.z)||.4),-.85,1.28):.85;
      // Tracking (reference 31.0-31.1 s and 35.9 s): the racket held up at the shuttle's side, strings to the
      // camera; for a low shuttle it reaches out and down on that side.
      const hi=smooth((elev+.45)/.6),tracked=mirror(asPose(WII.trackLow.map((v,i)=>v+(WII.trackHigh[i]-v)*hi)),side);
      tracked.heading=nearestAngle(tracked.heading,READY.heading);tracked.roll=nearestHalf(tracked.roll,READY.roll);
      const ready={};
      for(const k of channels)ready[k]=READY[k]+(tracked[k]-READY[k])*track;
      const breath=Math.sin(s.time*2.9)*(1-track)*(1-wind);
      ready.y+=.008*breath;ready.elevation+=.022*breath;
      const high=smooth((ready.elevation+.05)/.95);
      ready.x+=wind*(side*.265-ready.x);ready.y+=wind*((-.14+.43*high)-ready.y);
      ready.z+=wind*(.09-ready.z);ready.heading+=wind*(side*2.46-ready.heading);
      ready.elevation+=wind*((-.42+1.45*high)-ready.elevation);ready.twist=-side*.43*wind;
      ready.heading=nearestAngle(ready.heading,pose.heading);ready.roll=nearestHalf(ready.roll,pose.roll);
      // Exact critically damped motion carries velocity into a moving ready target.
      // Coming over the top, the racket snaps into place within a few frames as in the reference.
      const w=(s.time-landed<.3?30:17)+11*track,decay=Math.exp(-w*free);
      for(const k of channels){
        const error=pose[k]-ready[k],v=rate[k]+w*error;
        pose[k]=ready[k]+(error+v*free)*decay;
        rate[k]=(rate[k]-w*v*free)*decay;
      }
    }
    // Round off the last 4 cm instead of abruptly stopping the hand on a hard sphere.
    // Only constrain the displayed pose, so repeated frames never shrink the grip radius.
    Object.assign(visible,pose);
    // Square face (user 12-03, drive only since 12-07): from 0.15 s before to 0.15 s after the impact the strings
    // face the shuttle squarely (incoming before the contact, outgoing after it when given) while the arm keeps swinging. 0.05 s blends at each end.
    const w=faceWindow(s.time-impactAt);
    const look=s.time<impactAt?face?.incoming:face?.outgoing??face?.incoming;
    if(w>0&&look&&squareFace){
      const r=squareRoll(pose,look);
      if(r!==null)visible.roll=pose.roll+w*(nearestAngle(r,pose.roll)-pose.roll);
    }
    floatGrip(visible);
    return visible;
  }
  return {update,get wind(){return wind;},get impactAt(){return impactAt;},
    reset(){pose={...READY};rate={...zeroRate};stroke=null;recover=null;landed=-10;seen=-10;side=1;wind=0;impactAt=-10;follow=0;squareFace=true;}};
}

// Direction a stroke leaves the strings in toy space (+X right, +Y up, -Z forward): elevation by stroke, plus the
// flick's sideways direction. Used to square the shaft at the contact.
// Elevations (rad) measured from the live game's launches on 12-03: smash -2 deg, drive 7, clear 47, lift 50,
// defensive cut / hairpin 39-53. Drop and attacking cut leave from their top, almost flat.
export const LEAVE={smash:-.04,drop:.02,push:.05,drive:.12,slice:.10,block:.80,net:.85,crossNet:.80,clear:.82,lift:.87,long:.80,short:.45};
export function shotDirection(shot,flick=null){
  const e=LEAVE[shot]??.1,side=flick?clamp(flick.x,-1,1)*.35:0;
  const x=side,y=Math.sin(e),z=-Math.cos(e),n=Math.hypot(x,y,z);
  return {x:x/n,y:y/n,z:z/n};
}
// Face window around the impact: 0 outside +-0.15 s, 1 within +-0.10 s.
export const FACE_HALF=.15, FACE_BLEND=.05;
export function faceWindow(t){
  return smooth((t+FACE_HALF)/FACE_BLEND)*(1-smooth((t-(FACE_HALF-FACE_BLEND))/FACE_BLEND));
}
// Shaft and string normal of a pose. The racket model's shaft is +Y and its strings lie in the XY plane, so the
// normal is local Z. court.js orients it as Euler(elevation-90deg, -heading, 0, 'YXZ') then roll about the shaft.
export function racketAxes(pose,roll=pose.roll){
  const ch=Math.cos(pose.heading),sh=Math.sin(pose.heading),ce=Math.cos(pose.elevation),se=Math.sin(pose.elevation);
  const shaft={x:ce*sh,y:se,z:-ce*ch},a={x:ch,y:0,z:sh},b={x:-se*sh,y:ce,z:se*ch};
  const sr=Math.sin(roll),cr=Math.cos(roll);
  return {shaft,normal:{x:sr*a.x+cr*b.x,y:sr*a.y+cr*b.y,z:sr*a.z+cr*b.z},a,b};
}
// Roll that turns either side of the strings to face direction `look`; null if `look` runs along the shaft.
export function squareRoll(pose,look){
  const {shaft,a,b}=racketAxes(pose,0),d=look.x*shaft.x+look.y*shaft.y+look.z*shaft.z;
  const px=look.x-d*shaft.x,py=look.y-d*shaft.y,pz=look.z-d*shaft.z;
  if(Math.hypot(px,py,pz)<.2*Math.hypot(look.x,look.y,look.z))return null;
  const r=Math.atan2(px*a.x+py*a.y+pz*a.z,px*b.x+py*b.y+pz*b.z);
  // Either side of the strings can meet the shuttle: take the one closer to the current roll.
  return Math.abs(Math.atan2(Math.sin(r-pose.roll),Math.cos(r-pose.roll)))<=Math.PI/2?r:r+Math.PI;
}

const S = CONFIG.swing;
export function createSwing() {
  const history = [];                     // {t, dx, dy}
  let speed = 0, offX = 0, offY = 0, velX = 0, velY = 0;
  function onMove(dx, dy, t) {
    history.push({t, dx, dy});
    while (history.length && t - history[0].t > S.window) history.shift();
    velX += dx * S.sensitivity * 60; velY += -dy * S.sensitivity * 60;
  }
  function update(dt, t) {
    while (history.length && t - history[0].t > S.window) history.shift();
    let sx = 0, sy = 0; for (const h of history) { sx += h.dx; sy += h.dy; }
    const inst = Math.hypot(sx, sy) / S.window;                    // px/s over the window
    speed += (inst - speed) * Math.min(1, dt * 18);
    // Hand offset: driven by the mouse, springing back to the tracking pose.
    velX += (-S.handSpring * offX - S.handDamping * velX) * dt; velY += (-S.handSpring * offY - S.handDamping * velY) * dt;
    // Wider range (user 2026-11-30, 8th round): the hand offset reaches about +-1.
    offX = Math.max(-1, Math.min(1, offX + velX * dt)); offY = Math.max(-.9, Math.min(1, offY + velY * dt));
  }
  // Direction of the recent swing in screen space (right +, up +), unit length.
  function direction() { let sx = 0, sy = 0; for (const h of history) { sx += h.dx; sy += h.dy; } const l = Math.hypot(sx, sy) || 1; return {x: sx / l, y: -sy / l}; }
  return {onMove, update, direction,
    get speed() { return speed; }, get swinging() { return speed > S.minSpeed; },
    get power() { return Math.max(.3, Math.min(1, speed / S.fullSpeed)); },
    get offset() { return {x: offX, y: offY}; }};
}
