import {createImpactAudio} from './impact-audio.js';
import {recordShot} from '../lobby/progress.js';
import {defaults,createMatch,shotNames,overheadHeight,smashHeight,attackCutHeight,focus,contactRing} from './simulation.js';
import {createCourt} from './court.js';
import {career,recordResult,tiers,winsToPromote,promotionMatch,selectable} from './ranks.js';
import {clamp} from '../physics.js';
import {createSwing} from '../third/swing.js';
import {thirdGuide} from '../third/guide.js';
// Mobile page /m/ (user 2026-11-30): third person only, touch controls, its own saved settings and a court
// a little narrower than the desktop default so it fits a phone screen.
// Third person plays a little slower (user 2026-11-30, 4th round: game speed 0.75 -> 0.66) and keeps its own
// saved settings, so first-person settings are not changed by it.
const mobile=location.pathname.startsWith('/m/'),thirdView=mobile||new URLSearchParams(location.search).get('view')==='third';
const STORE=mobile?'astra-mobile-settings':thirdView?'astra-third-settings':'astra-doubles-settings';
// 7th round: a little faster again (0.66 -> 0.72); an untouched saved 0.66 follows the new default.
const base={...defaults,...(mobile?{width:6.7}:{}),...(thirdView?{pace:.72}:{})};
const $=id=>document.getElementById(id),canvas=$('court'),settings={...base},keys=new Set();
const stick={id:null,x:0,y:0,cx:0,cy:0};let drag=null; // touch joystick and swing drag (mobile)
const controls=[
 ['sensitivity','마우스 감도',.25,2.5,.05,'×'],['swingLook','스윙 중 시점 감도',.05,.8,.05,'×'],['volume','타구 음량',0,1,.05,'×'],['eye','눈높이',1.35,2.05,.01,'m'],['pitch','네트 기준 시선 각도',-12,18,.5,'°'],['fov','시야각',48,100,1,'°'],
 ['width','코트 폭',4.8,8,.05,'m'],['length','코트 길이',10,17,.1,'m'],['bird','콕 표시 크기',.6,2.8,.05,'×'],['pace','게임 속도',.6,1,.05,'×'],['arc','포핸드 스윙 폭',.55,1.6,.05,'×'],['backArc','백핸드 스윙 폭',.55,1.6,.05,'×']
];
try {
 const saved=JSON.parse(localStorage.getItem(STORE)||'{}');
 const version=saved.v||1;
 if(version<2&&saved.bird===1.35)delete saved.bird;
 if(version<4&&saved.bird===.95)delete saved.bird;
 if(version<3){
  for(const [key,previous] of Object.entries({width:6.1,fov:72,pace:.85})){
   if(Math.abs(saved[key]-previous)<1e-6)delete saved[key];
  }
 }
 if(thirdView&&Math.abs(saved.pace-.66)<1e-6)delete saved.pace;
 for(const [key,,lo,hi] of controls)if(Number.isFinite(saved[key]))settings[key]=clamp(saved[key],lo,hi);
}catch{}
settings.v=4;
const query=new URLSearchParams(location.search),practice=query.get('mode')==='practice';
// View and format (user 2026-11-30): third person is the same match seen from behind; singles and doubles
// in both views. The view is fixed per page load (?view=third); the format can change on the intro.
settings.view=mobile||query.get('view')==='third'?'third':'first';settings.mobile=mobile;
settings.singles=query.get('play')==='singles';
const defaultSurface=practice?'study':'uniform';
settings.surface=defaultSurface;
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');if(['study','uniform'].includes(saved.surface))settings.surface=saved.surface;}catch{}
$('surface').value=settings.surface;
$('surface').onchange=()=>{settings.surface=$('surface').value;persist();};
let progress={rank:0,wins:0},matchId=null,playedRank=0,account=null,saveFailed=false;
try{progress=career(localStorage);}catch{}
// Signed-in players keep their tier on the account; guests keep it in this browser.
async function accountCall(action,body){
 const r=await fetch('/api/account/'+action,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 if(!r.headers.get('Content-Type')?.includes('application/json'))throw Error('offline');
 const data=await r.json();if(!r.ok)throw Error(data.error||'계정 요청 실패');return data.user;
}
async function saveResult(id,rank,won){
 if(!account){try{return recordResult(localStorage,id,rank,won);}catch{return progress;}}
 try{account=await accountCall('result',{match:id,rank,won});return account.standing;}
 catch{saveFailed=true;return progress;}
}
const difficulty=$('difficulty');
let chosen=progress.rank;
function setChosen(rank){
 chosen=rank;$('pick-name').textContent=tiers[rank].name;$('pick-index').textContent=String(rank+1).padStart(2,'0');refreshRank();
}
// "승급전" shows only at 9/10 wins, when the next win promotes.
function refreshRank(){
 const status=$('rank-status'),top=progress.rank===tiers.length-1;
 const text=practice?['AI 연습 · 원하는 난이도로 훈련 · 승급 집계 없음']:[
  (account?account.name:'게스트')+' · 내 등급 '+tiers[progress.rank].name,
  top?'최고 등급':progress.wins+'/'+winsToPromote+'승',
  ...(chosen<progress.rank?['하위 등급 대전 · 승급 집계 제외']:[]),
  ...(saveFailed?['마지막 결과를 계정에 저장하지 못했습니다']:[])
 ];
 status.replaceChildren(text.join(' · '));
 if(!practice&&chosen===progress.rank&&promotionMatch(progress)){
  const chip=document.createElement('b');chip.className='promo';chip.textContent='승급전';status.append(' ',chip);
 }
}
const bar=(label,value)=>`<span class="stat"><em>${label}</em><i style="--v:${Math.max(.06,Math.min(1,value)).toFixed(2)}"></i></span>`;
function renderTiers(){
 const list=$('tier-list');list.replaceChildren();
 $('tier-note').textContent=practice?'AI 연습은 모든 난이도를 고를 수 있습니다. 승급에는 집계되지 않습니다.':'내 등급 '+tiers[progress.rank].name+'부터 초심까지 고를 수 있습니다. 내 등급 경기만 승급에 집계됩니다.';
 tiers.forEach((tier,i)=>{
  const open=selectable(i,progress,practice),mine=!practice&&i===progress.rank,cleared=!practice&&i<progress.rank;
  const li=document.createElement('li'),row=document.createElement('button');
  row.type='button';row.className='tier-row'+(i===chosen?' chosen':'')+(mine?' mine':'');row.disabled=!open;
  const tag=!open?`<span class="tag locked"><svg aria-hidden="true" class="icon"><use href="/vendor/lucide/court.svg#lock"></use></svg>${tiers[i].name} 승급 후</span>`
   :mine?`<span class="tag mine">내 등급 · ${progress.wins}/${winsToPromote}</span>`:cleared?'<span class="tag">클리어</span>':'';
  row.innerHTML=`<span class="tier-index">${String(i+1).padStart(2,'0')}</span><span class="tier-copy"><strong>${tier.name}</strong><small>${tier.blurb}</small>`
   +`<span class="stats">${bar('속도',(tier.speed-2)/4.8)}${bar('반응',(.36-tier.reaction)/.35)}${bar('공격',tier.attack/.8)}</span></span>${tag}`
   +(i===chosen?'<svg aria-hidden="true" class="icon pick"><use href="/vendor/lucide/court.svg#check"></use></svg>':'');
  if(open)row.onclick=()=>{setChosen(i);dismiss(false);};
  li.append(row);list.append(li);
 });
}
difficulty.onclick=()=>{renderTiers();panel('difficulty');document.querySelector('.tier-row.chosen')?.focus();};
setChosen(chosen);
accountCall('me').then(user=>{
 if(!user?.standing)return;
 account=user;const followed=chosen===progress.rank;progress=user.standing;
 if(!matchId&&(followed||!selectable(chosen,progress,practice)))setChosen(progress.rank);else refreshRank();
}).catch(()=>{});
const game=createMatch(settings,Math.random,practice),s=game.s;game.start();s.phase='ready';
const formatName=()=>settings.singles?'단식':'복식';
function setFormat(singles){
 settings.singles=singles;
 for(const b of document.querySelectorAll('[data-play]'))b.setAttribute('aria-pressed',String((b.dataset.play==='singles')===singles));
 if(!practice){$('intro').querySelector('h1').textContent=(settings.view==='third'?'3인칭 ':'')+formatName()+' 경기';
  $('intro').querySelector('p').innerHTML=singles?'코트 전체를 혼자 지키며<br>먼저 21점을 획득하세요.':'코트에서 파트너와 호흡을 맞춰<br>먼저 21점을 획득하세요.';}
 document.querySelector('.tier-pick small').textContent=singles?'상대 난이도':'파트너 · 상대 난이도';
 document.title=(practice?'AI 연습':(mobile?'모바일 3인칭 ':settings.view==='third'?'3인칭 ':'1인칭 ')+formatName())+' · Minton Web Game';
 const url=new URL(location.href);if(singles)url.searchParams.set('play','singles');else url.searchParams.delete('play');history.replaceState(null,'',url);
 game.start();s.phase='ready';
}
for(const b of document.querySelectorAll('[data-play]'))b.onclick=()=>{if(!matchId)setFormat(b.dataset.play==='singles');};
for(const b of document.querySelectorAll('[data-view]')){
 b.setAttribute('aria-pressed',String(b.dataset.view===settings.view));
 b.onclick=()=>{if(matchId||b.dataset.view===settings.view)return;const url=new URL(location.href);if(b.dataset.view==='third')url.searchParams.set('view','third');else url.searchParams.delete('view');location.href=url;};
}
setFormat(settings.singles);
if(practice){
 document.title='AI 연습 · Minton Web Game';
 $('intro').querySelector('h1').textContent='AI 연습';
 $('intro').querySelector('p').textContent='AI의 서브를 받고 랠리를 이어가세요. 점수 없이 반복합니다.';
 document.querySelector('.score').hidden=true;
}
let court,held=null,paused=false,last=performance.now(),acc=0,lastHud=0,previousShot=null,menuOrigin=null;
let hitStop=0,stopShot=null;
// Use the match clock so a buffered contact or impact freeze also delays the camera recovery.
let lookRecoveryAt=-Infinity,lookPressAt=-Infinity,lookPressMix=0;
function smoothFraction(value){
 const t=clamp(value,0,1);
 return t*t*(3-2*t);
}
function lookMix(){
 const settling=lookPressMix*(1-smoothFraction((s.time-lookPressAt)/.06));
 const recovering=held?0:smoothFraction((s.time-lookRecoveryAt)/.34);
 return Math.max(settling,recovering);
}
function lookMultiplier(){
 return settings.swingLook+(1-settings.swingLook)*lookMix();
}
function mouseLook(dx,dy){
 const mult=lookMultiplier();
 court.look(dx*mult,dy*mult);
}
function persist(){try{localStorage.setItem(STORE,JSON.stringify(settings));}catch{}}
function updateSettings(k,value){
 if(k==='width'||k==='length')game.resize(k==='width'?value:settings.width,k==='length'?value:settings.length);
 else settings[k]=value;
 const spec=controls.find(c=>c[0]===k);$('set-'+k).value=value;$('value-'+k).textContent=value.toFixed(spec[4]<1?2:0)+' '+spec[5];persist();
}
for(const [k,title,min,max,step,unit] of controls){
 const label=document.createElement('label'),out=document.createElement('output'),input=document.createElement('input');
 input.id='set-'+k;input.type='range';input.min=min;input.max=max;input.step=step;input.value=settings[k];input.setAttribute('aria-label',title);
 out.id='value-'+k;out.textContent=settings[k].toFixed(step<1?2:0)+' '+unit;label.append(title,out,input);$('sliders').append(label);
 input.oninput=()=>updateSettings(k,Number(input.value));
}
$('reset').onclick=()=>{settings.surface=$('surface').value=defaultSurface;for(const [k] of controls)updateSettings(k,base[k]);};
const audio=createImpactAudio(),menu=$('menu');
// Third-person controls (user prompt 2026-11-30): no mouse buttons. Mouse movement moves the hand and
// racket live (the racket otherwise follows the shuttle); a quick flick is a swing. The flick path is read
// by the same gesture rules as the first-person drag (up = clear / lift / long serve, down = drop / smash,
// sideways = drive, semicircle = cut), and timing grades it PERFECT / GOOD / EARLY / LATE.
const third=settings.view==='third',tracker=third?createSwing():null;
const FLICK={start:900,stop:260,max:420,cooldown:260,scale:.5};
let flick=null,flickHistory=[],flickCooldown=0,lastPointer=null;
document.body.classList.toggle('third',third);
if(third){
 document.querySelector('.power-head>span').textContent='스윙 파워';
 document.querySelector('footer>div').innerHTML='<kbd>WASD</kbd> 이동 <kbd>SPACE</kbd> 점프 <kbd>마우스 흔들기</kbd> 스윙 (클릭 없음) <kbd>ESC</kbd> 메뉴';
 // Power gauge (user 2026-11-30): six neon parallelogram cells filled with a green -> yellow -> orange -> red
 // gradient; web on the right middle, mobile at the top. Full = red, ready for a power smash / drive.
 const pg=document.createElement('div');pg.id='power-gauge';pg.hidden=true;pg.setAttribute('aria-label','파워 게이지');
 // 7th round: narrower and taller on the web - ten cells; each cell takes its colour from the gradient.
 const PG_N=10,stops=['#3ee65a','#9ee83f','#e6ef3a','#ffc53a','#ff8a2e','#ff3a30'];
 const cellColour=i=>{const t=i/(PG_N-1)*(stops.length-1),a=Math.floor(t),f=t-a,c=k=>parseInt(stops[Math.min(a+k,stops.length-1)].slice(1),16);
  const mix=sh=>Math.round(((c(0)>>sh)&255)*(1-f)+((c(1)>>sh)&255)*f);return `rgb(${mix(16)},${mix(8)},${mix(0)})`;};
 pg.innerHTML='<div class="pg-head"><b>POWER</b><span id="pg-state"></span></div><div class="pg-bar" style="--n:'+PG_N+'">'+Array.from({length:PG_N},(_,i)=>`<i style="--i:${i};--c:${cellColour(i)}"><s></s></i>`).join('')+'</div>';
 $('arena').append(pg);
 // Third-person guide: its own animated stroke table (third/guide.js), desktop or touch version.
 $('guides').innerHTML=thirdGuide({mobile});
 // Before play: third person is open for play while it is still being updated (user 2026-11-30).
 const feedback=document.querySelector('.feedback-link')?.href??'#',aside=document.createElement('aside');aside.id='beta-note';
 aside.innerHTML='<span class="beta-tag">업데이트 중</span><b>3인칭은 아직 미완성입니다</b><p>지금까지 만든 3인칭을 먼저 플레이할 수 있게 열어 두었습니다. 카메라, 흔들기 조작, 타법 판정, 캐릭터는 계속 다듬는 중이라 어색한 부분이 있을 수 있습니다.</p><p>플레이해 보고 불편했던 점을 남겨 주시면 다음 업데이트에 반영합니다.</p>';
 const link=document.createElement('a');link.href=feedback;link.target='_blank';link.rel='noopener noreferrer';link.textContent='플레이 피드백 남기기 →';aside.append(link);$('intro').append(aside);
}
function recentSpeed(t,window){let x=0,y=0;for(const h of flickHistory)if(t-h.t<=window){x+=h.dx;y+=h.dy;}return Math.hypot(x,y)/(window/1000);}
function flickMove(dx,dy,t){
 tracker.onMove(dx,dy,t/1000);
 flickHistory.push({dx,dy,t});while(flickHistory.length&&t-flickHistory[0].t>160)flickHistory.shift();
 if(!['serve','rally'].includes(s.phase)||paused||menu.open)return;
 const speed=recentSpeed(t,60);
 if(!flick){
  if(t<flickCooldown||speed<FLICK.start)return;
  // Seed with the last 60 ms of motion in the flick's direction (a wind-up the other way is ignored).
  let nx=0,ny=0;for(const h of flickHistory)if(t-h.t<=40){nx+=h.dx;ny+=h.dy;}
  let x=0,y=0;const seed=flickHistory.filter(h=>t-h.t<=60&&h.dx*nx+h.dy*ny>0).map(h=>({x:x+=h.dx*FLICK.scale,y:y+=h.dy*FLICK.scale,t:h.t}));
  flick={start:seed[0].t,points:[{x:0,y:0,t:seed[0].t},...seed],distance:Math.hypot(x,y),peak:speed};
  return;
 }
 const last=flick.points.at(-1);flick.points.push({x:last.x+dx*FLICK.scale,y:last.y+dy*FLICK.scale,t});flick.distance+=Math.hypot(dx,dy)*FLICK.scale;flick.peak=Math.max(flick.peak,speed);
}
function flickCheck(t){if(flick&&(recentSpeed(t,40)<Math.max(FLICK.stop,flick.peak*.3)||t-flick.start>FLICK.max))releaseFlick(t);}
function releaseFlick(t){
 const g=flick;flick=null;flickCooldown=t+FLICK.cooldown;fireSwing(g,t);
}
function fireSwing(g,t){
 if(!['serve','rally'].includes(s.phase)||paused)return;
 const seconds=Math.max(.012,(t-g.start)/1000),me=s.players[0],at=s.plan?.human??s.ball;
 // Forehand or backhand from where the shuttle will be: left of the body = backhand.
 const hand=at&&at.x-me.x<-.12?'back':'fore',preview=game.preview(g.points,seconds);
 if(preview)lastRelease={type:preview.type,power:preview.power,at:performance.now()};
 game.swing(hand,g.points,seconds,{distance:0});
 hud();
}
// Touch controls (mobile): a joystick at the bottom left moves; on the right side, drag and release swings
// (a short tap is a tap gesture: hairpin at the net, short serve). The drag also moves the racket hand.
const stickEl=$('stick');
const touchScale=()=>120/(.22*Math.min(innerWidth,innerHeight));
function stickHome(){const r=Math.min(innerWidth,innerHeight);return {x:Math.max(70,r*.17)+env('left'),y:innerHeight-Math.max(70,r*.2)};}
function env(side){return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-'+side))||0;}
function showStick(){
 if(!stickEl)return;const home=stickHome(),on=stick.id!==null;
 stickEl.hidden=!mobile||!court||!active()||menu.open||paused;
 stickEl.style.left=(on?stick.cx:home.x)+'px';stickEl.style.top=(on?stick.cy:home.y)+'px';stickEl.classList.toggle('on',on);
 stickEl.firstElementChild.style.transform=`translate(${stick.x*42}px,${stick.y*42}px)`;
 const pad=$('swing-pad');if(pad)pad.hidden=stickEl.hidden;
}
function stickAt(e){
 let x=(e.clientX-stick.cx)/52,y=(e.clientY-stick.cy)/52;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}
 if(l<.14){x=0;y=0;}stick.x=x;stick.y=y;showStick();
}
function touchDown(e){
 if(!mobile||!court||menu.open||paused||!active())return;
 e.preventDefault();audio.activate();
 if(e.clientX<innerWidth*.45){
  if(stick.id!==null)return;
  // Start on the drawn stick, or anywhere in the left part (the stick jumps under the thumb).
  const home=stickHome(),onHome=Math.hypot(e.clientX-home.x,e.clientY-home.y)<90;
  stick.id=e.pointerId;stick.cx=onHome?home.x:e.clientX;stick.cy=onHome?home.y:e.clientY;canvas.setPointerCapture(e.pointerId);stickAt(e);
 }else if(!drag){
  drag={id:e.pointerId,start:e.timeStamp,points:[{x:0,y:0,t:e.timeStamp}],distance:0,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
 }
}
function touchMove(e){
 if(!mobile)return;
 if(e.pointerId===stick.id){stickAt(e);return;}
 if(!drag||e.pointerId!==drag.id)return;
 const k=touchScale(),dx=(e.clientX-drag.x)*k,dy=(e.clientY-drag.y)*k;drag.x=e.clientX;drag.y=e.clientY;
 if(!dx&&!dy)return;
 const last=drag.points.at(-1);drag.points.push({x:last.x+dx,y:last.y+dy,t:e.timeStamp});drag.distance+=Math.hypot(dx,dy);
 tracker.onMove(dx*2,dy*2,e.timeStamp/1000);
}
function touchUp(e){
 if(!mobile)return;
 if(e.pointerId===stick.id){stick.id=null;stick.x=stick.y=0;showStick();return;}
 if(drag&&e.pointerId===drag.id){const g=drag;drag=null;if(e.type==='pointerup')fireSwing(g,e.timeStamp);}
}
if(mobile){
 document.body.classList.add('mobile');
 canvas.addEventListener('pointerdown',touchDown,{passive:false});canvas.addEventListener('pointermove',touchMove);
 canvas.addEventListener('pointerup',touchUp);canvas.addEventListener('pointercancel',touchUp);
 addEventListener('resize',showStick);
}
let shownGauge=-1;
function powerGauge(){
 const pg=$('power-gauge');if(!pg)return;
 pg.hidden=!third||!active()||!$('intro').hidden;if(pg.hidden)return;
 const g=Math.round(s.gauge??0);if(g===shownGauge)return;shownGauge=g;
 const cells=pg.querySelectorAll('.pg-bar i');cells.forEach((cell,i)=>{const f=clamp(g/100*cells.length-i,0,1);cell.style.setProperty('--f',f);cell.classList.toggle('full',f>=1);});
 const ready=g>=100;pg.classList.toggle('ready',ready);
 $('pg-state').textContent=ready?'준비 완료 · 스매시·드라이브로 발동':'스매시·드라이브 타이밍으로 충전 '+g+'%';
}
// PERFECT / GOOD keep the simulation's grade; a BAD contact is EARLY or LATE by the timing error sign.
function qualityLabel(error){const g=game.grade(error);return g==='BAD'?(error<0?'EARLY':'LATE'):g;}
const active=()=>!['ready','over'].includes(s.phase);
const isLocked=()=>document.pointerLockElement===canvas;
function captureMouse(){
 if(mobile)return;
 if(!isLocked())try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{}
}
function clearInput(){held=null;flick=null;lastPointer=null;stick.id=null;stick.x=stick.y=0;drag=null;lookRecoveryAt=lookPressAt=-Infinity;lookPressMix=0;keys.clear();acc=0;}
function panel(which,origin=null){
 if(!court&&which==='pause')return;
 clearInput();paused=active();menuOrigin=origin;menu.dataset.panel=which;
 for(const [key,id] of [['settings','tuning'],['help','guides'],['pause','pause-view'],['difficulty','tier-view']])$(id).hidden=which!==key;
 $('drawer-title').textContent={settings:'경기 설정',help:'조작법',pause:'일시정지',difficulty:settings.singles?'상대 난이도':'파트너 · 상대 난이도'}[which];
 if(!menu.open)menu.showModal();
 if(isLocked())document.exitPointerLock();$('close').focus();hud();
}
function dismiss(grab=true){
 if(menuOrigin==='pause'){panel('pause');return;}
 if(menu.open)menu.close();
 paused=false;clearInput();canvas.focus({preventScroll:true});
 if(grab&&active())captureMouse();hud();
}
$('help').onclick=()=>panel('help');$('settings').onclick=()=>panel('settings');$('close').onclick=()=>dismiss();
$('pause').onclick=()=>panel('pause');$('resume').onclick=()=>dismiss();
for(const el of document.querySelectorAll('[data-panel]'))el.onclick=()=>panel(el.dataset.panel,'pause');
menu.addEventListener('cancel',e=>{e.preventDefault();dismiss(false);});
menu.addEventListener('click',e=>{if(e.target===menu){const r=menu.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();}});
function begin(){
 if(!court)return;
 if(menu.open)menu.close();menuOrigin=null;audio.activate();
 playedRank=chosen;matchId=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
 game.start(playedRank);court.resetView();
 if(!practice)document.querySelector('.score-label').textContent=formatName()+' · '+tiers[playedRank].name+' / 21점';
 previousShot=null;paused=false;clearInput();$('arena').classList.remove('lobby');$('intro').hidden=true;$('match-hud').hidden=false;
 $('pause').disabled=false;canvas.focus();captureMouse();hud();
 if(mobile)try{document.documentElement.requestFullscreen?.({navigationUI:'hide'})?.catch(()=>{});}catch{}
}
$('start').onclick=begin;$('restart').onclick=begin;
document.addEventListener('pointerlockchange',()=>{if(!isLocked()&&active()&&!menu.open)panel('pause');});
function blurPause(){clearInput();if(active()&&!menu.open)panel('pause');}
window.addEventListener('blur',blurPause);document.addEventListener('visibilitychange',()=>{if(document.hidden)blurPause();});
window.addEventListener('keydown',e=>{
 if(menu.open||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.code==='Escape'){if(active()){e.preventDefault();e.stopPropagation();panel('pause');}return;}
 if(!['serve','rally'].includes(s.phase)||paused)return;
 if(e.code==='KeyF'&&s.ball&&!third){if(!e.repeat)court.faceShuttle(s.ball);return;}
 if(!['KeyW','KeyS','KeyA','KeyD','Space'].includes(e.code))return;
 e.preventDefault();if(e.code==='Space'){if(!e.repeat)game.jump();}else keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
canvas.oncontextmenu=e=>e.preventDefault();
function addDelta(dx,dy,t){
 if(!held||!Number.isFinite(dx+dy)||(!dx&&!dy))return;
 const last=held.points.at(-1);held.points.push({x:last.x+dx,y:last.y+dy,t});held.distance+=Math.hypot(dx,dy);
 mouseLook(dx,dy);
}
canvas.onpointerdown=e=>{
 if(mobile)return;
 if(third){if(!menu.open&&court&&active()){canvas.focus({preventScroll:true});audio.activate();captureMouse();}return;}
 if(menu.open||paused||!court||held||!['serve','rally'].includes(s.phase)||![0,2].includes(e.button))return;
 canvas.focus({preventScroll:true});audio.activate();
 if(!isLocked())canvas.setPointerCapture(e.pointerId);
 const mix=lookMix();
 lookPressMix=mix<1?mix:0; // A second swing eases down from the current recovery gain.
 lookPressAt=s.time;
 held={pointer:e.pointerId,hand:e.button===0?'back':'fore',button:e.button,start:e.timeStamp,points:[{x:0,y:0,t:e.timeStamp}],distance:0,x:e.clientX,y:e.clientY};
};
// Mouse button -> MouseEvent.buttons bit. When two buttons overlap (an accidental second click),
// releasing the first one fires a move event, not pointerup, so the swing is finished from there.
const buttonBit=b=>b===0?1:b===2?2:b===1?4:0;
const released=e=>held&&e.buttons!==undefined&&!(e.buttons&buttonBit(held.button));
let lastRelease=null;
function finishSwing(e){
 if(!held)return;
 const g=held;held=null;
 if(e?.pointerId!==undefined&&canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
 const seconds=Math.max(.012,((e?.timeStamp??performance.now())-g.start)/1000),preview=game.preview(g.points,seconds);
 if(preview)lastRelease={type:preview.type,power:preview.power,at:performance.now()};
 game.swing(g.hand,g.points,seconds,{distance:centreDistance()});
 lookRecoveryAt=(s.pending?.at??s.time)+.16;
 hud();
}
function moveView(e){
 if(released(e)){finishSwing(e);return;}
 if(!court||!active()||menu.open||paused)return;
 if(third){
  const dx=isLocked()?e.movementX:lastPointer?e.clientX-lastPointer.x:0,dy=isLocked()?e.movementY:lastPointer?e.clientY-lastPointer.y:0;
  lastPointer={x:e.clientX,y:e.clientY};if(Number.isFinite(dx+dy)&&(dx||dy))flickMove(dx,dy,e.timeStamp);return;
 }
 if(held){
  if(e.pointerId!==undefined&&held.pointer!==e.pointerId)return;
  const dx=isLocked()?e.movementX:e.clientX-held.x,dy=isLocked()?e.movementY:e.clientY-held.y;
  addDelta(dx,dy,e.timeStamp);held.x=e.clientX;held.y=e.clientY;
 }else mouseLook(e.movementX,e.movementY);
}
canvas.onpointermove=e=>{if(!mobile&&!isLocked())moveView(e);};
canvas.onmousemove=e=>{if(isLocked())moveView(e);};
canvas.onpointerup=e=>{
 if(!held)return;
 // Another button let go while ours is still down: keep swinging.
 if(held.button!==e.button&&!released(e))return;
 if(!isLocked()&&held.button===e.button)addDelta(e.clientX-held.x,e.clientY-held.y,e.timeStamp);
 finishSwing(e);
};
// Released outside the canvas or window (no capture / lost focus): never leave a swing hanging.
window.addEventListener('pointerup',e=>{if(released(e))finishSwing(e);});
function cancelSwing(){
 if(!held)return;
 held=null;lookRecoveryAt=s.time;
}
canvas.onpointercancel=cancelSwing;
canvas.onlostpointercapture=()=>{if(!isLocked())cancelSwing();};
const map=$('map').getContext('2d');
function mini(){
 const W=150,H=178,w=Math.min(122,154*settings.width/settings.length),h=152,l=(W-w)/2,top=12;
 const point=(x,y)=>[75+x*w/settings.width,top+h*.5-y*h/settings.length];
 map.clearRect(0,0,W,H);map.fillStyle='#2d6555';map.fillRect(l,top,w,h);map.strokeStyle='#a4c5af';map.lineWidth=1.6;map.strokeRect(l,top,w,h);
 map.beginPath();for(const f of [.352,.5,.648]){map.moveTo(l,top+h*f);map.lineTo(l+w,top+h*f);}
 for(const v of [[0,.352],[.648,1]]){map.moveTo(75,top+h*v[0]);map.lineTo(75,top+h*v[1]);}map.stroke();
 for(const p of s.players){if(settings.singles&&p.id%2)continue;const [x,y]=point(p.x,p.y);map.fillStyle=['#d4ff83','#57d8d1','#ffb287','#ffb287'][p.id];map.beginPath();map.arc(x,y,p.id===0?6:4.5,0,Math.PI*2);map.fill();if(p.id===0){map.strokeStyle='white';map.stroke();}}
 if(s.ball){const [x,y]=point(s.ball.x,s.ball.y);map.fillStyle='white';map.fillRect(x-2,y-2,4,4);}
}
function strokeLabel(type,power){
 return shotNames[type];
}
function impactDetail(shot){
 if(!['smash','drive','slice','block'].includes(shot.type))return '';
 const direction=Math.abs(shot.angle)<3?'직선에 가까움':shot.angle<0?'하향':'상향';
 // Same boundary as the PERFECT/GOOD/BAD grade shown next to it.
 const timing=game.grade(shot.error)==='PERFECT'?'정타':shot.error<0?'이른 타점':'늦은 타점';
 return ' · '+direction+' · '+timing;
}
// After a swing the gauge keeps the released stroke and power for 1.5 s and then fades over 0.6 s.
// A new press or the next incoming shuttle keeps it on screen, so a running rally never hides it.
const gaugeHold=1500,gaugeFade=600;
function powerHud(){
 const panel=$('power-hud'),serve=s.phase==='serve'&&s.server===0;
 const incoming=s.phase==='rally'&&s.last>=2;
 const since=lastRelease?performance.now()-lastRelease.at:Infinity,live=serve||incoming||Boolean(held||flick);
 const lingering=!live&&since<gaugeHold+gaugeFade&&['serve','rally','point'].includes(s.phase);
 panel.hidden=paused||menu.open||(!live&&!lingering)||!s.ball&&!lingering;
 panel.classList.toggle('fading',lingering&&since>gaugeHold);
 if(panel.hidden)return;
 if(lingering||(!held&&since<gaugeHold)){
  const percent=Math.floor(lastRelease.power*100);
  $('preview-shot').textContent=strokeLabel(lastRelease.type,lastRelease.power);
  $('power-meter').value=percent;$('power-value').textContent=percent+'%';
  $('power-hint').textContent='방금 친 파워';
  panel.classList.remove('charging');panel.classList.add('released');
  return;
 }
 panel.classList.remove('released');
 const high=s.ball.z>=overheadHeight,smashable=s.ball.z>=smashHeight,cutHigh=s.ball.z>=attackCutHeight;
 const gesture=held||flick,swing=gesture?game.preview(gesture.points,(performance.now()-gesture.start)/1000):null;
 const percent=Math.floor((swing?.power??0)*100);
 $('preview-shot').textContent=swing?strokeLabel(swing.type,swing.power):serve?'내 서브':high?'높은 콕':'낮은 콕';
 const hints={smash:'60%부터 스매시 · 파워·정타일수록 빠르고 깊게',slice:'반원 크기로 길이 조절 · 늦으면 네트 위험',block:'낮게 받아 넘기기 · 이르면 높이 뜹니다',drive:'수평 드래그 · 정타는 낮고 빠르게'};
 // Hints follow the contact-height bands: smash from 2.0 m, drive / attacking cut 1.25-2.0 m.
 const hint=serve?'클릭 쇼트 · 위로 끌면 롱 서브':hints[swing?.type]??(smashable?'↑ 클리어　↓ 드롭·스매시　반원 커트'
  :high?'↑ 클리어　↓ 드롭·공격 드라이브　반원 공격 커트':cutHigh?'수평 드라이브 · 반원 공격 커트 · ↑ 언더':'수평 드라이브 · 반원 수비 커트 · ↑ 언더');
 // Third person: hints by the row the shuttle is in now (same rows as readFlick and the guide).
 const rowHint=s.ball?(s.ball.z>=overheadHeight?'↑ 클리어 · ↓ 드롭/스매시 · 옆 작게 커트 · 옆 크게 드라이브 · 네트 앞 ↓ 푸시':s.ball.z>=.8?'옆 작게 커트 · 옆 크게 드라이브 · ↑ 언더 · 네트 앞 작게 헤어핀':'↑ 언더 리프트 · 그 외 수비 커트'):'';
 const word=mobile?'드래그':'흔들';$('power-hint').textContent=third&&!serve&&!swing?rowHint:third?hint.replace('클릭 쇼트','짧게 '+word+(mobile?'하면':'면')+' 쇼트').replace('위로 끌면','위로 크게 '+word+(mobile?'하면':'면')).replace(/드래그/g,mobile?'드래그':'흔들기'):hint;
 $('power-meter').value=percent;$('power-value').textContent=percent+'%';
 panel.classList.toggle('charging',Boolean(held||flick));
}
// Current doubles role of the human (simulation.js rotation) so the user can follow the rotation.
function roleHint(){
 if(settings.singles)return '단식 · 코트 전체를 혼자 담당합니다';
 const F=s.form?.[0];
 if(F?.mode==='attack'&&F.front!==null)return F.front===0?'전위 · 네트 앞은 내 담당, 파트너 후위':'후위 · 뒤쪽은 내 담당, 파트너 전위';
 if(F?.mode==='transition')return '앞으로 들어가면 전위 · 파트너가 후위로 빠집니다';
 if(s.lanes[0]&&s.lastShot?.type!=='clear')return s.lanes[0].id===0?'양옆 · 내 타구 코스의 짧은 공을 따라가세요':'양옆 · 파트너가 친 코스를 따라갑니다';
 return '수비 · 양옆으로 서서 내 쪽 절반 담당';
}
function hud(){
 powerHud();
 $('ours').textContent=s.score[0];$('theirs').textContent=s.score[1];$('rally').textContent='RALLY '+String(s.rally).padStart(2,'0');
 // Third person: the player's own contact is called PERFECT / GOOD / EARLY / LATE for a moment.
 const mine=third&&!paused&&s.lastShot?.id===0&&!['short','long'].includes(s.lastShot.type)&&s.time-s.lastShot.at<1.1?qualityLabel(s.lastShot.error):null;
 $('call').textContent=paused?'일시정지':mine?(s.lastShot.boost?'POWER ':'')+mine+' · '+strokeLabel(s.lastShot.type):third?s.feedback.replace('클릭하면 시작',mobile?'오른쪽을 드래그하면 시작':'마우스를 흔들면 시작'):s.feedback;
 if(mine)$('call').dataset.quality=mine;else delete $('call').dataset.quality;
 $('detail').textContent=paused?'Ⅱ 버튼 또는 Esc로 계속하기':s.phase==='serve'?(s.server===0?(mobile?'짧게 드래그 = 쇼트 서브 · 위로 크게 드래그 = 롱 서브':third?'짧게 흔들면 쇼트 서브 · 위로 크게 흔들면 롱 서브':'클릭은 쇼트 서브 · 위로 드래그하면 롱 서브'):'대각선 서비스 코트에서 준비하세요'):s.plan?.actor===0?'내 타구 · 콕을 따라 이동하세요':s.plan?.actor===1?'파트너가 받습니다 · '+roleHint():roleHint();
 if(s.lastShot){const sh=s.lastShot;$('last-shot').textContent=(sh.hand==='back'?'백핸드 ':'포핸드 ')+strokeLabel(sh.type,sh.power);$('speed').textContent=Math.round(sh.speed)+' km/h'+(sh.id===0?' · 파워 '+Math.floor(sh.power*100)+'%':'')+(s.quality!==null?' · 타이밍 '+game.grade(sh.error)+impactDetail(sh):'')+(sh.id===0&&sh.centre!=null?' · 중앙 '+sh.centre.toFixed(1)+'m':'');}
 else{$('last-shot').textContent='—';$('speed').textContent='';}
 if(s.phase==='over'&&matchId){
  const won=s.score[0]>s.score[1],previousRank=progress.rank,finished=matchId,rank=playedRank;
  matchId=null;clearInput();
  if(isLocked())document.exitPointerLock();
  $('arena').classList.add('lobby');$('match-hud').hidden=true;$('intro').hidden=false;
  $('intro').querySelector('h1').textContent=settings.singles?(won?'승리':'패배'):won?'우리 팀 승리':'상대 팀 승리';
  const summary=s.score.join(' : ')+' · '+tiers[rank].name;
  $('intro').querySelector('p').textContent=summary;
  saveResult(finished,rank,won).then(next=>{
   progress=next;const promoted=progress.rank>previousRank;
   if(promoted){$('intro').querySelector('p').textContent=summary+' · '+tiers[progress.rank].name+' 승급!';setChosen(progress.rank);}
   refreshRank();
  });
  $('start').querySelector('span').textContent='다시 경기';$('pause').disabled=true;
 }
 const me=s.players[0];mini();
 const clock=$('serve-clock');clock.hidden=menu.open||s.phase!=='serve'||s.server<2;
 if(!clock.hidden)clock.querySelector('b').textContent=Math.ceil(Math.max(0,s.deadline-s.time));
 if(s.lastShot&&previousShot!==s.lastShot){previousShot=s.lastShot;recordShot(s.lastShot,s.rally);audio.strike(s.lastShot,me,s.players[s.lastShot.id].hit,court?.yaw||0,settings.volume);}

}
// Metres from the player's line of sight (the screen centre in first person) to the shuttle (Infinity when behind).
// Third person uses the same head-line rule, so contact and power behave exactly as in first person.
function centreDistance(){
 if(!court||!s.ball)return Infinity;
 if(third)return 0; // third person: no aiming line, timing alone sets the quality
 const q=court.aim(s.ball);
 return q.behind?Infinity:Math.hypot(q.ax,q.ay);
}
// Small read-out under the reticle while the shuttle is coming to our side: 0 = centred = full impact.
function aimReadout(){
 const el=$('aim-dist'),show=!third&&s.ball&&s.phase==='rally'&&!paused&&(s.last>>1)!==0;
 const d=show?centreDistance():Infinity;
 el.hidden=!Number.isFinite(d)||d>9.95;
 if(el.hidden)return;
 el.textContent=d.toFixed(1)+'m';
 el.dataset.level=d<=focus.sharp?'sharp':d<.6?'mid':'far';
}
function gauge(){
 aimReadout();
 const locator=$('locator');locator.hidden=true;
 if(s.ball&&s.phase==='rally'&&!paused){
  const q=court.project(s.ball);
  // Third person frames the shuttle up to the edge on purpose: the arrow only when it is really off screen.
  if(q.behind||Math.abs(q.x)>(third?1:.94)||Math.abs(q.y)>(third?1:.90)){
   const az=q.behind&&Math.abs(q.ax)<.01?1:q.ax, angle=Math.atan2(az,q.ay);
   locator.style.left=(50+43*Math.sin(angle))+'%';locator.style.top=(50-34*Math.cos(angle))+'%';locator.firstElementChild.style.transform='rotate('+angle+'rad)';locator.hidden=false;
  }
 }
 const cue=$('cue'),error=game.timing();cue.hidden=true;if(!s.ball||error===null||error<-.85||error>.55||paused)return;
 const uv=court.project(s.ball);if(!uv.visible||Math.abs(uv.x)>.99||Math.abs(uv.y)>.99)return;
 cue.hidden=false;cue.style.left=((uv.x+1)*50)+'%';cue.style.top=((1-uv.y)*50)+'%';$('ring').setAttribute('r',contactRing(error));
}
function frame(time){
 const dt=Math.min(.09,(time-last)/1000);last=time;
 // Hit-stop: a PERFECT contact freezes play for 55 ms so the clean hit is felt (user 2026-11-28).
 if(!paused&&time>=hitStop){acc+=dt*settings.pace;while(acc>=1/120){const x=mobile?stick.x:Number(keys.has('KeyD'))-Number(keys.has('KeyA')),y=mobile?-stick.y:Number(keys.has('KeyW'))-Number(keys.has('KeyS')),c=Math.cos(court.yaw),sn=Math.sin(court.yaw);
 game.tick(1/120,{x:x*c-y*sn,y:x*sn+y*c,viewX:-sn});acc-=1/120;}}
 if(s.lastShot&&s.lastShot!==stopShot){stopShot=s.lastShot;const grade=stopShot.id===0&&!['short','long'].includes(stopShot.type)?game.grade(stopShot.error):null;
 // Third person (user 2026-11-30): PERFECT holds 90 ms, GOOD 40 ms, with the impact burst in court.js.
 if(stopShot.boost)hitStop=time+120;else if(grade==='PERFECT')hitStop=time+(third?90:55);else if(third&&grade==='GOOD')hitStop=time+40;}
 if(third){const now=performance.now();tracker.update(dt,now/1000);flickCheck(now);}
 court.render(s,held,tracker?.offset);gauge();powerGauge();if(mobile)showStick();if(time-lastHud>45){hud();lastHud=time;}requestAnimationFrame(frame);
}
try{court=await createCourt(canvas,settings);$('start').disabled=false;$('start').querySelector('span').textContent='경기 시작';hud();requestAnimationFrame(frame);}
catch(e){$('intro').querySelector('p').textContent='3D 코트를 열지 못했습니다. '+e.message;$('start').querySelector('span').textContent='다시 불러오기';$('start').disabled=false;$('start').onclick=()=>location.reload();console.error(e);}
window.shuttleLab={snapshot:()=>structuredClone({phase:s.phase,paused,score:s.score,players:s.players,server:s.server,receiver:s.receiver,last:s.last,lastShot:s.lastShot,plan:s.plan,ball:s.ball,feedback:s.feedback,rally:s.rally,swings:s.swings,time:s.time,settings,actors:court?.actorCount,preparation:court?.preparation,lookMultiplier:lookMultiplier(),yaw:court?.yaw,pitch: court?.pitch,turn:court?.turn,turnGoal:court?.turnGoal,landing:s.landing,zoom:court?.zoom,lookUp:court?.lookUp,audioReady:audio.ready,impacts:audio.played,serveRemaining:s.phase==='serve'?s.deadline-s.time:null}),project:p=>court?.project(p),setGauge:v=>{s.gauge=clamp(v,0,100);}};
