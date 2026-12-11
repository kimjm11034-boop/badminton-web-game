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
const top = tiers.length - 1, tenth = v => Math.round(v * 10) / 10;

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
// events: [{won, margin}] oldest first.
export function replayLadder(events) {
  let s = {rank: 0, points: 0, shield: 0};
  for (const e of events) s = applyLadder(s, e.won, e.margin);
  return {rank: s.rank, points: s.points, shield: s.shield, last: s.last ?? null, ...rankedRecord(events), games: events.length};
}
// The smallest winning margin that promotes now (undefined: no single win does).
export function ladderMarginToPromote(state) {
  if (state.rank >= top) return undefined;
  return Array.from({length: 16}, (_, i) => i).find(m => state.points + ladderPoints(state.rank, true, m).delta >= PROMOTE_POINTS);
}
