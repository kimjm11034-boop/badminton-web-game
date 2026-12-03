import { achievements, readProgress } from './progress.js';
import { defaults } from '../game/rules/simulation.js';
import {career,tiers,winsToPromote} from '../game/rules/ranks.js';
import './spotlight.js';
import { rewards } from './catalog.js';
import { RACKETS, SHOES, UNIFORMS, GRIP_COLORS, GRIP_PRICE, COSTUMES, RACKET_STATS, SHOE_STATS } from '../game/rules/gear.js';
import { markSignedIn, pullAccountData, queueSync } from './sync.js';

const panel = document.querySelector('#panel');
const body = document.querySelector('#panel-body');
const title = document.querySelector('#panel-title');
const accountLabel = document.querySelector('#account span');
let user = null;
let authAvailable = true;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(label, handler, className = 'link') {
  const node = element('button', label, className);
  node.type = 'button';
  node.onclick = handler;
  return node;
}
function icon(name, className = 'icon') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className); svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '/vendor/lucide/lobby.svg#' + name);
  svg.append(use); return svg;
}
function updateChip() { const chip = element('span', '업데이트 중', 'update-chip'); return chip; }
function lockChip(text = '잠금') {
  const chip = element('span', undefined, 'lock-chip');
  chip.append(icon('lock'), text); return chip;
}
function contactLinks() {
  for (const link of document.querySelectorAll('.credit a')) {
    body.append(link.cloneNode(true), element('br'));
  }
}
async function accountRequest(action, values) {
  const response = await fetch('/api/account/' + action, values ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values)
  } : {cache:'no-store'});
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw Error('로그인은 로컬 게임 서버에서 이용할 수 있습니다.');
  const data = await response.json();
  if (!response.ok) throw Error(data.error || '계정 정보를 불러오지 못했습니다.');
  user = data.user;
  // 12-02: signed-in players keep settings, tutorial calibration and achievements on the account.
  if (user) { markSignedIn(user.name); pullAccountData(); } else markSignedIn(null);
  showAccount();
}
// "아이디 B조" — the tier earned in single play follows the signed-in name.
function masterBadge() { const badge = element('em', '마스터', 'tier master'); return badge; }
function tierBadge(standing) {
  const badge = element('em', tiers[standing.rank].name, 'tier');
  badge.dataset.rank = standing.rank;
  return badge;
}
function showAccount() {
  if (!user) { accountLabel.textContent = '로그인'; return; }
  accountLabel.replaceChildren(user.name, ' ', tierBadge(user.standing), ...(user.master ? [' ', masterBadge()] : []));
}
const ready = accountRequest('me').catch(() => { authAvailable = false; });
const names = { login:'로그인', register:'계정 만들기', friends:'친구 추가', alerts:'알림', settings:'게임 설정',
  multi:'멀티 플레이', friend:'친구 초대', quick:'빠른 대전', view:'게임 시작', shop:'상점', profile:'프로필', achievements:'도전과제', privacy:'개인정보 처리방침', terms:'이용약관', contact:'문의하기' };
const info = {
  friends:'친구 추가와 초대 기능은 추후에 업데이트할 예정입니다.',
  alerts:'새 알림이 없습니다. 친구 초대 알림은 멀티 플레이 업데이트 후 제공됩니다.',
  privacy:'계정을 만들면 이 게임 서버의 데이터베이스에 아이디, 비밀번호 검증값, 최근 로그인 성공 시각 20건을 저장합니다. 비밀번호는 계정별 솔트를 사용해 해시로 저장합니다. 로그인 유지 쿠키는 7일간 유효하며 로그아웃하면 해당 세션이 해제됩니다. 로그인하면 게임 설정, 튜토리얼 감도, 도전과제, 온라인 대전 기록도 계정에 저장되어 다른 기기에서 이어집니다. 게스트의 설정과 도전과제는 이 브라우저에만 저장됩니다. 계정 정보에 대한 문의는 아래 연락처로 보내 주세요.',
  terms:'로컬 플레이테스트 버전입니다. 싱글 플레이와 AI 연습은 게스트로도 이용할 수 있습니다. 다른 사람의 계정을 이용하거나 타인의 플레이를 방해하는 행위는 삼가 주세요.',
  contact:'플레이 중 겪은 문제나 개선 의견을 보내 주세요.'
};
function showAuth(registering) {
  if (!authAvailable) { body.append(element('p','현재 계정 서버에 연결할 수 없습니다. 게스트 플레이는 이용 가능합니다.')); return; }
  const form = element('form');
  const fields = {};
  for (const [key, label, type] of [['name','아이디','text'],['password','비밀번호','password']]) {
    const wrap = element('label', label, 'field');
    const input = element('input');
    input.name = key; input.type = type; input.required = true;
    input.minLength = key === 'name' ? 2 : 8; input.maxLength = key === 'name' ? 20 : 128;
    input.autocomplete = key === 'name' ? 'username' : registering ? 'new-password' : 'current-password';
    wrap.append(input); form.append(wrap); fields[key]=input;
  }
  if (registering) form.append(element('p','아이디는 한글·영문·숫자·밑줄 2~20자, 비밀번호는 8자 이상입니다.'));
  const error = element('p','','error'); error.setAttribute('role','alert');
  const submit = element('button',registering ? '계정 만들고 로그인' : '로그인','submit');
  form.append(error, submit);
  form.onsubmit = async event => {
    event.preventDefault(); submit.disabled = true; error.textContent = '';
    try {
      await accountRequest(registering ? 'register' : 'login', { name:fields.name.value, password:fields.password.value });
      if (panel.open && form.isConnected) show('profile', 'replace');
    } catch (err) { error.textContent = err.message; } finally { submit.disabled = false; }
  };
  body.append(form,button(registering ? '기존 계정으로 로그인' : '새 계정 만들기',()=>show(registering ? 'login' : 'register', 'push')));
  fields.name.focus();
}
function rankCard(standing) {
  const card = element('div', undefined, 'rank-card');
  const top = standing.rank === tiers.length - 1;
  const meter = element('div', undefined, 'meter');
  meter.style.setProperty('--fill', top ? 1 : standing.wins / winsToPromote);
  card.append(
    element('small', '싱글 플레이 등급'),
    element('strong', tiers[standing.rank].name),
    meter,
    element('span', top ? '최고 등급 · 국가대표' : standing.wins + ' / ' + winsToPromote + '승 · 다음 등급 ' + tiers[standing.rank + 1].name)
  );
  return card;
}
function showProfile() {
  if (!user) {
    let local = { rank: 0, wins: 0 };
    try { local = career(localStorage); } catch {}
    body.append(element('p','게스트로 플레이 중입니다. 등급은 이 브라우저에만 저장됩니다.'), rankCard(local), button('로그인하고 계정에 등급 저장',()=>show('login', 'push')), rewardList(local));
    return;
  }
  const heading = element('h3', user.name + ' ', 'profile-name');
  heading.append(tierBadge(user.standing));
  if (user.master) heading.append(masterBadge());
  body.append(heading, rankCard(user.standing), element('p','최근 로그인 기록'));
  const list = element('ul',undefined,'rows');
  for (const time of user.logins) list.append(element('li',new Date(time).toLocaleString('ko-KR')));
  const status = element('p','','error');
  const logout = button('로그아웃',async()=>{
    logout.disabled = true;
    try { await accountRequest('logout',{}); if (logout.isConnected) show('profile', 'replace'); }
    catch (err) { status.textContent = err.message; logout.disabled = false; }
  });
  body.append(list,logout,status,rewardList(user.standing, user.master));
}
// Profile cosmetics per tier: shown as a roadmap, all locked until the progression update.
function rewardList(standing, master = false) {
  const box = element('section', undefined, 'rewards');
  box.append(element('h3', '등급 보상 · 프로필 꾸미기'),
    element('p', master ? '마스터 계정 · 모든 등급 보상이 열려 있습니다.' : '승급할 때마다 프로필을 꾸밀 수 있는 보상을 얻습니다. 아직 모든 보상이 잠겨 있으며 추후 업데이트할 예정입니다.'));
  const list = element('ol', undefined, 'reward-list');
  for (const reward of rewards) {
    const item = element('li', undefined, master || standing.rank >= reward.tier ? 'reached' : '');
    const tile = element('span', undefined, 'reward-icon'); tile.append(icon(reward.icon));
    const copy = element('span', undefined, 'reward-copy');
    copy.append(element('strong', reward.name), element('small', tiers[reward.tier].name + ' 승급 시 획득 · ' + reward.detail));
    item.append(tile, copy, master ? element('em', '사용 가능', 'open-chip') : lockChip('추후 업데이트'));
    list.append(item);
  }
  box.append(list); return box;
}
// Shop preview: coins from wins buy equipment. Everything except the starter kit is locked for now.
// Shop (user 12-04): rackets and shoes with stats that change play, uniforms by colour, grips in any colour and
// costumes. Masters (12-03) own everything; everyone owns the starter kit. Coins and buying come later, so other
// items show their price and stay locked. The equipped kit is saved per browser (and synced to the account).
const equipKey = 'astra-equipment';
function readEquipment() { try { return JSON.parse(localStorage.getItem(equipKey)) || {}; } catch { return {}; } }
const svg = (inner, w = 54, h = 54) => { const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); n.setAttribute('viewBox', `0 0 ${w} ${h}`); n.setAttribute('aria-hidden', 'true'); n.innerHTML = inner; return n; };
const racketArt = r => svg(`<ellipse cx="27" cy="16" rx="11" ry="13" fill="none" stroke="${r.frame}" stroke-width="3"/><path d="M18 22a11 13 0 0 0 18 0" fill="none" stroke="${r.accent}" stroke-width="1.6"/><path d="M20 10h14M19 16h16M20 22h14M23 5v22M27 3v26M31 5v22" stroke="${r.accent}" stroke-width=".5" opacity=".7"/><path d="M27 29v14" stroke="${r.frame}" stroke-width="2"/><rect x="24.6" y="42" width="4.8" height="10" rx="1.5" fill="${r.grip ?? r.frame}"/><circle cx="27" cy="43" r="1.6" fill="${r.accent}"/>`);
const shoeArt = s => svg(`<path d="M8 34c6 0 10-8 16-8 5 0 7 4 14 6 6 2 9 3 9 7v3H8z" fill="${s.color}" stroke="#0005"/><path d="M8 42h39v3H8z" fill="#d9d9d4"/><path d="M22 32l10 4M26 29l9 4" stroke="${s.accent}" stroke-width="2.4"/>`);
const shirtArt = u => svg(`<path d="M17 10l10 4 10-4 9 7-5 6-4-2v23H17V21l-4 2-5-6z" fill="${u.jersey}" stroke="#0004"/><path d="M17 22h20" stroke="${u.trim}" stroke-width="3"/><rect x="17" y="40" width="20" height="8" fill="${u.shorts}"/>`);
const gripArt = c => svg(`<rect x="22" y="6" width="10" height="42" rx="4" fill="${c}" stroke="#0005"/><path d="M22 14l10-4M22 22l10-4M22 30l10-4M22 38l10-4" stroke="#0004" stroke-width="2"/>`);
const costumeArt = id => svg({cap:'<path d="M12 32a15 14 0 0 1 30 0z" fill="#2f6fde"/><path d="M8 32h26" stroke="#2f6fde" stroke-width="4"/>',beanie:'<path d="M12 34a15 17 0 0 1 30 0z" fill="#e2574c"/><rect x="11" y="32" width="32" height="6" rx="3" fill="#f2f2ea"/><circle cx="27" cy="15" r="4" fill="#f2f2ea"/>',headband:'<rect x="9" y="24" width="36" height="7" rx="3" fill="#ff4f7b"/>',visor:'<path d="M10 28h34" stroke="#fff" stroke-width="4"/><path d="M6 31q10 6 22 0" fill="none" stroke="#fff" stroke-width="3"/>',bucket:'<path d="M17 16h20l3 14H14z" fill="#c9b38a"/><path d="M6 31h42" stroke="#c9b38a" stroke-width="4"/>',crown:'<path d="M11 36V20l8 8 8-12 8 12 8-8v16z" fill="#f5c542"/>',round:'<circle cx="18" cy="27" r="7" fill="none" stroke="#333" stroke-width="2.4"/><circle cx="36" cy="27" r="7" fill="none" stroke="#333" stroke-width="2.4"/><path d="M25 27h4" stroke="#333" stroke-width="2"/>',sunglasses:'<ellipse cx="18" cy="27" rx="8" ry="6" fill="#111318"/><ellipse cx="36" cy="27" rx="8" ry="6" fill="#111318"/><path d="M10 22h34" stroke="#111318" stroke-width="2"/>',goggles:'<rect x="9" y="20" width="36" height="14" rx="7" fill="#7fd4ff" stroke="#222" stroke-width="2.4"/>'}[id] ?? '');
function statBars(stats, names) {
  const box = element('span', undefined, 'stat-bars');
  for (const [k, label] of names) { const row = element('span', undefined, 'stat-row'); const bar = element('i'); bar.style.setProperty('--v', (stats[k] / 100).toFixed(2)); row.append(element('em', label), bar, element('b', String(stats[k]))); box.append(row); }
  return box;
}
function showShop() {
  const master = Boolean(user?.master), kit = readEquipment();
  const save = () => { try { localStorage.setItem(equipKey, JSON.stringify(kit)); } catch {} queueSync(); };
  const wallet = element('div', undefined, 'wallet');
  const coins = element('span', undefined, 'coins'); coins.append(icon('coins'), element('b', master ? '∞' : '0'), ' 코인');
  if (master) wallet.append(coins, element('small', '마스터 계정 · 모든 장비를 바로 장착할 수 있습니다.'), masterBadge());
  else wallet.append(coins, element('small', '경기에서 이기면 코인을 얻어 장비를 사게 됩니다. 구매는 추후 업데이트 · 지금은 기본 장비를 쓸 수 있습니다.'), lockChip());
  const tabs = element('div', undefined, 'shop-tabs'); tabs.setAttribute('role', 'tablist');
  const shelf = element('ul', undefined, 'shelf');
  // One shelf row: art, name and details, then the price / equip control.
  function row(art, name, sub, extra, {owned, price, equipped, onEquip}) {
    const li = element('li', undefined, (owned ? 'owned' : 'locked') + (equipped ? ' equipped' : ''));
    const preview = element('span', undefined, 'preview'); preview.append(art);
    const copy = element('span', undefined, 'item-copy'); copy.append(element('strong', name)); if (sub) copy.append(element('small', sub)); if (extra) copy.append(extra);
    const side = element('span', undefined, 'price');
    if (equipped) side.append(element('em', '장착 중'));
    else if (owned) side.append(button('장착', onEquip, 'equip'));
    else { const cost = element('b'); cost.append(icon('coins'), price.toLocaleString('ko-KR')); side.append(cost, lockChip()); }
    li.append(preview, copy, side); shelf.append(li);
  }
  const has = item => master || item.owned;
  const pages = {
    racket: () => RACKETS.forEach(r => row(racketArt({...r, grip: kit.grip}), r.name, r.type, statBars(r.stats, RACKET_STATS),
      {owned: has(r), price: r.price, equipped: (kit.racket ?? 'starter') === r.id, onEquip: () => { kit.racket = r.id; save(); open('racket'); }})),
    shoes: () => SHOES.forEach(s => row(shoeArt(s), s.name, s.type, statBars(s.stats, SHOE_STATS),
      {owned: has(s), price: s.price, equipped: (kit.shoes ?? 'basic') === s.id, onEquip: () => { kit.shoes = s.id; save(); open('shoes'); }})),
    uniform: () => UNIFORMS.forEach(u => row(shirtArt(u), u.name, '디자인 · 능력치 없음', null,
      {owned: has(u), price: u.price, equipped: (kit.uniform ?? 'basic') === u.id, onEquip: () => { kit.uniform = u.id; save(); open('uniform'); }})),
    grip: () => {
      for (const color of GRIP_COLORS) row(gripArt(color), '그립 ' + color.toUpperCase(), '라켓 손잡이 색', null,
        {owned: master || color === GRIP_COLORS[0], price: GRIP_PRICE, equipped: (kit.grip ?? GRIP_COLORS[0]).toLowerCase() === color.toLowerCase(), onEquip: () => { kit.grip = color; save(); open('grip'); }});
      // Any colour (masters; others after the shop opens).
      const custom = element('li', undefined, master ? 'owned custom-grip' : 'locked custom-grip');
      const pick = element('input'); pick.type = 'color'; pick.value = kit.grip ?? GRIP_COLORS[0]; pick.disabled = !master; pick.setAttribute('aria-label', '그립 색 직접 고르기');
      pick.oninput = () => { kit.grip = pick.value; save(); };
      const copy = element('span', undefined, 'item-copy'); copy.append(element('strong', '원하는 색으로 커스텀'), element('small', master ? '색을 고르면 바로 적용됩니다' : '구매 기능과 함께 열립니다'));
      custom.append(pick, copy); shelf.append(custom);
    },
    costume: () => COSTUMES.forEach(x => row(costumeArt(x.id), x.name, x.slot === 'head' ? '머리 · 하나만 착용' : '얼굴 · 하나만 착용', null,
      {owned: master, price: x.price, equipped: kit[x.slot] === x.id, onEquip: () => { kit[x.slot] = x.id; save(); open('costume'); }})),
  };
  function open(id) {
    for (const tab of tabs.children) tab.setAttribute('aria-selected', String(tab.dataset.id === id));
    shelf.replaceChildren(); pages[id]();
    // Worn costumes can be taken off.
    if (id === 'costume' && (kit.head || kit.face)) shelf.prepend(Object.assign(button('착용 해제', () => { delete kit.head; delete kit.face; save(); open('costume'); }, 'equip unequip'), {}));
  }
  for (const [id, name, ic] of [['racket', '라켓', 'racket'], ['shoes', '신발', 'footprints'], ['uniform', '유니폼', 'shirt'], ['grip', '그립', 'racket'], ['costume', '코스튬', 'sparkles']]) {
    const tab = element('button', undefined, 'shop-tab'); tab.type = 'button'; tab.dataset.id = id;
    tab.setAttribute('role', 'tab'); tab.append(icon(ic), name); tab.onclick = () => open(id); tabs.append(tab);
  }
  body.append(wallet, tabs, shelf, element('p', '라켓과 신발 능력치는 경기에 바로 반영됩니다(50이 기준). 유니폼·그립·코스튬은 모양만 바뀝니다.', 'note'));
  open('racket');
}
function showSettings() {
  const key = 'astra-doubles-settings';
  function read() { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } }
  for (const [name, label, min, max] of [['sensitivity','마우스 감도',.25,2.5],['swingLook','스윙 중 시점 감도',.05,.8],['volume','타구 음량',0,1],['pace','게임 속도',.6,1]]) {
    const wrap = element('label',label,'field'), input = element('input'), value = element('output');
    input.type='range'; input.min=min; input.max=max; input.step=.05; input.value=read()[name] ?? defaults[name]; input.setAttribute('aria-label',label);
    const display=()=>{value.textContent=name==='sensitivity'?Number(input.value).toFixed(2)+'×':Math.round(input.value*100)+'%';};
    input.oninput=()=>{display();try { localStorage.setItem(key,JSON.stringify({...read(),[name]:Number(input.value)})); } catch {} queueSync();};
    display();wrap.append(value,input);body.append(wrap);
  }
}
// Back button: panels opened from inside a panel (login -> register, profile -> login) go back one step;
// otherwise back returns to the lobby.
let trail = [];
function show(name, mode = 'reset') {
  if (!panel.open || mode === 'reset') trail = [name];
  else if (mode === 'push') trail.push(name);
  else trail[trail.length - 1] = name;
  render(name);
}
// Viewpoint choice before a game (user 2026-11-30): third person (new, playable) or first person (in development).
// Phones and tablets play the mobile page.
const touchOnly = matchMedia('(hover: none) and (pointer: coarse)').matches;
let viewTarget = '/play/';
function modeOption(href, label, sub, iconName, chip) {
  const a = element('a', undefined, 'mode'); a.href = href;
  const i = element('i'); i.append(icon(iconName)); const span = element('span'); span.append(element('strong', label), element('small', sub));
  a.append(i, span); if (chip) a.append(chip); a.append(icon('chevron-right')); return a;
}
function showView() {
  // Third person is the same game page seen from behind (?view=third), keeping the mode (e.g. practice).
  const list = element('div', undefined, 'modes view-modes');
  const option = modeOption;
  // 12-02: "게임 시작" asks single or multi play first; single play enters the game page.
  const page = touchOnly ? '/m/' : '/play/', game = new URL(viewTarget.replace('/play/', page), location.origin);
  body.append(element('p', '선수 뒤에서 코트를 보며 치는 배드민턴입니다. 플레이 방식을 고르세요.'));
  const multi = option('#', '멀티 플레이', '친구 초대 · 빠른 대전 · 단식/복식', 'users-round');
  multi.addEventListener('click', event => { event.preventDefault(); show('multi', 'push'); });
  list.append(option(game.pathname + game.search, '싱글 플레이', '단식·복식 · 상대 난이도 선택 · 21점 승급전', 'racket'), multi);
  body.append(list);
  body.append(element('p', touchOnly
    ? '왼쪽 아래 조이스틱으로 움직이고, 오른쪽 아래 공격 · 올리기 · 놓기 버튼으로 칩니다. 콕 위치에 맞는 샷이 알아서 나가고, 누르는 순간 조이스틱 방향(왼쪽 · 가운데 · 오른쪽)이 코스입니다. 타이밍은 EARLY · GOOD · PERFECT · BAD · LATE 5단계입니다.'
    : '방향키로 움직이고 W 공격 · Q 올리기 · E 놓기로 칩니다(Shift 대시, Space 점프). 콕 위치에 맞는 샷이 알아서 나가고, 누르는 순간 ← ↑ → 가 코스입니다. 타이밍은 EARLY · GOOD · PERFECT · BAD · LATE 5단계입니다. 설정에서 키를 바꾸거나 마우스 흔들기로 바꿀 수 있습니다.', 'view-help'));
}
// Multi play (12-02, 2nd round): 친구 초대 (a room code friends share) or 빠른 대전 (random players online, 21 points).
// Both offer singles and doubles; the game server (Cloudflare) runs the match, so everyone sees the same rally.
function onlineGo(params) {
  const page = touchOnly ? '/m/' : '/play/', u = new URL(viewTarget.replace('/play/', page), location.origin);
  u.searchParams.delete('mode');
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  location.href = u.pathname + u.search;
}
function segmented(label, values, initial, onPick) {
  const wrap = element('div', undefined, 'seg-field'), pick = element('div', undefined, 'target-pick');
  pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', label);
  for (const [value, text] of values) {
    const b = element('button', text); b.type = 'button'; b.setAttribute('aria-pressed', String(value === initial));
    b.onclick = () => { onPick(value); for (const c of pick.children) c.setAttribute('aria-pressed', String(c === b)); };
    pick.append(b);
  }
  wrap.append(element('small', label), pick); return wrap;
}
const FORMATS = [['singles', '단식 1:1'], ['doubles', '복식 2:2']];
const accountNote = () => element('p', user ? user.name + ' 이름으로 대전하며 온라인 전적이 계정에 저장됩니다.' : '게스트로 대전합니다. 로그인하면 아이디로 표시되고 전적이 계정에 저장됩니다.', 'view-help');
async function showMulti() {
  await ready;
  if (!authAvailable) { body.append(element('p', '지금은 게임 서버에 연결할 수 없어 멀티 플레이를 이용할 수 없습니다.', 'error')); return; }
  const list = element('div', undefined, 'modes view-modes');
  const friend = modeOption('#', '친구 초대', '친구들을 초대하여 서로 대결하세요', 'user-round-plus');
  const quick = modeOption('#', '빠른 대전', '배드민턴 실력을 뽐낼 기회! 지금 접속한 사람과 바로 대결', 'trophy');
  friend.addEventListener('click', e => { e.preventDefault(); show('friend', 'push'); });
  quick.addEventListener('click', e => { e.preventDefault(); show('quick', 'push'); });
  list.append(friend, quick); body.append(list, accountNote());
}
async function showFriend() {
  await ready;
  let target = 21, format = 'singles';
  body.append(element('p', '친구와 단식이나 복식으로 겨룹니다. 방을 만들어 코드를 보내거나, 받은 코드로 들어가세요.'));
  body.append(element('h3', '방 만들기'),
    segmented('경기 방식', FORMATS, format, v => { format = v; note.hidden = v !== 'doubles'; }),
    segmented('점수', [[11, '11점'], [15, '15점'], [21, '21점']], target, v => { target = v; }));
  const note = element('p', '복식은 2~4명이 들어올 수 있고, 모두 준비하면 시작합니다. 빈 자리는 AI가 맡습니다.', 'view-help'); note.hidden = true;
  body.append(note, button('방 만들기', () => onlineGo({ online: 'create', target, format }), 'submit'));
  const form = element('form'), wrap = element('label', '방 코드', 'field'), input = element('input'), error = element('p', '', 'error');
  input.name = 'code'; input.required = true; input.minLength = 5; input.maxLength = 5; input.autocomplete = 'off'; input.placeholder = '예: K7QX2';
  input.style.textTransform = 'uppercase'; input.style.letterSpacing = '.2em';
  wrap.append(input); form.append(wrap, error, element('button', '입장', 'submit'));
  form.onsubmit = event => {
    event.preventDefault();
    const code = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) { error.textContent = '방 코드 5자리를 입력하세요.'; return; }
    onlineGo({ online: code });
  };
  body.append(element('h3', '코드로 입장'), form, accountNote());
}
async function showQuick() {
  await ready;
  let format = 'singles';
  body.append(element('p', '지금 접속해 있는 사람과 무작위로 만나 21점 경기를 합니다.'),
    segmented('경기 방식', FORMATS, format, v => { format = v; note.textContent = hint(); }));
  const hint = () => format === 'doubles' ? '4명이 모이면 시작합니다. 20초가 지나도 덜 모이면 2명 이상일 때 빈 자리는 AI가 맡습니다.' : '상대 한 명이 들어오면 바로 시작합니다.';
  const note = element('p', hint(), 'view-help');
  body.append(note, button('대전 찾기', () => onlineGo({ online: 'quick', format }), 'submit'), accountNote());
}
// "게임 시작" opens the single / multi choice; AI 연습 and 튜토리얼 enter their pages directly (12-02).
document.querySelectorAll('a.mode[href^="/play/"]').forEach(a => a.addEventListener('click', event => {
  event.preventDefault();
  if (a.hasAttribute('data-direct')) { location.href = touchOnly ? a.getAttribute('href').replace('/play/', '/m/') : a.getAttribute('href'); return; }
  viewTarget = a.getAttribute('href'); show('view');
}));
function render(name) {
  title.textContent = names[name]; body.replaceChildren(); panel.dataset.panel = name;
  if (!panel.open) panel.showModal();
  if (name==='shop') return showShop();
  if (name==='login' || name==='register') return showAuth(name==='register');
  if (name==='profile') return showProfile();
  if (name==='settings') return showSettings();
  if (name==='view') return showView();
  if (name==='multi') return showMulti();
  if (name==='friend') return showFriend();
  if (name==='quick') return showQuick();
  if (name==='achievements') {
    const progress=readProgress(),list=element('ul',undefined,'rows');
    body.append(element('p','이 브라우저에서 달성한 기록입니다.'));
    for (const [key, label, goal] of achievements) {
      const item=element('li',label+' · '+(progress[key]?'달성':'미달성'),progress[key]?'done':'');
      item.append(element('small',goal));list.append(item);
    }
    body.append(list);return;
  }
  body.append(element('p',info[name]));
  if (name==='privacy' || name==='contact') contactLinks();
}
document.querySelectorAll('[data-panel]').forEach(node=>node.onclick=async()=>{
  if(node.dataset.panel==='profile') await ready;
  show(node.dataset.panel);
});
document.querySelector('#account').onclick=async()=>{await ready;show(user?'profile':'login');};
document.querySelector('#close').onclick=()=>panel.close();
document.querySelector('#back').onclick=()=>{ trail.pop(); if (trail.length) render(trail.at(-1)); else panel.close(); };
panel.addEventListener('click',event=>{
  if(event.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)panel.close();
});
