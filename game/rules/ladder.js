// 랭킹 급수 (user 2026-12-11): the public tier, earned only in tournament games (대회 출전, quick match - singles and
// doubles, never friend rooms). Everyone starts at 초심 0P. Single play against the AI keeps its own tier (ranks.js
// career) just for the player; profile cards, banners, the live park and match rooms show this one.
// Points: the single-play amount (ranks.js pointsFor: 10 + 1.5 x margin for a win, 5 + 1.2 x margin for a loss) times
// a tier rate - the higher the tier, the less a win gives and the more a loss takes (user: "올라갈수록 어렵게").
// 100P promotes (extra up to 30P carries over). Below 0P drops a tier to 60P, except in the first 3 games after a
// promotion (승급 보호: the points stop at 0). 초심 never drops.
import {tiers, pointsFor, PROMOTE_POINTS, DEMOTE_TO, CARRY_MAX, rankedRecord} from './ranks.js';

export const WIN_RATE = [1.5, 1.3, 1.15, 1, .9, .8, .7, .6];
export const LOSS_RATE = [.5, .7, .85, 1, 1.1, 1.2, 1.35, 1.5];
export const SHIELD_GAMES = 3;
export const DEFAULT_MMR = 1000, MIN_MMR = 400, MAX_MMR = 3000;
const top = tiers.length - 1, tenth = v => Math.round(v * 10) / 10;

// MMR (2026-12-13): Elo-like skill rating per mode (singles / doubles) used for queue matchmaking and tie-breaking.
export function applyMmr(mmr, won, margin) {
  const cur = Number.isFinite(mmr) ? mmr : DEFAULT_MMR;
  const m = Math.max(0, Math.min(21, Number.isFinite(margin) ? margin : 0));
  const expected = 1 / (1 + 10 ** ((DEFAULT_MMR - cur) / 600));
  // Mild damping against runaway inflation at very high MMR while keeping clear progression per win/loss.
  const damp = won ? Math.max(0.55, 1.15 - expected * 0.6) : Math.max(0.65, 0.55 + expected * 0.6);
  const step = won ? Math.round((22 + Math.min(12, m * 0.8)) * damp) : -Math.round((20 + Math.min(10, m * 0.6)) * damp);
  return Math.max(MIN_MMR, Math.min(MAX_MMR, Math.round(cur + step)));
}
export function softResetMmr(mmr) {
  const cur = Number.isFinite(mmr) ? mmr : DEFAULT_MMR;
  return Math.max(MIN_MMR, Math.min(MAX_MMR, Math.round(DEFAULT_MMR + (cur - DEFAULT_MMR) * 0.75)));
}

// Points one tournament result moves at `rank`, with the parts the result card shows.
export function ladderPoints(rank, won, margin) {
  const base = pointsFor(won, Number.isFinite(margin) ? margin : 0), rate = (won ? WIN_RATE : LOSS_RATE)[Math.max(0, Math.min(top, rank | 0))];
  return {base, rate, delta: tenth(base * rate)};
}
export function applyLadder(state, won, margin) {
  const s = {rank: 0, points: 0, shield: 0, ...state}, {delta} = ladderPoints(s.rank, won, margin);
  const shielded = s.shield > 0;
  s.points = tenth(s.points + delta); s.last = delta; s.promoted = s.demoted = false;
  if (s.shield) s.shield--;
  if (s.points >= PROMOTE_POINTS) {
    if (s.rank < top) { s.rank++; s.points = Math.min(CARRY_MAX, tenth(s.points - PROMOTE_POINTS)); s.shield = SHIELD_GAMES; s.promoted = true; }
    else s.points = PROMOTE_POINTS;
  } else if (s.points < 0) {
    if (s.rank > 0 && !shielded) { s.rank--; s.points = DEMOTE_TO; s.demoted = true; } else s.points = 0;
  }
  return s;
}
// 시즌 (user 2026-12-11): two months each, from 2027-01-01 (KST); before that the preseason (season 0). When a season
// ends the tier drops one step and the points start at 0 (초심 stays). Each season that passes drops one step.
// Season reward (gold, by the season's best tier, at least 4 tournament games in it) and the tier rewards: what was
// reached in season N can be used in N and N+1 (user: "전 시즌에 내 실력이 이 정도였다").
export const SEASON_ONE = Date.UTC(2026, 11, 31, 15), SEASON_MONTHS = 2, SEASON_GAMES = 4;
export const SEASON_REWARD = [100, 200, 300, 500, 800, 1600, 2800, 4000];
const KST = 9 * 3600000;
export function seasonOf(t) {
  if (!(t >= SEASON_ONE)) return 0;
  const d = new Date(t + KST);
  return 1 + Math.floor(((d.getUTCFullYear() - 2027) * 12 + d.getUTCMonth()) / SEASON_MONTHS);
}
export function seasonStart(n) {
  if (n <= 0) return -Infinity;
  const m = (n - 1) * SEASON_MONTHS;
  return Date.UTC(2027 + Math.floor(m / 12), m % 12, 1) - KST;
}
export const seasonName = n => n > 0 ? '시즌 ' + n : '프리시즌';

// events: [{won, margin, at}] oldest first (no `at`: the preseason). `now` decides the current season.
export function replayLadder(events, now = Date.now()) {
  let s = {rank: 0, points: 0, shield: 0}, mmr = DEFAULT_MMR, season = 0, peak = 0, last = null;
  const seasons = new Map([[0, {season: 0, best: 0, games: 0}]]);
  const reach = n => {
    // Every season passed starts one tier lower; the tier it starts at counts as reached in it.
    while (season < n) { season++; s = {rank: Math.max(0, s.rank - 1), points: 0, shield: 0}; mmr = softResetMmr(mmr); seasons.set(season, {season, best: s.rank, games: 0}); }
  };
  for (const e of events) {
    reach(seasonOf(e.at ?? 0));
    s = applyLadder(s, e.won, e.margin); last = s.last;
    mmr = applyMmr(mmr, !!e.won, e.margin);
    const r = seasons.get(season); r.games++; r.best = Math.max(r.best, s.rank); peak = Math.max(peak, s.rank);
  }
  reach(seasonOf(now));
  const cur = seasons.get(season), prev = seasons.get(season - 1);
  // seasonBest / lastSeasonBest: best tier this season and last season (`best` is the record's best win streak).
  return {rank: s.rank, points: s.points, shield: s.shield, mmr, last, season, seasonBest: cur.best, lastSeasonBest: prev?.best ?? null,
    rewardTier: Math.max(cur.best, prev?.best ?? 0), peak, history: [...seasons.values()].filter(h => h.games > 0),
    ...rankedRecord(events), games: events.length};
}
// 단식·복식 분리 랭킹 (2026-12-13):
// - singles / doubles 각각 독립된 급수·포인트·MMR을 계산한다.
// - 프로필 승/패/연승/최근 5경기는 단식+복식 합산(combined)을 유지하고,
//   대표 공개 급수(로비 배지·상점 잠금·시즌 보상 기준)는 두 종목 중 더 높은 급수를 따른다.
export function replaySplitLadder(events, now = Date.now()) {
  const singlesEvents = [], doublesEvents = [];
  for (const e of events) (e.doubles ? doublesEvents : singlesEvents).push(e);
  const singles = replayLadder(singlesEvents, now);
  const doubles = replayLadder(doublesEvents, now);
  const pickDoubles = doubles.games > 0 && (
    singles.games === 0 ||
    doubles.rank > singles.rank ||
    (doubles.rank === singles.rank && doubles.points > singles.points) ||
    (doubles.rank === singles.rank && doubles.points === singles.points && doubles.mmr > singles.mmr)
  );
  const rep = pickDoubles ? doubles : singles;
  const bySeason = new Map();
  for (const h of [...singles.history, ...doubles.history]) {
    const cur = bySeason.get(h.season);
    if (!cur) bySeason.set(h.season, {season: h.season, best: h.best, games: h.games});
    else { cur.best = Math.max(cur.best, h.best); cur.games += h.games; }
  }
  const history = [...bySeason.values()].sort((a, b) => a.season - b.season);
  const lastSeasonBest = singles.lastSeasonBest === null && doubles.lastSeasonBest === null
    ? null
    : Math.max(singles.lastSeasonBest ?? 0, doubles.lastSeasonBest ?? 0);
  return {
    rank: rep.rank,
    points: rep.points,
    shield: rep.shield,
    mmr: rep.mmr,
    last: rep.last,
    season: rep.season,
    seasonBest: Math.max(singles.seasonBest, doubles.seasonBest),
    lastSeasonBest,
    rewardTier: Math.max(singles.rewardTier, doubles.rewardTier),
    peak: Math.max(singles.peak, doubles.peak),
    history,
    ...rankedRecord(events),
    games: events.length,
    singles,
    doubles,
  };
}
// The smallest winning margin that promotes now (undefined: no single win does).
export function ladderMarginToPromote(state) {
  if (state.rank >= top) return undefined;
  return Array.from({length: 16}, (_, i) => i).find(m => state.points + ladderPoints(state.rank, true, m).delta >= PROMOTE_POINTS);
}
