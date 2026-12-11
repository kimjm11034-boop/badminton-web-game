// 일일·주간 미션 (user 2026-12-11, proposal ② option 가: game gold stays as it is, missions come on top).
// Three daily and three weekly missions, picked per account from the pools below; they change at 0:00 KST (weekly:
// Monday). Finishing all three pays a bonus. Progress comes from server/migrations/0010_missions.sql `mission_log`
// (one row per game or lesson: kind, won, margin, smash, perfect). Shared by the Worker, the local server and the park.
import {dayStart} from './gold.js';

const DAY = 86400000, KST = 9 * 3600000;
const GAME = new Set(['single', 'tour', 'friend']);
// count(e) = how far one mission_log row moves the mission.
export const DAILY = [
  {id: 'play3', name: '아무 경기 3판', detail: '싱글 정규전 · 대회 출전 · 친구 대전', goal: 3, gold: 80, count: e => GAME.has(e.kind) ? 1 : 0},
  {id: 'tour1', name: '대회 출전 1판', detail: '빠른 매칭 단식·복식', goal: 1, gold: 100, count: e => e.kind === 'tour' ? 1 : 0},
  {id: 'smash10', name: '스매시 10번', detail: '경기에서 친 스매시', goal: 10, gold: 80, count: e => GAME.has(e.kind) ? e.smash : 0},
  {id: 'win5', name: '5점 차 이상 승리', detail: '싱글 정규전 · 대회 · 친구 대전', goal: 1, gold: 100, count: e => GAME.has(e.kind) && e.won && e.margin >= 5 ? 1 : 0},
  {id: 'perfect20', name: 'PERFECT 타이밍 20번', detail: '경기에서 친 PERFECT 샷', goal: 20, gold: 80, count: e => GAME.has(e.kind) ? e.perfect : 0},
  {id: 'lesson1', name: '헌볼 레슨 1회 완료', detail: '레슨장에서 고른 레슨 끝까지', goal: 1, gold: 60, count: e => e.kind === 'lesson' ? 1 : 0}];
export const WEEKLY = [
  {id: 'tour10', name: '대회 출전 10판', detail: '빠른 매칭 단식·복식', goal: 10, gold: 500, count: e => e.kind === 'tour' ? 1 : 0},
  {id: 'tourwin5', name: '대회 5승', detail: '빠른 매칭 단식·복식', goal: 5, gold: 500, count: e => e.kind === 'tour' && e.won ? 1 : 0},
  {id: 'smash100', name: '스매시 100번', detail: '경기에서 친 스매시', goal: 100, gold: 300, count: e => GAME.has(e.kind) ? e.smash : 0},
  {id: 'singlewin10', name: '싱글 정규전 10승', detail: 'AI 대전 (연습 제외)', goal: 10, gold: 300, count: e => e.kind === 'single' && e.won ? 1 : 0},
  {id: 'friend3', name: '친구 대전 3판', detail: '초대 코드로 연 방', goal: 3, gold: 300, count: e => e.kind === 'friend' ? 1 : 0}];
export const DAILY_BONUS = 100, WEEKLY_BONUS = 500, PICK = 3;
// What one game may add from the browser (single play; tournaments are counted by the room on the server).
export const SINGLE_SMASH_MAX = 40, SINGLE_PERFECT_MAX = 60;

// Monday 0:00 KST of the week `now` is in.
export function weekStart(now = Date.now()) {
  const d = dayStart(now), dow = new Date(d + KST).getUTCDay();
  return d - ((dow + 6) % 7) * DAY;
}
const dateKey = t => new Date(t + KST).toISOString().slice(0, 10);

// The same three missions for one account all day (all week), different between accounts.
function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
export function pickMissions(pool, seed) {
  const random = seeded(seed), list = [...pool];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list.slice(0, PICK);
}

// The mission board: events = mission_log rows since weekStart(now) ({kind, won, margin, smash, perfect, at});
// claimed = refs already paid (gold_log 'mission'). `who` seeds the pick (the account id; guests share 'guest').
// Refs: mission:<d|w>:<date>:<id>, the bonus mission:<d|w>:<date>:all.
export function missionBoard(events, who, now = Date.now(), claimed = new Set()) {
  const part = (type, pool, bonusGold, from, to) => {
    const key = 'mission:' + type + ':' + dateKey(from), mine = events.filter(e => e.at >= from && e.at < to);
    const list = pickMissions(pool, who + ':' + key).map(m => {
      const count = Math.min(m.goal, mine.reduce((sum, e) => sum + (Number(m.count(e)) || 0), 0)), ref = key + ':' + m.id;
      return {id: m.id, ref, name: m.name, detail: m.detail, goal: m.goal, gold: m.gold, count, done: count >= m.goal, claimed: claimed.has(ref)};
    });
    const ref = key + ':all';
    return {key, ends: to, list, bonus: {ref, gold: bonusGold, done: list.every(m => m.done), claimed: claimed.has(ref)}};
  };
  const day = dayStart(now), week = weekStart(now);
  const daily = part('d', DAILY, DAILY_BONUS, day, day + DAY), weekly = part('w', WEEKLY, WEEKLY_BONUS, week, week + 7 * DAY);
  return {daily, weekly, ready: claimable({daily, weekly}).length};
}
// Everything that can be claimed now: [{ref, gold}].
export function claimable(board) {
  const out = [];
  for (const part of [board.daily, board.weekly]) {
    for (const m of part.list) if (m.done && !m.claimed) out.push({ref: m.ref, gold: m.gold});
    if (part.bonus.done && !part.bonus.claimed) out.push({ref: part.bonus.ref, gold: part.bonus.gold});
  }
  return out;
}
