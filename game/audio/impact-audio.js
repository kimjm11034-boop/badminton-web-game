// Hit sounds (12-04 rework). Each stroke plays one of the three recorded hits (touch / drive / power, see
// game/assets/audio/SOURCE.txt) shaped by a profile, plus small synthesised layers - no new recordings needed:
//   thump  a low body hit for smashes and power shots      crack  a bright string snap for fast strokes
//   ping   a clean high ring on a PERFECT contact            swish  a filtered air cut for cuts and drops
//   clack  a dull frame knock on a mishit (삑샷)
// The timing grade changes the sound too: PERFECT is brighter and louder, GOOD / BAD normal, EARLY / LATE duller and
// softer, a mishit is a muffled frame knock. soundProfile() is pure so the mapping can be tested.

const SHOT = {
  smash:   {sample: 'power', rate: .94, gain: .72, bright: 12500, thump: .55, crack: .45},
  clear:   {sample: 'power', rate: 1.02, gain: .58, bright: 11000, thump: .2, crack: .15},
  drive:   {sample: 'drive', rate: 1.08, gain: .58, bright: 12500, thump: .1, crack: .4},
  push:    {sample: 'drive', rate: 1.12, gain: .5, bright: 11500, thump: .05, crack: .3},
  lift:    {sample: 'drive', rate: .98, gain: .48, bright: 9000, thump: .12},
  long:    {sample: 'drive', rate: 1, gain: .48, bright: 9500, thump: .1},
  slice:   {sample: 'drive', rate: 1.1, gain: .42, bright: 9000, swish: .5},
  drop:    {sample: 'touch', rate: .96, gain: .34, bright: 7000, swish: .3},
  block:   {sample: 'touch', rate: .92, gain: .3, bright: 6000},
  net:     {sample: 'touch', rate: 1.14, gain: .22, bright: 6500},
  crossNet:{sample: 'touch', rate: 1.1, gain: .22, bright: 6500, swish: .15},
  short:   {sample: 'touch', rate: 1.04, gain: .26, bright: 6500},
};
const GRADE = {
  PERFECT: {gain: 1.12, rate: 1.03, bright: 1.25, ping: .5},
  GOOD:    {gain: 1, rate: 1, bright: 1},
  BAD:     {gain: .92, rate: .99, bright: .9},
  EARLY:   {gain: .74, rate: .95, bright: .55},
  LATE:    {gain: .7, rate: .94, bright: .5},
};
// Everything about one hit except where it is heard.
export function soundProfile(shot) {
  const base = SHOT[shot.type] ?? SHOT.drive, grade = shot.mishit ? 'MISHIT' : GRADE[shot.grade] ? shot.grade : 'GOOD';
  const g = GRADE[grade] ?? {gain: .62, rate: .86, bright: .35}, strength = Math.min(1, Math.max(.06, (shot.speed ?? 80) / 220));
  const power = shot.boost ? 1 : 0;
  return {
    sample: base.sample, grade,
    rate: base.rate * g.rate + strength * .1,
    gain: base.gain * g.gain * (.45 + .9 * Math.sqrt(strength)) * (power ? 1.25 : 1),
    bright: base.bright * g.bright,
    thump: (base.thump ?? 0) * (grade === 'MISHIT' ? .4 : 1) + power * .5,
    crack: grade === 'MISHIT' ? 0 : (base.crack ?? 0) * (g.bright >= 1 ? 1 : .5) + power * .35,
    ping: grade === 'MISHIT' ? 0 : (g.ping ?? 0) * (base.sample === 'touch' ? .5 : 1),
    swish: base.swish ?? 0,
    clack: grade === 'MISHIT' ? .8 : 0,
  };
}

export function createImpactAudio(){
 let context, loading, buffers, noise, played=0;
 // 12-07: creating the AudioContext takes 0.1 s or more on Windows (audio device start-up); done on the first key
 // press it froze that first swing. prepare() makes it (suspended) and decodes the sounds while the court loads;
 // activate() on the first input only resumes it.
 function prepare(){try{context??=new AudioContext();}catch{return;}load();}
 function activate(){
  try{context??=new AudioContext();if(context.state!=='running')context.resume().catch(()=>{});}catch{return;}
  load();
 }
 function load(){
  loading??=Promise.all(['touch','drive','power'].map(async name=>{
   const response=await fetch('/game/assets/audio/'+name+'.wav');
   if(!response.ok)throw Error('Audio '+response.status);
   return [name,await context.decodeAudioData(await response.arrayBuffer())];
  })).then(entries=>{
   buffers=Object.fromEntries(entries);
   // One second of white noise, shared by the crack, swish and clack layers.
   noise=context.createBuffer(1,context.sampleRate,context.sampleRate);
   const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }).catch(()=>{loading=null;});
 }
 // A short enveloped layer into `out`: a tone (freq) or filtered noise (filter type and frequency).
 function layer(out,t,{tone,noiseFilter,freq,q=1,level,attack=.002,decay=.08,glide}){
  if(level<=0)return;
  const g=context.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay);
  let src;
  if(tone){src=context.createOscillator();src.type=tone;src.frequency.setValueAtTime(freq,t);if(glide)src.frequency.exponentialRampToValueAtTime(glide,t+attack+decay);src.connect(g);}
  else{src=context.createBufferSource();src.buffer=noise;const f=context.createBiquadFilter();f.type=noiseFilter;f.frequency.value=freq;f.Q.value=q;src.connect(f).connect(g);}
  g.connect(out);src.start(t);src.stop(t+attack+decay+.02);src.onended=()=>{src.disconnect();g.disconnect();};
 }
 function strike(shot,listener,contact,yaw,volume){
  if(!buffers||context.state!=='running'||volume<=0||!contact)return;
  const dx=contact.x-listener.x,dy=contact.y-listener.y,distance=Math.hypot(dx,dy),P=soundProfile(shot);
  const t=context.currentTime,bus=context.createGain(),pan=context.createStereoPanner(),air=context.createBiquadFilter();
  // Distance: quieter and duller further away; left / right by where the hit is from the listener.
  air.type='lowpass';air.frequency.value=Math.max(1800,P.bright-distance*320);
  bus.gain.value=volume/(1+.12*distance);
  pan.pan.value=Math.max(-.9,Math.min(.9,(dx*Math.cos(yaw)+dy*Math.sin(yaw))/Math.max(2,distance)));
  bus.connect(air).connect(pan).connect(context.destination);
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=buffers[P.sample]||buffers.drive;
  source.playbackRate.value=P.rate+(Math.random()-.5)*.04;gain.gain.value=P.gain;
  source.connect(gain).connect(bus);source.start(t);
  layer(bus,t,{tone:'sine',freq:130,glide:55,level:.55*P.thump,decay:.16});
  layer(bus,t,{noiseFilter:'highpass',freq:4200,level:.32*P.crack,decay:.045});
  layer(bus,t+.004,{tone:'triangle',freq:3150,level:.12*P.ping,decay:.22});
  layer(bus,t,{noiseFilter:'bandpass',freq:2600,q:.7,level:.22*P.swish,attack:.02,decay:.12});
  layer(bus,t,{noiseFilter:'bandpass',freq:700,q:2.2,level:.5*P.clack,decay:.06});
  // PERFECT smash signature accent layer (user 12-13): subtle tactile sweetener per equipped smash effect.
  const fx=shot.smashFx;
  if(fx&&shot.type==='smash'&&P.grade==='PERFECT'){
   if(fx==='arcade'){layer(bus,t+.005,{tone:'triangle',freq:2800,glide:3400,level:.18,decay:.18});layer(bus,t+.016,{tone:'sine',freq:1760,glide:2200,level:.11,decay:.15});}
   else if(fx==='volt'){layer(bus,t,{noiseFilter:'bandpass',freq:5600,q:2.2,level:.28,decay:.09});layer(bus,t+.008,{tone:'square',freq:1850,glide:520,level:.10,decay:.11});}
   else if(fx==='comic'){layer(bus,t+.01,{tone:'triangle',freq:587,glide:880,level:.20,decay:.13});layer(bus,t+.045,{tone:'triangle',freq:880,glide:1318,level:.14,decay:.15});}
   else if(fx==='sonic'){layer(bus,t,{tone:'sine',freq:145,glide:34,level:.35,decay:.24});layer(bus,t+.025,{noiseFilter:'bandpass',freq:3400,q:1.6,level:.20,attack:.01,decay:.15});}
   else if(fx==='blaze'){layer(bus,t,{tone:'sine',freq:150,glide:28,level:.40,decay:.28});layer(bus,t,{tone:'sawtooth',freq:115,glide:40,level:.16,decay:.22});}
   else if(fx==='laser'){layer(bus,t,{tone:'sawtooth',freq:2400,glide:280,level:.14,decay:.13});layer(bus,t+.01,{tone:'triangle',freq:1320,glide:1760,level:.13,decay:.15});}
   else if(fx==='ink'){layer(bus,t,{tone:'sine',freq:118,glide:36,level:.42,decay:.26});layer(bus,t+.015,{noiseFilter:'highpass',freq:6200,level:.22,decay:.11});}
   else if(fx==='paint'){layer(bus,t+.014,{tone:'sine',freq:420,glide:980,level:.20,decay:.10});layer(bus,t+.05,{tone:'sine',freq:680,glide:1420,level:.14,decay:.09});}
   else if(fx==='prism'){layer(bus,t+.006,{tone:'triangle',freq:2637,glide:2740,level:.11,decay:.22});layer(bus,t+.02,{tone:'triangle',freq:3951,glide:4100,level:.10,decay:.24});}
   else if(fx==='meteor'){layer(bus,t+.02,{tone:'sine',freq:165,glide:26,level:.44,decay:.30});layer(bus,t+.02,{tone:'sawtooth',freq:120,glide:34,level:.16,decay:.24});}
  }
  source.onended=()=>{source.disconnect();gain.disconnect();setTimeout(()=>{bus.disconnect();air.disconnect();pan.disconnect();},400);};
  played++;
 }
 return {prepare,activate,strike,get played(){return played;},get ready(){return !!buffers;}};
}
