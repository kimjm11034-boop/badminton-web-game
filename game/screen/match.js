import {createImpactAudio} from '../audio/impact-audio.js';
import {recordShot} from '../../lobby/progress.js';
import {defaults,createMatch,shotNames,overheadHeight,smashHeight,attackCutHeight,contactRing,keyShot,gradeFive} from '../rules/simulation.js';
import {createCourt} from '../render/court.js';
import {career,recordResult,tiers,winsToPromote,promotionMatch,selectable,LOSS_STREAK} from '../rules/ranks.js';
import {clamp,integrate} from '../rules/physics.js';
import {connectOnline,findMatch,toCourt} from '../online/online.js';
import {queueSync} from '../../lobby/sync.js';
import {gearStats} from '../rules/gear.js';
import {gearEffect} from '../rules/simulation.js';
import {createSwing} from '../racket/swing.js';
import {thirdGuide,strokeArt} from '../guide/guide.js';
// Mobile page /m/ (user 2026-11-30): third person only, touch controls, its own saved settings and a court
// a little narrower than the desktop default so it fits a phone screen.
// Third person plays a little slower (user 2026-11-30, 4th round: game speed 0.75 -> 0.66) and keeps its own
// saved settings, so first-person settings are not changed by it.
// 12-01: the game is third person only for now; the first-person code and data stay in the repository.
const mobile=location.pathname.startsWith('/m/'),thirdView=true;
const STORE=mobile?'astra-mobile-settings':thirdView?'astra-third-settings':'astra-doubles-settings';
// 7th round: a little faster again (0.66 -> 0.72); an untouched saved 0.66 follows the new default.
const base={...defaults,...(mobile?{width:6.7}:{}),...(thirdView?{pace:.72}:{})};
const $=id=>document.getElementById(id),canvas=$('court'),settings={...base},keys=new Set();
const heldShots=new Set();let shotStill=0;   // keyboard shot keys held / stand-still deadline (12-04)
// Course keys around the shot press (12-04): an arrow pressed with the shot, just before it (even if already let go)
// or up to 0.16 s after it still sets the course.
let lastArrow={lane:0,t:-1e9},shotPressedAt=-1e9;
const stick={id:null,x:0,y:0,cx:0,cy:0,armed:true,push:null};let drag=null; // touch joystick and swing drag (mobile)
// Dash (user 2026-12-01): double-tap a direction for a short, fast footwork burst (0.2 s, 2.2x speed, 0.5 s cooldown).
const dash={until:-1,ready:-1,x:0,y:0};let lastTap={code:null,t:0};
// Keyboard controls (user 2026-12-02): arrows move (double-tap = dash), Space jumps, and the left hand's twelve
// keys each play one shot - top row overhead, middle row mid-court, bottom row net and serves. Hold the key to wind
// up (backswing + power), release to swing; the arrow held at release sets the course.
// Keyboard shots (user 2026-12-02, 2nd round): only six left-hand keys, picked per situation rather than all twelve.
// Top row = over the head, home row = from below / at the net. A key that does not fit the height turns into the
// nearest real stroke (keyShot), and the HUD recommends the keys that suit the incoming shuttle (keyHint).
// Custom keys (user 2026-12-02): every keyboard action can be rebound in 설정 → 키 설정 - click the key, press a new
// one. A key already used by another action swaps with it, so no two actions share a key. Esc stays the menu key.
// Three shot keys (user 12-03): 공격 (attack), 올리기 (lift), 놓기 (place). The game picks the exact stroke from where
// the shuttle is met (game/rules/simulation.js keyShot): attack = smash overhead, drive from the side or in defence,
// push at the net; lift = clear overhead, underarm lift below; place = drop (cut with ←/→) overhead, hairpin at the
// net, defensive cut elsewhere. Dash has its own key in both control schemes, and every key can be rebound.
const KEY_ACTIONS=[['attack','공격'],['lift','올리기'],['place','놓기'],['dash','대시'],['jump','점프'],['up','앞 (네트 쪽)'],['down','뒤'],['left','왼쪽'],['right','오른쪽']];
const DEFAULT_KEYS={lift:'KeyQ',attack:'KeyW',place:'KeyE',dash:'ShiftLeft',jump:'Space',up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
const MOUSE_ACTIONS=[['up','앞 (네트 쪽)'],['down','뒤'],['left','왼쪽'],['right','오른쪽'],['dash','대시'],['jump','점프']];
const MOUSE_KEYS={up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',dash:'ShiftLeft',jump:'Space'};
const SHOT_ACTIONS=['attack','lift','place'];
const keyDefaults=()=>keyboardMode()?DEFAULT_KEYS:MOUSE_KEYS,keyStore=()=>keyboardMode()?'keys':'mouseKeys';
const keymap=()=>({...keyDefaults(),...(settings[keyStore()]||{})});
const KEY_NAMES={Space:'SPACE',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'L-SHIFT',ShiftRight:'R-SHIFT',Tab:'TAB',CapsLock:'CAPS',Enter:'ENTER',Backspace:'BACK',
 Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`'};
function keyLabel(code){
 if(KEY_NAMES[code])return KEY_NAMES[code];
 const m=/^(?:Key|Digit)(.)$/.exec(code);if(m)return m[1];
 const n=/^Numpad(.+)$/.exec(code);return n?'NUM '+n[1]:code;
}
const keyLabels=()=>Object.fromEntries(Object.entries(keymap()).map(([a,c])=>[a,keyLabel(c)]));
const shotFor=code=>{const k=keymap();return SHOT_ACTIONS.find(a=>k[a]===code)??null;};
function moveKeys(){const k=keymap();return {up:[k.up],down:[k.down],left:[k.left],right:[k.right]};}
const jumpKey=()=>keymap().jump,dashKey=()=>keymap().dash;
const escHtml=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const keyboardMode=()=>settings.control==='keyboard'&&!mobile;
function controlLabels(){
 const foot=document.querySelector('footer>div');if(!foot)return;
 const L=keyLabels();
 const move=`<kbd>${escHtml(L.up+L.left+L.down+L.right)}</kbd> 이동 <kbd>${escHtml(L.dash)}</kbd> 대시 <kbd>${escHtml(L.jump)}</kbd> 점프 `;
 foot.innerHTML=move+(keyboardMode()?[['attack','공격'],['lift','올리기'],['place','놓기']].map(([a,n])=>`<kbd>${escHtml(L[a])}</kbd> ${n}`).join(' '):'<kbd>마우스 흔들기</kbd> 스윙')+' <kbd>ESC</kbd> 메뉴';
}
// Dash key (12-03): a dash in the direction being held, straight ahead when no direction is held.
function dashNow(){if(aimingStill())return;const mk=moveKeys(),on=k=>mk[k].some(c=>keys.has(c)),x=Number(on('right'))-Number(on('left')),y=Number(on('up'))-Number(on('down')),n=Math.hypot(x,y);startDash(n?{x:x/n,y:y/n}:{x:0,y:1});}
function startDash(d){if(!['serve','rally'].includes(s.phase)||s.time<dash.ready)return;Object.assign(dash,{x:d.x,y:d.y,until:s.time+.2,ready:s.time+.5});}
const controls=[
 ['sensitivity','마우스 감도',.25,2.5,.05,'×'],['swingLook','스윙 중 시점 감도',.05,.8,.05,'×'],['volume','타구 음량',0,1,.05,'×'],['eye','눈높이',1.35,2.05,.01,'m'],['pitch','네트 기준 시선 각도',-12,18,.5,'°'],['fov','시야각',48,100,1,'°'],
 ['width','코트 폭',4.8,8,.05,'m'],['length','코트 길이',10,17,.1,'m'],['bird','콕 표시 크기',.6,2.8,.05,'×'],['pace','게임 속도',.6,1,.05,'×'],['serveWait','상대 서브 대기',1,6,.5,'s'],['arc','포핸드 스윙 폭',.55,1.6,.05,'×'],['backArc','백핸드 스윙 폭',.55,1.6,.05,'×']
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
settings.v=5;
const query=new URLSearchParams(location.search),practice=query.get('mode')==='practice';
// Sensitivity setup = tutorial (user 2026-12-01): a coach feeds each stroke ten times; the player's own timing and
// swing size are learned and saved, then applied in every game (no manual sensitivity tuning needed).
const tutorial=query.get('mode')==='tutorial',CALIB='astra-calibration';
let calib=null;try{calib=JSON.parse(localStorage.getItem(CALIB)||'null');}catch{}
if(tutorial){settings.tutorial=true;settings.singles=true;}
// Online (12-02): ?online=create[&target=11|15|21][&format=doubles] opens a friend room, ?online=CODE joins one,
// ?online=quick[&format=doubles] finds random players (21 points). The server runs the match.
const onlineParam=query.get('online'),online=Boolean(onlineParam);
let net=null,onlineStarted=false,netState=null,netAt=0,netClock=null,appliedState=null,lastInputSent=0,prevNetShot=null,prevNetScore=null,onlineHello=false;
// View and format (user 2026-11-30): third person is the same match seen from behind; singles and doubles
// in both views. The view is fixed per page load (?view=third); the format can change on the intro.
settings.view='third';settings.mobile=mobile;
settings.singles=online?query.get('format')!=='doubles':query.get('play')==='singles';   // online: ?format=doubles
const defaultSurface=practice?'study':'uniform';
settings.surface=defaultSurface;
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');if(['study','uniform'].includes(saved.surface))settings.surface=saved.surface;}catch{}
$('surface').value=settings.surface;
$('surface').onchange=()=>{settings.surface=$('surface').value;persist();};
// Crowd on / off (12-01).
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');if(['on','off'].includes(saved.crowd))settings.crowd=saved.crowd;}catch{}
settings.crowd??='on';$('crowd').value=settings.crowd;$('crowd').onchange=()=>{settings.crowd=$('crowd').value;persist();};
// Control scheme (12-02): mouse swing or keyboard (desktop only).
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');if(['mouse','keyboard'].includes(saved.control))settings.control=saved.control;}catch{}
// 12-04 (user): keyboard is the default. Settings saved before this (v<5) carried 'mouse' only as the old default.
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');if((saved.v||1)<5&&saved.control==='mouse')settings.control='keyboard';}catch{}
settings.control??='keyboard';
// Saved bindings per scheme; bindings of actions that no longer exist (the six shot keys before 12-03) are dropped.
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');for(const [store,defaults] of [['keys',DEFAULT_KEYS],['mouseKeys',MOUSE_KEYS]])if(saved[store]&&typeof saved[store]==='object')settings[store]=Object.fromEntries(Object.entries(saved[store]).filter(([a,c])=>a in defaults&&typeof c==='string'&&c&&c!=='Escape'&&c.length<24));}catch{}
// Key settings (설정 → 키 설정), for both control schemes (mouse: movement, dash and jump).
let rebinding=null;
function keyPanel(){
 let box=$('keybinds');
 if(!box){const anchor=$('control')?.closest('label');if(!anchor)return;box=document.createElement('div');box.id='keybinds';anchor.after(box);}
 box.hidden=mobile;if(box.hidden){rebinding=null;return;}
 const k=keymap();
 box.innerHTML='<h3>키 설정 <small>칸을 누른 뒤 바꿀 키를 누르세요</small></h3><div class="kb-grid">'+(keyboardMode()?KEY_ACTIONS:MOUSE_ACTIONS).map(([a,n])=>`<span>${n}</span><button type="button" data-action="${a}" class="${rebinding===a?'listening':''}">${rebinding===a?'키를 누르세요…':escHtml(keyLabel(k[a]))}</button>`).join('')+'</div><button type="button" class="kb-reset">기본 키로 되돌리기</button>';
 for(const b of box.querySelectorAll('[data-action]'))b.onclick=()=>{rebinding=rebinding===b.dataset.action?null:b.dataset.action;keyPanel();box.querySelector('.listening')?.focus();};
 box.querySelector('.kb-reset').onclick=()=>{settings[keyStore()]={};rebinding=null;afterKeys();};
}
function afterKeys(){persist();keys.clear();controlLabels();keyPanel();$('guides').innerHTML=thirdGuide({mobile,keyboard:keyboardMode(),keys:keyLabels()});}
// While a key cell is listening, the next key press is the new binding (Esc cancels). A key bound elsewhere swaps.
window.addEventListener('keydown',e=>{
 if(!rebinding)return;
 e.preventDefault();e.stopPropagation();
 if(e.code==='Escape'||!e.code){rebinding=null;keyPanel();return;}
 const k=keymap(),other=Object.keys(k).find(a=>a!==rebinding&&k[a]===e.code);
 const next={...k,[rebinding]:e.code};if(other)next[other]=k[rebinding];
 settings[keyStore()]=Object.fromEntries(Object.entries(next).filter(([a,c])=>keyDefaults()[a]!==c));
 rebinding=null;afterKeys();
},true);
if($('control')){$('control').value=settings.control;$('control').onchange=()=>{settings.control=$('control').value;persist();flick=null;
 if(keyboardMode()&&isLocked())document.exitPointerLock();controlLabels();keyPanel();$('guides').innerHTML=thirdGuide({mobile,keyboard:keyboardMode(),keys:keyLabels()});};}
keyPanel();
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
let chosen=progress.rank,chosenMate=progress.rank,picking='opp';
function setChosen(rank){
 chosen=rank;$('pick-name').textContent=tiers[rank].name;$('pick-index').textContent=String(rank+1).padStart(2,'0');refreshRank();
}
function setMate(rank){chosenMate=rank;$('pick-name-mate').textContent=tiers[rank].name;$('pick-index-mate').textContent=String(rank+1).padStart(2,'0');}
// "승급전" shows only at 9/10 wins, when the next win promotes.
function refreshRank(){
 const status=$('rank-status'),top=progress.rank===tiers.length-1;
 const text=practice?['AI 연습 · 원하는 난이도로 훈련 · 승급 집계 없음']:[
  (account?account.name:'게스트')+' · 내 등급 '+tiers[progress.rank].name,
  top?'최고 등급':progress.wins+'/'+winsToPromote+'승',
  // 12-04 demotion: show the losing streak at my tier (three in a row costs a win, or a tier from 1/10).
  ...(progress.streak?[progress.streak+'연패 · '+(LOSS_STREAK-progress.streak)+'번 더 지면 '+(progress.wins>=2||progress.rank===0?'1승 감소':tiers[Math.max(0,progress.rank-1)].name+' 강등')]:[]),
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
 $('tier-note').textContent=account?.master&&!practice?'마스터 계정 · 모든 등급을 고를 수 있습니다. 내 등급 경기만 승급에 집계됩니다.':practice?'AI 연습은 모든 난이도를 고를 수 있습니다. 승급에는 집계되지 않습니다.':'내 등급 '+tiers[progress.rank].name+'부터 초심까지 고를 수 있습니다. 내 등급 경기만 승급에 집계됩니다.';
 tiers.forEach((tier,i)=>{
  const open=selectable(i,progress,practice)||Boolean(account?.master),mine=!practice&&i===progress.rank,cleared=!practice&&i<progress.rank;
  const li=document.createElement('li'),row=document.createElement('button');
  const current=picking==='mate'?chosenMate:chosen;
  row.type='button';row.className='tier-row'+(i===current?' chosen':'')+(mine?' mine':'');row.disabled=!open;
  const tag=!open?`<span class="tag locked"><svg aria-hidden="true" class="icon"><use href="/vendor/lucide/court.svg#lock"></use></svg>${tiers[i].name} 승급 후</span>`
   :mine?`<span class="tag mine">내 등급 · ${progress.wins}/${winsToPromote}</span>`:cleared?'<span class="tag">클리어</span>':'';
  row.innerHTML=`<span class="tier-index">${String(i+1).padStart(2,'0')}</span><span class="tier-copy"><strong>${tier.name}</strong><small>${tier.blurb}</small>`
   +`<span class="stats">${bar('속도',(tier.speed-2)/4.8)}${bar('반응',(.36-tier.reaction)/.35)}${bar('공격',tier.attack/.8)}</span></span>${tag}`
   +(i===current?'<svg aria-hidden="true" class="icon pick"><use href="/vendor/lucide/court.svg#check"></use></svg>':'');
  if(open)row.onclick=()=>{if(picking==='mate')setMate(i);else setChosen(i);dismiss(false);};
  li.append(row);list.append(li);
 });
}
difficulty.onclick=()=>{picking='opp';renderTiers();panel('difficulty');document.querySelector('.tier-row.chosen')?.focus();};
$('difficulty-mate').onclick=()=>{picking='mate';renderTiers();panel('difficulty');document.querySelector('.tier-row.chosen')?.focus();};
setChosen(chosen);setMate(chosenMate);
accountCall('me').then(user=>{
 if(!user?.standing)return;
 account=user;const followed=chosen===progress.rank;progress=user.standing;
 if(!matchId&&(followed||!(selectable(chosen,progress,practice)||user.master)))setChosen(progress.rank);else refreshRank();
}).catch(()=>{});
// Equipment (12-04, lobby shop): racket and shoe stats change play; the court draws the racket, grip, uniform and
// costume.
let equipment={};try{equipment=JSON.parse(localStorage.getItem('astra-equipment')||'{}')||{};}catch{}
settings.gear=gearStats(equipment);settings.equipment=equipment;
// The learned profile shapes real games only (the tutorial measures the raw swing).
settings.calib=tutorial?null:calib;
const game=createMatch(settings,Math.random,practice||tutorial),s=game.s;game.start();s.phase='ready';
const formatName=()=>settings.singles?'단식':'복식';
function setFormat(singles){
 settings.singles=singles;
 for(const b of document.querySelectorAll('[data-play]'))b.setAttribute('aria-pressed',String((b.dataset.play==='singles')===singles));
 if(!practice){$('intro').querySelector('h1').textContent=formatName()+' 경기';
  $('intro').querySelector('p').innerHTML=singles?'코트 전체를 혼자 지키며<br>먼저 21점을 획득하세요.':'코트에서 파트너와 호흡을 맞춰<br>먼저 21점을 획득하세요.';}
 // 12-01: AI practice sets the partner and the opponents separately (the partner picker shows in doubles).
 $('difficulty').querySelector('small').textContent=practice||singles?'상대 난이도':'파트너 · 상대 난이도';
 $('difficulty-mate').hidden=!practice||singles;
 document.title=(practice?'AI 연습 · ':'')+formatName()+' · Minton Web Game';
 const url=new URL(location.href);if(singles)url.searchParams.set('play','singles');else url.searchParams.delete('play');history.replaceState(null,'',url);
 game.start();s.phase='ready';
}
for(const b of document.querySelectorAll('[data-play]'))b.onclick=()=>{if(!matchId)setFormat(b.dataset.play==='singles');};
setFormat(tutorial||settings.singles);   // the tutorial is always one-on-one with the coach
// AI practice (12-01): real scoring - service courts and consecutive serves as in a match - to 11, 15 or 21 points.
try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');if([11,15,21].includes(saved.target))settings.target=saved.target;}catch{}
function setTarget(t){settings.target=t;for(const b of document.querySelectorAll('[data-target]'))b.setAttribute('aria-pressed',String(+b.dataset.target===t));persist();}
for(const b of document.querySelectorAll('[data-target]'))b.onclick=()=>{if(!matchId)setTarget(+b.dataset.target);};
document.querySelectorAll('[data-only="practice"]').forEach(n=>n.hidden=!practice);
if(online){
 // 12-02 (2nd round): friend rooms (invite code) and quick match (random players online), singles or doubles.
 const intro=$('intro'),para=intro.querySelector('p'),quick=onlineParam==='quick',doublesWanted=query.get('format')==='doubles';
 document.title=(quick?'빠른 대전':'친구 대전')+' · Minton Web Game';intro.querySelector('h1').textContent=quick?'빠른 대전':'친구 대전';
 para.textContent='게임 서버에 연결하는 중…';
 document.querySelector('.format-pick').hidden=true;$('rank-menu').hidden=true;
 const target=[11,15,21].includes(Number(query.get('target')))?Number(query.get('target')):21;
 const status=text=>{intro.querySelector('.room-status')?.remove();if(!text)return;const st=document.createElement('p');st.className='room-status';st.textContent=text;para.after(st);};
 const handlers={
  hello(m){net?.send({t:'gear',racket:equipment.racket,shoes:equipment.shoes});
   setFormat(!m.doubles);settings.target=m.target;
   const kind=(m.doubles?'복식':'단식')+' · '+m.target+'점';
   document.title=(quick?'빠른 대전':'친구 대전')+' · Minton Web Game';intro.querySelector('h1').textContent=quick?'빠른 대전':'친구 대전';
   if(quick){para.textContent='매칭 완료! '+kind+' · 모두 들어오면 바로 시작합니다.';startLabel('곧 시작합니다',false);}
   else{
    const link=location.origin+location.pathname+'?online='+net.code;
    para.innerHTML='방 코드 <b class="room-code">'+net.code+'</b> · '+kind+'<br>친구에게 코드나 링크를 보내 주세요.<br><small class="room-link">'+link+'</small>'+(m.doubles?'<br><small>복식은 2~4명 · 모두 준비하면 시작하고 빈 자리는 AI가 맡습니다.</small>':'');
    history.replaceState(null,'',link);
    onlineHello=true;if(court)startLabel('준비',true);
   }
  },
  lobby(m){
   const mine=net.seat>>1,others=m.players.filter(q=>q.seat!==net.seat);
   const who=q=>`${(q.seat>>1)===mine?'파트너':'상대'} ${q.name}${quick?'':q.ready?' · 준비 완료':' · 준비 전'}`;
   status(others.length?others.map(who).join(' / ')+(m.doubles&&m.players.length<4?' · 빈 자리는 AI':''):'상대를 기다리는 중…');
  },
  start(){onlineStarted=true;status('');begin();},
  state(st){netState=st;netAt=performance.now();},
  over(m){onlineOver(m);},
  left(m){if(!onlineStarted)status('한 명이 나갔습니다. 다른 사람을 기다리는 중…');},
  error(m){para.textContent=m.message;if(quick){startLabel('다시 찾기',true);$('start').onclick=()=>location.reload();}},
  closed(){if(!onlineStarted&&!net?.ended)startLabel('연결 끊김',false);},
 };
 const fail=e=>{para.textContent=e.message;startLabel('다시 시도',true);$('start').onclick=()=>location.reload();};
 if(quick){
  // Quick match: 21 points, wait in the queue until the server pairs us, then join the room it opened.
  let cancelQueue=null;const t0=performance.now();let last=null;
  const show=()=>{if(!last)return;const sec=Math.floor((performance.now()-t0)/1000);
   para.textContent=`실시간 접속자 중에서 ${doublesWanted?'복식':'단식'} 상대를 찾는 중… ${sec}초 · 대기 ${last.waiting}명`+(doublesWanted?' (4명이 모이면 시작, 20초가 지나면 2명 이상일 때 빈 자리는 AI)':'');};
  const tick=setInterval(show,1000);
  startLabel('찾기 취소',true);$('start').onclick=()=>{cancelQueue?.();location.href='/';};
  findMatch({mode:doublesWanted?'doubles':'singles'},{queue(m){last=m;show();},cancel(fn){cancelQueue=fn;}})
   .then(matched=>{clearInterval(tick);startLabel('곧 시작합니다',false);$('start').onclick=begin;para.textContent='매칭 완료! 경기장에 들어가는 중…';return connectOnline({mode:'matched',matched},handlers);})
   .then(n=>{net=n;}).catch(e=>{clearInterval(tick);fail(e);});
 }else connectOnline({mode:onlineParam==='create'?'create':'join',code:onlineParam,target,doubles:doublesWanted},handlers).then(n=>{net=n;}).catch(fail);
}
function startLabel(text,enabled){$('start').querySelector('span').textContent=text;$('start').disabled=!enabled;}
function onlineOver(m){
 matchId=null;onlineStarted=false;clearInput();if(isLocked())document.exitPointerLock();if(net)net.ended=true;
 $('arena').classList.add('lobby');$('match-hud').hidden=true;$('intro').hidden=false;
 $('intro').querySelector('h1').textContent=m.won?'승리':'패배';
 $('intro').querySelector('p').textContent=m.score.join(' : ')+(m.forfeit?' · '+(m.won?'상대':'우리')+' 팀에서 나간 사람이 있어 경기가 끝났습니다':'');
 $('intro').querySelector('.room-status')?.remove();
 const quick=onlineParam==='quick',format=settings.singles?'singles':'doubles';
 startLabel(quick?'다시 찾기':'새 방 만들기',true);
 $('start').onclick=()=>{location.href=location.pathname+(quick?'?online=quick&format='+format:'?online=create&target='+(settings.target??21)+'&format='+format);};
}
if(tutorial){
 // 12-02: the sensitivity setup is the tutorial (lobby: 튜토리얼); five feeds per stroke from varied courses.
 // 12-04: lessons - shot by shot timing practice with a coach, explained for the keyboard.
 document.title='튜토리얼 · Minton Web Game';$('intro').querySelector('h1').textContent='튜토리얼';
 {const K=keyLabels();$('intro').querySelector('p').innerHTML=`샷을 골라 코치와 레슨합니다.<br>콕이 가까이 오면 <b>${K.attack}</b> 공격 · <b>${K.lift}</b> 올리기 · <b>${K.place}</b> 놓기,<br>방향키로 코스를 고르고 판정으로 타이밍을 익혀요.`;}
 document.querySelector('.format-pick').hidden=true;$('rank-menu').hidden=true;document.querySelector('.score').hidden=true;
}
if(practice){
 setTarget(settings.target??21);
 document.title='AI 연습 · Minton Web Game';
 $('intro').querySelector('h1').textContent='AI 연습';
 $('intro').querySelector('p').textContent='실전처럼 점수를 내며 연습합니다. 몇 점 경기인지, 파트너와 상대 난이도를 고르세요.';
}
let court,held=null,paused=false,last=performance.now(),acc=0,lastHud=0,previousShot=null,menuOrigin=null;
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
function persist(){try{localStorage.setItem(STORE,JSON.stringify(settings));}catch{}queueSync();}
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
// Third person is the only view (12-03: the first-person game was removed; archive/first-person/ keeps it).
const tracker=createSwing();
const FLICK={start:900,stop:260,max:420,cooldown:260,scale:.5};
// A player who swings softly or hard gets a flick threshold that matches (from the tutorial).
if(calib?.peak&&!tutorial)FLICK.start=clamp(calib.peak*.4,520,1300);
let flick=null,flickHistory=[],flickCooldown=0,lastPointer=null;
// Last released stroke and its power: the power panel keeps it for a moment after the swing.
let lastRelease=null;
document.body.classList.add('third');
{
 document.querySelector('.power-head>span').textContent='스윙 파워';
 controlLabels();
 // Power gauge (user 2026-11-30): six neon parallelogram cells filled with a green -> yellow -> orange -> red
 // gradient; web on the right middle, mobile at the top. Full = red, ready for a power smash / drive.
 const pg=document.createElement('div');pg.id='power-gauge';pg.hidden=true;pg.setAttribute('aria-label','파워 게이지');
 // 7th round: narrower and taller on the web - ten cells; each cell takes its colour from the gradient.
 const PG_N=10,stops=['#3ee65a','#9ee83f','#e6ef3a','#ffc53a','#ff8a2e','#ff3a30'];
 const cellColour=i=>{const t=i/(PG_N-1)*(stops.length-1),a=Math.floor(t),f=t-a,c=k=>parseInt(stops[Math.min(a+k,stops.length-1)].slice(1),16);
  const mix=sh=>Math.round(((c(0)>>sh)&255)*(1-f)+((c(1)>>sh)&255)*f);return `rgb(${mix(16)},${mix(8)},${mix(0)})`;};
 pg.innerHTML='<div class="pg-head"><b>파워</b><span id="pg-state"></span></div><div class="pg-bar" style="--n:'+PG_N+'">'+Array.from({length:PG_N},(_,i)=>`<i style="--i:${i};--c:${cellColour(i)}"><s></s></i>`).join('')+'</div>';
 $('arena').append(pg);
 // Third-person guide: its own animated stroke table (game/guide/guide.js), desktop or touch version.
 $('guides').innerHTML=thirdGuide({mobile,keyboard:keyboardMode(),keys:keyLabels()});
 // Before play (user 2026-11-30, 2nd pass): a short one-line note at the right edge, not a big panel.
 const feedback=document.querySelector('.feedback-link')?.href??'#',aside=document.createElement('aside');aside.id='beta-note';
 aside.innerHTML='<span class="beta-tag">BETA</span><span>계속 다듬는 중이에요</span>';
 const link=document.createElement('a');link.href=feedback;link.target='_blank';link.rel='noopener noreferrer';link.textContent='의견 보내기';aside.append(link);$('arena').append(aside);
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
let lastGesture=null,forceWind=false;   // forceWind: debug hold of the backswing (shuttleLab.forceWind)
function fireSwing(g,t){
 if(!['serve','rally'].includes(s.phase)||paused)return;
 const seconds=Math.max(.012,(t-g.start)/1000),me=s.players[0],at=s.plan?.human??s.ball;
 // Forehand or backhand from where the shuttle will be: left of the body = backhand.
 const hand=at&&at.x-me.x<-.12?'back':'fore';
 // The player's usual big swing (learned in the tutorial) maps to about 90% power.
 const k=calib?.swingUnits&&!tutorial?clamp(105/calib.swingUnits,.6,1.8):1,points=k===1?g.points:g.points.map(q=>({x:q.x*k,y:q.y*k,t:q.t}));
 const last=g.points.at(-1);lastGesture={units:Math.hypot(last.x,last.y),peak:g.peak??null};
 if(tutorial&&tut.cur)Object.assign(tut.cur,lastGesture);
 g={...g,points};const preview=game.preview(g.points,seconds);
 if(preview)lastRelease={type:preview.type,power:preview.power,at:performance.now()};
 // The racket follows through the way the hand was swung (12-03); the gesture's last stretch gives the direction.
 {const pts=g.points,a=pts[Math.max(0,pts.length-8)],z=pts.at(-1);court.swingDir(z.x-a.x,z.y-a.y);}
 if(online)onlineSwing(hand,{points:g.points.slice(-96),seconds},preview?.type);else game.swing(hand,g.points,seconds,{distance:0});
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
 stickEl.style.left=home.x+'px';stickEl.style.top=home.y+'px';stickEl.classList.toggle('on',on);
 stickEl.firstElementChild.style.transform=`translate(${stick.x*42}px,${stick.y*42}px)`;
 const pad=$('swing-pad');if(pad)pad.hidden=true;
 if(shotPad){shotPad.hidden=stickEl.hidden;if(!shotPad.hidden)padLabels();}
}
// Shot buttons (user 12-04): the keyboard's three shot keys as buttons on the right, plus dash. A press swings at
// once (power from timing and reach), the joystick's direction at the press picks the course (left / middle /
// right), and the player stands still while a button is held. Each button shows what it will play right now.
let shotPad=null,padShown='';
if(mobile){
 shotPad=document.createElement('div');shotPad.id='shot-pad';shotPad.hidden=true;
 shotPad.innerHTML=[['place','놓기'],['lift','올리기'],['attack','공격'],['dash','대시']].map(([a,n])=>`<button type="button" data-shot="${a}"><b>${n}</b><small></small></button>`).join('');
 $('arena').append(shotPad);
 for(const b of shotPad.querySelectorAll('button')){
  b.addEventListener('pointerdown',e=>{
   e.preventDefault();e.stopPropagation();audio.activate();if(!court||menu.open||paused||!active())return;
   const a=b.dataset.shot;b.classList.add('down');
   if(a==='dash'){const m=Math.hypot(stick.x,stick.y);startDash(m>.2?{x:stick.x/m,y:-stick.y/m}:{x:0,y:1});return;}
   heldShots.add('touch'+e.pointerId);keyboardShot(a);
  },{passive:false});
  const up=e=>{b.classList.remove('down');heldShots.delete('touch'+e.pointerId);};
  b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('pointerleave',up);
 }
}
function padLabels(){
 const serve=s.phase==='serve'&&s.server===0,names={};
 for(const a of ['attack','lift','place'])names[a]=serve?(a==='place'?'쇼트 서브':'롱 서브'):s.phase==='rally'&&s.plan?.human&&(s.last>>1)===1?(shotNames[keyStroke(a)]??''):'';
 const key=JSON.stringify(names);if(key===padShown)return;padShown=key;
 for(const b of shotPad.querySelectorAll('[data-shot]'))b.querySelector('small').textContent=names[b.dataset.shot]??'';
}
function stickAt(e){
 let x=(e.clientX-stick.cx)/52,y=(e.clientY-stick.cy)/52;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}
 if(l<.14){x=0;y=0;}stick.x=x;stick.y=y;showStick();
 // Mobile dash: push the stick the same way twice quickly (back near the centre in between).
 const m=Math.hypot(x,y);if(m<.3)stick.armed=true;
 if(m>.75&&stick.armed){stick.armed=false;const now=performance.now(),d={x:x/m,y:-y/m};
  if(stick.push&&now-stick.push.t<320&&d.x*stick.push.d.x+d.y*stick.push.d.y>.7)startDash(d);stick.push={t:now,d};}
}
function touchDown(e){
 if(!mobile||!court||menu.open||paused||!active())return;
 e.preventDefault();audio.activate();
 if(e.clientX<innerWidth*.45){
  if(stick.id!==null)return;
  // Fixed joystick (user 12-04): it never moves - a touch near it (within 150 px) steers from its centre.
  const home=stickHome();if(Math.hypot(e.clientX-home.x,e.clientY-home.y)>150)return;
  stick.id=e.pointerId;stick.cx=home.x;stick.cy=home.y;canvas.setPointerCapture(e.pointerId);stickAt(e);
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
 pg.hidden=tutorial||!active()||!$('intro').hidden;if(pg.hidden)return;
 const g=Math.round(s.gauge??0);if(g===shownGauge)return;shownGauge=g;
 const cells=pg.querySelectorAll('.pg-bar i');cells.forEach((cell,i)=>{const f=clamp(g/100*cells.length-i,0,1);cell.style.setProperty('--f',f);cell.classList.toggle('full',f>=1);});
 const ready=g>=100;pg.classList.toggle('ready',ready);
 $('pg-state').textContent=ready?'가득!':g+'%';
}
// Shot label at the racket (user 2026-12-01, replaces the swing-power panel): the stroke name in English, small,
// at the racket head's upper right (forehand) or upper left (backhand), coloured by the impact grade.
const SHOT_EN={smash:'SMASH',clear:'CLEAR',drop:'DROP',drive:'DRIVE',push:'PUSH',slice:'CUT',block:'DEFENSIVE CUT',net:'HAIRPIN',crossNet:'CROSS HAIRPIN',lift:'LIFT',short:'SHORT SERVE',long:'LONG SERVE'};
const shotTagEl=document.createElement('div');shotTagEl.id='shot-tag';shotTagEl.hidden=true;shotTagEl.setAttribute('aria-hidden','true');$('arena').append(shotTagEl);
let tagShot=null,tagAt=0,tagX=null,tagY=null;
function shotTag(){
 const sh=s.lastShot;
 if(sh&&sh.id===0&&sh!==tagShot){
  tagShot=sh;tagAt=performance.now();tagX=tagY=null;
  shotTagEl.textContent=(sh.boost?'POWER ':'')+(SHOT_EN[sh.type]??sh.type.toUpperCase());
  shotTagEl.dataset.quality=['short','long'].includes(sh.type)?'SERVE':qualityLabel(sh.error,sh);shotTagEl.dataset.side=sh.hand==='back'?'left':'right';
 }
 const age=performance.now()-tagAt,show=tagShot&&age<1150&&!paused&&court;
 if(!show){shotTagEl.hidden=true;return;}
 const q=court.project(court.ownHead());if(!q.visible){shotTagEl.hidden=true;return;}
 const r=canvas.getBoundingClientRect(),x=(q.x+1)/2*r.width,y=(1-q.y)/2*r.height,side=shotTagEl.dataset.side==='left'?-1:1;
 tagX=tagX===null?x:tagX+(x-tagX)*.35;tagY=tagY===null?y:tagY+(y-tagY)*.35;
 shotTagEl.hidden=false;shotTagEl.style.left=(tagX+side*22)+'px';shotTagEl.style.top=(tagY-22-age*.018)+'px';
 shotTagEl.style.transform=`translate(${side<0?'-100%':'0'},-50%)`;shotTagEl.style.opacity=String(Math.min(1,(1150-age)/320));
}
// PERFECT / GOOD keep the simulation's grade; a BAD contact is EARLY or LATE by the timing error sign.
// Five grades (12-04): EARLY · GOOD · PERFECT · BAD · LATE - the simulation's own grade when the shot carries one.
function qualityLabel(error,shot=null){return shot?.grade??gradeFive(error);}
// Lessons (user 12-04, replaces the sensitivity tutorial): pick a shot and the coach - who never misses - keeps
// feeding it. Overheads, underarm and defence are a running rally with the coach from the first shuttle; drive, cut
// and hairpin start with five hand-fed shuttles, then the coach rallies. Every shuttle stays on the floor where it
// stopped (court.keepShuttles) until another lesson is picked, like a coaching session with a basket of shuttles.
const LESSONS=[
 {id:'smash',name:'스매시',key:'attack',fed:0,how:'코치가 높게 계속 올려 줍니다. 머리 위로 오면 내리꽂으세요.'},
 {id:'clear',name:'클리어',key:'lift',fed:0,how:'높은 공을 상대 코트 끝까지 높고 길게 보냅니다.'},
 {id:'drop',name:'드롭',key:'place',fed:0,how:'코트 뒤쪽에서 머리 위 공을 네트 앞에 살짝 떨어뜨립니다.'},
 {id:'cut',name:'커트',key:'place',fed:5,how:'코트 중간~앞에서 머리 위 공을 빠르고 짧게. 5개 뒤 코치와 랠리.'},
 {id:'drive',name:'드라이브',key:'attack',fed:5,how:'가슴 높이로 빠르게 오는 공을 수평으로. 5개 뒤 코치와 랠리.'},
 {id:'hairpin',name:'헤어핀',key:'place',fed:5,how:'네트 앞 낮은 공을 살짝 넘깁니다. 좌우 방향키면 크로스. 5개 뒤 랠리.'},
 {id:'under',name:'언더',key:'lift',fed:0,how:'앞쪽으로 떨어지는 낮은 공을 아래에서 높게 올립니다.'},
 {id:'defence',name:'수비',key:'lift',fed:0,how:'코치가 여러 코스로 스매시합니다. 올리기로 띄우거나 공격으로 드라이브 수비.'}];
const lessonOf=id=>LESSONS.find(l=>l.id===id)??LESSONS[0];
let lessonId='smash';try{lessonId=lessonOf(localStorage.getItem('minton-lesson')).id;}catch{}
const tut={state:'off',cur:null,fed:0,nextAt:0,hits:0,perfect:0,hitShot:null};
// Lesson picker (user 12-04): like the difficulty picker - a button that opens a list of shots with what each one
// practises; the same list opens from '레슨 방식 변경' during a lesson.
const KEY_WORD={attack:'공격',lift:'올리기',place:'놓기'};
const lessonBar=document.createElement('div');lessonBar.id='lesson-bar';lessonBar.hidden=true;$('arena').append(lessonBar);
const lessonView=document.createElement('div');lessonView.id='lesson-view';lessonView.hidden=true;
lessonView.innerHTML='<p class="lesson-note">연습할 샷을 고르세요. 코치는 실수하지 않습니다.</p><ol id="lesson-list"></ol>';
$('tier-view')?.after(lessonView);
function renderLessonList(){
 const K=keyLabels(),list=$('lesson-list');if(!list)return;list.replaceChildren();
 LESSONS.forEach((l,i)=>{
  const li=document.createElement('li'),row=document.createElement('button');row.type='button';row.className='tier-row'+(l.id===lessonId?' chosen':'');
  row.innerHTML=`<span class="tier-index">${String(i+1).padStart(2,'0')}</span><span class="tier-copy"><strong>${l.name}</strong><small>${l.how}</small></span><span class="tag">${keyboardMode()?escHtml(K[l.key])+' ':''}${KEY_WORD[l.key]}</span>`
   +(l.id===lessonId?'<svg aria-hidden="true" class="icon pick"><use href="/vendor/lucide/court.svg#check"></use></svg>':'');
  row.onclick=()=>{pickLesson(l.id);dismiss(false);};
  li.append(row);list.append(li);
 });
}
function renderLessons(){
 const L=lessonOf(lessonId),i=LESSONS.indexOf(L);
 if($('lesson-pick-name')){$('lesson-pick-name').textContent=L.name;$('lesson-pick-index').textContent=String(i+1).padStart(2,'0');}
 const name=$('lesson-now');if(name)name.textContent=L.name;
 const st=$('lesson-stats');if(st)st.textContent=tut.hits?`친 공 ${tut.hits} · PERFECT ${tut.perfect}`:'콕이 오면 '+(keyboardMode()?keyLabels()[L.key]+' ':'')+KEY_WORD[L.key];
 renderLessonList();
}
function pickLesson(id){
 lessonId=lessonOf(id).id;try{localStorage.setItem('minton-lesson',lessonId);}catch{}
 if(tut.state==='drill')startLesson();else renderLessons();
}
function startLesson(){
 const L=lessonOf(lessonId);
 court.clearShuttles();court.keepShuttles(true);
 Object.assign(tut,{state:'drill',fed:0,hits:0,perfect:0,hitShot:s.lastShot,nextAt:performance.now()+600});
 game.lesson(L.id,!L.fed);s.phase='feed';s.ball=null;s.pending=null;s.plan=null;
 lessonBar.hidden=false;renderLessons();
}
if(tutorial){
 lessonBar.innerHTML='<span class="lesson-head"><b>레슨</b><strong id="lesson-now"></strong></span><button type="button" id="lesson-change">레슨 방식 변경</button><small id="lesson-stats"></small>';
 $('start').insertAdjacentHTML('beforebegin','<button id="lesson-pick" class="tier-pick" type="button" aria-haspopup="dialog"><span class="tier-index" id="lesson-pick-index">01</span><span class="tier-copy"><small>연습할 샷</small><strong id="lesson-pick-name"></strong></span><svg aria-hidden="true" class="icon"><use href="/vendor/lucide/court.svg#chevron-down"></use></svg></button>');
 $('lesson-pick').onclick=()=>{renderLessonList();panel('lesson');document.querySelector('#lesson-list .chosen')?.focus();};
 $('lesson-change').onclick=()=>{renderLessonList();panel('lesson');document.querySelector('#lesson-list .chosen')?.focus();};
 renderLessons();
}
// Every frame in a lesson: count my hits, feed the next shuttle once the last one is down.
function tutTick(){
 if(!tutorial||tut.state!=='drill'||paused)return;
 const L=lessonOf(lessonId),sh=s.lastShot;
 if(sh&&sh.id===0&&sh!==tut.hitShot&&!['short','long'].includes(sh.type)){tut.hitShot=sh;tut.hits++;if(sh.grade==='PERFECT')tut.perfect++;renderLessons();}
 if(s.phase==='feed'&&performance.now()>=tut.nextAt){
  tut.fed++;game.lesson(L.id,!L.fed||tut.fed>L.fed);
  game.feed(L.id,Math.min(1,(tut.fed-1)/5));tut.nextAt=performance.now()+700;
 }
}
const active=()=>!['ready','over'].includes(s.phase);
const isLocked=()=>document.pointerLockElement===canvas;
function captureMouse(){
 if(mobile||keyboardMode())return;
 if(!isLocked())try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{}
}
function clearInput(){held=null;flick=null;heldShots.clear();lastPointer=null;stick.id=null;stick.x=stick.y=0;drag=null;lookRecoveryAt=lookPressAt=-Infinity;lookPressMix=0;keys.clear();acc=0;}
function panel(which,origin=null){
 if(!court&&which==='pause')return;
 clearInput();paused=active();menuOrigin=origin;menu.dataset.panel=which;
 for(const [key,id] of [['settings','tuning'],['help','guides'],['pause','pause-view'],['difficulty','tier-view'],['lesson','lesson-view']])if($(id))$(id).hidden=which!==key;
 $('drawer-title').textContent={lesson:'레슨 방식',settings:'경기 설정',help:'조작법',pause:'일시정지',difficulty:picking==='mate'?'파트너 난이도':practice||settings.singles?'상대 난이도':'파트너 · 상대 난이도'}[which];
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
 if(online&&!onlineStarted){if(net){net.send({t:'ready'});startLabel('상대 준비를 기다리는 중…',false);}return;}
 playedRank=chosen;matchId=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
 if(!online)game.start(playedRank,practice&&!settings.singles?chosenMate:playedRank);court.resetView();
 if(tutorial)startLesson();
 document.querySelector('.score-label').textContent=online?(onlineParam==='quick'?'빠른 대전 · ':'친구 대전 · ')+(settings.singles?'단식':'복식')+' / '+(settings.target??21)+'점':formatName()+' · '+(practice?'AI 연습':tiers[playedRank].name)+' / '+(practice?settings.target??21:21)+'점';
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
 // Lessons (12-04): arrows held while the coach gets the next shuttle ready still count for the course.
 if(!['serve','rally'].includes(s.phase)&&!(tutorial&&s.phase==='feed')||paused)return;
 const shot=keyboardMode()?shotFor(e.code):null;
 if(shot){e.preventDefault();heldShots.add(e.code);if(!e.repeat)keyboardShot(shot);return;}
 const mk=moveKeys(),moveCodes=Object.values(mk).flat();
 if(e.code===dashKey()){e.preventDefault();if(!e.repeat)dashNow();return;}
 if(!moveCodes.includes(e.code)&&e.code!==jumpKey())return;
 e.preventDefault();if(e.code===jumpKey()){if(!e.repeat){if(online)net?.send({t:'jump'});else game.jump();}}else{
  // Dash (12-01): the same direction key twice within 0.26 s.
  if(!e.repeat){const now=performance.now();if(lastTap.code===e.code&&now-lastTap.t<260)startDash({up:{x:0,y:1},down:{x:0,y:-1},left:{x:-1,y:0},right:{x:1,y:0}}[Object.keys(mk).find(a=>mk[a].includes(e.code))]);lastTap={code:e.code,t:now};}
  keys.add(e.code);
  // Arrow just after the shot key: re-aim the stroke that is about to land (simulation aimShot).
  if(keyboardMode()&&!e.repeat){const km=keymap(),lane=e.code===km.left?-1:e.code===km.right?1:e.code===km.up?0:null;
   if(lane!==null){lastArrow={lane,t:performance.now()};if(performance.now()-shotPressedAt<160){if(online)net?.send({t:'aim',lane});else game.aimShot(0,lane);}}}
 }
});
window.addEventListener('keyup',e=>{keys.delete(e.code);heldShots.delete(e.code);});
// While a shot key is down, and for 0.3 s after pressing it, the arrows only aim: the player stands still so an arrow
// pressed with the shot cannot walk the player away from the shuttle (user 12-04).
const aimingStill=()=>(keyboardMode()||mobile)&&(heldShots.size>0||performance.now()<shotStill);
// Keyboard shot (user 12-04): the key press IS the swing - a quick backswing and straight through, no holding.
// Power comes from the timing and the distance to the shuttle (worked out by the simulation: on time and at a
// comfortable reach = full power). The arrow held at the press picks the course: ← left, → right, ↑ or none the
// middle - placed against where the opponents stand (game/rules/simulation.js laneX).
function keyboardShot(type){
 if(!['serve','rally'].includes(s.phase)||paused||menu.open)return;
 const me=s.players[0],at=s.plan?.human??s.ball,km=keymap();
 const held=(keys.has(km.right)?1:0)-(keys.has(km.left)?1:0),recent=performance.now()-lastArrow.t<160?lastArrow.lane:0;
 shotPressedAt=performance.now();
 const lane=mobile?(stick.x>.35?1:stick.x<-.35?-1:0):held||(keys.has(km.up)?0:recent),hand=at&&at.x-me.x<-.12?'back':'fore';
 const serve=s.phase==='serve',stroke=serve?(type==='place'?'short':'long'):type;
 shotStill=performance.now()+300;
 const force={type:stroke,power:serve?.75:1,aim:lane,lane:true,auto:!serve};
 lastGesture={units:null,peak:null};if(tutorial&&tut.cur)Object.assign(tut.cur,{units:null});
 lastRelease={type:serve?stroke:keyStroke(type,lane),power:force.power,at:performance.now()};
 court.swingDir(0,0);
 if(online)onlineSwing(hand,{seconds:.1,force},stroke);else game.swing(hand,[{x:0,y:0,t:0}],.1,{distance:0,force});
 hud();
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(mobile)return;
 if(!menu.open&&court&&active()){canvas.focus({preventScroll:true});audio.activate();captureMouse();}
};
// Mouse movement is the swing gesture (a flick selects the stroke); keyboard controls ignore the mouse.
function moveView(e){
 if(!court||!active()||menu.open||paused||keyboardMode())return;
 const dx=isLocked()?e.movementX:lastPointer?e.clientX-lastPointer.x:0,dy=isLocked()?e.movementY:lastPointer?e.clientY-lastPointer.y:0;
 lastPointer={x:e.clientX,y:e.clientY};if(Number.isFinite(dx+dy)&&(dx||dy))flickMove(dx,dy,e.timeStamp);
}
canvas.onpointermove=e=>{if(!mobile&&!isLocked())moveView(e);};
canvas.onmousemove=e=>{if(isLocked())moveView(e);};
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
 const word=mobile?'드래그':'흔들';$('power-hint').textContent=!serve&&!swing?rowHint:hint.replace('클릭 쇼트','짧게 '+word+(mobile?'하면':'면')+' 쇼트').replace('위로 끌면','위로 크게 '+word+(mobile?'하면':'면')).replace(/드래그/g,mobile?'드래그':'흔들기');
 $('power-meter').value=percent;$('power-value').textContent=percent+'%';
 panel.classList.toggle('charging',Boolean(held||flick));
}
// Current doubles role of the human (simulation.js rotation) so the user can follow the rotation.
function roleHint(){
 if(tutorial){const L=lessonOf(lessonId),K=keyLabels();return L.name+' 레슨 · 콕이 오면 '+(keyboardMode()?K[L.key]+' ':'')+({attack:'공격',lift:'올리기',place:'놓기'})[L.key]+' · '+K.left+K.up+K.right+' 코스';}
 if(settings.singles)return '단식 · 코트 전체를 혼자 담당합니다';
 const F=s.form?.[0];
 if(F?.mode==='attack'&&F.front!==null)return F.front===0?'전위 · 네트 앞은 내 담당, 파트너 후위':'후위 · 뒤쪽은 내 담당, 파트너 전위';
 if(F?.mode==='transition')return '앞으로 들어가면 전위 · 파트너가 후위로 빠집니다';
 if(s.lanes[0]&&s.lastShot?.type!=='clear')return s.lanes[0].id===0?'양옆 · 내 타구 코스의 짧은 공을 따라가세요':'양옆 · 파트너가 친 코스를 따라갑니다';
 return '수비 · 양옆으로 서서 내 쪽 절반 담당';
}
// Keyboard (12-03): what each of the three keys will play at the coming contact (same rule as the simulation).
function keyContext(){
 const h=s.plan?.human??s.ball;if(!h)return null;
 const me=s.players[0],k=(settings.length??13.4)/13.4;return {z:h.z,front:Math.abs(h.y)<1.98*k&&Math.abs(me.y)<1.98*k+.48,rear:Math.abs(me.y)>4.1*k};
}
function keyStroke(type,aim=0){const k=keyContext();return k?keyShot(type,k.z,k.front,k.z,aim,k.rear):type;}
function keyHint(){
 const K=keyLabels(),t=(...xs)=>xs.map(([a,n])=>K[a]+' '+n).join('  ·  ');
 if(s.phase==='serve')return s.server===0?t(['lift','롱 서브'],['place','쇼트 서브']):null;
 const h=s.plan?.human;if(s.phase!=='rally'||!h||(s.last>>1)===0)return null;
 const name=(type,aim=0)=>shotNames[keyStroke(type,aim)]??keyStroke(type,aim);
 const place=name('place'),cut=name('place',1);
 return t(['attack',name('attack')],['lift',name('lift')],['place',place+(cut!==place?' ('+K.left+K.right+' '+cut+')':'')]);
}
function hud(){
 powerHud();
 $('ours').textContent=s.score[0];$('theirs').textContent=s.score[1];$('rally').textContent=s.rally?'랠리 '+s.rally:'';
 // Third person: the player's own contact is called EARLY / GOOD / PERFECT / BAD / LATE for a moment (+ 삑샷).
 const mine=!paused&&s.lastShot?.id===0&&!['short','long'].includes(s.lastShot.type)&&s.time-s.lastShot.at<1.1?qualityLabel(s.lastShot.error,s.lastShot):null;
 $('call').textContent=paused?'일시정지':mine?(s.lastShot.boost?'POWER ':'')+mine+' · '+strokeLabel(s.lastShot.type)+(s.lastShot.mishit?' · 삑샷':'')+(s.lastShot.pushed?' · 밀림':''):s.feedback.replace('클릭하면 시작',mobile?'오른쪽 버튼을 누르면 시작':keyboardMode()?'샷 키를 누르면 시작':'마우스를 흔들면 시작');
 if(mine)$('call').dataset.quality=mine;else delete $('call').dataset.quality;
 const tip=keyboardMode()&&!paused?keyHint():mobile&&!paused&&s.phase==='serve'&&s.server===0?'놓기 = 쇼트 서브 · 올리기·공격 = 롱 서브':null;
 $('detail').textContent=tip?tip:paused?'Ⅱ 버튼 또는 Esc로 계속하기':s.phase==='serve'?(s.server===0?(mobile?'짧게 드래그 = 쇼트 서브 · 위로 크게 드래그 = 롱 서브':'짧게 흔들면 쇼트 서브 · 위로 크게 흔들면 롱 서브'):'대각선 서비스 코트에서 준비하세요'):s.plan?.actor===0?'내 타구 · 콕을 따라 이동하세요':s.plan?.actor===1?'파트너가 받습니다 · '+roleHint():roleHint();
 if(s.lastShot){const sh=s.lastShot;$('last-shot').textContent=strokeLabel(sh.type,sh.power);$('speed').textContent=Math.round(sh.speed)+' km/h'+(sh.id===0?' · 파워 '+Math.floor(sh.power*100)+'%':'')+(s.quality!==null?' · 타이밍 '+game.grade(sh.error)+impactDetail(sh):'');}
 else{$('last-shot').textContent='—';$('speed').textContent='';}
 if(s.phase==='over'&&matchId&&!online){
  const won=s.score[0]>s.score[1],previousRank=progress.rank,finished=matchId,rank=playedRank;
  matchId=null;clearInput();
  if(isLocked())document.exitPointerLock();
  $('arena').classList.add('lobby');$('match-hud').hidden=true;$('intro').hidden=false;
  $('intro').querySelector('h1').textContent=settings.singles?(won?'승리':'패배'):won?'우리 팀 승리':'상대 팀 승리';
  const summary=s.score.join(' : ')+' · '+(practice?'AI 연습 '+(settings.target??21)+'점':tiers[rank].name);
  $('intro').querySelector('p').textContent=summary;
  // AI practice never touches the tier record.
  (practice?Promise.resolve(progress):saveResult(finished,rank,won)).then(next=>{
   const previousWins=progress.wins;progress=next;const promoted=progress.rank>previousRank,demoted=progress.rank<previousRank;
   if(promoted){$('intro').querySelector('p').textContent=summary+' · '+tiers[progress.rank].name+' 승급!';setChosen(progress.rank);}
   else if(demoted){$('intro').querySelector('p').textContent=summary+' · 3연패로 '+tiers[progress.rank].name+' 강등';setChosen(progress.rank);}
   else if(!won&&progress.wins<previousWins)$('intro').querySelector('p').textContent=summary+' · 3연패로 1승 감소 ('+progress.wins+'/'+winsToPromote+')';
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
function gauge(){
 const locator=$('locator');locator.hidden=true;
 if(s.ball&&s.phase==='rally'&&!paused){
  const q=court.project(s.ball);
  // Third person frames the shuttle up to the edge on purpose: the arrow only when it is really off screen.
  if(q.behind||Math.abs(q.x)>1||Math.abs(q.y)>1){
   const az=q.behind&&Math.abs(q.ax)<.01?1:q.ax, angle=Math.atan2(az,q.ay);
   locator.style.left=(50+43*Math.sin(angle))+'%';locator.style.top=(50-34*Math.cos(angle))+'%';locator.firstElementChild.style.transform='rotate('+angle+'rad)';locator.hidden=false;
  }
 }
 const cue=$('cue'),error=game.timing();cue.hidden=true;if(!s.ball||error===null||error<-.85||error>.55||paused)return;
 const uv=court.project(s.ball);if(!uv.visible||Math.abs(uv.x)>.99||Math.abs(uv.y)>.99)return;
 cue.hidden=false;cue.style.left=((uv.x+1)*50)+'%';cue.style.top=((1-uv.y)*50)+'%';$('ring').setAttribute('r',contactRing(error));
}
// Movement input in court coordinates (camera-relative keys / stick, dash), shared by local and online play.
function moveInput(){
 if(aimingStill())return {x:0,y:0,boost:1};
 const mk=moveKeys(),on=k=>mk[k].some(c=>keys.has(c)),x=mobile?stick.x:Number(on('right'))-Number(on('left')),y=mobile?-stick.y:Number(on('up'))-Number(on('down'));
 const c=Math.cos(court.yaw),sn=Math.sin(court.yaw),dashing=s.time<dash.until,ix=dashing?dash.x:x,iy=dashing?dash.y:y;
 return {x:ix*c-iy*sn,y:ix*sn+iy*c,boost:dashing?2.2:1};
}
// Online play (12-03 rework, user: lag, inputs not matching what happens, not smooth like single play):
//  - my own player moves on my screen at once and the server takes my position (checked for speed), so there is no
//    rubber-banding; only the serve setup or a big disagreement moves me to the server's spot;
//  - the shuttle is advanced from the newest snapshot with the same physics to the displayed time every frame, and
//    the other players are extended along their velocity and eased, so nothing jumps between snapshots;
//  - a swing carries the time the shuttle was shown at; the server meets the shuttle where I saw it (lag compensation).
function onlineSwing(hand,body,type){
 if(!net||!['serve','rally'].includes(s.phase))return;
 net.send({t:'swing',hand,...body,at:s.time});
 // Show the swing at once; my own racket keeps this local timing (the server's copy is not applied to it).
 const p=s.players[0],h=s.plan?.human;Object.assign(p,{swing:s.time,strikeAt:s.time+.065,hand,shot:type??p.shot,hit:h?{x:h.x,y:h.y,z:h.z}:null});
 lastRelease={type:type??'drive',power:body.force?.power??.7,at:performance.now()};
}
const OWN_LOCAL=['x','y','vx','vy','swing','strikeAt','hand','shot','hit'];
function onlineStep(dt){
 if(!onlineStarted||!netState)return;
 const me=s.players[0],inp=moveInput(),pace=net?.pace??.72;   // the room always runs at .72, whatever the local speed setting
 const st=netState;
 if(st!==appliedState){
  const phaseChanged=st.phase!==s.phase||st.server!==s.server;appliedState=st;
  for(const k of ['phase','score','server','receiver','last','rally','serviceFlight','deadline','landing','gauge','gauges','lastShot','event'])s[k]=st[k];
  s.plan=st.plan?{...st.plan,human:st.plan.humans?.[0]}:null;
  st.players.forEach((q,i)=>{
   if(!q)return;const P=s.players[i];
   if(i===0){
    for(const [k,v] of Object.entries(q))if(!OWN_LOCAL.includes(k))P[k]=v;
    const far=Math.hypot(q.x-P.x,q.y-P.y);
    // The serve setup places everyone; while serving, the server keeps me in the service court.
    if(phaseChanged||far>1.6||s.phase==='point'){P.x=q.x;P.y=q.y;}
    else if(s.phase==='serve'&&s.server===0){P.x+=(q.x-P.x)*.35;P.y+=(q.y-P.y)*.35;}
   }else{
    const {x,y,...rest}=q;Object.assign(P,rest);P.net={x,y,vx:q.vx||0,vy:q.vy||0};
    if(phaseChanged||Math.hypot(x-P.x,y-P.y)>2.5){P.x=x;P.y=y;}
   }
  });
  // Display clock: follows the snapshots without jumping; a large gap (pause, tab switch) snaps.
  if(netClock===null||Math.abs(netClock-st.time)>.3||phaseChanged)netClock=st.time;
  // Call-outs from my side of the court.
  if(s.lastShot&&s.lastShot!==prevNetShot&&s.lastShot.at!==prevNetShot?.at){prevNetShot=s.lastShot;s.feedback=(s.lastShot.id===0?'나':(s.lastShot.id>>1)===0?'파트너':'상대')+' · '+(shotNames[s.lastShot.type]??s.lastShot.type);}
  const sc=s.score.join(':');if(prevNetScore!==null&&sc!==prevNetScore){const mine=s.score[0]>Number(prevNetScore.split(':')[0]);s.feedback=mine?'득점':'실점';}prevNetScore=sc;
  if(s.phase==='serve')s.feedback=s.server===0?'내 서브':(s.server>>1)===0?'파트너 서브':'상대 서브';
 }
 if(!paused){
  netClock+=dt*pace;
  const expected=st.time+(performance.now()-netAt)/1000*pace;netClock+=(expected-netClock)*Math.min(1,dt*4);
 }
 s.time=netClock;
 // Shuttle: the newest snapshot moved on to the displayed time.
 if(st.ball){
  const b={...st.ball};
  if(s.phase==='rally'){let left=clamp(netClock-st.time,0,.25);while(left>1e-6){const h=Math.min(1/120,left);integrate(b,h);left-=h;}}
  s.ball=b;
 }else s.ball=null;
 // Other players: last known spot carried along their velocity, eased.
 const lead=clamp(netClock-st.time,0,.15),ease=1-Math.exp(-dt*16);
 for(const P of s.players.slice(1)){if(!P.net)continue;P.x+=(P.net.x+P.net.vx*lead-P.x)*ease;P.y+=(P.net.y+P.net.vy*lead-P.y)*ease;}
 // My movement, at the server's speed.
 if(['serve','rally'].includes(s.phase)&&!paused){
  const n=Math.max(1,Math.hypot(inp.x,inp.y)),v=4.65*inp.boost*dt*pace,shoes=gearEffect(settings.gear);
  me.x=clamp(me.x+inp.x/n*v*shoes.lateral,-3,3);me.y=clamp(me.y+inp.y/n*v*shoes.forward,-7.1,-.35);me.vx=inp.x/n*4.65*inp.boost;me.vy=inp.y/n*4.65*inp.boost;
 }
 const now=performance.now();
 if(now-lastInputSent>25){lastInputSent=now;const mv=paused?{x:0,y:0,boost:1}:inp,at=toCourt({x:me.x,y:me.y},net.seat);net?.send({t:'input',...toCourt(mv,net.seat),px:at.x,py:at.y});}
}
function frame(time){
 const dt=Math.min(.09,(time-last)/1000);last=time;
 if(online)onlineStep(dt);
 else if(!paused){acc+=dt*settings.pace;while(acc>=1/120){const mk=moveKeys(),on=k=>mk[k].some(c=>keys.has(c)),still=aimingStill(),x=still?0:mobile?stick.x:Number(on('right'))-Number(on('left')),y=still?0:mobile?-stick.y:Number(on('up'))-Number(on('down')),c=Math.cos(court.yaw),sn=Math.sin(court.yaw);
 // Dash (12-01): for a moment the input is the dash direction at double speed.
 const dashing=!still&&s.time<dash.until,ix=dashing?dash.x:x,iy=dashing?dash.y:y;
 game.tick(1/120,{x:ix*c-iy*sn,y:ix*sn+iy*c,viewX:-sn,boost:dashing?2.2:1});acc-=1/120;}}
 {const now=performance.now();tracker.update(dt,now/1000);flickCheck(now);}
 // A swing gesture under way = backswing (court.js).
 tutTick();court.render(s,null,tracker.offset,Boolean(flick||drag||forceWind));gauge();powerGauge();shotTag();if(mobile)showStick();if(time-lastHud>45){hud();lastHud=time;}requestAnimationFrame(frame);
}
try{court=await createCourt(canvas,settings);if(online){if(onlineHello)startLabel('준비',true);else if(onlineParam!=='quick')startLabel('서버 연결 중…',false);}else{$('start').disabled=false;$('start').querySelector('span').textContent=tutorial?'레슨 시작':'경기 시작';}hud();requestAnimationFrame(frame);}
catch(e){$('intro').querySelector('p').textContent='3D 코트를 열지 못했습니다. '+e.message;$('start').querySelector('span').textContent='다시 불러오기';$('start').disabled=false;$('start').onclick=()=>location.reload();console.error(e);}
window.shuttleLab={snapshot:()=>structuredClone({phase:s.phase,paused,score:s.score,players:s.players,server:s.server,receiver:s.receiver,last:s.last,lastShot:s.lastShot,plan:s.plan,ball:s.ball,feedback:s.feedback,rally:s.rally,swings:s.swings,time:s.time,settings,actors:court?.actorCount,lookMultiplier:lookMultiplier(),yaw:court?.yaw,pitch: court?.pitch,turn:court?.turn,turnGoal:court?.turnGoal,landing:s.landing,zoom:court?.zoom,lookUp:court?.lookUp,audioReady:audio.ready,impacts:audio.played,serveRemaining:s.phase==='serve'?s.deadline-s.time:null,grounded:court?.groundedCount}),project:p=>court?.project(p),setGauge:v=>{s.gauge=clamp(v,0,100);},forceWind:on=>{forceWind=Boolean(on);},ownHead:()=>court?.ownHead(),pose:()=>({twist:court?.twist,windW:court?.windW,handDistance:court?.handDistance})};
