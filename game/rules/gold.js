// 금화 (user 2026-12-09, docs/DEVELOPER_GUIDE.md section 10 '금화'). Pure rules shared by the server (what is paid),
// lobby/accounts.mjs (local dev) and the browser (the result screen, and a guest's "로그인하면 +N 금화").
//   Earned in single play against the AI (singles and doubles) and in tournament games (quick match, singles and
//   doubles). Friend rooms, AI practice and hand-fed lessons pay nothing.
//   One game = a base + a score bonus, times the player's tier rate. Tournament games also weigh the tier gap.
import {RACKETS, SHOES, UNIFORMS, COSTUMES, BANNER_LOOKS, PROFILE_LOOKS, SMASH_EFFECTS, GRIP_COLORS, GRIP_PRICE, RENAME_TICKET} from './gear.js';

export const TIER_RATE = [1, 1.1, 1.2, 1.3, 1.45, 1.6, 1.8, 2];
// 12-11 (user, confirmed later the same day): tier benefits on - promotion gifts (once per account, by the highest
// ranking tier ever reached), the monthly salary and the season reward (game/rules/ladder.js SEASON_REWARD).
export const TIER_BENEFITS = true;
export const PROMOTE_GOLD = [0, 300, 500, 800, 1200, 2000, 3000, 5000];   // first time a tier is ever reached
export const SALARY = [0, 0, 0, 0, 800, 1600, 2800, 4000];               // monthly, A조 and up
export const SALARY_GAMES = 4;                                            // tournament games needed last month
export const SIGNUP_GOLD = 500;
export const SINGLE_DAILY = 1000;                                         // single play: past this, 0 gold (user 12-12)
export const FIRST_WIN = 100, STREAK_FROM = 3, STREAK_BONUS = 30;
const KST = 9 * 3600000, DAY = 86400000;

const rate = tier => TIER_RATE[Math.max(0, Math.min(TIER_RATE.length - 1, tier | 0))];
const score = (a, b) => [Math.max(0, a | 0), Math.max(0, b | 0)];
// Parts are [label, amount]; amounts are rounded one by one and the total is their sum, so the screen adds up.
const finish = parts => { const rows = parts.map(([l, v]) => [l, Math.round(v)]).filter(([, v]) => v !== 0); return {total: rows.reduce((t, [, v]) => t + v, 0), parts: rows}; };

// Single play against the AI (own tier). Doubles pays 80% (the AI partner helps).
// 12-11 (user): single play is a skill challenge - it pays little; tournament games are where gold is earned.
export function singleGold({won, mine, theirs, doubles = false, tier = 0}) {
  const [a, b] = score(mine, theirs), k = rate(tier) * (doubles ? .8 : 1);
  return finish(won ? [['승리 기본', 40 * k], ['점수 차', 2 * Math.max(0, a - b) * k]] : [['패배 기본', 10 * k], ['내 점수', .5 * a * k]]);
}
// Daily limit for single play (user 12-11: 0 gold past SINGLE_DAILY).
// What was already paid today counts; once SINGLE_DAILY is reached, single play pays 0 gold.
export function capSingle(result, paidToday = 0) {
  const room = Math.max(0, SINGLE_DAILY - paidToday), cut = Math.max(0, result.total - room);
  return cut ? finish([...result.parts, ['하루 한도 도달', -cut]]) : result;
}
// Exact badminton finishing score check for single play (15-point park match capped at 21, or 21-point match capped at 30).
// Rejects ties (e.g. [15, 15]), inflated scores (e.g. [30, 0]), and score/won mismatches.
export function validSingleScore(score, won) {
  if (!Array.isArray(score) || score.length !== 2) return false;
  const [mine, theirs] = score;
  if (!Number.isInteger(mine) || !Number.isInteger(theirs) || mine < 0 || theirs < 0 || mine === theirs) return false;
  if (won !== (mine > theirs)) return false;
  const hi = Math.max(mine, theirs), lo = Math.min(mine, theirs), diff = hi - lo;
  const ok15 = (hi === 15 && diff >= 2) || (hi > 15 && hi < 21 && diff === 2) || (hi === 21 && (lo === 19 || lo === 20));
  const ok21 = (hi === 21 && diff >= 2) || (hi > 21 && hi < 30 && diff === 2) || (hi === 30 && (lo === 28 || lo === 29));
  return ok15 || ok21;
}
// Tournament game. gap = opponent team's average tier - my team's average tier (rounded).
// A forfeit win (the other side left) pays the base only.
export function tourGold({won, mine, theirs, tier = 0, gap = 0, forfeit = false, firstWin = false, streak = 0}) {
  const [a, b] = score(mine, theirs), k = rate(tier), g = Math.round(gap) || 0;
  // 12-11 (user): tournament games carry the economy - 200 + 8 x margin for a win, 60 + 3 x own score for a loss.
  if (won && forfeit) return finish([['기권승 기본', 200 * k]]);
  const parts = won ? [['승리 기본', 200 * k], ['점수 차', 8 * Math.max(0, a - b) * k]] : [['패배 기본', 60 * k], ['내 점수', 3 * a * k]];
  const sum = parts.reduce((t, [, v]) => t + v, 0);
  if (won && g > 0) parts.push(['현상금 (급수 ' + g + '단계 위)', 40 * g]);
  if (won && g < 0) parts.push(['낮은 급수 상대', -sum * .1 * Math.min(3, -g)]);
  if (!won && g < 0) parts.push(['낮은 급수에게 패배', -Math.min(sum * .25 * -g, Math.max(0, sum - 10))]);
  if (!won && g > 0) parts.push(['높은 급수 상대 선전', 10 * g]);
  if (won && firstWin) parts.push(['오늘의 첫 승', FIRST_WIN]);
  if (won && streak >= STREAK_FROM) parts.push([streak + '연승', STREAK_BONUS]);
  return finish(parts);
}

// Days and months follow Korean time.
export const dayStart = (now = Date.now()) => Math.floor((now + KST) / DAY) * DAY - KST;
export function monthStart(now = Date.now(), back = 0) {
  const d = new Date(now + KST), m = d.getUTCMonth() - back;
  return Date.UTC(d.getUTCFullYear(), m, 1) - KST;
}
export const monthKey = start => new Date(start + KST).toISOString().slice(0, 7);

// What can be bought: "kind:id" -> {price, minTier[, unlockTier]}. Free starters and benefit-unlocked items are owned.
export function catalogItem(item) {
  const [kind, ...rest] = String(item ?? '').split(':'), id = rest.join(':');
  const list = {racket: RACKETS, shoes: SHOES, uniform: UNIFORMS, banner: BANNER_LOOKS, card: PROFILE_LOOKS, smash: SMASH_EFFECTS, head: COSTUMES, face: COSTUMES}[kind];
  if (kind === 'grip') return GRIP_COLORS.includes(id) ? {item: 'grip:' + id, price: id === GRIP_COLORS[0] ? 0 : GRIP_PRICE, minTier: 0} : null;
  if (kind === 'rename') return {item: 'rename', price: RENAME_TICKET.price, minTier: 0, consumable: true};
  const it = list?.find(x => x.id === id && (kind !== 'head' && kind !== 'face' || x.slot === kind));
  if (!it) return null;
  const entry = {item: kind + ':' + id, price: it.owned ? 0 : it.price ?? 0, minTier: it.minTier ?? 0};
  if (it.unlockTier > 0) entry.unlockTier = it.unlockTier;
  if (it.benefitOnly) entry.benefitOnly = true;
  return entry;
}
export const benefitUnlocked = (item, rank = 0) => {
  const it = catalogItem(item);
  return Boolean(it && it.unlockTier > 0 && rank >= it.unlockTier);
};
export function ownsItem(owned, item, master = false, rank = 0) {
  if (master) return true;
  const it = catalogItem(item);
  if (!it) return false;
  if (it.benefitOnly) return Boolean(it.unlockTier > 0 && rank >= it.unlockTier);
  return it.price === 0 || benefitUnlocked(item, rank) || !!owned?.includes(item);
}
