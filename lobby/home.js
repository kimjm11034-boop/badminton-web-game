import { achievements, readProgress } from './progress.js';
import {career,tiers,PROMOTE_POINTS} from '../game/rules/ranks.js';
import {seasonName} from '../game/rules/ladder.js';

import { rewards } from './catalog.js';
import { markSignedIn, pullAccountData } from './sync.js';
import { cleanNickname, nicknameProblem, NICKNAME_RULE } from '../game/rules/nickname.js';
import { minPassword } from '../game/rules/masters.js';

const panel = document.querySelector('#account-panel');
const body = document.querySelector('#panel-body');
const title = document.querySelector('#panel-title');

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
  for(const [url,label] of [['https://github.com/kimjm11034-boop','GitHub'],['mailto:kimjm11034@gmail.com','kimjm11034@gmail.com']]){const link=element('a',label);link.href=url;body.append(link,element('br'));}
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
  if (user) { markSignedIn(user.name); await pullAccountData(); } else markSignedIn(null);
  showAccount();
}
// "아이디 B조" — the tier earned in single play follows the signed-in name.
function masterBadge() { const badge = element('em', '마스터', 'tier master'); return badge; }
function tierBadge(standing) {
  const badge = element('em', tiers[standing.rank].name, 'tier tier-fx');
  badge.dataset.tier = standing.rank;
  return badge;
}
const emptySocial = () => ({ friends: [], incoming: [], outgoing: [], invites: [], counts: { friends: 0, incoming: 0, outgoing: 0, invites: 0, alerts: 0 } });
let socialState = emptySocial();
let seenInviteIds = new Set();
let socialTimer = null;
let socialAccountName = null;

function emitSocial(freshInvites = []) {
  window.dispatchEvent(new CustomEvent('minton-social', { detail: { ...socialState, freshInvites } }));
}
async function friendsApi(subPath, payload) {
  const res = await fetch('/api/friends' + subPath, payload ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  } : { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || '친구 정보를 불러오지 못했습니다.');
  return data;
}
export async function refreshSocial({ silent = true } = {}) {
  if (!user) {
    socialState = emptySocial();
    seenInviteIds.clear();
    socialAccountName = null;
    emitSocial([]);
    return socialState;
  }
  try {
    const data = await friendsApi('');
    const freshInvites = [];
    for (const inv of data.invites || []) {
      if (!seenInviteIds.has(inv.id)) {
        seenInviteIds.add(inv.id);
        freshInvites.push(inv);
      }
    }
    const activeIds = new Set((data.invites || []).map(i => i.id));
    for (const id of [...seenInviteIds]) if (!activeIds.has(id)) seenInviteIds.delete(id);
    socialState = data;
    emitSocial(freshInvites);
    return data;
  } catch (err) {
    if (!silent) throw err;
    return socialState;
  }
}
export async function dismissFriendInvite(id) {
  seenInviteIds.add(id);
  try { await friendsApi('/invite/dismiss', { id }); } catch {}
  socialState = {
    ...socialState,
    invites: socialState.invites.filter(i => i.id !== id),
  };
  socialState.counts = {
    ...socialState.counts,
    invites: socialState.invites.length,
    alerts: socialState.incoming.length + socialState.invites.length,
  };
  emitSocial([]);
}
export function getSocialCounts() { return socialState.counts; }

function syncSocialPolling() {
  if (socialTimer) { clearInterval(socialTimer); socialTimer = null; }
  if (!user) {
    socialState = emptySocial();
    seenInviteIds.clear();
    socialAccountName = null;
    emitSocial([]);
    return;
  }
  if (socialAccountName !== user.name) {
    socialAccountName = user.name;
    seenInviteIds.clear();
    refreshSocial({ silent: true });
  }
  socialTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && user) refreshSocial({ silent: true });
  }, 20000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && user) refreshSocial({ silent: true });
});

function showAccount() {
  window.dispatchEvent(new Event('minton-account'));
  syncSocialPolling();
}
// 랭킹 급수 (12-11): the public tier from tournament games; null for a guest (and before the account answers).
function currentRanking() { return user?.ranking ?? null; }
// The single-play tier (AI games): the player's own, not shown to others.
function currentStanding() {
  if (user?.standing) return user.standing;
  try { return career(localStorage); } catch { return {rank:0}; }
}
showAccount();
// 12-08 (stability): the park's start-up (live park, resume check, ?entry links) waits on this. A stalled account
// server or a half-dead phone network left all of that waiting for good. Wait at most 6 s; the request keeps going,
// and if the account arrives later 'minton-account' updates the profile and re-enters the live park with the name.
const meRequest = accountRequest('me').catch(() => { authAvailable = false; });
const ready = Promise.race([meRequest, new Promise(resolve => setTimeout(resolve, 6000))]);
const names = { unavailable:"경기장을 열지 못했습니다", login:'로그인', register:'계정 만들기', delete:'계정 삭제', friends:'친구', alerts:'알림', settings:'게임 설정',
  multi:'멀티 플레이', friend:'친구 초대', quick:'빠른 대전', view:'대회 참가 신청서', lesson:'레슨 접수', shop:'상점', profile:'프로필', achievements:'도전과제', privacy:'개인정보 처리방침', terms:'이용약관', contact:'문의하기' };
const info = { unavailable:"브라우저의 WebGL과 하드웨어 가속을 확인한 후 다시 입장해 주세요.",
  friends:'로그인하면 친구를 추가하고 1클릭으로 대전에 초대할 수 있습니다.',
  alerts:'새 알림이 없습니다. 친구 요청이나 대전 초대가 도착하면 이곳에 표시됩니다.',
  privacy:'계정을 만들면 이 게임 서버의 데이터베이스에 아이디, 닉네임, 비밀번호 검증값, 최근 로그인 성공 시각 20건을 저장합니다. 비밀번호는 계정별 솔트를 사용해 해시로 저장합니다. 로그인 유지 쿠키는 30일간 유효하고 접속할 때마다 다시 30일로 늘어나며, 로그아웃하면 해당 세션이 해제됩니다. 로그인하면 게임 설정, 튜토리얼 감도, 도전과제, 온라인 대전 기록도 계정에 저장되어 다른 기기에서 이어집니다. 게스트의 설정과 도전과제는 이 브라우저에만 저장됩니다. 계정 정보에 대한 문의는 아래 연락처로 보내 주세요.',
  terms:'로컬 플레이테스트 버전입니다. 싱글 플레이와 AI 연습은 게스트로도 이용할 수 있습니다. 다른 사람의 계정을 이용하거나 타인의 플레이를 방해하는 행위는 삼가 주세요.',
  contact:'플레이 중 겪은 문제나 개선 의견을 보내 주세요.'
};
function showAuth(registering) {
  if (!authAvailable) { body.append(element('p','현재 계정 서버에 연결할 수 없습니다. 게스트 플레이는 이용 가능합니다.')); return; }
  const form = element('form');
  const fields = {};
  const rows = [['name','아이디','text'],...(registering ? [['nickname','닉네임','text']] : []),['password','비밀번호','password']];
  for (const [key, label, type] of rows) {
    const wrap = element('label', label, 'field');
    const input = element('input');
    input.name = key; input.type = type; input.required = true;
    input.minLength = key === 'password' ? 8 : 2; input.maxLength = key === 'name' ? 20 : key === 'nickname' ? 12 : 128;
    input.autocomplete = key === 'name' ? 'username' : key === 'nickname' ? 'nickname' : registering ? 'new-password' : 'current-password';
    wrap.append(input); form.append(wrap); fields[key]=input;
  }
  // 12-07: logging in, the password minimum follows the id as the server checks it (game/rules/masters.js) - only the
  // two developer master ids allow 4 characters; a fixed 8 stopped their login in the browser before it reached the
  // server. Making a new account always asks for 8.
  const passwordMin = () => { fields.password.minLength = registering ? 8 : minPassword(fields.name.value); };
  for (const type of ['input','change']) fields.name.addEventListener(type, passwordMin);
  passwordMin();
  // 12-06 (user): the nickname is what other players see and no two accounts share it. 중복 확인 must pass for the
  // nickname as typed before the account can be made; changing it afterwards asks for another check.
  let checked = '';
  const nickNote = element('p', '', 'nick-note'), checkButton = button('중복 확인', null, 'nick-check');
  if (registering) {
    const row = element('div', undefined, 'nick-row');
    fields.nickname.parentElement.replaceWith(row); row.append(fields.nickname.parentElement, checkButton);
    row.after(nickNote);
    fields.nickname.addEventListener('input', () => { checked = ''; nickNote.textContent = ''; nickNote.className = 'nick-note'; syncSubmit(); });
    checkButton.onclick = async () => {
      const nickname = cleanNickname(fields.nickname.value), problem = nicknameProblem(nickname);
      const say = (text, ok) => { nickNote.textContent = text; nickNote.className = 'nick-note ' + (ok ? 'ok' : 'bad'); };
      if (problem) { say(problem, false); return; }
      checkButton.disabled = true;
      try {
        const r = await (await fetch('/api/account/nickname?name=' + encodeURIComponent(nickname), {cache: 'no-store'})).json();
        if (cleanNickname(fields.nickname.value) !== nickname) return;
        checked = r.available ? nickname : ''; say(r.message, r.available);
      } catch { say('지금은 확인할 수 없습니다. 잠시 후 다시 눌러 주세요.', false); }
      finally { checkButton.disabled = false; syncSubmit(); }
    };
    form.append(element('p','아이디는 로그인에만 쓰는 한글·영문·숫자·밑줄 2~20자, ' + NICKNAME_RULE.replace('입력하세요.', '다른 사람에게 보이는 이름입니다.') + ' 비밀번호는 8자 이상입니다.'));
  }
  const error = element('p','','error'); error.setAttribute('role','alert');
  const submit = element('button',registering ? '계정 만들고 로그인' : '로그인','submit');
  function syncSubmit() { if (registering) { submit.disabled = !checked; submit.title = checked ? '' : '닉네임 중복 확인을 먼저 해 주세요.'; } }
  form.append(error, submit); syncSubmit();
  form.onsubmit = async event => {
    event.preventDefault();
    if (registering && checked !== cleanNickname(fields.nickname.value)) { error.textContent = '닉네임 중복 확인을 먼저 해 주세요.'; return; }
    submit.disabled = true; error.textContent = '';
    try {
      await accountRequest(registering ? 'register' : 'login', { name:fields.name.value, password:fields.password.value, ...(registering ? {nickname: checked} : {}) });
      // 12-07 (user): signed in (or signed up), straight back to the badminton park instead of the profile panel.
      if (panel.open && form.isConnected) panel.close();
    } catch (err) { error.textContent = err.message; if (/닉네임/.test(err.message)) checked = ''; } finally { submit.disabled = false; syncSubmit(); }
  };
  body.append(form,button(registering ? '기존 계정으로 로그인' : '새 계정 만들기',()=>show(registering ? 'login' : 'register', 'push')));
  fields.name.focus();
}
// 12-11 (user): the profile shows only the ranking tier (tournament games). The single-play tier is seen in the game
// itself (arena single form, lesson AI practice), not here.
function rankCard(standing, label = '랭킹 급수 · 대회 출전') {
  const card = element('div', undefined, 'rank-card');
  const top = standing.rank === tiers.length - 1;
  const meter = element('div', undefined, 'meter');
  meter.style.setProperty('--fill', top ? 1 : (standing.points ?? 0) / PROMOTE_POINTS);
  const mmrText = Number.isFinite(standing.mmr) ? ` · MMR ${standing.mmr}` : '';
  card.append(
    element('small', label),
    element('strong', tiers[standing.rank].name),
    meter,
    element('span', (top ? '최고 등급 · 국가대표' : Math.floor(standing.points ?? 0) + ' / ' + PROMOTE_POINTS + 'P · 다음 등급 ' + tiers[standing.rank + 1].name) + mmrText + (standing.shield ? ' · 강등 보호 ' + standing.shield + '판' : ''))
  );
  return card;
}
function showProfile() {

  if (!user) {
    body.append(element('p','게스트로 플레이 중입니다. 로그인하면 대회 출전 결과가 단식·복식 랭킹 급수로 기록됩니다.'), button('로그인하고 랭킹 시작하기',()=>show('login', 'push')), rewardList({rank: 0}));
    return;
  }
  const heading = element('h3', (user.nickname || user.name) + ' ', 'profile-name');
  const ranking = user.ranking ?? {rank: 0, points: 0};
  heading.append(tierBadge(ranking));
  if (user.master) heading.append(masterBadge());
  const sLabel = seasonName(ranking.season ?? 0);
  const splitBox = element('div', undefined, 'rank-split');
  splitBox.append(
    rankCard(ranking.singles ?? ranking, `단식 랭킹 · ${sLabel}`),
    rankCard(ranking.doubles ?? {rank: 0, points: 0, mmr: 1000}, `복식 랭킹 · ${sLabel}`),
  );
  const totalSummary = element('p', `통합 대회 전적 · ${ranking.games ?? 0}전 ${ranking.wins ?? 0}승 ${ranking.losses ?? 0}패 (단식·복식 합산)`, 'profile-id');
  body.append(heading, element('p', '아이디 ' + user.name + (user.master ? ' · 이 기기에서는 1년 동안 자동 로그인됩니다' : ''), 'profile-id'), splitBox, totalSummary, seasonRecord(ranking), element('p','최근 로그인 기록'));
  const list = element('ul',undefined,'rows');
  // 12-07 (user): the latest three only (the server keeps 20, see the privacy note).
  for (const time of user.logins.slice(0, 3)) list.append(element('li',new Date(time).toLocaleString('ko-KR')));
  const status = element('p','','error');
  const actions = element('div', undefined, 'profile-btns');
  const logout = button('로그아웃',async()=>{
    logout.disabled = true;
    try { await accountRequest('logout',{}); if (logout.isConnected) show('profile', 'replace'); }
    catch (err) { status.textContent = err.message; logout.disabled = false; }
  });
  actions.append(logout);
  if (!user.master) {
    actions.append(button('계정 삭제', () => show('delete', 'push'), 'link danger'));
  }
  body.append(list,actions,status,rewardList(ranking, user.master));
}
function showDeleteAccount() {
  if (!user) { body.append(element('p', '로그인된 계정이 없습니다.')); return; }
  if (user.master) { body.append(element('p', '마스터 계정은 앱에서 삭제할 수 없습니다.')); return; }
  const warn = element('p', `${user.nickname || user.name} (${user.name}) 계정을 삭제하면 랭킹·전적·금화·보유 아이템·미션·친구 목록 및 동기화된 설정이 즉시 영구 삭제되며 복구할 수 없습니다.`, 'delete-warn');
  const form = element('form');
  const wrap = element('label', '현재 비밀번호 확인', 'field');
  const pw = element('input');
  pw.type = 'password'; pw.name = 'password'; pw.required = true; pw.maxLength = 128; pw.autocomplete = 'current-password';
  wrap.append(pw);
  const error = element('p', '', 'error'); error.setAttribute('role', 'alert');
  const submit = element('button', '계정 영구 삭제', 'submit danger-submit');
  submit.type = 'submit';
  form.append(wrap, error, submit);
  form.onsubmit = async e => {
    e.preventDefault();
    submit.disabled = true; error.textContent = '';
    try {
      await accountRequest('delete', { password: pw.value });
      if (panel.open) panel.close();
      window.dispatchEvent(new CustomEvent('minton-toast', { detail: '계정과 저장된 데이터가 영구 삭제되었습니다.' }));
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
    }
  };
  body.append(warn, form);
  pw.focus();
}
// 시즌 기록 (12-11): the best tier of each finished season with enough games ("S1 A조"), newest first.
function seasonRecord(ranking) {
  const done = (ranking.history ?? []).filter(h => h.season >= 1 && h.season < ranking.season && h.games >= 4).reverse();
  return element('p', done.length ? '시즌 기록 · ' + done.slice(0, 4).map(h => 'S' + h.season + ' ' + tiers[h.best].name).join(' · ') : '시즌 기록 · 시즌이 끝나면 그 시즌 최고 급수가 남습니다 (대회 4판 이상)', 'profile-id');
}
// Profile cosmetics per tier (lobby/catalog.js). 12-11 (user): by season - the best ranking tier reached this season
// or last season (ranking.rewardTier) opens them; the cosmetics themselves come in a later update.
function rewardList(ranking, master = false) {
  const box = element('section', undefined, 'rewards');
  box.append(element('h3', '급수 보상 · 프로필 꾸미기'),
    element('p', master ? '마스터 계정 · 모든 급수 보상이 열려 있습니다.' : '이번 시즌이나 지난 시즌에 도달한 랭킹 급수까지의 보상을 쓸 수 있습니다. 다음 시즌이 지나면 그 시즌에 도달한 급수 기준으로 바뀝니다. 보상 꾸미기는 추후 업데이트할 예정입니다.'));
  const list = element('ol', undefined, 'reward-list');
  for (const reward of rewards) {
    const item = element('li', undefined, master || (ranking.rewardTier ?? ranking.rank ?? 0) >= reward.tier ? 'reached' : '');
    const tile = element('span', undefined, 'reward-icon'); tile.append(icon(reward.icon));
    const copy = element('span', undefined, 'reward-copy');
    copy.append(element('strong', reward.name), element('small', tiers[reward.tier].name + ' 도달 시즌과 다음 시즌 · ' + reward.detail));
    item.append(tile, copy, master ? element('em', '사용 가능', 'open-chip') : lockChip('추후 업데이트'));
    list.append(item);
  }
  box.append(list); return box;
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
function socialTierBadge(tier, master) {
  if (master) return masterBadge();
  const idx = Math.max(0, Math.min(tiers.length - 1, Number(tier) || 0));
  return tierBadge({ rank: idx });
}
function friendStatusLine(box, msg, ok = true) {
  box.textContent = msg || '';
  box.className = 'fr-status' + (msg ? (ok ? ' ok' : ' bad') : '');
}
function enterInvitedMatch(code, doubles) {
  if (panel.open) panel.close();
  window.dispatchEvent(new CustomEvent('minton-friend-match', { detail: { code, doubles: !!doubles } }));
}
async function inviteFriendToMatch(friend, doubles, statusEl) {
  const active = window.__shuttleActiveRoom?.() || null;
  if (active) {
    await friendsApi('/invite', { account: friend.account, code: active.code, doubles: active.doubles });
    friendStatusLine(statusEl, `${friend.nickname}님에게 현재 방(${active.code}) 초대를 보냈습니다.`, true);
    return;
  }
  const createRes = await fetch('/api/room/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target: 15, doubles: !!doubles }),
  });
  const room = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !room.code) throw Error(room.error || '친구 대전 방을 만들지 못했습니다. (온라인 서버 필요)');
  await friendsApi('/invite', { account: friend.account, code: room.code, doubles: !!doubles });
  enterInvitedMatch(room.code, !!doubles);
}

function showFriends() {
  if (!user) {
    body.append(element('p', info.friends), button('로그인하고 친구 기능 사용하기', () => show('login', 'push'), 'submit'));
    return;
  }
  const statusEl = element('p', '', 'fr-status');
  statusEl.setAttribute('role', 'status');

  // 1. 닉네임 검색 폼
  const searchForm = element('form', undefined, 'fr-search');
  const input = element('input');
  input.type = 'search';
  input.placeholder = '닉네임 검색 (2자 이상)';
  input.maxLength = 20;
  input.setAttribute('aria-label', '친구 닉네임 검색');
  const searchBtn = element('button', '검색', 'fr-btn gold');
  searchBtn.type = 'submit';
  searchForm.append(input, searchBtn);

  const resultsBox = element('div', undefined, 'fr-results');
  const listsBox = element('div', undefined, 'fr-lists');
  listsBox.append(element('p', '친구 목록을 불러오는 중…', 'fr-empty'));
  body.append(searchForm, statusEl, resultsBox, listsBox);

  const renderLists = data => {
    if (!panel.open || panel.dataset.panel !== 'friends') return;
    listsBox.replaceChildren();
    const active = window.__shuttleActiveRoom?.() || null;

    // 받은 친구 요청
    if (data.incoming?.length) {
      const sec = element('section', undefined, 'fr-sec');
      sec.append(element('h3', `받은 친구 요청 (${data.incoming.length})`));
      const ul = element('ul', undefined, 'fr-list');
      for (const req of data.incoming) {
        const li = element('li', undefined, 'fr-row');
        const who = element('span', undefined, 'fr-who');
        who.append(element('strong', req.nickname), socialTierBadge(req.tier, req.master));
        const acts = element('span', undefined, 'fr-acts');
        const acc = button('수락', async () => {
          acc.disabled = true;
          try {
            await friendsApi('/respond', { account: req.account, accept: true });
            friendStatusLine(statusEl, `${req.nickname}님과 친구가 되었습니다.`, true);
            renderLists(await refreshSocial({ silent: false }));
          } catch (e) { friendStatusLine(statusEl, e.message, false); acc.disabled = false; }
        }, 'fr-btn gold');
        const dec = button('거절', async () => {
          dec.disabled = true;
          try {
            await friendsApi('/respond', { account: req.account, accept: false });
            friendStatusLine(statusEl, `${req.nickname}님의 요청을 거절했습니다.`, true);
            renderLists(await refreshSocial({ silent: false }));
          } catch (e) { friendStatusLine(statusEl, e.message, false); dec.disabled = false; }
        }, 'fr-btn ghost');
        acts.append(acc, dec);
        li.append(who, acts);
        ul.append(li);
      }
      sec.append(ul);
      listsBox.append(sec);
    }

    // 내 친구 목록
    const fSec = element('section', undefined, 'fr-sec');
    fSec.append(element('h3', `내 친구 (${data.friends?.length || 0})`));
    if (active) {
      fSec.append(element('p', `현재 열려 있는 친구 방(${active.code} · ${active.doubles ? '복식' : '단식'})으로 바로 초대합니다.`, 'fr-hint'));
    }
    if (!data.friends?.length) {
      fSec.append(element('p', '등록된 친구가 없습니다. 위에서 닉네임을 검색해 친구를 추가해 보세요.', 'fr-empty'));
    } else {
      const ul = element('ul', undefined, 'fr-list');
      for (const f of data.friends) {
        const li = element('li', undefined, 'fr-row');
        const who = element('span', undefined, 'fr-who');
        who.append(element('strong', f.nickname), socialTierBadge(f.tier, f.master));
        const acts = element('span', undefined, 'fr-acts');
        if (active) {
          const invBtn = button('방 초대', async () => {
            invBtn.disabled = true;
            try { await inviteFriendToMatch(f, active.doubles, statusEl); }
            catch (e) { friendStatusLine(statusEl, e.message, false); }
            finally { invBtn.disabled = false; }
          }, 'fr-btn gold');
          acts.append(invBtn);
        } else {
          const sBtn = button('단식 초대', async () => {
            sBtn.disabled = true;
            try { await inviteFriendToMatch(f, false, statusEl); }
            catch (e) { friendStatusLine(statusEl, e.message, false); sBtn.disabled = false; }
          }, 'fr-btn gold');
          const dBtn = button('복식 초대', async () => {
            dBtn.disabled = true;
            try { await inviteFriendToMatch(f, true, statusEl); }
            catch (e) { friendStatusLine(statusEl, e.message, false); dBtn.disabled = false; }
          }, 'fr-btn');
          acts.append(sBtn, dBtn);
        }
        const delBtn = button('삭제', async () => {
          delBtn.disabled = true;
          try {
            await friendsApi('/remove', { account: f.account });
            friendStatusLine(statusEl, `${f.nickname}님을 친구 목록에서 삭제했습니다.`, true);
            renderLists(await refreshSocial({ silent: false }));
          } catch (e) { friendStatusLine(statusEl, e.message, false); delBtn.disabled = false; }
        }, 'fr-btn ghost');
        acts.append(delBtn);
        li.append(who, acts);
        ul.append(li);
      }
      fSec.append(ul);
    }
    listsBox.append(fSec);

    // 보낸 친구 요청
    if (data.outgoing?.length) {
      const oSec = element('section', undefined, 'fr-sec');
      oSec.append(element('h3', `보낸 요청 (${data.outgoing.length})`));
      const ul = element('ul', undefined, 'fr-list');
      for (const out of data.outgoing) {
        const li = element('li', undefined, 'fr-row');
        const who = element('span', undefined, 'fr-who');
        who.append(element('strong', out.nickname), socialTierBadge(out.tier, out.master));
        const cancelBtn = button('취소', async () => {
          cancelBtn.disabled = true;
          try {
            await friendsApi('/remove', { account: out.account });
            friendStatusLine(statusEl, `${out.nickname}님에게 보낸 요청을 취소했습니다.`, true);
            renderLists(await refreshSocial({ silent: false }));
          } catch (e) { friendStatusLine(statusEl, e.message, false); cancelBtn.disabled = false; }
        }, 'fr-btn ghost');
        li.append(who, cancelBtn);
        ul.append(li);
      }
      oSec.append(ul);
      listsBox.append(oSec);
    }
  };

  searchForm.onsubmit = async e => {
    e.preventDefault();
    const q = input.value.trim();
    if (q.length < 2) { friendStatusLine(statusEl, '닉네임 2자 이상을 입력해 주세요.', false); return; }
    searchBtn.disabled = true;
    friendStatusLine(statusEl, '');
    try {
      const { users } = await friendsApi('/search?q=' + encodeURIComponent(q));
      if (!panel.open || panel.dataset.panel !== 'friends') return;
      resultsBox.replaceChildren();
      if (!users.length) {
        resultsBox.append(element('p', `'${q}'에 해당하는 플레이어가 없습니다.`, 'fr-empty'));
        return;
      }
      const ul = element('ul', undefined, 'fr-list');
      for (const u of users) {
        const li = element('li', undefined, 'fr-row');
        const who = element('span', undefined, 'fr-who');
        who.append(element('strong', u.nickname), socialTierBadge(u.tier, u.master));
        let act;
        if (u.relation === 'friend') {
          act = element('span', '친구', 'fr-chip');
        } else if (u.relation === 'outgoing') {
          act = element('span', '요청 보냄', 'fr-chip');
        } else if (u.relation === 'incoming') {
          act = button('요청 수락', async () => {
            act.disabled = true;
            try {
              await friendsApi('/respond', { account: u.account, accept: true });
              friendStatusLine(statusEl, `${u.nickname}님과 친구가 되었습니다.`, true);
              resultsBox.replaceChildren();
              renderLists(await refreshSocial({ silent: false }));
            } catch (err) { friendStatusLine(statusEl, err.message, false); act.disabled = false; }
          }, 'fr-btn gold');
        } else {
          act = button('친구 추가', async () => {
            act.disabled = true;
            try {
              const res = await friendsApi('/request', { account: u.account });
              friendStatusLine(statusEl, res.status === 'accepted' ? `${u.nickname}님과 친구가 되었습니다.` : `${u.nickname}님에게 친구 요청을 보냈습니다.`, true);
              act.replaceWith(element('span', res.status === 'accepted' ? '친구' : '요청 보냄', 'fr-chip'));
              renderLists(await refreshSocial({ silent: false }));
            } catch (err) { friendStatusLine(statusEl, err.message, false); act.disabled = false; }
          }, 'fr-btn gold');
        }
        li.append(who, act);
        ul.append(li);
      }
      resultsBox.append(ul);
    } catch (err) {
      friendStatusLine(statusEl, err.message, false);
    } finally {
      searchBtn.disabled = false;
    }
  };

  refreshSocial({ silent: false }).then(renderLists).catch(err => {
    if (!panel.open || panel.dataset.panel !== 'friends') return;
    listsBox.replaceChildren();
    friendStatusLine(statusEl, err.message, false);
  });
}

function showAlerts() {
  if (!user) {
    body.append(element('p', info.alerts), button('로그인하기', () => show('login', 'push'), 'submit'));
    return;
  }
  const statusEl = element('p', '', 'fr-status');
  statusEl.setAttribute('role', 'status');
  const box = element('div', undefined, 'fr-lists');
  box.append(element('p', '알림을 불러오는 중…', 'fr-empty'));
  body.append(statusEl, box);

  const renderAlerts = data => {
    if (!panel.open || panel.dataset.panel !== 'alerts') return;
    box.replaceChildren();
    const invites = data.invites || [], incoming = data.incoming || [];
    if (!invites.length && !incoming.length) {
      box.append(element('p', info.alerts, 'fr-empty'), button('친구 목록 열기', () => show('friends', 'push')));
      return;
    }
    if (invites.length) {
      const sec = element('section', undefined, 'fr-sec');
      sec.append(element('h3', `대전 초대 (${invites.length})`));
      const ul = element('ul', undefined, 'fr-list');
      for (const inv of invites) {
        const li = element('li', undefined, 'fr-row al-invite');
        const copy = element('div', undefined, 'al-copy');
        const who = element('span', undefined, 'fr-who');
        who.append(element('strong', inv.nickname), socialTierBadge(inv.tier, inv.master));
        const remMin = Math.max(1, Math.ceil((inv.expires - Date.now()) / 60000));
        copy.append(who, element('small', `${inv.doubles ? '복식' : '단식'} 친구 대전 · 방 코드 ${inv.code} · 약 ${remMin}분 남음`));
        const acts = element('span', undefined, 'fr-acts');
        const joinBtn = button('바로 입장', async () => {
          joinBtn.disabled = true;
          await dismissFriendInvite(inv.id);
          enterInvitedMatch(inv.code, inv.doubles);
        }, 'fr-btn gold');
        const decBtn = button('거절', async () => {
          decBtn.disabled = true;
          await dismissFriendInvite(inv.id);
          renderAlerts(await refreshSocial({ silent: true }));
        }, 'fr-btn ghost');
        acts.append(joinBtn, decBtn);
        li.append(copy, acts);
        ul.append(li);
      }
      sec.append(ul);
      box.append(sec);
    }
    if (incoming.length) {
      const sec = element('section', undefined, 'fr-sec');
      sec.append(element('h3', `친구 요청 (${incoming.length})`));
      const ul = element('ul', undefined, 'fr-list');
      for (const req of incoming) {
        const li = element('li', undefined, 'fr-row');
        const who = element('span', undefined, 'fr-who');
        who.append(element('strong', req.nickname), socialTierBadge(req.tier, req.master));
        const acts = element('span', undefined, 'fr-acts');
        const acc = button('수락', async () => {
          acc.disabled = true;
          try {
            await friendsApi('/respond', { account: req.account, accept: true });
            friendStatusLine(statusEl, `${req.nickname}님과 친구가 되었습니다.`, true);
            renderAlerts(await refreshSocial({ silent: false }));
          } catch (e) { friendStatusLine(statusEl, e.message, false); acc.disabled = false; }
        }, 'fr-btn gold');
        const dec = button('거절', async () => {
          dec.disabled = true;
          try {
            await friendsApi('/respond', { account: req.account, accept: false });
            friendStatusLine(statusEl, `${req.nickname}님의 요청을 거절했습니다.`, true);
            renderAlerts(await refreshSocial({ silent: false }));
          } catch (e) { friendStatusLine(statusEl, e.message, false); dec.disabled = false; }
        }, 'fr-btn ghost');
        acts.append(acc, dec);
        li.append(who, acts);
        ul.append(li);
      }
      sec.append(ul);
      box.append(sec);
    }
  };

  refreshSocial({ silent: false }).then(renderAlerts).catch(err => {
    if (!panel.open || panel.dataset.panel !== 'alerts') return;
    box.replaceChildren();
    friendStatusLine(statusEl, err.message, false);
  });
}

function render(name) {
  title.textContent = names[name]; body.replaceChildren(); panel.dataset.panel = name;
  if (!panel.open) panel.showModal();
  if (name==='login' || name==='register') return showAuth(name==='register');
  if (name==='profile') return showProfile();
  if (name==='delete') return showDeleteAccount();
  if (name==='friends') return showFriends();
  if (name==='alerts') return showAlerts();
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
document.querySelector('#close').onclick=()=>panel.close();
document.querySelector('#account-back').onclick=()=>{ trail.pop(); if (trail.length) render(trail.at(-1)); else panel.close(); };
panel.addEventListener('click',event=>{
  if(event.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)panel.close();
});


export async function refreshStanding(){
 if(!user)return;
 const response=await fetch('/api/account/me',{cache:'no-store'});
 if(!response.ok)return;
 user=(await response.json()).user;showAccount();
}
export {ready, user, currentStanding, currentRanking, show as accountPanel};
