import {touchLabels,touchPositions,orientationKey} from '/game/screen/touch-layout.js';
import {ready,user,currentStanding,currentRanking,refreshStanding,accountPanel,getSocialCounts,dismissFriendInvite} from './home.js';
import {queueSync} from './sync.js';
import {initSeason, destArt} from './park-season.js';
import {showMatchLoading, hideMatchLoading} from './park-vs.js';
import {RACKETS, SHOES, UNIFORMS, COSTUMES, GRIP_COLORS, RACKET_STATS, SHOE_STATS, BANNER_LOOKS, PROFILE_LOOKS, SMASH_EFFECTS, RENAME_TICKET} from '/game/rules/gear.js';
import {cleanNickname, nicknameProblem, MASTER_NICKNAME} from '/game/rules/nickname.js';
import {catalogItem, ownsItem, benefitUnlocked} from '/game/rules/gold.js';
import {missionBoard} from '/game/rules/missions.js';
import {tiers,pointsFor} from '/game/rules/ranks.js';
import {ladderPoints,ladderMarginToPromote,seasonName,seasonOf} from '/game/rules/ladder.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ───────── 계정과 게스트 전적 ───────── */
const defaultEquip = {racket:'starter',shoes:'basic',uniform:'basic',grip:GRIP_COLORS[0],head:null,face:null,banner:'basic',card:'basic',smash:'arcade'};
// 12-11 (user): me.tier / me.points are the public ranking tier (tournament games; profile, banners, park, rooms).
// me.single is the single-play tier (AI games), only used where the player picks AI games. Guests have no ranking
// (me.ranked = false, shown as 손님).
const me = {name:'게스트',tier:0,points:0,ranked:false,shield:0,single:{rank:0,points:0},equip:{...defaultEquip},recent:[]};
function restoreProfile(){
  const standing=currentStanding(),ranking=currentRanking();
  me.name=user?.nickname || user?.name || '게스트';
  me.single={rank:standing.rank??0,points:standing.points??0};
  me.ranked=!!ranking; me.tier=ranking?.rank??0; me.points=ranking?.points??0; me.shield=ranking?.shield??0;
  try { me.equip={...defaultEquip,...JSON.parse(localStorage.getItem('astra-equipment')||'{}')}; } catch {}
  for (const [slot,list] of [['racket',RACKETS],['shoes',SHOES],['uniform',UNIFORMS],['banner',BANNER_LOOKS],['card',PROFILE_LOOKS],['smash',SMASH_EFFECTS]]) {
    if (!list.some(item=>item.id===me.equip[slot])) me.equip[slot]=defaultEquip[slot];
  }
  // The player card's record is the tournament record too.
  Object.assign(me,{wins:ranking?.wins??0,losses:ranking?.losses??0,best:ranking?.best??0,recent:ranking?.recent??[]});
  flushPlayEntries().catch(()=>{});
  bind();
  const accBtn = $('account-open');
  if (touchCourt && user) { accBtn.textContent = '랭킹'; accBtn.classList.add('ranking-go'); }
  else { accBtn.textContent = user ? '계정 관리' : '로그인'; accBtn.classList.remove('ranking-go'); }
  syncPerfMode();
  if ($('ranking') && !$('ranking').hidden) loadRanking(false);
  // 12-07 (user): logging in or out in the park re-enters the live park, so everyone - me included - sees the
  // account's nickname and tier instead of the guest it joined as. 'minton-account' also fires on every account
  // refresh, so only a real change of who I am (or my standing) reconnects.
  const key=[user?.id??user?.name??'',me.name,me.tier,me.points].join('|');
  if(parkLive&&liveKey!==null&&key!==liveKey)parkLive.rejoin();
  liveKey=key;
}
let liveKey=null;
function formDate(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(5, 10).replace('-', '.');
}
async function flushPlayEntries(){
  const owner=user;
  if(!owner)return;
  const prefix='minton-pending-play:'+owner.name+':';
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    if(user!==owner)return;
    const res=await fetch('/api/account/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({match:key.slice(prefix.length)})});
    if(!res.ok)return;
    const {plays}=await res.json();
    localStorage.removeItem(key);
    if(user===owner)owner.plays=Math.max(owner.plays||0,plays);
  }
}
function countPlay(match){
  if(!match)return;
  const key=user?'minton-pending-play:'+user.name+':':'minton-play:guest:';
  localStorage.setItem(key+match,'1');
  if(user)flushPlayEntries().catch(()=>{});
}
function saveEquipment(){localStorage.setItem('astra-equipment',JSON.stringify(me.equip));queueSync();}
$('lab-fab').onclick=()=>{
  const notes=$('lab-notes');notes.hidden=!notes.hidden;$('lab-fab').setAttribute('aria-expanded',String(!notes.hidden));
  const entries={
    // 12-08 (user): phones and the app get touch wording (no mouse, no keys; the back button steps back).
    lobby:['배드민턴 공원',touchCourt?'간판을 눌러 입장하세요. 프로필을 누르면 선수증과 대회 현황이 열리고, 선수증을 눌러 뒤집으면 최근 다섯 경기 기록을 볼 수 있습니다. 뒤로가기 버튼으로 한 단계씩 돌아갑니다.':'간판을 눌러 입장하세요. 프로필에 마우스를 올리면 대회 현황을 보고, 선수증을 뒤집으면 최근 다섯 경기 기록을 확인할 수 있습니다.'],
    arena:['대회 신청','단식과 복식 모두 15점 단판입니다. 내 등급 정규전, 친구 방 코드, 자동 매칭 중 한 가지를 선택하세요.'],
    lesson:['민턴 아카데미','AI 연습은 초심부터 국가대표까지 선택할 수 있습니다. 헌볼 레슨은 체크한 순서로 진행하며 세 번 받아치면 다음 샷으로 넘어갑니다.'],
    shop:['라켓 상점',`장비를 누르면 내 선수에게 착용한 모습을 볼 수 있습니다. ${touchCourt?'캐릭터를 손가락으로 밀어 돌려 보세요':'드래그로 캐릭터를 돌려 보세요'}. 보유한 장비는 경기에 적용됩니다.`],
    match:['경기 화면','내 선수는 민트색, 파트너는 주황색으로 표시됩니다. 타구 판정과 경기 기록은 실제 랠리에 맞춰 표시됩니다.']
  };
  const [title,body]=entries[scene==='dest'?dest:scene];$('notes-body').innerHTML='<h4>'+title+'</h4><p>'+body+'</p>';
};
const tierName = i => tiers[i]?.name ?? '';
const myTierName = () => me.ranked ? tierName(me.tier) : '손님';   // my public tier label
// 12-06 (user): long names shrink to fit their box instead of being cut. Width in "Hangul characters".
const textWeight = t => [...String(t)].reduce((n, c) => n + (/[가-힣]/.test(c) ? 1 : c === ' ' ? .35 : .62), 0);
const fitScale = (text, room) => Math.max(.4, Math.min(1, room / Math.max(1, textWeight(text))));
const FIT_ROOM = {'card-name': 5.2, 'card-tier': 4.2};   // characters that fit at full size on the player card
let rankingChanged = false, lastRankPos = {singles: null, doubles: null}, lastRankSeason = null, rankSeenAccount = null;
function rankSeenKey(accountName, season, mode = 'singles') { return mode === 'singles' ? `minton-rank-seen:${accountName}:${season}` : `minton-rank-seen:${accountName}:${season}:${mode}`; }
function syncBadges() {
  const missionReady = user && !user.master ? (user.missions?.ready ?? 0) : 0;
  const socialAlerts = user ? (getSocialCounts?.()?.alerts ?? 0) : 0;
  const hasRankChange = !!(user && !user.master && rankingChanged);
  const fmt = n => n > 9 ? '9+' : String(n);

  const mDot = $('mission-ready-tag');
  if (mDot) { mDot.hidden = missionReady <= 0; if (missionReady > 0) mDot.textContent = fmt(missionReady); }

  const fDot = $('friends-ready-tag');
  if (fDot) { fDot.hidden = socialAlerts <= 0; if (socialAlerts > 0) fDot.textContent = fmt(socialAlerts); }

  const rDot = $('ranking-change-tag');
  if (rDot) { rDot.hidden = !hasRankChange; rDot.textContent = '!'; }

  const pDot = $('profile-rank-tag');
  if (pDot) { pDot.hidden = !(touchCourt && hasRankChange); pDot.textContent = '!'; }

  const accBtn = $('account-open');
  if (accBtn) accBtn.classList.toggle('has-rank-change', !!(touchCourt && hasRankChange));

  const outerDot = $('badge-mission-dot');
  if (outerDot) {
    const total = missionReady + socialAlerts;
    if (total > 0) {
      outerDot.hidden = false;
      outerDot.classList.remove('is-bang');
      outerDot.textContent = fmt(total);
    } else if (hasRankChange) {
      outerDot.hidden = false;
      outerDot.classList.add('is-bang');
      outerDot.textContent = '!';
    } else {
      outerDot.hidden = true;
      outerDot.classList.remove('is-bang');
    }
  }
}
function applyRankingSeen(data, acknowledge = false) {
  if (!user || user.master || !data?.me || data.me.master) {
    rankingChanged = false;
    syncBadges();
    return;
  }
  const season = data.season ?? seasonOf(Date.now());
  const mode = data.mode === 'doubles' ? 'doubles' : 'singles';
  const curVal = data.me.ranked && Number.isInteger(data.me.pos) ? String(data.me.pos) : 'unranked';
  lastRankPos[mode] = curVal;
  lastRankSeason = season;
  const key = rankSeenKey(user.name, season, mode);
  try {
    if (acknowledge) {
      localStorage.setItem(key, curVal);
      // Re-evaluate whether the other mode still has an unacknowledged change.
      const other = mode === 'doubles' ? 'singles' : 'doubles';
      const otherPrev = localStorage.getItem(rankSeenKey(user.name, season, other));
      rankingChanged = lastRankPos[other] !== null && otherPrev !== null && otherPrev !== lastRankPos[other];
    } else {
      const prev = localStorage.getItem(key);
      if (prev === null) {
        localStorage.setItem(key, curVal);
      } else if (prev !== curVal) {
        rankingChanged = true;
      }
    }
  } catch { rankingChanged = false; }
  syncBadges();
}
async function checkRankingChange() {
  if (!user || user.master) {
    rankingChanged = false;
    lastRankPos = {singles: null, doubles: null};
    rankSeenAccount = null;
    syncBadges();
    return;
  }
  try {
    const [rS, rD] = await Promise.all(['singles', 'doubles'].map(m =>
      fetch('/api/ranking/leaderboard?limit=1&mode=' + m, { cache: 'no-store', signal: AbortSignal.timeout?.(8000) }).then(r => r.ok ? r.json() : null).catch(() => null)
    ));
    const open = $('ranking') && !$('ranking').hidden;
    rankingChanged = false;
    if (rS) applyRankingSeen(rS, open && rankingMode === 'singles');
    if (rD) applyRankingSeen(rD, open && rankingMode === 'doubles');
  } catch {}
}
function bind() {
  for (const el of document.querySelectorAll('[data-bind]')) {
    const k = el.dataset.bind;
    el.textContent = k === 'name' ? me.name : k === 'tier' ? myTierName() : k === 'points' ? me.points : k === 'pct' ? me.points + '%' : k === 'coins' ? (user?.coins ?? 0).toLocaleString() : el.textContent;
    if (k === 'tier') el.dataset.tier = me.tier;   // tier colour (12-06): see .tier-fx in park.css
    for (const [cls, room] of Object.entries(FIT_ROOM)) if (el.classList.contains(cls)) el.style.setProperty('--fit', fitScale(el.textContent, room));
  }
  const coinsEl = $('live-coins');
  if (coinsEl) coinsEl.hidden = !user;
  if (!user) { rankingChanged = false; lastRankPos = {singles: null, doubles: null}; rankSeenAccount = null; }
  else if (rankSeenAccount !== user.name) { rankSeenAccount = user.name; checkRankingChange(); }
  syncBadges();
  if ($('missions') && !$('missions').hidden) renderMissions();
}
const marginToPromote = (points=me.single.points) => Array.from({length:15},(_,i)=>i+1).find(i=>points+pointsFor(true,i)>=100);

/* ───────── 게임 설정 저장소 (경기 화면과 같은 키) ───────── */
const incoming=new URLSearchParams(location.search);
const touchCourt=document.documentElement.dataset.device==='touch';
const STORE = touchCourt?'astra-mobile-settings':'astra-third-settings';
if(touchCourt)document.querySelector('.stage-cap span').textContent='밀어서 돌려 보기';
const KEY_ACTIONS = [['attack', '공격', '스매시 · 드라이브 · 푸시'], ['lift', '올리기', '클리어 · 언더'], ['place', '놓기', '드롭 · 커트 · 헤어핀'], ['dash', '대시', ''], ['jump', '점프', ''],
  ['up', '앞', '네트 쪽'], ['down', '뒤', ''], ['left', '왼쪽', ''], ['right', '오른쪽', '']];
const DEFAULT_KEYS = {lift: 'KeyQ', attack: 'KeyW', place: 'KeyE', dash: 'ShiftLeft', jump: 'Space', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight'};
const KEY_NAMES = {Space: 'SPACE', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', Tab: 'TAB', CapsLock: 'CAPS', Enter: 'ENTER',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`'};
const keyLabel = code => KEY_NAMES[code] ?? (/^(?:Key|Digit)(.)$/.exec(code)?.[1]) ?? code.replace(/^Numpad/, 'NUM ');
function readSettings() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } }
function writeSettings(patch) { try { localStorage.setItem(STORE, JSON.stringify({...readSettings(), ...patch, v: 5})); syncPerfMode(); queueSync(); } catch {} }
const isLitePerf = () => !!readSettings().perfMode || matchMedia('(prefers-reduced-motion:reduce)').matches;
function syncPerfMode() {
  document.documentElement.dataset.perf = isLitePerf() ? 'lite' : 'full';
}
syncPerfMode();
// 12-06 (user): the keyboard is the only desktop control - the mouse-swing scheme is gone.
const control = () => 'keyboard';
const keymap = () => ({...DEFAULT_KEYS, ...(readSettings().keys || {})});
const shotKeys = () => ({...DEFAULT_KEYS, ...(readSettings().keys || {})});

/* ───────── 장면 전환 ───────── */
const scenes = {lobby: $('lobby'), dest: $('dest'), match: $('match')};
let scene = 'lobby';
function syncLobbyPause() {
  const paused = scene !== 'lobby' || scenes.lobby.classList.contains('entering')
    || !!document.querySelector('.overlay:not([hidden]), dialog[open]');
  document.body.classList.toggle('lobby-paused', paused);
}
// P0 (12-13): automatically pause background 3D park & snow loops whenever any overlay or modal dialog is open.
{
  const pauseObs = new MutationObserver(syncLobbyPause);
  for (const el of document.querySelectorAll('.overlay, #account-panel')) {
    pauseObs.observe(el, {attributes: true, attributeFilter: ['hidden', 'open']});
  }
  $('account-panel')?.addEventListener('close', syncLobbyPause);
}
function setScene(name) { $('lab-notes').hidden=true;$('lab-fab').setAttribute('aria-expanded','false');scene = name; for (const [k, el] of Object.entries(scenes)){el.classList.toggle('is-on', k === name);el.inert=k!==name;} syncLobbyPause(); }
function toast(text, ms = 2200) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }

/* ───────── 1. 공원 로비 ───────── */
const park = $('park'), parkCam = $('park-cam');
const LAMPS = [[148, 302], [268, 468], [553, 380], [700, 440], [742, 358], [858, 290], [925, 500], [971, 300], [1025, 395], [1097, 500], [1185, 440], [1216, 522], [1385, 215], [1408, 262], [90, 290], [826, 140], [1304, 497]];
document.querySelector('.lamps').innerHTML = LAMPS.map(([x, y], i) => `<i style="left:${x / 15.68}%;top:${y / 5.49}%;animation-delay:${-(i * .37) % 3.2}s;animation-duration:${2.6 + (i % 4) * .4}s"></i>`).join('');
document.querySelector('.petals').innerHTML = Array.from({length: 26}, (_, i) => {
  const left = i % 2 ? 84 + Math.random() * 16 : Math.random() * 14, d = 8 + Math.random() * 7;
  return `<i style="left:${left}%;--d:${d}s;--delay:${-Math.random() * d}s;--s1:${(Math.random() * 6 - 3).toFixed(1)}cqw;--s2:${(Math.random() * 8 - 6).toFixed(1)}cqw;--s3:${(Math.random() * 14 - 9).toFixed(1)}cqw"></i>`;
}).join('');
// 12-07 (user): 지금 달로 공원 풍경·날씨를 바꾼다 (park-season.js).
initSeason({lobby: $('lobby'), img: document.querySelector('.park-img')});
// 간판·클릭 영역은 기존 1568 × 549 좌표에 고정하고 풍경만 아래로 이어 그린다.
const parkView = $('park-view'), PW = 1568, PH = 549, ART_HEIGHT = 1100;
const parkPan = {t: .55, w: 0, h: 0, portrait: false};
function layoutPark() {
  const W = innerWidth, H = innerHeight;
  const scale = Math.max(W / PW, H / ART_HEIGHT, W / H < .95 ? H * .62 / PH : 0);
  parkPan.w = PW * scale; parkPan.h = PH * scale;
  parkPan.portrait = parkPan.w > W + 1;
  park.style.width = parkPan.w + 'px'; park.style.height = parkPan.h + 'px';
  parkView.classList.toggle('portrait', parkPan.portrait);
  if (parkPan.portrait) parkView.scrollLeft = .3 * parkPan.w - W / 2;

}
function panPark() {}
addEventListener('resize', layoutPark);
// 12-07 (user): the park stays still - no parallax following the mouse.
layoutPark();
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => enter(b.dataset.go));
// 간판 하나에 강조가 한 가지만: 간판 글자·테두리 빛·말풍선이 같은 'hot' 상태로 함께 켜지고 꺼진다.
function hotSign(k) { for (const el of document.querySelectorAll('.sign-text,.sign-halo,.sign')) el.classList.toggle('hot', el.dataset.for === k || el.dataset.go === k && el.classList.contains('sign')); }
for (const s of document.querySelectorAll('.sign,.hit')) { s.addEventListener('pointerenter', () => hotSign(s.dataset.go)); s.addEventListener('pointerleave', () => hotSign(null)); s.addEventListener('focus', () => hotSign(s.dataset.go)); s.addEventListener('blur', () => hotSign(null)); }
let statusAt=0;
async function refreshLobbyStatus(){
  if(Date.now()-statusAt<5000)return;
  statusAt=Date.now();
  try{
    const res=await fetch('/api/lobby/status',{cache:'no-store'});
    if(!res.ok)throw Error();
    const data=await res.json();$('live-q').textContent=data.waiting;$('live-courts').textContent=data.courts;
  }catch{$('live-q').textContent=$('live-courts').textContent='—';}
}
const badgeWrap = $('badge-wrap');
function setBadgeDrawer(open) {
  badgeWrap.classList.toggle('open', open);
  $('badge').setAttribute('aria-expanded', String(open));
  if (open) refreshLobbyStatus();
}
for(const event of ['pointerenter','focusin']) badgeWrap.addEventListener(event, refreshLobbyStatus);
$('badge').onclick = e => {
  e.stopPropagation();
  // Mobile (1-tap dropdown drawer): tap opens profile / mission / gold / status drawer; PC opens profile directly.
  if (touchCourt) setBadgeDrawer(!badgeWrap.classList.contains('open'));
  else openProfile();
};
$('badge-profile-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); openProfile(); };
$('mission-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); openMissions(); };
$('ranking-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); openRanking(); };
$('friends-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); accountPanel('friends'); };
document.addEventListener('click', e => { if (badgeWrap.classList.contains('open') && !badgeWrap.contains(e.target)) setBadgeDrawer(false); });
$('gear-btn').onclick = () => { setBadgeDrawer(false); openSettings(); };

const ORIGIN = {arena: [30, 40], lesson: [70, 32], shop: [83.5, 56]};
const DEST = {
  arena: {kicker: 'SHUTTLE PARK ARENA', title: '대회 체육관'},
  lesson: {kicker: 'MINTON ACADEMY', title: '민턴 아카데미 · 레슨장'},
  shop: {kicker: 'RACKET SHOP', title: '라켓 상점'},
};
let busy = false, dest = null;
const film = $('film'), inside = $('inside'), cam = $('cam');
let visit = 0, cancelDoor = null;
// 12-07: pointing at a building starts fetching its door picture (this season's), so the door shows at once.
// QA-13: preload via Image() cache instead of <link rel="prefetch"> so clicking right after hover does not trigger a
// second parallel download of the same 400+ KB door poster.
const prefetched=new Map();
function prefetchImage(src){
  if(!src||prefetched.has(src)||navigator.connection?.saveData)return;
  const img=new Image();img.decoding='async';img.src=src;
  img.decode?.().catch(()=>{});
  prefetched.set(src,img);
}
function prefetchDoor(k){
  if(!k)return;
  const a=destArt(k);
  prefetchImage(a.poster);
  prefetchImage(a.inside);
}
// P1 (12-13): pre-decode profile pass artwork during idle so opening the Profile medal never stalls on first frame.
{const idle=window.requestIdleCallback||(fn=>setTimeout(fn,1200));idle(()=>prefetchImage('/lobby/park/pass.webp'));}
for(const el of document.querySelectorAll('.sign,.hit,.portrait-park [data-go]'))for(const ev of ['pointerenter','focus','touchstart'])el.addEventListener(ev,()=>prefetchDoor(el.dataset.go),{passive:true});
let doorFilmSrc='';
function prepareDoor(k) {
  film.pause();
  inside.classList.remove('on');
  // P1 (12-13): set only poster & inside image before the park zoom; defer heavy MP4 src binding until after the zoom
  // finishes so hardware H.264 decoder init never stutters the park zoom animation.
  const art = destArt(k);
  doorFilmSrc = art.film;
  film.poster = art.poster;
  inside.src = art.inside;
}
function bindDoorFilm() {
  if (!doorFilmSrc || isLitePerf()) return;
  if (!film.getAttribute('src') || !film.src.endsWith(doorFilmSrc)) film.src = doorFilmSrc;
}
async function enter(k) {
  if (busy) return;
  busy = true;
  const ticket = ++visit;
  cancelDoor?.();
  prepareDoor(k);
  const lobby = $('lobby');
  if (scene === 'lobby') {
    const [ox, oy] = ORIGIN[k];
    parkCam.style.setProperty('--ox', ox + '%');
    parkCam.style.setProperty('--oy', oy + '%');
    lobby.classList.add('entering');
    syncLobbyPause();
    parkCam.style.setProperty('--zoom', isLitePerf() ? 1.12 : 1.28);
    await wait(isLitePerf() ? 180 : 360);
    if (ticket !== visit) return;
  }
  closeOverlays(); showDest(k, ticket); setScene('dest');
  await wait(isLitePerf() ? 220 : 520);
  if (ticket !== visit) return;
  lobby.classList.remove('entering'); parkCam.style.setProperty('--zoom', 1.02);
  syncLobbyPause();
  busy = false;
}
function toPark() {
  const wasMatch = scene === 'match';
  ++visit; cancelDoor?.(); film.pause(); busy = false;
  stopMatch(); closeOverlays(); closeShop();
  const lobby = $('lobby');
  lobby.classList.remove('entering');
  parkCam.style.setProperty('--zoom', 1.02);
  setScene('lobby'); dest = null; $('vs').hidden=true;restoreProfile();
  if (wasMatch && user) { refreshStanding().catch(()=>{}); checkRankingChange(); }
}

/* ───────── 2. 목적지 ───────── */
// 12-07 (3G tests: the court's models only started downloading after the form and the door - 10 s of waiting on a slow
// line): at the gym or the academy, while the player fills in the form, fetch what the court will need. /game/assets is
// cached for a day (vercel.json), so the court then takes these from the browser cache. Phones get their own page but
// the same models. Skipped when the browser asks to save data.
let courtPrefetched=false;
function prefetchCourt(){
  if(courtPrefetched||navigator.connection?.saveData)return;courtPrefetched=true;
  for(const f of ['player.meshopt.glb','shuttle.glb','shuttle-lite.glb','racket.glb','clip-contacts.json','audio/touch.wav','audio/drive.wav','audio/power.wav'])
    fetch('/game/assets/'+f,{priority:'low'}).catch(()=>{});
}
function showDest(k, ticket) {
  dest = k; const d = DEST[k];
  $('dest').classList.remove('boarding');
  cam.style.setProperty('--cz', 1);
  $('hotspots').innerHTML = ''; $('board-wrap').innerHTML = ''; closeShop();
  $('dest-title').innerHTML = `<small>${d.kicker}</small>${d.title}`; $('dest-title').classList.add('on');
  $('back').querySelector('span').textContent = '공원으로';
  // P1 (12-13): stagger heavy court prefetch & MP4 binding until after the entrance zoom + 3D board-in settle.
  if (k !== 'shop') {
    setTimeout(() => {
      if (ticket !== visit || scene !== 'dest') return;
      bindDoorFilm();
      const idle = window.requestIdleCallback || (fn => setTimeout(fn, 150));
      idle(() => { if (scene === 'dest') prefetchCourt(); });
    }, isLitePerf() ? 450 : 1200);
  }
  setTimeout(async () => {
    if (ticket !== visit || scene !== 'dest') return;
    if (k === 'shop') {
      toast('상점 문이 열립니다');
      if (await openDoor() && ticket === visit) openShop();
    } else {
      $('dest').classList.add('boarding');
      if (k === 'arena') arenaBoard();else lessonBoard();
      // 12-06 live park / 12-12 friend invite: opens the friend room (null = make one, else join that code).
      if(k==='arena' && parkChallenge){
        const c=parkChallenge;parkChallenge=null;initialEntry=false;pendingInvite=c.code;
        pickArena('fmt', c.doubles ? 'doubles' : 'singles');pickArena('mode','multi');pickArena('multi','friend');
      }
      if(initialEntry){
        initialEntry=false;
        const fmt=(incoming.get('format')||incoming.get('play'))==='doubles'?'doubles':'singles';
        if(k==='arena' && (pendingInvite||incoming.has('online')||incoming.has('play'))){
          pickArena('fmt',fmt);pickArena('mode',pendingInvite||incoming.has('online')?'multi':'single');
          if(form.mode==='multi')pickArena('multi',incoming.get('online')==='quick'?'tour':'friend');
        }
        if(k==='lesson' && ['practice','tutorial'].includes(incoming.get('mode'))){
          const ai=incoming.get('mode')==='practice';pickLesson('kind',ai?'ai':'feed');
          if(ai){pickLesson('fmt',fmt);const rank=Number(incoming.get('rank'));if(incoming.has('rank')&&tiers[rank])pickLesson('tier',rank);}
          else for(const id of new Set((incoming.get('shots')||incoming.get('shot')||'').split(',')))if(LESSON_SHOTS.some(s=>s[0]===id))toggleShot(id);
        }
      }
    }
  }, 540);
}
// 정상 재생 시 실제 마지막 프레임을 유지한다. 영상 오류나 장시간 정지는 실내 원화로 연결한다.
function openDoor() {
  if (isLitePerf()) {
    return new Promise(resolve => {
      $('dest-title').classList.remove('on');
      inside.classList.add('on');
      const t = setTimeout(() => { cancelDoor = null; resolve(true); }, 260);
      cancelDoor = () => { clearTimeout(t); cancelDoor = null; resolve(false); };
    });
  }
  return new Promise(resolve => {
    const events = new AbortController();
    const opts = {signal: events.signal};
    let timer;
    const finish = (entered, fallback = false) => {
      if (events.signal.aborted) return;
      events.abort(); clearTimeout(timer); cancelDoor = null;
      if (fallback) { film.pause(); inside.classList.add('on'); }
      resolve(entered);
    };
    const onStall = () => finish(true, true);
    // 12-07 (slow connections): if the film stops moving for 1.5 s (still downloading), go straight to the inside picture
    // instead of standing at a frozen door for up to 12 s.
    const armWatchdog = () => {
      clearTimeout(timer);
      timer = setTimeout(onStall, 1500);
    };
    cancelDoor = () => finish(false);
    $('dest-title').classList.remove('on');
    bindDoorFilm();
    film.addEventListener('ended', () => finish(true), opts);
    film.addEventListener('error', onStall, opts);
    film.addEventListener('timeupdate', armWatchdog, opts);
    armWatchdog();
    film.play().catch(onStall);
  });
}
// 12-08: turning a phone swaps the door/inside pictures between the upright (-portrait) and the wide versions.
matchMedia('(orientation:portrait)').addEventListener?.('change', () => {
  if (scene !== 'dest' || !dest || document.documentElement.dataset.device !== 'touch') return;
  if (film.paused && !film.currentTime) prepareDoor(dest);
  else if (film.paused || film.ended) { inside.src = destArt(dest).inside; inside.classList.add('on'); }
});
$('back').onclick = () => backOne();
function backOne() {
  if (!$('result').hidden) return toPark();
  if (closeOverlays()) return;
  if (scene === 'match') return toPark();
  if (scene === 'dest') return toPark();
}

function mobileBack() {
  const dialog = [...document.querySelectorAll('dialog[open]')].pop();
  if (dialog) { dialog.requestClose ? dialog.requestClose() : dialog.close(); return true; }
  const invBanner = document.querySelector('.invite-banner');
  if (invBanner) { invBanner.remove(); return true; }
  if (!$('result').hidden) { toPark(); return true; }
  if (closeOverlays()) return true;
  if (scene === 'match' && courtFrame) {
    courtFrame.contentWindow.postMessage({type:'park-back'}, location.origin);
    return true;
  }
  if (scene !== 'lobby' || busy) { toPark(); return true; }
  return false;
}

const nativeApp = window.Capacitor?.isNativePlatform?.() ? window.Capacitor : null;
if (nativeApp) {
  let exitArmed = 0;
  nativeApp.addListener('App', 'backButton', () => {
    if (mobileBack()) { exitArmed = 0; return; }
    if (Date.now() - exitArmed < 2000) return nativeApp.nativeCallback('App', 'exitApp', {});
    exitArmed = Date.now(); toast('한 번 더 누르면 앱을 닫습니다.', 2000);
  });
  addEventListener('offline', () => toast('인터넷 연결이 끊겼습니다. 다시 연결되면 이어서 할 수 있어요.', 4000));
  addEventListener('online', () => toast('인터넷에 다시 연결되었습니다.', 1800));
} else if (touchCourt) {
  // Create the entry during a real interaction so browser Back does not skip it.
  const armBack = () => {
    if (!history.state?.parkScreen) history.pushState({...history.state, parkScreen:true}, '');
  };
  document.addEventListener('click', armBack, {capture:true});
  addEventListener('popstate', event => {
    if (event.state?.parkScreen || !mobileBack()) return;
    if (scene !== 'lobby' || document.querySelector('.overlay:not([hidden]),dialog[open]')) armBack();
  });
}

/* 신청서 공통 */
const typeState = {token: 0};
async function typeInto(el, html) {
  // Only when the summary line itself is out of view (12-07: scrolling on every pick moved the next checkbox away
  // from under the cursor; the submit button now stays pinned at the bottom of the paper).
  const paper = el.closest('.paper');
  if (paper) setTimeout(() => { const p = paper.getBoundingClientRect(), r = el.getBoundingClientRect(); if (r.bottom > p.bottom - 70 && !paper.matches(':hover')) el.scrollIntoView({block: 'nearest'}); }, 60);
  // html은 글자와 <b>…</b>만 쓴다: 조각마다 한 글자씩 쳐 나간다.
  const token = ++typeState.token;
  el.innerHTML = ''; el.classList.remove('idle');
  const caret = document.createElement('span'); caret.className = 'caret';
  for (const part of html.split(/(<b>.*?<\/b>)/).filter(Boolean)) {
    const bold = part.startsWith('<b>'), text = bold ? part.slice(3, -4) : part;
    const target = bold ? document.createElement('b') : document.createTextNode('');
    el.append(target);
    for (let i = 1; i <= text.length; i++) {
      if (token !== typeState.token) return;
      target.textContent = text.slice(0, i); el.append(caret); await wait(16);
    }
  }
}
function optHtml({key, val, title, sub, kbd, icon = ''}) {
  return `<button class="opt" role="radio" aria-checked="false" data-k="${key}" data-v="${val}">${kbd ? `<kbd>${kbd}</kbd>` : ''}<strong>${icon}${title}</strong>${sub ? `<small>${sub}</small>` : ''}</button>`;
}
function paperHead(title, sub, no) {
  return `<div class="paper-head"><span class="emblem"><svg class="ico"><use href="#i-shuttle"/></svg></span><div><small>${sub}</small><h2>${title}</h2></div><span class="no">${no}</span></div>`;
}
function stampApplication() {
  const board = $('board'), stamp = $('stamp');
  board.inert = true;
  if (touchCourt) board.append(stamp);
  stamp.classList.add('on');
  board.classList.add('thump');
  return board;
}
function setChecked(root, key, val) { for (const b of root.querySelectorAll(`.opt[data-k="${key}"]`)) b.setAttribute('aria-checked', String(b.dataset.v === String(val))); }

/* 대회 신청서 */
const form = {fmt: null, mode: null, multi: null, joined: false, matched: false, code: ''};
function arenaBoard() {
  Object.assign(form, {fmt: null, mode: null, multi: null, joined: false, matched: false, code: ''});
  $('board-wrap').innerHTML = `<div class="board" id="board"><div class="clip"></div><div class="paper">
    ${paperHead('대회 참가 신청서', 'SHUTTLE PARK OPEN', formDate())}
    <div class="field"><h3><i>1</i>종목</h3><div class="opts" role="radiogroup" aria-label="종목">
      ${optHtml({key: 'fmt', val: 'singles', title: '단식', sub: '코트 전체를 혼자', kbd: '1', icon: '<span class="mini-court"></span>'})}
      ${optHtml({key: 'fmt', val: 'doubles', title: '복식', sub: '파트너와 둘이서', kbd: '2', icon: '<span class="mini-court dbl"></span>'})}</div></div>
    <div class="field"><h3><i>2</i>점수<span>모든 경기 통일</span></h3><div class="fixed-pill"><b>15점</b><small>단판 · 2점 차 · 최대 21점</small><span class="lock">고정</span></div></div>
    <div class="field"><h3><i>3</i>참가 방식</h3><div class="opts" role="radiogroup" aria-label="참가 방식">
      ${optHtml({key: 'mode', val: 'single', title: '싱글 플레이', sub: '본인의 조를 승급하세요!', kbd: '3'})}
      ${optHtml({key: 'mode', val: 'multi', title: '멀티 플레이', sub: '다른 사람들과 붙어 승리하여 등급을 올리세요!', kbd: '4'})}</div>
      <div class="detail" id="detail"><div id="detail-in"></div></div></div>
    <div class="summary idle" id="summary">항목을 고르면 신청 내용이 여기에 적힙니다.</div>
    <div class="paper-foot"><div class="sign-line">신청인<b>${esc(me.name)}</b></div><button class="submit" id="submit" disabled>신청서 제출 <kbd>Enter</kbd></button></div>
    <div class="stamp" id="stamp">접수 완료</div></div></div>`;
  const board = $('board');
  board.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o) return;
    pickArena(o.dataset.k, o.dataset.v);
  });
  $('submit').onclick = submitArena;
}
function pickArena(k, v) {
  if (!$('board') || $('board').inert) return;
  if (k === 'multi' && form.mode !== 'multi') return;
  if(['mode','multi','fmt'].includes(k)){stopMatch();roomState=null;}
  form[k] = v; setChecked($('board'), k, v);
  if (k === 'mode') { form.multi = null; form.joined = form.matched = false; renderArenaDetail(); }
  if (k === 'multi') { form.joined = form.matched = false; renderMultiDetail(); }
  if (k === 'fmt' && form.mode) { form.joined = false; renderArenaDetail(true); }
  updateArena();
}
function renderArenaDetail(keepMulti) {
  const d = $('detail'), box = $('detail-in');
  if (!form.mode) { d.classList.remove('open'); return; }
  const t = tierName(me.single.rank), dbl = form.fmt === 'doubles', sp = me.single.points;
  if (form.mode === 'single') {
    const g = pointsFor(true,8);
    box.innerHTML = `<div class="detail-inner"><div class="tier-card"><span class="tier-medal" data-tier="${me.single.rank}" style="--fit:${fitScale(t, 2.3)}">${t}</span><div class="tier-copy">
      <strong>${t} 정규전</strong><small>${dbl ? `파트너 ${t} AI와 함께 · 상대 ${t} AI 2명` : `상대 ${t} AI 1명`} · 내 조로 자동 배정</small>
      <div class="tier-gauge" style="--p:${sp}%;--g:${Math.min(100 - sp, g)}%"><i></i><em></em></div>
      <div class="tier-foot"><span>싱글 급수 <b>${sp}</b>/100P</span><span>${me.single.rank===7?'최고 등급':marginToPromote()===undefined?'승리 시 승급 포인트 적립':Math.max(1,marginToPromote())+'점 차 이상 승리면 즉시 승급'}</span></div></div></div></div>`;
  } else {
    box.innerHTML = `<div class="detail-inner"><div class="opts" role="radiogroup" aria-label="멀티 방식">
      ${optHtml({key: 'multi', val: 'friend', title: '친구 대전', sub: '방 코드 하나로 친구와 바로 한 판! (랭킹 포인트 없음)', kbd: '5'})}
      ${optHtml({key: 'multi', val: 'tour', title: '대회 출전', sub: '자동 매칭 · 랭킹 급수 포인트 · 승급/강등 반영!', kbd: '6'})}</div><div id="multi-in"></div></div>`;
    if (keepMulti && form.multi) { setChecked(box, 'multi', form.multi); renderMultiDetail(); }
  }
  d.classList.add('open');
}
let roomState=null, pendingRoomMode=null;
function renderMultiDetail() {
  const box=$('multi-in'); if(!box)return;
  stopMatch(); roomState=null; form.code='';
  if (!form.fmt) {box.textContent='먼저 단식 또는 복식을 선택하세요.';return;}
  if(form.multi==='friend'){
    box.innerHTML='<div class="room"><div class="room-code"><div><small>내 방 코드</small><b id="room-code">…</b></div><div class="act"><button data-copy><svg class="ico" aria-hidden="true"><use href="#i-copy"/></svg>복사</button><button data-share><svg class="ico" aria-hidden="true"><use href="#i-share"/></svg>링크</button>'+(user?'<button data-friend-invite class="invite-act">친구 초대</button>':'')+'</div></div><div id="teams" class="teams"></div><form class="join"><input maxlength="5" minlength="5" required pattern="[A-Za-z0-9]{5}" placeholder="코드" aria-label="친구 방 코드"><button>코드로 입장</button></form><small id="room-status" role="status"></small></div>';
    box.querySelector('[data-copy]').onclick=()=>copyInvite(false);
    box.querySelector('[data-share]').onclick=()=>copyInvite(true);
    box.querySelector('[data-friend-invite]')?.addEventListener('click',()=>accountPanel('friends'));
    box.querySelector('form').onsubmit=e=>{e.preventDefault();prepareRoom(box.querySelector('input').value.toUpperCase());};
    prepareRoom(pendingInvite || 'create');pendingInvite=null;
  }else{
    box.innerHTML='<div class="room"><div class="radar" style="grid-column:1/-1"><span class="radar-scope"><i style="left:62%;top:28%"></i><i style="left:30%;top:60%;animation-delay:.5s"></i><i style="left:70%;top:66%;animation-delay:1s"></i></span><div class="radar-copy"><strong id="room-status">상대 찾는 중…</strong><div class="chips"><span>'+ (form.fmt==='doubles'?'복식':'단식') +'</span><span>15점</span><span>대회 출전</span></div><div id="teams" class="teams"></div></div></div></div>';
    prepareRoom('quick');
  }
}
async function copyInvite(link){
  if(!form.code)return;
  try{await navigator.clipboard.writeText(link?location.origin+'/?room='+form.code:form.code);toast('복사했습니다');}catch{toast('방 코드 '+form.code);}
}
function prepareRoom(mode){
  pendingRoomMode=mode;
  roomState=null;form.code='';if($('room-code'))$('room-code').textContent='…';
  mountCourt({mode:'multi',fmt:form.fmt,multi:form.multi},mode);
  updateArena();
}
function arenaReady(){return form.fmt && (form.mode==='single' || form.mode==='multi'&&roomState?.players?.some(p=>(p.seat>>1)!==(roomState.seat>>1)));}
function updateArena() {
  const sub = $('submit'); if (!sub) return; sub.disabled = !arenaReady();
  const t = tierName(me.single.rank), fmt = form.fmt === 'doubles' ? '복식' : form.fmt === 'singles' ? '단식' : null, s = $('summary');
  let html = '';
  if (!fmt && !form.mode) { s.classList.add('idle'); s.textContent = '항목을 고르면 신청 내용이 여기에 적힙니다.'; return; }
  if (form.mode === 'single') html = `<b>${t} 정규전</b> · ${fmt ?? '종목 선택'} 15점 — ${form.fmt === 'doubles' ? '파트너와 함께 ' : ''}${t} AI를 이기면 점수 차만큼 승급 포인트가 쌓입니다.`;
  else if (form.mode === 'multi' && form.multi) {
    const modeRank = form.fmt === 'doubles' ? user?.ranking?.doubles : user?.ranking?.singles;
    const modeLabel = form.fmt === 'doubles' ? '복식 랭킹' : '단식 랭킹';
    const tourPrefix = form.multi === 'tour'
      ? (me.ranked ? `<b>${modeLabel} ${tierName(modeRank?.rank ?? me.tier)} ${Math.floor(modeRank?.points ?? me.points)}P · MMR ${modeRank?.mmr ?? 1000}</b> · ` : '<b>손님</b> · 로그인하면 단식·복식 랭킹이 따로 기록됩니다 · ')
      : '';
    html = tourPrefix + (arenaReady() ? '상대가 입장했습니다. 신청서를 제출하세요.' : '상대 선수의 입장을 기다립니다.') + (form.multi === 'friend' && form.fmt === 'doubles' ? ' 복식은 4명이 모두 준비하면 시작하며, 2~3명이면 방장이 지금 시작할 수 있습니다.' : '');
  }
  else if (form.mode === 'multi') html = '<b>멀티 플레이</b> — 친구 대전 또는 대회 출전을 고르세요.';
  else html = `<b>${fmt}</b> · 15점 — 참가 방식을 고르세요.`;
  typeInto(s, html);
}
async function submitArena() {
  if (!arenaReady() || busy) return; busy = true;
  const ticket = visit;
  const cfg = {fmt: form.fmt, mode: form.mode === 'single' ? 'single' : 'multi', multi: form.multi};
  if(cfg.mode==='single')mountCourt(cfg);
  const board = stampApplication();
  await wait(900); if (ticket !== visit) return;
  board.classList.add('out'); $('dest').classList.remove('boarding');
  await wait(500); if (ticket !== visit) return;
  $('board-wrap').innerHTML = '';
  // 12-06 (user): a multiplayer game shows the match loading screen (medals, VS, real loading gauge) first, and only
  // walks through the arena door once the server, the court and every player are ready.
  if (cfg.mode === 'multi') {
    const ok = await matchLoading(cfg, ticket); if (ticket !== visit) return;
    if (!ok) { busy = false; hideMatchLoading($('vs')); toast('연결이 불안정해 입장하지 못했습니다. 다시 신청해 주세요.', 2600); toPark(); return; }
    hideMatchLoading($('vs'));
  }
  if (!await openDoor() || ticket !== visit) return;
  busy = false;
  if (ticket !== visit) return;
  startMatch(cfg);
}

/* 레슨장 */
const LESSON_SHOTS = [['smash', '스매시', 'attack', '높은 공을 내리꽂기'], ['clear', '클리어', 'lift', '코트 끝까지 높고 길게'], ['drop', '드롭', 'place', '네트 앞에 살짝'],
  ['cut', '커트', 'place', '빠르고 짧게 깎아 치기'], ['drive', '드라이브', 'attack', '가슴 높이 수평으로'], ['hairpin', '헤어핀', 'place', '네트 앞 낮은 공 넘기기'],
  ['under', '언더', 'lift', '앞쪽 낮은 공 높이 올리기'], ['defence', '수비', 'lift', '스매시 받아 올리기']];
const lesson = {kind: null, fmt: 'singles', tier: 1, shots: []};
function lessonBoard() {
  Object.assign(lesson, {kind: null, fmt: 'singles', tier: me.single.rank, shots: []});
  $('board-wrap').innerHTML = `<div class="board lesson-board" id="board"><div class="clip"></div><div class="paper">
    ${paperHead('레슨 접수', 'MINTON ACADEMY', formDate())}
    <div class="field"><h3><i>1</i>레슨 방식</h3><div class="opts" role="radiogroup" aria-label="레슨 방식">
      ${optHtml({key: 'kind', val: 'ai', title: 'AI 연습', sub: '조를 골라 AI와 실전처럼 연습하세요!', kbd: '1'})}
      ${optHtml({key: 'kind', val: 'feed', title: '헌볼 레슨', sub: '코치가 띄워 주는 공으로 샷을 완성하세요!', kbd: '2'})}</div>
      <div class="detail" id="detail"><div id="detail-in"></div></div></div>
    <div class="summary idle" id="summary">레슨 방식을 고르세요.</div>
    <div class="paper-foot"><div class="sign-line">수강생<b>${esc(me.name)}</b></div><button class="submit" id="submit" disabled>레슨 시작 <kbd>Enter</kbd></button></div>
    <div class="stamp" id="stamp">레슨 접수</div></div></div>`;
  $('board').addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (o) return pickLesson(o.dataset.k, o.dataset.v);
    const c = e.target.closest('.ck'); if (c) return toggleShot(c.dataset.shot);
    if (e.target.closest('[data-all]')) { lesson.shots = LESSON_SHOTS.map(s => s[0]); paintChecks(); updateLesson(); }
    if (e.target.closest('[data-clear]')) { lesson.shots = []; paintChecks(); updateLesson(); }
  });
  $('submit').onclick = submitLesson;
}
// AI 연습 조별 한 줄 멘트 (12-04 3차)
const TIER_LINES = [
  'AI는 느긋하게 받아 줍니다. 셔틀이 오가는 감각부터 익혀 보세요!',
  'AI가 기본 리턴은 다 넘깁니다. 빈 곳으로 보내는 연습을 해 보세요!',
  'AI가 빈 곳을 노리기 시작합니다. 앞뒤로 흔드는 랠리를 버텨 보세요!',
  'AI가 스매시를 섞어 옵니다. 수비에서 공격으로 바꾸는 타이밍을 잡아 보세요!',
  'AI의 결정구가 빨라집니다. 첫 공격을 먼저 잡는 쪽이 이깁니다!',
  'AI가 거의 실수하지 않습니다. 코스 하나하나를 끝까지 버텨 보세요!',
  'AI가 프로처럼 발이 빠릅니다. 좌우로 크게 흔들어야 빈틈이 생깁니다!',
  'AI가 거의 모든 공을 받아 냅니다. PERFECT 타이밍만이 답입니다!',
];
function pickLesson(k, v) {
  if (k === 'tier') v = Number(v);
  lesson[k] = v; setChecked($('board'), k, v);
  if (k === 'kind') renderLessonDetail();
  if (k === 'tier') $('tier-blurb').textContent = tiers[v].blurb;
  updateLesson();
}
function renderLessonDetail() {
  const box = $('detail-in'), K = shotKeys();
  if (lesson.kind === 'ai') {
    box.innerHTML = `<div class="detail-inner">
      <div class="opts fmt-row" role="radiogroup" aria-label="종목" style="--n:3">${optHtml({key: 'fmt', val: 'singles', title: '단식', kbd: '3'})}${optHtml({key: 'fmt', val: 'doubles', title: '복식', kbd: '4'})}
        <div class="fixed-pill" style="padding:8px 12px"><b style="font-size:18px">15점</b><span class="lock">고정</span></div></div>
      <div class="tiers" role="radiogroup" aria-label="AI 난이도">${tiers.map((t, i) => `<button class="opt${i === me.single.rank ? ' mine' : ''}" role="radio" aria-checked="false" data-k="tier" data-v="${i}"><strong>${t.name}</strong><small>${['입문', '기초', '중급', '중상', '상급', '최상급', '프로', '최강'][i]}</small></button>`).join('')}</div>
      <p class="tier-blurb" id="tier-blurb">${tiers[lesson.tier].blurb}</p></div>`;
    setChecked(box, 'fmt', lesson.fmt); setChecked(box, 'tier', lesson.tier);
  } else {
    box.innerHTML = `<div class="detail-inner" style="background:none;border:0;padding:6px 0 0"><div class="checklist" role="group" aria-label="연습할 샷">
      ${LESSON_SHOTS.map(([id, name, key, how]) => `<button class="ck" role="checkbox" aria-checked="false" data-shot="${id}">
        <span class="box"><svg viewBox="0 0 36 36"><path class="frame" d="M7 8.5c7-.8 15-.6 22-.2.6 6.6.4 13.4.1 20-7 .4-14.5.5-21.6-.1-.5-6.5-.6-13.2-.5-19.7z"/><path class="tick" d="M9 17.5c2.5 2.2 4.4 4.6 6.2 7.4 4-7.3 9.6-13.9 16.4-19.4"/></svg></span>
        <span class="name">${name}<kbd class="k">${keyLabel(K[key])}</kbd><small>${how}</small></span><span class="order"></span></button>`).join('')}</div>
      <div class="ck-tools"><span>체크한 순서대로 진행합니다</span><span><button data-all>전체 체크</button> <button data-clear>지우기</button></span></div></div>`;
    paintChecks();
  }
  $('detail').classList.add('open');
}
function toggleShot(id) {
  const i = lesson.shots.indexOf(id); i >= 0 ? lesson.shots.splice(i, 1) : lesson.shots.push(id);
  paintChecks(); updateLesson();
}
function paintChecks() {
  for (const c of document.querySelectorAll('.ck')) {
    const n = lesson.shots.indexOf(c.dataset.shot); c.setAttribute('aria-checked', String(n >= 0)); c.querySelector('.order').textContent = n >= 0 ? n + 1 : '';
  }
}
function updateLesson() {
  const sub = $('submit'), s = $('summary');
  const ready = lesson.kind === 'ai' || (lesson.kind === 'feed' && lesson.shots.length);
  sub.disabled = !ready;
  if (!lesson.kind) return;
  const names = lesson.shots.map(id => LESSON_SHOTS.find(x => x[0] === id)[1]);
  typeInto(s, lesson.kind === 'ai'
    ? `<b>AI 연습</b> · ${lesson.fmt === 'doubles' ? '복식' : '단식'} 15점 — ${tiers[lesson.tier].name} ${TIER_LINES[lesson.tier]}`
    : names.length ? `<b>헌볼 레슨</b> · ${names.join(' → ')} — 코치가 공을 계속 띄워 줍니다.` : '<b>헌볼 레슨</b> — 연습할 샷을 체크하세요.');
}
async function submitLesson() {
  if ($('submit').disabled || busy) return; busy = true;
  const ticket = visit;
  const config=lesson.kind === 'ai' ? {fmt: lesson.fmt, mode: 'practice', tier: lesson.tier} : {fmt: 'singles', mode: 'lesson', shots: [...lesson.shots]};
  mountCourt(config);
  stampApplication();
  await wait(900); if (ticket !== visit) return;
  $('board').classList.add('out'); $('dest').classList.remove('boarding');
  await wait(500); if (ticket !== visit) return;
  $('board-wrap').innerHTML = '';
  if (!await openDoor() || ticket !== visit) return;
  busy = false;
  startMatch(config);
}

/* 상점 */
const svgRacket = (frame, accent, grip = '#f4f4f0') => `<svg viewBox="0 0 60 150"><ellipse cx="30" cy="38" rx="22" ry="30" fill="none" stroke="${frame}" stroke-width="5"/>
  <ellipse cx="30" cy="38" rx="18.5" ry="26.5" fill="none" stroke="${accent}" stroke-width="1.6"/>
  <g stroke="${accent}" stroke-width=".6" opacity=".8">${Array.from({length: 7}, (_, i) => `<line x1="${15 + i * 5}" y1="${14 + Math.abs(3 - i) * 1.6}" x2="${15 + i * 5}" y2="${62 - Math.abs(3 - i) * 1.6}"/>`).join('')}${Array.from({length: 9}, (_, i) => `<line x1="${11 + Math.abs(4 - i) * 1.4}" y1="${18 + i * 5}" x2="${49 - Math.abs(4 - i) * 1.4}" y2="${18 + i * 5}"/>`).join('')}</g>
  <path d="M27 67 30 76 33 67" fill="${frame}"/><rect x="28.5" y="74" width="3" height="46" rx="1.5" fill="${frame}"/><rect x="29.4" y="80" width="1.2" height="36" fill="${accent}"/>
  <rect x="25.5" y="118" width="9" height="28" rx="4" fill="${grip}" stroke="rgba(0,0,0,.25)"/><path d="M26 124l8 4M26 131l8 4M26 138l8 4" stroke="rgba(0,0,0,.18)"/></svg>`;
const svgShoe = (c, a) => `<svg viewBox="0 0 120 70"><path d="M8 50c0-12 4-26 14-30 8-3 14 4 22 6 10 3 20-6 30-2 14 6 28 14 36 22 4 4 2 10-4 10H14c-4 0-6-2-6-6z" fill="${c}" stroke="rgba(0,0,0,.25)"/>
  <path d="M8 56h104c2 0 3 4 0 6H12c-3 0-4-3-4-6z" fill="${a}" stroke="rgba(0,0,0,.2)"/><path d="M40 30l8 12M50 28l8 12M60 28l8 12" stroke="${a}" stroke-width="3" stroke-linecap="round"/>
  <path d="M74 38c10 2 20 8 26 14" stroke="${a}" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
const svgShirt = (j, t, s) => `<svg viewBox="0 0 100 120"><path d="M30 8l-24 16 10 18 10-6v44h48V36l10 6 10-18L70 8c-4 6-12 9-20 9S34 14 30 8z" fill="${j}" stroke="rgba(0,0,0,.22)"/>
  <path d="M26 52h48v6H26z" fill="${t}"/><path d="M40 9c3 4 6 5 10 5s7-1 10-5" stroke="${t}" stroke-width="3" fill="none"/>
  <path d="M28 82h44l-2 30H54l-4-18-4 18H30z" fill="${s}" stroke="rgba(0,0,0,.22)"/></svg>`;
const svgCostume = id => ({
  cap: '<path d="M20 60c0-22 14-34 30-34s30 12 30 34z" fill="#2f7de1"/><path d="M50 60h44c0 6-6 8-14 8H50z" fill="#1b4f9a"/>',
  beanie: '<path d="M22 66c0-26 12-40 28-40s28 14 28 40z" fill="#e23b3b"/><rect x="20" y="60" width="60" height="12" rx="6" fill="#b52a2a"/><circle cx="50" cy="22" r="7" fill="#fff"/>',
  headband: '<rect x="16" y="44" width="68" height="14" rx="7" fill="#f5c542"/><path d="M20 50h60" stroke="#fff" stroke-width="2"/>',
  visor: '<path d="M18 52h64v10H18z" fill="#fff"/><path d="M40 62h52c0 6-6 8-14 8H40z" fill="#c8f03c"/>',
  bucket: '<path d="M30 58l6-28h28l6 28z" fill="#e8e3d9"/><path d="M14 58h72c0 6-12 10-36 10S14 64 14 58z" fill="#cfc6b6"/>',
  crown: '<path d="M18 66l6-34 14 16 12-22 12 22 14-16 6 34z" fill="#f5c542" stroke="#b8871b" stroke-width="2"/><circle cx="50" cy="40" r="4" fill="#e23b3b"/>',
  round: '<circle cx="34" cy="50" r="13" fill="none" stroke="#333" stroke-width="4"/><circle cx="66" cy="50" r="13" fill="none" stroke="#333" stroke-width="4"/><path d="M47 50h6" stroke="#333" stroke-width="4"/>',
  sunglasses: '<path d="M18 42h28c0 14-4 20-14 20s-14-8-14-20zM54 42h28c0 14-4 20-14 20s-14-8-14-20z" fill="#111"/><path d="M46 46h8" stroke="#111" stroke-width="4"/>',
  goggles: '<rect x="16" y="38" width="68" height="24" rx="12" fill="#3fe0e0" stroke="#1c6d7a" stroke-width="4"/><path d="M50 40v20" stroke="#1c6d7a" stroke-width="3"/>',
}[id] ?? '');
const svgSmashFx = (id, accent) => ({
  arcade: '<g><circle cx="50" cy="45" r="26" fill="none" stroke="#ff4f87" stroke-width="3.5" opacity=".85"/><circle cx="50" cy="45" r="19" fill="none" stroke="#fbbf24" stroke-width="4"/><polygon points="50,11 56,37 82,45 56,53 50,79 44,53 18,45 44,37" fill="#fff8d6" stroke="#fbbf24" stroke-width="2"/><polygon points="50,22 54,41 72,45 54,49 50,68 46,49 28,45 46,41" fill="#fff"/></g>',
  sonic:  '<g><ellipse cx="50" cy="45" rx="34" ry="18" fill="none" stroke="#5eead4" stroke-width="3" opacity=".8"/><ellipse cx="50" cy="45" rx="22" ry="11" fill="none" stroke="#fff" stroke-width="3.2"/><path d="M18 58 Q46 22 82 32" fill="none" stroke="#99f6e4" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="45" r="5" fill="#fff"/></g>',
  comic:  '<g><polygon points="50,12 58,28 76,20 68,38 86,46 68,54 74,72 56,64 48,80 40,64 22,70 30,52 14,44 32,36 26,18 44,28" fill="#fef08a" stroke="#111827" stroke-width="3.5"/><text x="50" y="50" text-anchor="middle" font-size="13" font-weight="900" font-style="italic" fill="#111827">SMASH!</text></g>',
  paint:  '<g><circle cx="48" cy="46" r="22" fill="#ff3b7f"/><circle cx="64" cy="36" r="12" fill="#fde047"/><circle cx="32" cy="34" r="9" fill="#38bdf8"/><circle cx="24" cy="56" r="6" fill="#ff3b7f"/><circle cx="76" cy="58" r="7" fill="#38bdf8"/><circle cx="58" cy="68" r="5" fill="#fde047"/></g>',
  volt:   '<g><circle cx="50" cy="45" r="26" fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 4"/><polygon points="56,12 30,48 48,48 42,78 72,40 53,40" fill="#fef08a" stroke="#0284c7" stroke-width="3" stroke-linejoin="round"/></g>',
  prism:  '<g><polygon points="50,12 72,45 50,78 28,45" fill="#a5f3fc" stroke="#fff" stroke-width="2.5"/><polygon points="50,12 72,45 50,45" fill="#f0abfc" opacity=".75"/><polygon points="50,45 72,45 50,78" fill="#fde68a" opacity=".75"/><polygon points="22,26 28,34 22,42 16,34" fill="#fff"/><polygon points="80,54 85,61 80,68 75,61" fill="#a5f3fc"/></g>',
  laser:  '<g><polygon points="50,15 76,30 76,60 50,75 24,60 24,30" fill="none" stroke="#22d3ee" stroke-width="3.5"/><polygon points="50,24 68,34 68,56 50,66 32,56 32,34" fill="none" stroke="#e879f9" stroke-width="2.8"/><line x1="12" y1="68" x2="88" y2="22" stroke="#e879f9" stroke-width="8" stroke-linecap="round" opacity=".7"/><line x1="12" y1="68" x2="88" y2="22" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>',
  ink:    '<g><circle cx="50" cy="45" r="24" fill="none" stroke="#111827" stroke-width="4.5"/><path d="M16 64 Q48 24 86 24 Q52 48 16 64 Z" fill="#111827" stroke="#e11d48" stroke-width="2.5"/><path d="M26 56 Q50 36 74 30" fill="none" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/><circle cx="74" cy="60" r="4" fill="#111827"/><circle cx="24" cy="28" r="3.5" fill="#e11d48"/></g>',
  blaze:  '<g><circle cx="50" cy="48" r="25" fill="#ef4444" opacity=".28"/><path d="M50 12 C64 28 74 40 70 58 C67 70 59 76 50 76 C37 76 28 66 30 52 C32 38 42 30 50 12 Z" fill="#f97316" stroke="#b91c1c" stroke-width="2.5"/><path d="M50 30 C58 42 62 50 58 62 C55 68 52 70 50 70 C43 70 39 63 41 53 C43 45 47 38 50 30 Z" fill="#fde047"/></g>',
  meteor: '<g><circle cx="50" cy="45" r="28" fill="none" stroke="#a855f7" stroke-width="3" opacity=".55"/><circle cx="50" cy="45" r="19" fill="none" stroke="#fde047" stroke-width="2.5"/><circle cx="34" cy="54" r="9" fill="#c084fc" opacity=".45"/><circle cx="44" cy="48" r="10" fill="#a855f7" opacity=".72"/><circle cx="56" cy="41" r="11" fill="#fff" stroke="#a855f7" stroke-width="3"/></g>',
}[id] ?? `<circle cx="50" cy="45" r="22" fill="${accent}"/>`);
// 상점 (12-04 2차): 왼쪽은 내 캐릭터 3D, 오른쪽은 라켓·옷·신발 칸. 고르면 캐릭터가 바로 바뀐다.
let shopTab = 'racket', shopSub = 'racket', avatar = null, fitting = {}, pendingBuy = null, buying = false;
// 12-06 (user): a fourth tab, 기타 - banner looks, the nickname change ticket and profile card looks.
// 12-13 (user): 스매시 연출 (PERFECT 스매시 발동, 아케이드 펀치 기본 무료 + 나머지는 금화 또는 급수 혜택).
const SHOP_TABS = [['racket', '라켓', [['racket', '라켓'], ['grip', '그립 색'], ['smash', '스매시 연출']]], ['wear', '옷', [['uniform', '유니폼'], ['costume', '모자 · 안경']]], ['shoes', '신발', [['shoes', '신발']]],
  ['etc', '기타', [['banner', '배너 꾸미기'], ['rename', '닉네임 변경권'], ['card', '프로필 꾸미기']]]];
const lookClass = (prefix, id) => id && id !== 'basic' ? prefix + id : '';
function setLook(el, prefix, id) { for (const c of [...el.classList]) if (c.startsWith(prefix)) el.classList.remove(c); if (lookClass(prefix, id)) el.classList.add(lookClass(prefix, id)); }
async function openShop() {
  fitting={...me.equip};
  $('shop-ui').hidden = false; $('dest').classList.add('shopping');
  renderShop();
  if (!avatar) {
    try {
      const {createAvatar} = await import('./park-avatar.js');
      if (scene !== 'dest' || dest !== 'shop') return;
      avatar = createAvatar($('avatar'));
    }
    catch (e) { console.error(e); $('avatar').replaceWith(Object.assign(document.createElement('p'), {className: 'stage-err', textContent: '3D 미리보기를 불러오지 못했습니다'})); return; }
  } else avatar.start();
  avatar.update(fitting); avatar.resize();
}
function closeShop() {
  pendingBuy = null;
  $('shop-ui').hidden = true;
  $('shop-ui').classList.remove('catalog-expanded');
  $('dest').classList.remove('shopping');
  avatar?.stop();
}
const shopPanel = $('shop-panel');
let catalogDrag = null, catalogMoved = false;
function expandCatalog(expanded) {
  $('shop-ui').classList.toggle('catalog-expanded', expanded);
  const grip = shopPanel.querySelector('.catalog-grip');
  grip.setAttribute('aria-expanded', String(expanded));
  grip.setAttribute('aria-label', expanded ? '상품 목록 접기' : '상품 목록 펼치기');
  requestAnimationFrame(() => avatar?.resize());
}
shopPanel.addEventListener('pointerdown', event => {
  const grip = event.target.closest('.catalog-grip');
  if (!grip || !event.isPrimary || event.button !== 0) return;
  catalogMoved = false;
  catalogDrag = {id:event.pointerId, y:event.clientY};
  grip.setPointerCapture(event.pointerId);
});
shopPanel.addEventListener('pointerup', event => {
  if (catalogDrag?.id !== event.pointerId) return;
  const delta = event.clientY - catalogDrag.y;
  catalogDrag = null;
  catalogMoved = Math.abs(delta) >= 20;
  if (catalogMoved) expandCatalog(delta < 0);
});
shopPanel.addEventListener('pointercancel', () => { catalogDrag = null; });
shopPanel.addEventListener('click', event => {
  if (!event.target.closest('.catalog-grip')) return;
  if (!catalogMoved || event.detail === 0) expandCatalog(!$('shop-ui').classList.contains('catalog-expanded'));
  catalogMoved = false;
});
function renderShop() {
  const panel = $('shop-panel'), tab = SHOP_TABS.find(t => t[0] === shopTab);
  if (!tab[2].some(x => x[0] === shopSub)) shopSub = tab[2][0][0];
  const statBars = (stats, defs) => `<div class="stats">${defs.map(([k, n]) => `<span class="stat">${n}<i style="--v:${stats[k]}%"></i></span>`).join('')}</div>`;
  // 금화 (12-09): owned items (user.owned from the server, free starters, tier-benefit unlocks, everything for a master)
  // show 보유 or 혜택; the rest show their price, or the tier they need.
  const peakTier = Math.max(me.tier, me.best ?? 0, user?.ranking?.peak ?? 0);
  const owns = key => ownsItem(user?.owned, key, !!user?.master, peakTier);
  const price = (it, key) => {
    if (!key) return `<span class="price">${user?.master ? '<em>보유</em>' : '🪙 ' + it.price.toLocaleString()}<span>${it.type ?? ''}</span></span>`;
    if (owns(key)) {
      const viaBenefit = !user?.master && !user?.owned?.includes(key) && benefitUnlocked(key, peakTier);
      return `<span class="price">${viaBenefit ? '<em class="benefit">🎁 ' + tierName(it.unlockTier) + ' 혜택</em>' : '<em>' + (it.price === 0 && !it.benefitOnly ? '기본 보유' : '보유') + '</em>'}<span>${it.type ?? ''}</span></span>`;
    }
    if (it.benefitOnly) return `<span class="price"><em class="benefit-lock">🔒 ${tierName(it.unlockTier)} 혜택</em><span>전용</span></span>`;
    if ((it.minTier ?? 0) > peakTier) return `<span class="price">🔒 ${tierName(it.minTier)}부터<span>${it.type ?? ''}</span></span>`;
    const sub = it.unlockTier ? tierName(it.unlockTier) + ' 무료 혜택' : (it.type ?? '');
    return `<span class="price">🪙 ${it.price.toLocaleString()}<span>${sub}</span></span>`;
  };
  const cur = RACKETS.find(r => r.id === me.equip.racket);
  let body = '';
  if (shopSub === 'racket') body = `<div class="items">${RACKETS.map(r => `<button class="item${me.equip.racket === r.id ? ' equipped' : ''}" data-eq="racket:${r.id}"><span class="pic rk">${svgRacket(r.frame, r.accent, fitting.grip)}</span><strong>${r.name}</strong>${statBars(r.stats, RACKET_STATS)}${price(r, 'racket:' + r.id)}</button>`).join('')}</div>`;
  if (shopSub === 'grip') body = `<div class="swatches">${GRIP_COLORS.map(c => `<button style="background:${c}" aria-label="그립 ${c}" aria-pressed="${me.equip.grip === c}" data-grip="${c}"></button>`).join('')}</div><p class="shop-note">${cur.name}에 감는 그립 색입니다. 디자인만 바뀝니다. 첫 색은 무료, 다른 색은 🪙 ${catalogItem('grip:' + GRIP_COLORS[1]).price}입니다.</p>`;
  if (shopSub === 'smash') body = `<div class="items">${SMASH_EFFECTS.map(fx => `<button class="item${me.equip.smash === fx.id ? ' equipped' : ''}" data-eq="smash:${fx.id}"><span class="pic smash-pic" style="--fx:${fx.accent}"><svg viewBox="0 0 100 90">${svgSmashFx(fx.id, fx.accent)}</svg></span><strong>${fx.name}</strong><small>${fx.note}</small>${price(fx, 'smash:' + fx.id)}</button>`).join('')}</div><p class="shop-note">경기에서 <b>PERFECT 스매시</b>를 때릴 때 발동합니다. 아케이드 펀치는 기본 무료이며, 상점 5종(등급 1~3)은 금화로 구매하고 4종은 A조·자강조·실업·국가대표 달성 전용 혜택으로 자동 해금됩니다.</p>`;
  if (shopSub === 'shoes') body = `<div class="items">${SHOES.map(x => `<button class="item${me.equip.shoes === x.id ? ' equipped' : ''}" data-eq="shoes:${x.id}"><span class="pic">${svgShoe(x.color, x.accent)}</span><strong>${x.name}</strong><small>${x.type}</small>${statBars(x.stats, SHOE_STATS)}${price(x, 'shoes:' + x.id)}</button>`).join('')}</div>`;
  if (shopSub === 'uniform') body = `<div class="items">${UNIFORMS.map(u => `<button class="item${me.equip.uniform === u.id ? ' equipped' : ''}" data-eq="uniform:${u.id}"><span class="pic">${svgShirt(u.jersey, u.trim, u.shorts)}</span><strong>${u.name}</strong><small>디자인만 바뀝니다</small>${price(u, 'uniform:' + u.id)}</button>`).join('')}</div>`;
  if (shopSub === 'banner') body = `<div class="items">${BANNER_LOOKS.map(b => `<button class="item${me.equip.banner === b.id ? ' equipped' : ''}" data-eq="banner:${b.id}"><span class="pic"><span class="mini-banner ${lookClass('bdeco-', b.id)}"><b>${esc(me.name)}</b><i>/</i><span class="tier-fx" data-tier="${me.tier}">${myTierName()}</span></span></span><strong>${b.name}</strong><small>${b.note}</small>${price(b, 'banner:' + b.id)}</button>`).join('')}</div><p class="shop-note">경기 시작 때 보이는 내 배너에 적용됩니다.</p>`;
  if (shopSub === 'card') body = `<div class="items">${PROFILE_LOOKS.map(c => `<button class="item${me.equip.card === c.id ? ' equipped' : ''}" data-eq="card:${c.id}"><span class="pic"><span class="mini-card ${lookClass('pdeco-', c.id)}"><img src="/lobby/park/pass.webp" alt="" decoding="async"><i></i></span></span><strong>${c.name}</strong><small>${c.note}</small>${price(c, 'card:' + c.id)}</button>`).join('')}</div><p class="shop-note">프로필(선수 카드)에 적용됩니다.</p>`;
  if (shopSub === 'rename') body = `<div class="items one"><button class="item" data-rename><span class="pic"><svg viewBox="0 0 120 80"><rect x="6" y="14" width="108" height="52" rx="10" fill="#ffe3a5" stroke="#b8871b" stroke-width="3"/><path d="M34 14v52" stroke="#b8871b" stroke-width="3" stroke-dasharray="5 4"/><text x="76" y="47" text-anchor="middle" font-size="18" font-weight="900" fill="#3a2508">NAME</text></svg></span><strong>${RENAME_TICKET.name}</strong><small>지금 닉네임: ${esc(me.name)}</small>${price(RENAME_TICKET)}</button></div>
    <form class="rename" id="rename-form" hidden><label>새 닉네임<input name="nickname" maxlength="12" autocomplete="off" placeholder="한글·영문·숫자·밑줄 2~12자"></label><button type="button" data-check>중복 확인</button><p class="rename-note" role="status"></p><button type="submit" disabled>닉네임 바꾸기</button></form>`;
  if (shopSub === 'costume') body = `<div class="items">${COSTUMES.map(c => `<button class="item${me.equip[c.slot] === c.id ? ' equipped' : ''}" data-eq="${c.slot}:${c.id}"><span class="pic"><svg viewBox="0 0 100 90">${svgCostume(c.id)}</svg></span><strong>${c.name}</strong><small>${c.slot === 'head' ? '머리 · 다시 누르면 벗기' : '얼굴 · 다시 누르면 벗기'}</small>${price(c, c.slot + ':' + c.id)}</button>`).join('')}</div>`;
  const expanded = $('shop-ui').classList.contains('catalog-expanded');
  panel.innerHTML = `<button type="button" class="catalog-grip" aria-label="${expanded ? '상품 목록 접기' : '상품 목록 펼치기'}" aria-expanded="${expanded}"></button>
    <header><div><small>RACKET SHOP</small><h2>라켓 상점</h2></div><span class="coins">🪙 ${(user?.coins ?? 0).toLocaleString()}</span></header>
    <div class="shop-tabs" role="tablist">${SHOP_TABS.map(([k, n]) => `<button role="tab" aria-selected="${k === shopTab}" data-tab="${k}">${n}</button>`).join('')}</div>
    ${tab[2].length > 1 ? `<div class="shop-sub">${tab[2].map(([k, n]) => `<button aria-pressed="${k === shopSub}" data-sub="${k}">${n}</button>`).join('')}</div>` : ''}${body}${buyBar()}`;
  for (const t of panel.querySelectorAll('[data-tab]')) t.onclick = () => { shopTab = t.dataset.tab; shopSub = ''; renderShop(); };
  panel.querySelector('[data-buy]')?.addEventListener('click', () => user ? buyItem() : accountPanel('login'));
  for (const t of panel.querySelectorAll('[data-sub]')) t.onclick = () => { shopSub = t.dataset.sub; renderShop(); };
  function tryItem(slot,id,owned,label){
    const current=fitting[slot];
    fitting[slot]=(slot==='head'||slot==='face')&&current===id?null:id;
    if(owned){me.equip[slot]=fitting[slot];saveEquipment();}
    // Not owned: it stays a preview, and the bar at the bottom offers it for gold.
    pendingBuy=!owned&&fitting[slot]!==null?{slot,id,label,key:slot+':'+id}:null;
    const scroll=panel.querySelector('.items')?.scrollTop||0;
    renderShop();if(panel.querySelector('.items'))panel.querySelector('.items').scrollTop=scroll;
    avatar?.update(fitting);if(slot==='smash')avatar?.previewSmash?.(id);toast((owned?'장착 · ':'미리보기 · ')+label,1400);
  }
  for(const it of panel.querySelectorAll('[data-eq]')){
    const [slot,id]=it.dataset.eq.split(':');
    const owned=owns(slot+':'+id);
    it.title=owned?'장착':'캐릭터에 미리보기';
    // QA-10: only owned items show '장착 중'; unowned previews get a distinct '미리보기' badge.
    it.classList.toggle('equipped',owned&&me.equip[slot]===id);
    it.classList.toggle('previewing',!owned&&fitting[slot]===id);
    it.onclick=()=>tryItem(slot,id,owned,it.querySelector('strong').textContent);
  }
  const ticket=panel.querySelector('[data-rename]');
  if(ticket)ticket.onclick=()=>{
    // 12-09: 1,000금화, charged when the new nickname is saved (masters free).
    if(!user){toast('로그인한 계정만 닉네임을 바꿀 수 있습니다.',2200);return;}
    if(!user.master&&(user.coins??0)<RENAME_TICKET.price){toast('금화가 부족합니다 · '+(RENAME_TICKET.price-(user.coins??0)).toLocaleString()+'금화 더 필요',2200);return;}
    const form=$('rename-form');form.hidden=false;form.nickname.focus();renameForm(form);
  };
  for(const g of panel.querySelectorAll('[data-grip]')){
    const color=g.dataset.grip;g.setAttribute('aria-pressed',String(color===fitting.grip));
    g.onclick=()=>tryItem('grip',color,owns('grip:'+color),'그립 '+color);
  }
}
// 금화 (12-09): the bar under the shelf for the item being previewed - buy, log in first, or why it cannot be bought yet.
function buyBar(){
  if(!pendingBuy)return '';
  const peakTier=Math.max(me.tier,me.best??0,user?.ranking?.peak??0);
  const it=catalogItem(pendingBuy.key);if(!it||ownsItem(user?.owned,it.item,!!user?.master,peakTier)){pendingBuy=null;return '';}
  if(it.benefitOnly){
    const need=tierName(it.unlockTier);
    return `<div class="buy-bar"><span><b>${esc(pendingBuy.label)}</b><small>🎁 ${need} 달성 시 자동 해금 · 미리보기 중</small></span><button type="button" disabled>${need} 혜택 전용</button></div>`;
  }
  const coins=user?.coins??0,short=it.price-coins,locked=it.minTier>peakTier;
  const label=!user?'로그인 후 구매':locked?tierName(it.minTier)+'부터 구매':short>0?short.toLocaleString()+'금화 부족':buying?'구매 중…':'구매';
  const note=it.unlockTier?`🪙 ${it.price.toLocaleString()} · 또는 ${tierName(it.unlockTier)} 달성 무료 혜택`:`🪙 ${it.price.toLocaleString()} · 지금 미리보기 중`;
  return `<div class="buy-bar"><span><b>${esc(pendingBuy.label)}</b><small>${note}</small></span><button type="button" data-buy ${user&&(locked||short>0||buying)?'disabled':''}>${label}</button></div>`;
}
async function buyItem(){
  const want=pendingBuy;if(!want||buying)return;buying=true;renderShop();
  try{
    const res=await fetch('/api/account/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:want.key})});
    const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'구매하지 못했습니다.');
    await refreshStanding();
    if(fitting[want.slot]===want.id){me.equip[want.slot]=want.id;saveEquipment();}
    pendingBuy=null;toast('구매 완료 · '+want.label+' 장착',1800);
  }catch(err){toast(err.message,2400);}
  finally{buying=false;if(!$('shop-ui').hidden)renderShop();}
}

// 닉네임 변경권 (12-06): same 중복 확인 as sign-up, then POST /api/account/nickname.
function renameForm(form){
  const note=form.querySelector('.rename-note'),go=form.querySelector('[type=submit]');let checked='';
  const say=(text,ok)=>{note.textContent=text;note.className='rename-note '+(ok?'ok':'bad');};
  form.nickname.oninput=()=>{checked='';go.disabled=true;say('',true);};
  form.querySelector('[data-check]').onclick=async()=>{
    const nick=cleanNickname(form.nickname.value);
    if(nick===MASTER_NICKNAME&&user?.master){checked=nick;go.disabled=false;say('마스터 닉네임으로 되돌립니다.',true);return;}
    const problem=nicknameProblem(nick);if(problem){say(problem,false);return;}
    try{const r=await(await fetch('/api/account/nickname?name='+encodeURIComponent(nick),{cache:'no-store'})).json();
      if(cleanNickname(form.nickname.value)!==nick)return;checked=r.available?nick:'';go.disabled=!checked;say(r.message,r.available);}
    catch{say('지금은 확인할 수 없습니다.',false);}
  };
  form.onsubmit=async e=>{
    e.preventDefault();if(!checked)return;go.disabled=true;
    try{
      const res=await fetch('/api/account/nickname',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:checked})});
      const data=await res.json();if(!res.ok)throw Error(data.error||'바꾸지 못했습니다.');
      await refreshStanding();restoreProfile();renderShop();toast('닉네임을 '+me.name+'(으)로 바꿨습니다.'+(user?.master?'':' · '+RENAME_TICKET.price.toLocaleString()+'금화 사용'),2000);
    }catch(err){say(err.message,false);go.disabled=false;}
  };
}

/* ───────── 프로필 카드 · VS ───────── */
function closeOverlays() {
  let closed = false;
  if (badgeWrap?.classList.contains('open')) { setBadgeDrawer(false); closed = true; }
  stopRankingPoll();
  if(scene==='match' && !$('settings').hidden && courtFrame){
    courtFrame.contentWindow.postMessage({type:'park-settings-close'},location.origin);courtFrame.focus();
  }
  for (const o of document.querySelectorAll('.overlay')) if (!o.hidden && o.id !== 'vs') { o.hidden = true; closed = true; }
  return closed;
}

/* ───────── 일일·주간 미션 기록표 (12-12, 딥 틸 클립보드 + 크림 종이 + 빨간 도장) ───────── */
let missionTab = 'daily', claimingMission = false;
const freshMissionClaims = new Set();
function formatRemain(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}일 ${h}시간 남음`;
  return h > 0 ? `${h}시간 ${m}분 남음` : `${Math.max(1, m)}분 남음`;
}
function currentMissionBoard() {
  return user?.missions ?? missionBoard([], 'guest', Date.now());
}
function openMissions() {
  closeOverlays();
  freshMissionClaims.clear();
  $('mission-wrap').innerHTML = '';
  $('missions').hidden = false;
  renderMissions();
  if (user) refreshStanding().catch(() => {});
}
async function claimMission(ref) {
  if (!user) { accountPanel('login'); return; }
  if (user.master) { toast('마스터 계정은 금화가 고정이라 미션 보상이 없습니다.', 2200); return; }
  if (claimingMission) return;
  claimingMission = true;
  const before = currentMissionBoard();
  renderMissions();
  try {
    const res = await fetch('/api/account/mission', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ref})});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(data.error || '미션 보상을 받지 못했습니다.');
    freshMissionClaims.clear();
    if (ref === 'all') {
      for (const part of [before.daily, before.weekly]) {
        for (const m of part.list) if (m.done && !m.claimed) freshMissionClaims.add(m.ref);
        if (part.bonus.done && !part.bonus.claimed) freshMissionClaims.add(part.bonus.ref);
      }
    } else freshMissionClaims.add(ref);
    await refreshStanding();
    toast(`도장 쾅! +${(data.gold ?? 0).toLocaleString()} 금화 수령`, 2000);
  } catch (err) {
    toast(err.message, 2400);
  } finally {
    claimingMission = false;
    if (!$('missions').hidden) renderMissions();
  }
}
function missionCardHtml(m, isGuest, isMasterUser) {
  const pct = Math.min(100, Math.round((m.count / Math.max(1, m.goal)) * 100));
  const cls = m.claimed ? 'claimed' : m.done ? 'ready' : '';
  const fresh = freshMissionClaims.has(m.ref) ? ' fresh' : '';
  let right;
  if (m.claimed) right = `<span class="m-stamp${fresh}">수령 완료</span>`;
  else if (m.done && !isGuest && !isMasterUser) right = `<button type="button" class="m-btn claim" data-mclaim="${esc(m.ref)}" ${claimingMission ? 'disabled' : ''}>🪙 +${m.gold}<br>받기</button>`;
  else if (m.done && isGuest) right = `<button type="button" class="m-btn progress" data-mlogin>🪙 +${m.gold}<br>로그인</button>`;
  else right = `<span class="m-btn progress">🪙 +${m.gold}<br>${isMasterUser && m.done ? '달성' : '진행 중'}</span>`;
  return `<div class="m-card ${cls}"><div><div class="m-title">${esc(m.name)}</div><div class="m-sub">${esc(m.detail)}</div><div class="m-gauge-row"><div class="m-gauge"><i style="width:${pct}%"></i></div><span class="m-count">${m.count}/${m.goal}</span></div></div>${right}</div>`;
}
function missionBonusHtml(kind, part, isGuest, isMasterUser) {
  const doneCount = part.list.filter(m => m.done).length;
  const title = kind === 'daily' ? '오늘의 올클리어 보너스' : '주간 올클리어 보너스';
  const fresh = freshMissionClaims.has(part.bonus.ref) ? ' fresh' : '';
  let right;
  if (part.bonus.claimed) right = `<span class="m-stamp${fresh}">지급 완료</span>`;
  else if (part.bonus.done && !isGuest && !isMasterUser) right = `<button type="button" class="m-btn claim" data-mclaim="${esc(part.bonus.ref)}" ${claimingMission ? 'disabled' : ''}>🪙 +${part.bonus.gold}<br>받기</button>`;
  else right = `<span class="m-btn progress">🪙 +${part.bonus.gold}<br>${doneCount}/3</span>`;
  return `<div class="m-bonus"><div><b>${title}</b><small>3개 모두 달성 시 추가 금화 (${doneCount}/3)</small></div>${right}</div>`;
}
function renderMissions() {
  const wrap = $('mission-wrap'); if (!wrap) return;
  const board = currentMissionBoard(), now = Date.now(), isGuest = !user, isMasterUser = !!user?.master;
  const partStats = p => {
    const done = p.list.filter(m => m.done).length;
    const ready = p.list.filter(m => m.done && !m.claimed).length + (p.bonus.done && !p.bonus.claimed ? 1 : 0);
    const gold = p.list.filter(m => m.done && !m.claimed).reduce((s, m) => s + m.gold, 0) + (p.bonus.done && !p.bonus.claimed ? p.bonus.gold : 0);
    return {done, ready, gold};
  };
  const ds = partStats(board.daily), ws = partStats(board.weekly);
  const totalReady = isGuest || isMasterUser ? 0 : ds.ready + ws.ready;
  const totalGold = isGuest || isMasterUser ? 0 : ds.gold + ws.gold;
  const todayLabel = formDate(now);
  const guestNote = isGuest ? `<div class="m-guest-note"><span>로그인하면 경기·레슨 기록이 쌓이고 완료 도장을 찍어 금화를 받을 수 있어요.</span><button type="button" data-mlogin>로그인하기</button></div>`
    : isMasterUser ? `<div class="m-guest-note"><span>마스터 계정은 금화가 9,999로 고정되어 있어 진행도만 확인할 수 있어요.</span></div>` : '';
  const colHtml = (num, kind, label, reset, part, st) => `<section class="m-col"><div class="m-field-head"><span class="num-dot">${num}</span><h3>${label} (${st.done}/3)</h3><span class="hand-note">${reset} · ${formatRemain(part.ends - now)}</span></div>${part.list.map(m => missionCardHtml(m, isGuest, isMasterUser)).join('')}${missionBonusHtml(kind, part, isGuest, isMasterUser)}</section>`;
  const mobilePart = board[missionTab], mobileSt = missionTab === 'daily' ? ds : ws;
  const body = touchCourt
    ? `<div class="m-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${missionTab === 'daily'}" data-mtab="daily">일일 미션${!isGuest && !isMasterUser && ds.ready ? `<em class="tab-dot">${ds.ready}</em>` : ''}</button>
        <button type="button" role="tab" aria-selected="${missionTab === 'weekly'}" data-mtab="weekly">주간 미션${!isGuest && !isMasterUser && ws.ready ? `<em class="tab-dot">${ws.ready}</em>` : ''}</button>
      </div>
      <div class="m-meta"><span>${missionTab === 'daily' ? '매일 00:00 KST 초기화' : '매주 월요일 00:00 초기화'}</span><span class="hand">${formatRemain(mobilePart.ends - now)}</span></div>
      <div class="m-col">${mobilePart.list.map(m => missionCardHtml(m, isGuest, isMasterUser)).join('')}${missionBonusHtml(missionTab, mobilePart, isGuest, isMasterUser)}</div>
      <div class="m-foot mobile"><button type="button" class="submit" data-mclaim="all" ${!totalReady || claimingMission ? 'disabled' : ''}>${totalReady ? `받을 보상 ${totalReady}개 모두 받기 (+${totalGold.toLocaleString()})` : '받을 미션 보상이 없습니다'}</button></div>`
    : `<div class="m-cols">${colHtml(1, 'daily', '일일 미션', '매일 00시', board.daily, ds)}${colHtml(2, 'weekly', '주간 미션', '월요일 00시', board.weekly, ws)}</div>
      <div class="paper-foot m-foot"><div class="sign-line">확인 선수 <b>${esc(me.name)}</b></div><button type="button" class="submit" data-mclaim="all" ${!totalReady || claimingMission ? 'disabled' : ''}>${totalReady ? `모두 받기 (+${totalGold.toLocaleString()} 금화)` : '받을 보상 없음'}</button></div>`;
  // Reuse the mounted .mission-board shell so switching tabs (일일 ↔ 주간) swaps content instantly with zero entrance animation.
  let boardEl = wrap.querySelector('.mission-board');
  if (!boardEl) {
    wrap.innerHTML = `<div class="board mission-board"><div class="clip"></div><div class="paper"><header class="paper-head"><div class="emblem"><svg class="ico" aria-hidden="true"><use href="#i-shuttle"/></svg></div><div class="m-head-title"><small>${touchCourt ? 'CLUB MISSION' : 'SHUTTLE PARK · CLUB MISSION LOG'}</small><h2 id="mission-title">${touchCourt ? '미션 기록표' : '일일 · 주간 미션 기록표'}</h2></div><div class="m-head-meta"><span class="no" id="mission-date"></span><span class="m-gold-pill" id="mission-gold"></span><button type="button" class="m-x" data-close aria-label="닫기"><svg class="ico" aria-hidden="true"><use href="#i-x"/></svg></button></div></header><div id="mission-guest-slot"></div><div id="mission-body"></div></div></div>`;
    wrap.querySelector('[data-close]').onclick = () => closeOverlays();
  }
  const dateEl = $('mission-date'), goldEl = $('mission-gold'), guestEl = $('mission-guest-slot'), bodyEl = $('mission-body');
  if (dateEl) dateEl.textContent = todayLabel;
  if (goldEl) goldEl.textContent = `🪙 ${(user?.coins ?? 0).toLocaleString()}`;
  if (guestEl) guestEl.innerHTML = guestNote;
  if (bodyEl) bodyEl.innerHTML = body;
  for (const b of wrap.querySelectorAll('[data-mclaim]')) b.onclick = () => claimMission(b.dataset.mclaim);
  for (const b of wrap.querySelectorAll('[data-mlogin]')) b.onclick = () => { closeOverlays(); accountPanel('login'); };
  for (const b of wrap.querySelectorAll('[data-mtab]')) b.onclick = () => {
    if (missionTab === b.dataset.mtab) return;
    missionTab = b.dataset.mtab;
    freshMissionClaims.clear();
    renderMissions();
  };
}
$('missions').addEventListener('click', e => { if (e.target === $('missions')) closeOverlays(); });

/* ───────── 대회 랭킹 (12-12, 12-13 단식·복식 분리 + MMR) ───────── */
let rankingData = null, rankingSeason = null, rankingMode = 'singles', rankingLoading = false, rankingError = '', rankingPollTimer = null;
let rankingSocket = null, rankingRequest = null, rankingDirty = false, rankingSignature = '';
function stopRankingPoll() {
  clearInterval(rankingPollTimer);
  rankingPollTimer = null;
  const socket = rankingSocket;
  rankingSocket = null;
  socket?.close();
  rankingRequest?.abort();
  rankingRequest = null;
  rankingDirty = false;
}
function connectRankingFeed(url) {
  if (!url || rankingSocket || document.hidden) return;
  const socket = new WebSocket(url);
  rankingSocket = socket;
  const refresh = () => {
    if (rankingSocket === socket && !document.hidden) loadRanking();
  };
  socket.onopen = refresh; // Catch changes between the initial fetch and subscription.
  socket.onmessage = event => { if (event.data === 'changed') refresh(); };
  socket.onclose = () => { if (rankingSocket === socket) rankingSocket = null; };
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('ranking').hidden) loadRanking();
});
function openRanking() {
  closeOverlays();
  $('ranking').hidden = false;
  rankingSeason = null;
  rankingData = null;
  rankingSignature = '';
  if (user && !user.master) {
    const s = lastRankSeason ?? seasonOf(Date.now());
    try {
      for (const m of ['singles', 'doubles']) {
        if (lastRankPos[m] !== null) localStorage.setItem(rankSeenKey(user.name, s, m), lastRankPos[m]);
      }
    } catch {}
  }
  rankingChanged = false;
  syncBadges();
  loadRanking(true);
  rankingPollTimer = setInterval(() => {
    if (!$('ranking').hidden && !document.hidden) loadRanking(false);
  }, 15000);
}
async function loadRanking(showLoading = false) {
  if ($('ranking').hidden) return;
  if (rankingRequest && !showLoading) { rankingDirty = true; return; }
  rankingRequest?.abort();
  const request = new AbortController();
  rankingRequest = request;
  rankingDirty = false;
  const timeout = setTimeout(() => request.abort(), 10000);
  if (showLoading) { rankingLoading = true; rankingError = ''; renderRanking(); }
  try {
    const params = new URLSearchParams({limit: '50', mode: rankingMode});
    if (rankingSeason != null) params.set('season', String(rankingSeason));
    const res = await fetch('/api/ranking/leaderboard?' + params.toString(), {cache: 'no-store', signal: request.signal});
    if (!res.ok) throw Error('랭킹을 불러오지 못했습니다.');
    const {updates, updatedAt, ...data} = await res.json();
    if (rankingRequest !== request) return;
    connectRankingFeed(updates);
    const signature = JSON.stringify(data);
    const changed = signature !== rankingSignature || rankingError || rankingLoading;
    rankingSignature = signature;
    rankingData = data;
    rankingError = '';
    rankingLoading = false;
    if (data.season === seasonOf(Date.now())) applyRankingSeen(data, !$('ranking').hidden);
    if (changed) renderRanking();
  } catch (err) {
    if (rankingRequest !== request) return;
    rankingError = err.message || '랭킹을 불러오지 못했습니다.';
    rankingLoading = false;
    if (!rankingData) renderRanking();
  } finally {
    clearTimeout(timeout);
    if (rankingRequest === request) {
      rankingRequest = null;
      if (rankingDirty) loadRanking();
    }
  }
}
function formatPts(v) {
  const n = Math.round((Number(v) || 0) * 10) / 10;
  return (Number.isInteger(n) ? String(n) : n.toFixed(1)) + ' P';
}
function podiumSlotHtml(pos, entry) {
  const deco = entry ? lookClass('pdeco-', entry.card) : '';
  const nick = entry ? entry.nickname : '도전 대기';
  const tierLabel = entry ? tierName(entry.tier) : '—';
  const sub = entry ? `${tierLabel} · ${formatPts(entry.points)}` : '대회 출전 대기';
  const passHtml = entry
    ? `<div class="rk-pass ${deco}" aria-label="${esc(nick)} ${esc(tierLabel)} 선수증">
        <img src="/lobby/park/pass.webp" alt="" draggable="false">
        <span class="rk-pass-name" style="--fit:${fitScale(nick, 4.4)}">${esc(nick)}</span>
        <span class="rk-pass-tier tier-fx" data-tier="${entry.tier}">${esc(tierLabel)}</span>
      </div>`
    : `<div class="rk-pass empty"><img src="/lobby/park/pass.webp" alt="" draggable="false"><span class="rk-pass-name">—</span></div>`;
  return `<div class="rk-slot p${pos}${entry ? '' : ' vacant'}" title="${esc(nick)} (${esc(sub)})">
    <div class="rk-hero">
      <img class="rk-char" src="/lobby/park/podium-${pos}.webp" alt="${pos}위 선수" draggable="false">
      ${passHtml}
    </div>
    <div class="rk-pedestal p${pos}">
      <div class="rk-plate${pos === 1 ? ' gold' : ''}">
        <b style="--fit:${fitScale(nick, 5.2)}">${esc(nick)}</b>
        <small>${esc(sub)}</small>
      </div>
      <span class="rk-num">${pos}</span>
    </div>
  </div>`;
}
function renderRanking() {
  const shell = $('ranking-shell'); if (!shell) return;
  const d = rankingData;
  const curSeason = d?.season ?? rankingSeason ?? seasonOf(Date.now());
  const seasons = d?.seasons?.length ? d.seasons : [{id: curSeason, label: seasonName(curSeason), current: true}];
  const entries = d?.entries ?? [];
  const top3 = [entries[1] ?? null, entries[0] ?? null, entries[2] ?? null]; // 2위, 1위, 3위 순서
  const rest = entries.slice(3);
  const myAcc = d?.me?.account ?? null;

  const modeLabel = rankingMode === 'doubles' ? '복식' : '단식';
  let listHtml;
  if (rankingLoading && !d) {
    listHtml = `<div class="rk-empty">실시간 ${modeLabel} 대회 랭킹을 불러오는 중…</div>`;
  } else if (rankingError && !d) {
    listHtml = `<div class="rk-empty">${esc(rankingError)} <button type="button" class="rk-retry" data-rk-retry>다시 시도</button></div>`;
  } else if (!entries.length) {
    listHtml = `<div class="rk-empty">아직 ${esc(seasonName(curSeason))} ${modeLabel} 대회 랭킹 기록이 없습니다.<br>${modeLabel} 대회 출전에 참가해 첫 번째 1위에 올라 보세요!</div>`;
  } else if (!rest.length) {
    listHtml = `<div class="rk-empty small">현재 ${entries.length}명이 ${modeLabel} 랭킹에 등재되어 있습니다. 대회에 출전해 상위권에 도전해 보세요!</div>`;
  } else if (touchCourt) {
    listHtml = `<div class="rk-cards">${rest.map(r => `<div class="rk-row-card${r.account === myAcc ? ' is-me' : ''}">
      <span class="rk-pos">${r.pos}</span>
      <img class="rk-ava" src="/lobby/park/podium-face.webp" alt="">
      <b class="rk-nick">${esc(r.nickname)}</b>
      <span class="rk-tier-pill tier-fx" data-tier="${r.tier}">${esc(tierName(r.tier))}</span>
      <span class="rk-pts">${formatPts(r.points)}</span>
    </div>`).join('')}</div>`;
  } else {
    listHtml = `<div class="rk-table-head"><span>순위</span><span>선수</span><span>급수</span><span>포인트</span></div>
      <div class="rk-rows">${rest.map(r => `<div class="rk-row${r.account === myAcc ? ' is-me' : ''}">
        <span class="rk-pos">${r.pos}</span>
        <span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(r.nickname)}</b><small>${r.wins}승 ${r.losses}패</small></span>
        <span class="rk-tier tier-fx" data-tier="${r.tier}">${esc(tierName(r.tier))}</span>
        <span class="rk-pts">${formatPts(r.points)}</span>
      </div>`).join('')}</div>`;
  }

  let mineHtml;
  const mine = d?.me;
  const myMode = rankingMode === 'doubles' ? user?.ranking?.doubles : user?.ranking?.singles;
  if (!user) {
    mineHtml = `<div class="rk-mine guest"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-msg">로그인 후 대회에 출전하면 내 순위가 표시됩니다.</span><button type="button" class="rk-login-btn" data-rk-login>로그인</button></div>`;
  } else if (mine?.master || user.master) {
    mineHtml = `<div class="rk-mine"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-pos">마스터</span><span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(me.name)}</b></span><span class="rk-tier-pill tier-fx" data-tier="7">국가대표</span><span class="rk-pts">순위 외</span></div>`;
  } else if (mine?.ranked) {
    mineHtml = `<div class="rk-mine"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-pos">${mine.pos}${touchCourt ? '위' : ''}</span><span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(mine.nickname)}</b>${!touchCourt && mine.mmr ? `<small>MMR ${mine.mmr}</small>` : ''}</span><span class="rk-tier-pill tier-fx" data-tier="${mine.tier}">${esc(tierName(mine.tier))}</span><span class="rk-pts">${formatPts(mine.points)}</span></div>`;
  } else {
    const mt = myMode?.rank ?? 0, mp = myMode?.points ?? 0;
    mineHtml = `<div class="rk-mine"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-pos">—</span><span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(me.name)}</b></span><span class="rk-tier-pill tier-fx" data-tier="${mt}">${esc(tierName(mt))}</span><span class="rk-pts">${formatPts(mp)}</span></div>`;
  }

  const bgArt = touchCourt ? '/lobby/park/arena-portrait-in.jpg' : '/lobby/park/arena-in.jpg';
  const listScroll = shell.querySelector('.rk-rows, .rk-cards')?.scrollTop || 0;
  const focused = shell.contains(document.activeElement) ? document.activeElement : null;
  const focusedMode = focused?.dataset?.rkMode || null;
  shell.style.setProperty('--rk-bg', `url('${bgArt}')`);
  shell.innerHTML = `<div class="rk-top">
      <button type="button" class="rk-back" data-close aria-label="뒤로"><svg class="ico" aria-hidden="true"><use href="#i-back"/></svg></button>
      <img class="rk-logo" src="/lobby/park/shuttlepark-logo.png?v=2" alt="Shuttle Park" draggable="false">
      <span class="rk-sep" aria-hidden="true"></span>
      <div class="rk-filters">
        <label class="rk-season-wrap"><select id="ranking-season" aria-label="시즌 선택">${seasons.map(s => `<option value="${s.id}" ${s.id === curSeason ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
        <div class="rk-mode-tabs" role="tablist" aria-label="종목 선택">
          <button type="button" role="tab" aria-selected="${rankingMode === 'singles'}" data-rk-mode="singles">단식</button>
          <button type="button" role="tab" aria-selected="${rankingMode === 'doubles'}" data-rk-mode="doubles">복식</button>
        </div>
      </div>
      <span class="rk-live-pill" title="실시간 대회 순위 반영"><i class="live-dot"></i>LIVE${d ? ` · ${d.total.toLocaleString()}명` : ''}</span>
    </div>
    <div class="rk-stage">
      <h2 id="ranking-title" class="rk-title"><span class="rk-laurel l" aria-hidden="true"></span>${modeLabel} 대회 랭킹<span class="rk-laurel r" aria-hidden="true"></span></h2>
      <div class="rk-podium">${podiumSlotHtml(2, top3[0])}${podiumSlotHtml(1, top3[1])}${podiumSlotHtml(3, top3[2])}</div>
      <div class="rk-panel">${listHtml}${mineHtml}</div>
    </div>`;
  const list = shell.querySelector('.rk-rows, .rk-cards');
  if (list) list.scrollTop = listScroll;
  if (focused?.id === 'ranking-season') shell.querySelector('#ranking-season').focus({preventScroll:true});
  if (focusedMode) shell.querySelector(`[data-rk-mode="${focusedMode}"]`)?.focus({preventScroll:true});
  if (focused?.hasAttribute('data-close')) shell.querySelector('[data-close]').focus({preventScroll:true});
  shell.querySelector('[data-close]').onclick = () => closeOverlays();
  shell.querySelector('#ranking-season').onchange = e => {
    const selected = Number(e.target.value);
    rankingSeason = selected === rankingData?.currentSeason ? null : selected;
    rankingData = null;
    rankingSignature = '';
    loadRanking(true);
  };
  for (const b of shell.querySelectorAll('[data-rk-mode]')) {
    b.onclick = () => {
      if (rankingMode === b.dataset.rkMode) return;
      rankingMode = b.dataset.rkMode;
      rankingData = null;
      rankingSignature = '';
      loadRanking(true);
    };
  }
  shell.querySelector('[data-rk-retry]')?.addEventListener('click', () => loadRanking(true));
  shell.querySelector('[data-rk-login]')?.addEventListener('click', () => { closeOverlays(); accountPanel('login'); });
}
$('ranking').addEventListener('click', e => { if (e.target === $('ranking')) closeOverlays(); });
function openProfile() {
  closeOverlays();
  $('flip').lastChild.textContent='기록 보기';
  const p = $('profile'), card = $('id-card');
  // P1 (12-13): finish all DOM writes before showing the overlay and freeze heavy holo/glare blend layers during swing-in.
  setLook(card, 'pdeco-', me.equip.card);
  const r = RACKETS.find(x => x.id === me.equip.racket), s = SHOES.find(x => x.id === me.equip.shoes), u = UNIFORMS.find(x => x.id === me.equip.uniform);
  const splitSub = me.ranked && user?.ranking?.singles && user?.ranking?.doubles
    ? `단식 ${tierName(user.ranking.singles.rank)} · 복식 ${tierName(user.ranking.doubles.rank)}`
    : 'Shuttle Park · 선수 카드';
  $('card-back').innerHTML = `<span class="b-ava"></span><h3>${esc(me.name)}<small class="tier-fx" data-tier="${me.tier}">${myTierName()}</small></h3><span class="b-sub">${esc(splitSub)}</span>
    <div class="b-stats"><div><b>${me.wins}</b><small>승</small></div><div><b>${me.losses}</b><small>패</small></div><div><b>${Math.round(me.wins / Math.max(1,me.wins + me.losses) * 100)}%</b><small>승률</small></div><div><b>${me.best}</b><small>최고 연승</small></div></div>
    <div class="b-gauge"><div class="tier-gauge" style="--p:${me.points}%;--g:0%"><i></i></div><div class="tier-foot"><span>${me.ranked?`랭킹 포인트 <b>${me.points}</b>/100P`:'랭킹 없음 · 로그인하면 기록'}</span><span>${!me.ranked?'':me.tier===7?'최고 등급':tierName(me.tier+1)+'까지 '+Math.round((100-me.points)*10)/10+'P'}</span></div></div>
    <div class="b-recent">최근 ${me.recent.map(x => `<span class="${x}">${x === 'w' ? '승' : '패'}</span>`).join('')}<span class="b-gear" style="background:none;width:auto;color:#c7d2e6;font-weight:600">${r.name} · ${u.name} · ${s.name}</span></div>`;
  bind();
  card.style.setProperty('--flip', '0deg');
  card.classList.remove('flipping');
  card.classList.add('is-entering');
  card.style.animation = 'none';
  p.hidden = false;
  syncLobbyPause();
  requestAnimationFrame(() => {
    if (p.hidden) return;
    card.style.animation = '';
  });
  card.onanimationend = event => {
    if (event.target === card && (event.animationName === 'swing-in' || event.animationName === 'fade')) {
      card.style.animation = 'none';
      card.classList.remove('is-entering');
    }
  };
  const flip = () => {
    // The entrance keyframes also write transform. Release them before a quick first flip.
    if (card.style.animation !== 'none') { card.style.animation = 'none'; card.classList.remove('is-entering'); void card.offsetWidth; }
    card.classList.add('flipping');
    const back = card.style.getPropertyValue('--flip') !== '180deg';
    card.style.setProperty('--flip', back ? '180deg' : '0deg');
    $('flip').lastChild.textContent = back ? '카드 앞면' : '기록 보기';
  };
  card.ontransitionend = event => {
    if (event.target === card && event.propertyName === 'transform') card.classList.remove('flipping');
  };
  $('flip').onclick = flip; card.onclick = flip;
}
{
  // P1 (12-13): rAF-batch tilt updates & cache card bounding rect to avoid per-pointermove layout thrashing.
  let cardRect = null, tiltRaf = 0, tiltX = 0, tiltY = 0;
  const stage = $('card-stage');
  stage.addEventListener('pointerenter', () => { cardRect = $('id-card').getBoundingClientRect(); });
  addEventListener('resize', () => { cardRect = null; });
  stage.addEventListener('pointermove', e => {
    if (isLitePerf()) return;
    const card = $('id-card');
    if (card.classList.contains('is-entering')) return;
    if (!cardRect || !cardRect.width) cardRect = card.getBoundingClientRect();
    tiltX = (e.clientX - cardRect.left) / cardRect.width;
    tiltY = (e.clientY - cardRect.top) / cardRect.height;
    if (tiltRaf) return;
    tiltRaf = requestAnimationFrame(() => {
      tiltRaf = 0;
      card.style.setProperty('--rx', ((.5 - tiltY) * 14).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((tiltX - .5) * 18).toFixed(2) + 'deg');
      card.style.setProperty('--hx', (tiltX * 100).toFixed(1) + '%');
      card.style.setProperty('--hy', (tiltY * 100).toFixed(1) + '%');
      card.style.setProperty('--gx', (tiltX * 100).toFixed(1) + '%');
      card.style.setProperty('--gy', (tiltY * 100).toFixed(1) + '%');
    });
  });
  stage.addEventListener('pointerleave', () => {
    cardRect = null;
    if (tiltRaf) { cancelAnimationFrame(tiltRaf); tiltRaf = 0; }
    const c = $('id-card'); c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg');
  });
}
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => closeOverlays();
for (const o of document.querySelectorAll('.overlay')) o.addEventListener('click', e => { if (e.target === o && o.id !== 'vs' && o.id !== 'result') closeOverlays(); });
function cardFace(name, tier, extra = '') {
  return `<div class="lanyard"></div><div class="face front"><img src="/lobby/park/pass.webp" alt="" decoding="async"><div class="holo"></div><b class="card-name" style="--fit:${fitScale(name, FIT_ROOM['card-name'])}">${esc(name)}</b><span class="card-tier" style="--fit:${fitScale(tier, FIT_ROOM['card-tier'])}">${esc(tier)}</span>${extra}</div>`;
}
// Match loading (12-06): who plays whom from the room, and the steps the gauge follows.
function matchLoading(cfg, ticket) {
  const room = roomState, mine = (room?.seat ?? 0) >> 1, doubles = cfg.fmt === 'doubles';
  const seats = doubles ? [0, 1, 2, 3] : [0, 2], people = room?.players ?? [];
  const known = people.map(p => Number(p.rank) || 0), avg = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : me.tier;
  const who = seat => {
    if (seat === room?.seat) return {name: me.name, tier: myTierName()};
    const p = people.find(q => q.seat === seat);
    return p ? {name: p.name, tier: p.guest ? '손님' : tierName(p.rank ?? 0)} : {name: 'AI 선수', tier: tierName(avg)};   // empty seat: AI at the average tier
  };
  const team = t => seats.filter(s => (s >> 1) === t).sort((a, b) => (b === room?.seat) - (a === room?.seat)).map(who);
  let settledFrom = null;
  const allIn = () => !!roomState && arenaReady();
  const steps = [
    {label: '서버 연결 확인', done: () => !!roomState},
    {label: '경기장 불러오는 중', done: () => courtReady},
    {label: '선수 입장 확인', done: () => !!roomState && allIn()},
    {label: '연결 안정화', done: () => { if (!(roomState && courtReady && allIn())) { settledFrom = null; return false; } settledFrom ??= performance.now(); return performance.now() - settledFrom > 900; }},
  ];
  return showMatchLoading($('vs'), {them: team(1 - mine), us: team(mine), cardFace, steps, cancelled: () => ticket !== visit || !roomState,
    kind: `${doubles ? '복식' : '단식'} · 15점 · ${cfg.multi === 'friend' ? '친구 대전' : '대회 출전'}`});
}

/* ───────── 설정 (키보드 기본 · 키 설정 · 로비/경기 공용 저장소) ───────── */
let rebinding = null, keyNote = '';
function openSettings() {
  closeOverlays(); $('settings').hidden = false; renderSettings();
}
// 12-08 (user): the touch controls in settings are shown as small looping pictures - which control (left) and what
// it does (right). Buttons sit where game/screen/touch-layout.js puts them: attack bottom right, lift above it, place
// to its left, jump between. Pure SVG + CSS (park.css .touch-help), still when the phone asks for less motion.
const TOUCH_HELP = [['move', '이동', '왼쪽 아래 원을 밀어 움직여요'], ['dash', '대시', '같은 방향으로 두 번 빠르게'],
  ['attack', '공격', '스매시 · 드라이브 · 푸시'], ['lift', '올리기', '클리어 · 언더 · 롱 서브'],
  ['place', '놓기', '드롭 · 커트 · 헤어핀 · 숏 서브'], ['jump', '점프', '높은 콕을 잡을 때']];
function touchArt(k) {
  const pad = k === 'move' || k === 'dash'
    ? `<circle class="base" cx="30" cy="30" r="20"/><circle class="knob" cx="30" cy="30" r="8.5"/>${k === 'dash' ? '<path class="arrow" d="M52 30h10m-4-4 4 4-4 4"/>' : ''}`
    : [['attack', 44, 43, 12], ['place', 19, 44, 10], ['lift', 44, 15, 10], ['jump', 21, 20, 8]]
      .map(([b, x, y, r]) => `<circle class="btn${b === k ? ' on' : ''}" cx="${x}" cy="${y}" r="${r}"/>${b === k ? `<circle class="ring" cx="${x}" cy="${y}" r="${r}"/>` : ''}`).join('');
  const floor = '<path class="floor" d="M4 52h72M40 52V37"/>';
  const scene = {
    move: '<path class="floor" d="M4 52h72"/><g class="runner"><circle cx="40" cy="36" r="5"/><path d="M40 41v7"/></g>',
    dash: '<path class="floor" d="M4 52h72"/><g class="dasher"><path class="speed" d="M14 34h10M10 40h12M14 46h10"/><circle cx="36" cy="36" r="5"/><path d="M36 41v7"/></g>',
    attack: floor + '<path class="trail" pathLength="1" d="M10 8L66 46"/><circle class="bird" r="3" style="offset-path:path(\'M10 8L66 46\')"/>',
    lift: floor + '<path class="trail" pathLength="1" d="M10 44Q40 -16 70 44"/><circle class="bird" r="3" style="offset-path:path(\'M10 44Q40 -16 70 44\')"/>',
    place: floor + '<path class="trail" pathLength="1" d="M10 16Q38 22 48 50"/><circle class="bird" r="3" style="offset-path:path(\'M10 16Q38 22 48 50\')"/>',
    jump: '<path class="floor" d="M4 52h72"/><g class="jumper"><circle cx="40" cy="38" r="5"/><path d="M40 43v8M40 32l8-10"/><circle class="birdy" cx="51" cy="18" r="3"/></g>',
  }[k];
  return `<span class="tc-art" aria-hidden="true"><svg class="tc-pad" viewBox="0 0 60 60">${pad}</svg><svg class="tc-scene" viewBox="0 0 80 60">${scene}</svg></span>`;
}
function renderSettings() {
  const st = readSettings(), k = keymap(), acts = KEY_ACTIONS;
  const fmtVal = (v, fmt) => fmt === 'x' ? Number(v).toFixed(2) + '×' : fmt === 's' ? Number(v).toFixed(1) + '초' : Math.round(v * 100) + '%';
  const range = (name, label, min, max, def, fmt, step = .05) => { const v = st[name] ?? def; return `<label class="range"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-range="${name}" data-fmt="${fmt}"><output>${fmtVal(v, fmt)}</output></label>`; };
  // 12-08 (user): phones and the app have no keyboard - instead of the key list they get the touch controls explained
  // and the button layout editor; the storage line is said in plain words.
  const touchSec = `<section class="set-sec touch-sec"><h3>터치 조작<small>버튼 위치는 직접 옮길 수 있어요</small></h3>
      <ul class="touch-help">${TOUCH_HELP.map(([k, name, text]) => `<li class="tc-${k}">${touchArt(k)}<b>${name}</b><span>${text}</span></li>`).join('')}</ul>
      <p class="touch-tip"><b>타이밍 원 & 파워 스매시:</b> 셔틀에 맞춰 줄어드는 원이 타점에 맞을 때 치면 <b>Perfect</b> 판정과 함께 파워 게이지가 차오르며, 가득 차면 강력한 파워 스매시가 나갑니다.</p>
      <button type="button" class="touch-edit" data-touch-edit>터치 버튼 위치 설정</button></section>`;
  const pcGuideSec = `<section class="set-sec pc-guide-sec"><h3>조작법 안내<small>셔틀 높이·위치에 따라 샷이 자동 결정됩니다</small></h3>
      <div class="pc-guide-grid">
        <div class="pc-guide-card"><b>이동 · 대시 · 점프</b>
          <ul class="pc-guide-list">
            <li><kbd>${esc(keyLabel(k.up))}${esc(keyLabel(k.down))}${esc(keyLabel(k.left))}${esc(keyLabel(k.right))}</kbd><span>코트 8방향 이동 및 코스 조준</span></li>
            <li><kbd>${esc(keyLabel(k.dash))}</kbd><span>순간 대시 (같은 방향키 두 번 가능 · 앞 런지 / 좌우 사이드 스텝)</span></li>
            <li><kbd>${esc(keyLabel(k.jump))}</kbd><span>점프 · 높은 셔틀을 점프 스매시로 타격</span></li>
          </ul>
        </div>
        <div class="pc-guide-card"><b>3키 상황별 샷</b>
          <ul class="pc-guide-list">
            <li><kbd class="shot">${esc(keyLabel(k.attack))}</kbd><span><em>공격</em> — 머리 위 스매시 · 가슴 드라이브 · 네트 앞 푸시 · 롱 서브</span></li>
            <li><kbd class="shot">${esc(keyLabel(k.lift))}</kbd><span><em>올리기</em> — 머리 위 클리어 · 낮은 공 언더 · 롱 서브</span></li>
            <li><kbd class="shot">${esc(keyLabel(k.place))}</kbd><span><em>놓기</em> — 뒤 드롭 · 중간 커트 · 네트 앞 헤어핀(←/→ 크로스) · 쇼트 서브</span></li>
          </ul>
        </div>
        <div class="pc-guide-card full"><b>타구 타이밍 & 파워 스매시</b>
          <ul class="pc-guide-list">
            <li><kbd>TIP</kbd><span>셔틀에 맞춰 줄어드는 <em>타이밍 원</em>이 타점에 겹칠 때 치면 <em>Perfect</em> 판정과 함께 파워 게이지가 쌓입니다. 게이지가 가득 찼을 때 스매시하면 <em>파워 스매시</em>가 발동합니다.</span></li>
          </ul>
        </div>
      </div></section>`;
  const serveRow = range('serveWait', '상대 서브 시작 시간', 1, 6, 3.5, 's', .5);
  const perfRow = `<label class="perf-toggle"><span>성능 모드 (애니메이션 간소화)<small>멀티탭 PC·저사양 폰에서 문 열림 영상·날씨·블러를 줄여 부드럽게 실행합니다</small></span><input type="checkbox" data-perf-mode ${st.perfMode ? 'checked' : ''}></label>`;
  $('set-body').innerHTML = touchCourt ? `${touchSec}
    <section class="set-sec"><h3>게임</h3>${range('volume', '타구 음량', 0, 1, .8, '%')}${range('pace', '게임 속도', .6, 1, .75, '%')}${serveRow}${perfRow}</section>
    <div class="set-foot"><span>설정은 이 기기에 저장되고, 로그인하면 계정에도 함께 저장됩니다.</span></div>` : `
    <section class="set-sec"><h3>키 설정<small>칸을 누르고 바꿀 키를 누르세요 · 겹치면 서로 바뀜</small></h3>
      <div class="keymap">${acts.map(([a, n, sub]) => `<div class="kb${['attack', 'lift', 'place'].includes(a) ? ' shot' : ''}"><span>${n}${sub ? `<small>${sub}</small>` : ''}</span><button data-bind-key="${a}" class="${rebinding === a ? 'listening' : ''}">${rebinding === a ? '키 입력…' : esc(keyLabel(k[a]))}</button></div>`).join('')}</div>
      <p class="key-note${keyNote ? ' warn' : ''}">${keyNote || '경기 화면의 설정과 같은 곳에 저장됩니다. 로비에서 바꾸면 경기에도 바로 적용됩니다.'}</p></section>
    ${pcGuideSec}
    <section class="set-sec"><h3>게임</h3>${range('volume', '타구 음량', 0, 1, .8, '%')}${range('pace', '게임 속도', .6, 1, .75, '%')}${serveRow}${perfRow}</section>
    <div class="set-foot"><span>저장 위치: <code>${STORE}</code> (계정 동기화 대상)</span><button data-reset>기본 키로 되돌리기</button></div>`;
  const links=document.createElement('nav');links.id='account-links';links.setAttribute('aria-label','계정 및 게임 정보');
  const sc = getSocialCounts?.() || { incoming: 0, alerts: 0 };
  const linkList = [...(touchCourt && user ? [['profile','계정 관리']] : []), ['achievements','도전과제'],
    ['friends', sc.incoming > 0 ? `친구 (${sc.incoming})` : '친구'],
    ['alerts', sc.alerts > 0 ? `알림 (${sc.alerts})` : '알림'],
    ['contact','문의하기'],['privacy','개인정보 처리방침'],['terms','이용약관']];
  for(const [key,label] of linkList){
    const b=document.createElement('button');b.dataset.linkKey=key;b.textContent=label;
    if((key==='alerts'&&sc.alerts>0)||(key==='friends'&&sc.incoming>0))b.classList.add('has-alert');
    b.onclick=()=>accountPanel(key);links.append(b);
  }
  if(scene==='match'){
    const more=document.createElement('button');more.textContent='경기장 · 카메라 설정';
    more.onclick=()=>{ $('settings').hidden=true;courtFrame.contentWindow.postMessage({type:'park-settings-advanced'},location.origin);courtFrame.focus();};
    links.prepend(more);
  }
  $('set-body').querySelector('[data-touch-edit]')?.addEventListener('click',editTouchLayout);
  $('set-body').append(links);
  for (const b of $('set-body').querySelectorAll('[data-bind-key]')) b.onclick = () => { rebinding = rebinding === b.dataset.bindKey ? null : b.dataset.bindKey; keyNote = ''; renderSettings(); };
  for (const r of $('set-body').querySelectorAll('[data-range]')) r.oninput = () => {
    writeSettings({[r.dataset.range]: Number(r.value)}); r.nextElementSibling.textContent = fmtVal(Number(r.value), r.dataset.fmt);
  };
  const perfToggle = $('set-body').querySelector('[data-perf-mode]');
  if (perfToggle) perfToggle.onchange = () => {
    writeSettings({perfMode: perfToggle.checked});
    toast(perfToggle.checked ? '성능 모드를 켰습니다 (애니메이션 간소화)' : '성능 모드를 껐습니다', 2000);
  };
  const reset = $('set-body').querySelector('[data-reset]');
  if (reset) reset.onclick = () => { writeSettings({keys: {}}); rebinding = null; keyNote = '기본 키로 되돌렸습니다.'; renderSettings(); };
}
function editTouchLayout(){
  const dialog=document.createElement('dialog');dialog.className='touch-editor';
  dialog.innerHTML='<div class="touch-actions"><b>터치 버튼 배치</b><small>원하는 위치로 버튼을 끌어 놓으세요</small><div><button data-reset>기본 배치</button><button data-cancel>취소</button><button data-save>저장</button></div></div>';
  document.body.append(dialog);dialog.showModal();
  const saved=structuredClone(readSettings().touchLayout||{}),buttons={};
  let geometry;
  function paint(){
    const w=dialog.clientWidth,h=dialog.clientHeight;
    geometry=touchPositions(w,h,saved);
    for(const [id,p] of Object.entries(geometry)){
      Object.assign(buttons[id].style,{left:p.x+'px',top:p.y+'px',width:p.size+'px',height:p.size+'px'});
    }
  }
  for(const [id,label] of Object.entries(touchLabels)){
    const b=document.createElement('button');b.className='move-control';b.textContent=label;
    buttons[id]=b;dialog.append(b);let grab=null;
    b.onpointerdown=e=>{if(grab)return;b.setPointerCapture(e.pointerId);grab={dx:e.clientX-geometry[id].x,dy:e.clientY-geometry[id].y,id:e.pointerId};};
    b.onpointermove=e=>{
      if(grab?.id!==e.pointerId)return;
      const w=dialog.clientWidth,h=dialog.clientHeight;
      (saved[orientationKey(w,h)]??={})[id]={x:(e.clientX-grab.dx)/w,y:(e.clientY-grab.dy)/h};paint();
    };
    b.onlostpointercapture=()=>{grab=null;};
  }
  const observer=new ResizeObserver(paint);observer.observe(dialog);paint();
  dialog.querySelector('[data-reset]').onclick=()=>{delete saved[orientationKey(dialog.clientWidth,dialog.clientHeight)];paint();};
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  dialog.querySelector('[data-save]').onclick=()=>{
    const points=Object.values(geometry);
    if(points.some((a,i)=>points.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.y-b.y)<(a.size+b.size)*.48))){
      dialog.querySelector('small').textContent='겹친 버튼을 조금 떨어뜨려 주세요';return;
    }
    writeSettings({touchLayout:saved});dialog.close();
  };
  dialog.onclose=()=>{observer.disconnect();dialog.remove();};
}
addEventListener('keydown', e => {
  if (!rebinding || $('settings').hidden) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') { rebinding = null; renderSettings(); return; }
  const store = 'keys', k = keymap(), next = {...(readSettings()[store] || {})};
  const clash = Object.entries(k).find(([a, c]) => c === e.code && a !== rebinding)?.[0];
  if (clash) { next[clash] = k[rebinding]; keyNote = `${keyLabel(e.code)} 키는 '${(KEY_ACTIONS.find(x => x[0] === clash))[1]}'에서 쓰던 키라 서로 바꿨습니다.`; } else keyNote = '';
  next[rebinding] = e.code; writeSettings({[store]: next}); rebinding = null; renderSettings();
}, true);

/* ───────── 키보드 전역 ───────── */
addEventListener('keydown', e => {
  if ($('account-panel').open) return;
  if ($('account-panel').open || e.target.matches?.('input') && e.key !== 'Escape') return;
  if (e.key === 'Escape') { e.preventDefault(); return backOne(); }
  if (!$('settings').hidden || !$('profile').hidden || !$('missions').hidden || !$('ranking').hidden) return;
  if (scene === 'lobby') {
    if (['1', '2', '3'].includes(e.key)) enter(['arena', 'lesson', 'shop'][e.key - 1]);
    if (e.key.toLowerCase() === 'p') openProfile();
    if (e.key.toLowerCase() === 'm') openMissions();
    if (e.key.toLowerCase() === 'r') openRanking();
    if (e.key.toLowerCase() === 'f') accountPanel('friends');
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const signs = [...document.querySelectorAll('.sign')], i = signs.indexOf(document.activeElement);
      signs[(i + (e.key === 'ArrowRight' ? 1 : signs.length - 1) + (i < 0 ? 1 : 0)) % signs.length].focus(); e.preventDefault();
    }
    return;
  }
  if (scene === 'dest' && dest === 'arena' && $('board')) {
    const map = {1: ['fmt', 'singles'], 2: ['fmt', 'doubles'], 3: ['mode', 'single'], 4: ['mode', 'multi'], 5: ['multi', 'friend'], 6: ['multi', 'tour']}[e.key];
    if (map) pickArena(...map);
    if (e.key === 'Enter') { e.preventDefault(); submitArena(); }
  }
  if (scene === 'dest' && dest === 'lesson' && $('board') && !$('board').inert) {
    const map = {1: ['kind', 'ai'], 2: ['kind', 'feed']}[e.key];
    if (map) pickLesson(...map);
    if (lesson.kind === 'ai' && ['3', '4'].includes(e.key)) pickLesson('fmt', e.key === '3' ? 'singles' : 'doubles');
    if (lesson.kind === 'ai' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { pickLesson('tier', clamp(lesson.tier + (e.key === 'ArrowRight' ? 1 : -1), 0, tiers.length - 1)); e.preventDefault(); }
    if (e.key === 'Enter') { e.preventDefault(); submitLesson(); }
  }
  if (scene === 'dest' && dest === 'shop' && !$('shop-ui').hidden && ['1', '2', '3', '4'].includes(e.key) && !e.target.closest?.('input')) { shopTab = SHOP_TABS[e.key - 1][0]; shopSub = ''; renderShop(); }
});


/* The real match owns its clock, player input, physics, scoring and rank writes.
   The park owns entry, overlays and the visual presentation of match events. */
let matchFormat = '';
let courtFrame = null, cfg = null, courtReady = false, launch = false, lastSequence = null;
let pendingInvite = incoming.get('room') || incoming.get('online');
let initialEntry=true;
let parkChallenge=null,parkLive=null;   // 12-06 live park (see the end of this file)
if(!/^[A-Z0-9]{5}$/.test(pendingInvite || ''))pendingInvite=null;
function stopMatch(){
  // Closing the court on purpose gives an online seat up at once (match.js mintonLeave); a reload keeps it.
  try{courtFrame?.contentWindow?.mintonLeave?.();}catch{}
  courtFrame?.remove();courtFrame=null;courtReady=false;launch=false;lastSequence=null;
  $('countdown').replaceChildren();document.body.classList.remove('match-paused');
}
function sendStart(){
  if(courtReady && launch){setScene('match');launch=false;courtFrame.contentWindow.postMessage({type:'park-start'},location.origin);renderStartNow();}
}
// QA-03 (12-11): a doubles friend room starts when all four are in and ready. The host (server/src/room.js host) waiting
// on the court with two or three in may start now - the court page sends {t:'start_now'} and the AI takes the empty
// seats. Same button on PC and phones; park.css sizes it per platform.
function renderStartNow(){
  const box=$('countdown'),m=roomState;
  box.querySelector('.start-now')?.remove();
  const cap=m?.capacity??4;
  if(scene!=='match'||cfg?.mode!=='multi'||cfg.multi!=='friend'||cfg.resume||!m?.doubles||m.started||m.host!==m.seat||!m.players||m.players.length<2||m.players.length>=cap||box.querySelector('span'))return;
  const b=document.createElement('button');b.type='button';b.className='start-now';b.disabled=!!m.startNow;
  b.textContent=m.startNow?'시작 요청함 · 모두 준비하면 시작':'지금 시작 · 빈 자리 '+(cap-m.players.length)+'곳은 AI';
  b.onclick=()=>{courtFrame?.contentWindow?.postMessage({type:'park-start-now'},location.origin);courtFrame?.focus();};
  box.append(b);
}
function mountCourt(config, onlineMode){
  stopMatch();cfg=config;
  const page=touchCourt?'/m/':'/play/';
  const url=new URL(page,location.origin);
  const options={entry:'park',shell:'1',play:config.fmt,rank:config.tier??me.single.rank,target:15};
  if(config.mode==='multi')Object.assign(options,{online:onlineMode,format:config.fmt});
  if(config.mode==='practice')Object.assign(options,{mode:'practice',mate:config.tier});
  if(config.mode==='lesson')Object.assign(options,{mode:'tutorial',shot:config.shots[0],shots:config.shots.join(',')});
  for(const [key,value] of Object.entries(options))url.searchParams.set(key,value);
  for(const k of ['gputime','quality'])if(incoming.has(k))url.searchParams.set(k,incoming.get(k));   // diagnostics passed to the court
  courtFrame=document.createElement('iframe');courtFrame.title='배드민턴 경기';courtFrame.allow='autoplay; fullscreen';courtFrame.src=url.href;
  $('court-host').replaceChildren(courtFrame);
}
function startMatch(config){
  if(config.mode!=='multi' && (!courtFrame||cfg!==config||scene==='match'))mountCourt(config);
  cfg=config;
  const frame=courtFrame;
  closeOverlays();$('result').hidden=true;
  matchFormat=(cfg.fmt==='singles'?'단식':'복식')+' · '+({lesson:'헌볼 레슨',practice:'AI 연습',multi:cfg.multi==='friend'?'친구 대전':'대회 출전',single:'싱글 플레이'})[cfg.mode]+' · 15점';
  for(const badge of badges){badge.classList.remove('on');badge.hidden=true;}
  $('countdown').textContent=config.resume?'경기로 돌아가는 중…':config.mode==='multi'?'상대 준비를 기다리는 중…':'';
  launch=true;sendStart();frame.focus();
}
function renderRoom(m){
  if(!form.multi || !m.players)return;
  roomState=m;form.code=m.code;form.fmt=m.doubles?'doubles':'singles';
  setChecked($('board-wrap'),'fmt',form.fmt);
  if($('room-code'))$('room-code').textContent=form.code;
  const box=$('teams');if(!box)return;
  const slots=m.doubles?[0,1,2,3]:[0,2];
  const seat=i=>{const p=m.players.find(p=>p.seat===(i^m.seat));return '<div class="seat '+(p?'':'wait')+'"><span class="dot"></span>'+esc(p?.name||'기다리는 중…')+'</div>';};
  box.className='teams'+(m.doubles?' dbl':'');
  box.innerHTML=['우리 팀','상대 팀'].map((label,i)=>'<div class="team"><small>'+label+'</small>'+slots.filter(v=>(v>>1)===i).map(seat).join('')+'</div>').join('<b class="team-vs">VS</b>');
  if(!$('room-status'))return;
  $('room-status').textContent=arenaReady()?'상대 입장 완료':'상대를 기다리는 중…';
  updateArena();
}
// Create each badge once: the original banner artwork (portrait, name, tier, pointer tail), as long as its text.
const badges=[$('nametag')];
for(let id=1;id<4;id++){
  const badge=badges[0].cloneNode(true);
  badge.id='court-badge-'+id;
  badge.querySelectorAll('[data-bind]').forEach(el=>el.removeAttribute('data-bind'));
  $('view').append(badge);badges.push(badge);
}
// 12-06 (user), 12-13: banners show as players walk in and hide immediately once the serve starts (max 4 s fallback).
const BADGE_SHOW=4000,BADGE_FADE=600,BADGE_SERVE_FADE=160;let badgesShownAt=0,badgesServedAt=0;
function prepareBadges(){
  badgesShownAt=performance.now();badgesServedAt=0;
  const lessonCoach=cfg.mode==='lesson',practice=cfg.mode==='practice';
  for(const [id,badge] of badges.entries()){
    const roster=cfg.mode==='multi'?roomState:null;
    const entrant=roster?.players.find(p=>p.seat===(roster.seat^id));
    // An empty seat online is the AI at the room's average tier (server/src/room.js averageRank), so its banner says so.
    const ranks=roster?.players.map(p=>Number(p.rank)||0)??[],avgRank=ranks.length?Math.round(ranks.reduce((x,y)=>x+y,0)/ranks.length):3;
    const rank=roster?(entrant?(Number(entrant.rank)||0):avgRank):(cfg.tier??me.single.rank);
    const coach=lessonCoach&&id===2;
    // 12-06 (user): in the academy the far side is the coach - 헌볼 레슨 shows just '코치님', AI 연습 '코치님 / 조'.
    const name=id===0?me.name:coach||(practice&&id>1)?'코치님':entrant?.name||(id===1?'파트너':'');
    badge.querySelector('b').textContent=name;badge.querySelector('b').hidden=!name;badge.querySelector('.nt-sep').hidden=!name;
    const tierEl=badge.querySelector('span'),tier=id===0?me.tier:rank;
    // 12-11: my banner and other people's show the public ranking tier (guests: 손님); AI players their AI tier.
    tierEl.textContent=id===0?myTierName():entrant?.guest?'손님':tierName(tier);tierEl.className='tier-fx';tierEl.dataset.tier=tier;
    badge.classList.toggle('touch',touchCourt);badge.classList.toggle('coach',coach);badge.classList.remove('flip');
    setLook(badge,'bdeco-',id===0?me.equip.banner:null);   // my banner look from the shop (12-06)
    // In a hand-fed lesson only the player and the coach are on court.
    badge.dataset.skip=lessonCoach&&(id===1||id===3)?'1':'';
    badge.classList.add('on');badge.hidden=false;badge.style.opacity='0';delete badge.dataset.side;
    badge.dataset.w=String(badge.offsetWidth);badge.dataset.h=String(badge.offsetHeight);
    badge.hidden=true;
  }
}
// Placement (user sketch 12-06, red boxes; every game): level with the player's head, just outside the body and
// racket, on the outer side (left player - left, right player - right; if that side has no room, the other side).
// With no team-mate on court (singles, lessons) the banner sits on the left, the artwork's own orientation (12-06).
// The pointer tail is the end nearest the player, so it always points at them; it never stretches.
const TAIL_Y=34.6/61;   // where the tail tip sits on the artwork's height
window.addEventListener('park-player-anchors',e=>{
  if(scene!=='match'||e.detail.frame!==courtFrame)return;
  const {players,width,height,served}=e.detail,now=performance.now(),age=now-badgesShownAt;
  if(served&&!badgesServedAt)badgesServedAt=now;
  let alpha=Math.max(0,Math.min(1,(BADGE_SHOW+BADGE_FADE-age)/BADGE_FADE));
  if(badgesServedAt)alpha=Math.min(alpha,Math.max(0,1-(now-badgesServedAt)/BADGE_SERVE_FADE));
  for(const badge of badges)if(!players.some(p=>badges[p.id]===badge))badge.hidden=true;
  for(const p of players){
    const badge=badges[p.id];if(!badge)continue;
    badge.hidden=alpha<=0||badge.dataset.skip==='1'||!p.visible||p.x<0||p.x>100||p.y<0||p.y>100;
    if(badge.hidden)continue;
    badge.style.opacity=String(alpha);
    const x=width*p.x/100,y=height*p.y/100,w=Number(badge.dataset.w)||150,h=Number(badge.dataset.h)||36;
    const radius=width*p.radius/100,gap=radius*1.1+4;
    const mate=players.find(q=>q.id===(p.id^1)&&badges[q.id]?.dataset.skip!=='1');
    // 12-06 (user): with no teammate on court (singles, 헌볼 레슨) the other side's banner sits on its left and mine on
    // my right - the same on the web and on phones. Doubles: the left player of a pair left, the right one right.
    let right=mate?x>=width*mate.x/100:p.id===0;
    if(right&&x+gap+w>width-4&&x-gap-w>=4)right=false;
    else if(!right&&x-gap-w<4&&x+gap+w<=width-4)right=true;
    if(badge.dataset.side!==(right?'right':'left')){badge.dataset.side=right?'right':'left';badge.classList.toggle('flip',right);}
    const left=clamp(right?x+gap:x-gap-w,4,width-w-4),top=clamp(y-h*TAIL_Y,4,height-h-4);
    badge.style.transform='translate3d('+left.toFixed(1)+'px,'+top.toFixed(1)+'px,0)';
  }
});
function renderScore(m){
  document.body.classList.toggle('match-paused',m.paused);
  if(m.lessonName)matchFormat='헌볼 레슨 · '+m.lessonName;
  if(m.shot && m.shot.seq!==lastSequence){
    lastSequence=m.shot.seq;
    if(m.shot.boost && m.shot.type==='smash' && m.contact?.visible){
      const fx=$('power-impact');
      fx.style.left=m.contact.x+'%';fx.style.top=m.contact.y+'%';
      for(const anim of fx.getAnimations({subtree:true}))anim.cancel();
      if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
      fx.querySelector('b').animate([{opacity:.95,transform:'scale(.22)'},{opacity:0,transform:'scale(1.15)'}],{duration:310,easing:'ease-out'});
      for(const [i,ray] of Array.from(fx.querySelectorAll('i')).entries()){
        const angle=m.contact.direction-24+i*24;
        ray.animate([{opacity:0,transform:'rotate('+angle+'deg) scaleX(.15)'},{opacity:.95,offset:.18},{opacity:0,transform:'rotate('+angle+'deg) scaleX(1)'}],{duration:360,easing:'ease-out'});
      }
    }
  }
}
// The ranked formula (game/rules/ranks.js pointsFor) split into its parts: a win is 10 + 1.5 per point of margin, a
// loss -5 - 1.2 per point, then held to 12..40 (win) / 6..30 (loss). A result outside my tier counts 0.
function pointRows(m,change){
  const margin=m.forfeit?15:Math.abs((m.score?.[0]??0)-(m.score?.[1]??0)),won=!!m.won;
  if(change===0)return [['이번 경기',0,'내 등급 경기가 아니라 포인트 변화 없음']];
  const base=won?10:-5,per=won?1.5:-1.2,byMargin=Math.round(per*Math.min(30,margin)*10)/10,expected=pointsFor(won,margin);
  if(Math.abs(expected-change)>.05)return [[won?'승리 포인트':'패배 포인트',change]];
  const rows=[[won?'승리 포인트':'패배 포인트',base],[(won?'점수 차 포인트':'점수 차 감점'),byMargin,margin+'점 차 × '+Math.abs(per)+(m.forfeit?' (기권)':'')]];
  const adjust=Math.round((change-base-byMargin)*10)/10;
  if(adjust)rows.push([won?(adjust>0?'최소 보장':'최대 한도'):(adjust>0?'최소 감점 한도':'최대 감점'),adjust,won?(adjust>0?'승리는 최소 +12P':'한 경기 최대 +40P'):(adjust>0?'패배는 최대 −30P':'패배는 최소 −6P')]);
  return rows;
}
// 랭킹 (12-11): the single-play amount for the margin, then the tier rate (higher tiers win less, lose more).
function rankingRows(m,change){
  const margin=m.forfeit?15:Math.abs((m.score?.[0]??0)-(m.score?.[1]??0)),won=!!m.won,{base,rate,delta}=ladderPoints(m.before.rank,won,margin);
  if(Math.abs(delta-change)>.05)return [[won?'승리 포인트':'패배 포인트',change]];
  const rows=[[won?'승리 포인트':'패배 포인트',base,margin+'점 차'+(m.forfeit?' (기권)':'')]],adjust=Math.round((delta-base)*10)/10;
  if(adjust)rows.push(['급수 보정',adjust,tierName(m.before.rank)+' '+(won?'승리':'패배')+' ×'+rate]);
  return rows;
}
// A number that rolls up to its value ("차르르").
function rollNumber(el,value,unit){
  const t0=performance.now(),D=520,fmt=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(Number.isInteger(value)?0:1)+unit;
  const step=now=>{const k=Math.min(1,(now-t0)/D),e=1-(1-k)**3;el.textContent=fmt(k<1?Math.round(value*e*10)/10:value);if(k<1)requestAnimationFrame(step);else el.classList.add('done');};
  requestAnimationFrame(step);
}
function showResult(m){
  const r=$('result'),ranked=!!m.after;
  $('res-title').textContent=m.lesson?'레슨 완료':cfg.fmt==='doubles'?(m.won?'우리 팀 승리':'상대 팀 승리'):(m.won?'승리':'패배');
  $('res-title').classList.toggle('lose',!m.won&&!m.lesson);
  $('res-kind').textContent=matchFormat+(m.forfeit?' · 기권 종료':'');
  const scoreLine=r.querySelector('.res-score');
  for(const label of scoreLine.querySelectorAll('small'))label.hidden=!m.lesson;
  scoreLine.querySelector('span').textContent=m.lesson?'·':':';
  $('res-a').textContent=m.score[0];$('res-b').textContent=m.score[1];
  r.querySelector('.promo')?.remove();
  r.querySelector('.res-points').hidden=!ranked;
  if(ranked){
    const change=Number((m.after.last??0).toFixed(1));
    const promoted=m.after.rank>m.before.rank,demoted=m.after.rank<m.before.rank;
    const nextTier=tierName(m.after.rank+1);
    // 12-11: a tournament result moves the ranking tier (ladder.js), single play the single-play tier.
    const needed=m.ranking?ladderMarginToPromote(m.after):marginToPromote(m.after.points);
    $('res-now').textContent=(m.ranking?'랭킹 ':'싱글 ')+tierName(m.after.rank)+' · '+m.after.points+' / 100P';
    $('res-next').textContent=promoted?(m.ranking&&m.after.shield?'승급 보호 '+m.after.shield+'판':''):demoted?'':!nextTier?'최고 등급':needed===0?'다음 경기 승리면 '+nextTier+' 승급':needed?'다음 경기 '+needed+'점 차 이상 승리면 '+nextTier+' 승급':nextTier+'까지 '+Number((100-m.after.points).toFixed(1))+'P'+(m.ranking&&m.after.shield?' · 강등 보호 '+m.after.shield+'판':'');
    // 12-07 (user): where the points came from, as a table that rolls in line by line, then the total, then the gauge.
    const rows=m.ranking?rankingRows(m,change):pointRows(m,change),body=$('res-rows'),gain=$('res-gain');
    body.replaceChildren(...rows.map(([label,value,note])=>{
      const tr=document.createElement('tr'),th=document.createElement('th'),td=document.createElement('td');
      th.scope='row';th.textContent=label;if(note){const sm=document.createElement('small');sm.textContent=note;th.append(sm);}
      td.dataset.value=value;td.textContent='0';td.className=value<0?'minus':'plus';tr.append(th,td);return tr;}));
    gain.textContent='0P';gain.className=change<0?'minus':'plus';
    const frame=courtFrame,live=()=>frame===courtFrame&&!r.hidden,STEP=380;
    rows.forEach((row,i)=>setTimeout(()=>{if(!live())return;const tr=body.children[i];tr.classList.add('in');rollNumber(tr.lastChild,row[1],'');},180+i*STEP));
    const totalAt=180+rows.length*STEP;
    setTimeout(()=>{if(!live())return;gain.parentElement.classList.add('in');rollNumber(gain,change,'P');},totalAt);
    if(promoted||demoted)setTimeout(()=>{if(!live())return;
      const badge=document.createElement('div');badge.className='promo';badge.textContent=(m.ranking?'랭킹 ':'')+tierName(m.after.rank)+(promoted?' 승급!':' 강등');r.querySelector('.res-points').append(badge);},totalAt+1500);
    const bar=$('res-bar'),ghost=$('res-ghost'),end=promoted?100:demoted?0:m.after.points;
    bar.style.transition=ghost.style.transition='none';bar.style.width=m.before.points+'%';ghost.style.left=m.before.points+'%';ghost.style.width='0%';
    void bar.offsetWidth;bar.style.transition=ghost.style.transition='';
    setTimeout(()=>{if(live())ghost.style.width=Math.max(0,end-m.before.points)+'%';},totalAt+150);
    setTimeout(()=>{if(live()){bar.style.width=end+'%';ghost.style.left=end+'%';ghost.style.width='0%';}},totalAt+1100);
  }
  showGold(m.gold,m.ranking&&m.guest);
  r.hidden=false;document.body.classList.remove('match-paused');$('result').querySelector('button').focus();
  if(ranked&&m.ranking){if(user)user.ranking={...user.ranking,...m.after};Object.assign(me,{tier:m.after.rank,points:m.after.points,shield:m.after.shield??0});bind();refreshStanding().catch(()=>{});}
  else if(ranked){if(user)user.standing=m.after;me.single={rank:m.after.rank,points:m.after.points};refreshStanding().catch(()=>{});}
  else if(user)setTimeout(()=>refreshStanding().catch(()=>{}),m.lesson?600:0);
}
// 금화 (12-09): single play comes with the result; a tournament game's arrives a moment later as its own 'gold' event.
function showGold(g,ranking=false){
  const box=$('res-gold');box.hidden=!g;if(!g)return;
  box.classList.toggle('guest',!!g.guest);
  $('res-coin').textContent=g.guest?'로그인하면 '+g.total.toLocaleString()+'금화':'+'+g.total.toLocaleString();
  $('res-coin-parts').textContent=g.guest?(ranking?'로그인하면 금화와 랭킹 급수가 기록됩니다.':'로그인한 계정만 금화를 받습니다.'):g.parts.map(([label,v])=>label+' '+(v<0?'−':'+')+Math.abs(v).toLocaleString()).join(' · ');
}
addEventListener('message',e=>{
  if(e.origin!==location.origin || !courtFrame || e.source!==courtFrame.contentWindow || e.data?.type!=='minton-court')return;
  const m=e.data;
  if(m.event==='settings' && scene==='match' && $('result').hidden){openSettings();$('settings').querySelector('[data-close]').focus();}
  if(m.event==='ready'){courtReady=true;sendStart();}
  if(m.event==='room'){roomState=m;if(scene==='dest' && $('board'))renderRoom(m);if(m.code)parkLive?.roomCode(m.code);renderStartNow();}
  if(m.event==='status' && m.failed && scene==='match'){toPark();toast(m.text);}
  if(m.event==='status' && m.failed && cfg?.resume && scene!=='match'){stopMatch();toast(m.text,2800);return;}
  if(m.event==='status' && $('room-status')){$('room-status').textContent=m.text;if(m.failed){roomState=null;if($('submit'))$('submit').disabled=true;
    const retry=document.createElement('button');retry.type='button';retry.textContent='다시 연결';
    retry.onclick=()=>prepareRoom(pendingRoomMode);$('room-status').append(' ',retry);}}
  if(m.event==='started'){
    if(!m.resumed)countPlay(m.match);
    $('countdown').replaceChildren();prepareBadges();
    courtFrame.focus();
  }
  if(m.event==='hud' && scene==='match' && $('result').hidden)renderScore(m);
  if(m.event==='result')showResult(m);
  if(m.event==='gold'){if(!$('result').hidden)showGold(m);refreshStanding().catch(()=>{});}
  if(m.event==='exit')toPark();
  if(m.event==='failed'){toPark();accountPanel('unavailable');}
});
$('result').querySelector('[data-act=exit]').onclick=toPark;
$('result').querySelector('[data-act=again]').onclick=()=>{if(cfg.mode==='multi'){toPark();enter('arena');}else startMatch(cfg);};
$('account-open').onclick=()=>{ if(touchCourt && user) openRanking(); else accountPanel(user?'profile':'login'); };
window.addEventListener('minton-account',restoreProfile);
await ready;restoreProfile();
// 12-06 live park / 12-12 Track F-3 friend invite: everyone connected walks the park (lobby/park-live.js).
function friendMatch(code, doubles = false){parkChallenge={code, doubles: !!doubles};if(scene!=='lobby')toPark();enter('arena');}
window.__shuttleActiveRoom = () => (scene==='dest' && dest==='arena' && form.mode==='multi' && form.multi==='friend' && form.code ? {code: form.code, doubles: form.fmt==='doubles'} : null);
window.addEventListener('minton-friend-match', e => {
  const { code, doubles } = e.detail || {};
  if (code) friendMatch(code, !!doubles);
});
window.addEventListener('minton-toast', e => {
  if (typeof e.detail === 'string' && e.detail) toast(e.detail, 2600);
});
function showInviteBanner(inv) {
  document.querySelector('.invite-banner')?.remove();
  const box = document.createElement('div');
  box.className = 'invite-banner';
  box.setAttribute('role', 'alertdialog');
  box.innerHTML = `<div class="inv-copy"><b>${esc(inv.nickname)}님의 ${inv.doubles ? '복식' : '단식'} 대전 초대</b><small>방 코드 ${esc(inv.code)} · 바로 입장할 수 있습니다</small></div><div class="inv-acts"><button type="button" data-join>바로 입장</button><button type="button" data-no>닫기</button></div>`;
  const timer = setTimeout(() => box.remove(), 25000);
  box.querySelector('[data-join]').onclick = async () => {
    clearTimeout(timer); box.remove();
    await dismissFriendInvite(inv.id);
    friendMatch(inv.code, inv.doubles);
  };
  box.querySelector('[data-no]').onclick = async () => {
    clearTimeout(timer); box.remove();
    await dismissFriendInvite(inv.id);
  };
  document.body.append(box);
}
window.addEventListener('minton-social', e => {
  const { freshInvites } = e.detail || {};
  syncBadges();
  if (!$('settings').hidden) renderSettings();
  if (scene !== 'match' && freshInvites?.length) showInviteBanner(freshInvites[0]);
});
setInterval(() => { if (document.visibilityState === 'visible' && user && !user.master && scene !== 'match') checkRankingChange(); }, 60000);
// 12-07 (load tests on slow connections): the live park brings three.js and the walkers' model (~0.5 MB); importing it
// up front made the whole park script - signs, forms, everything - wait for it. It now loads once the park picture is
// up (or after 1.5 s), so the park is usable first and the walkers arrive a moment later.
let liveStarted=false;
function startLiveLater(){
  if(liveStarted)return;liveStarted=true;
  import('./park-live.js').then(({startLive})=>{parkLive=startLive({me:()=>me,tierName,scene:()=>scene,friendMatch,openMyProfile:openProfile,
    counter:(n,ch)=>{const c=document.getElementById('live-park');if(c)c.innerHTML=(ch>1?ch+'채널 · ':'')+'<b>'+n+'</b>명 공원 접속';}});}).catch(e=>console.warn('live park:',e.message));
}
{const art=document.querySelector('.park-img');
 if(art?.getAttribute('src')&&!art.complete)art.addEventListener('load',startLiveLater,{once:true});else setTimeout(startLiveLater,0);
 setTimeout(startLiveLater,1500);}
$('lobby').classList.add('intro');setTimeout(()=>$('lobby').classList.remove('intro'),2600);
setScene('lobby');
dispatchEvent(new Event('park-ready'));
// 12-06 (user "새로고침해도 / 탭 닫았다 열어도 경기 재접속"): an online game this browser was playing within the last ~57 s
// (the room keeps the seat 60 s) - reopen the court in resume mode and go straight onto it, without the room or the
// loading screen. Not when another open tab is still playing it (it holds the 'minton-match' lock, match.js).
function readResume(){
  let r=null;try{r=JSON.parse(localStorage.getItem('minton-resume')||'null');}catch{}
  if(!r)return null;
  if(!/^[A-Z0-9]{5}$/.test(r.code||'')||!r.key||Date.now()-(Number(r.at)||0)>57000){try{localStorage.removeItem('minton-resume');}catch{}return null;}
  return r;
}
const matchLockFree=()=>navigator.locks?navigator.locks.request('minton-match',{ifAvailable:true},lock=>!!lock).catch(()=>true):Promise.resolve(true);
function resumeOnline(r){
  const config={mode:'multi',fmt:r.doubles?'doubles':'singles',multi:r.quick?'quick':'friend',resume:true};
  form.mode='multi';form.multi=config.multi;form.fmt=config.fmt;
  mountCourt(config,'resume');startMatch(config);toast('경기로 돌아가는 중…',2600);
}
function startEntry(){
  if(['practice','tutorial'].includes(incoming.get('mode')))enter('lesson');
  else if(pendingInvite || incoming.get('entry')==='arena')enter('arena');
}
// 12-06 (user "다른 기기에서도 재접속"): a signed-in player's running game is also kept on the server (GET
// /api/match/active, server/src/room.js /seat). If this device has no record of it: a seat whose connection dropped is
// taken back straight away; a seat still playing on another device is only taken when the player says so here.
async function checkActive(){
  if(!user)return false;
  let game=null;try{const r=await fetch('/api/match/active',{cache:'no-store',signal:AbortSignal.timeout?.(8000)});if(r.ok)({game}=await r.json());}catch{}
  if(!game||!/^[A-Z0-9]{5}$/.test(game.code||'')||!game.key)return false;
  const rec={code:game.code,key:game.key,ws:game.ws,seat:game.seat,doubles:game.doubles,target:game.target,quick:game.quick,at:Date.now()};
  // Close any open court first: its mintonLeave clears the stored record, so write the new one after.
  const go=()=>{if(scene!=='lobby')toPark();else stopMatch();try{localStorage.setItem('minton-resume',JSON.stringify(rec));}catch{}resumeOnline(rec);};
  if(game.away){go();return true;}
  askTakeOver(go);return false;
}
function askTakeOver(go){
  document.querySelector('.resume-ask')?.remove();
  const box=document.createElement('div');box.className='resume-ask';box.setAttribute('role','alertdialog');
  box.innerHTML='<b>다른 기기에서 경기 중입니다</b><p>온라인 경기를 이 기기로 가져와 이어서 할까요? 다른 기기의 경기 화면은 닫힙니다.</p><div><button type="button" data-go>이 기기에서 이어서 하기</button><button type="button" data-no>그대로 두기</button></div>';
  box.querySelector('[data-go]').onclick=()=>{box.remove();go();};
  box.querySelector('[data-no]').onclick=()=>box.remove();
  document.body.append(box);box.querySelector('[data-go]').focus();
}
const resumable=readResume();
if(resumable)matchLockFree().then(free=>{if(free)resumeOnline(resumable);else{toast('다른 창에서 경기 중입니다.',2600);startEntry();}});
else checkActive().then(found=>{if(!found)startEntry();});
