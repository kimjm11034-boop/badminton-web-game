// 12-03 (user): every AI tier one step sharper - partner and opponents, ranked and practice alike.
const SHARPER = {speed: 1.08, reaction: .8, miss: .7, attack: .05, placement: .06};
const profile = (name, speed, reaction, miss, attack, placement, blurb) => ({name, speed: speed * SHARPER.speed,
  reaction: reaction * SHARPER.reaction, miss: miss * SHARPER.miss, attack: Math.min(.9, attack + SHARPER.attack),
  placement: Math.min(.99, placement + SHARPER.placement), blurb});
export const tiers = [
  profile('초심', 2.35,.34,.31,.04,.06,'느린 발과 잦은 실수. 랠리에 익숙해지는 단계'),
  profile('D조', 2.95,.28,.23,.09,.13,'기본 리턴은 하지만 코스가 단조롭습니다'),
  profile('C조', 3.55,.21,.16,.15,.23,'빈 곳을 노리기 시작하고 실수가 줄어듭니다'),
  profile('B조', 4.15,.15,.10,.23,.35,'스매시가 섞이고 수비 범위가 넓어집니다'),
  profile('A조', 5.05,.085,.047,.46,.64,'빠른 반응과 공격적인 결정구. 여기서부터 어렵습니다'),
  profile('자강조', 5.55,.060,.028,.57,.77,'실수가 거의 없고 코스를 정확히 찌릅니다'),
  profile('실업 선수', 6.05,.040,.014,.68,.88,'프로 수준의 발과 공격 전개'),
  profile('국가대표', 6.65,.018,.004,.80,.98,'거의 모든 공을 받아내는 최상위 상대'),
];
// AI practice (user 12-03): every opponent plays sharper than the same tier in a ranked game.
export function practiceSkill(t) {
  return {...t, speed:t.speed*1.12, reaction:t.reaction*.75, miss:t.miss*.6,
    attack:Math.min(.92,t.attack+.08), placement:Math.min(.99,t.placement+.10)};
}
// Ranked points (user 12-04, replaces wins and the loss streak). Every ranked result at my tier moves my points by
// the score margin: a win gives 10 + 1.5 x margin (12..40), a loss takes 5 + 1.2 x margin (6..30). 100 points
// promote (the extra carries over, up to 30); falling below 0 drops a tier, landing at 60. 초심 cannot drop below 0.
// Results at another tier do not count. Records from before (wins only, or wins and losses without a margin) count as
// +10 per win (ten wins still promote) and -3 per loss.
export const PROMOTE_POINTS = 100, DEMOTE_TO = 60, CARRY_MAX = 30;
export function pointsFor(won, margin) {
  if (!Number.isFinite(margin)) return won ? 10 : -3;
  const m = Math.max(0, Math.min(30, margin));
  return won ? Math.min(40, Math.max(12, 10 + 1.5 * m)) : -Math.min(30, Math.max(6, 5 + 1.2 * m));
}
export function applyResult(state, rank, won, margin) {
  const s = {...state};
  if (rank !== s.rank) return s;
  const delta = pointsFor(won, margin);
  s.points = Math.round((s.points + delta) * 10) / 10; s.last = delta;
  if (s.points >= PROMOTE_POINTS) {
    if (s.rank < tiers.length - 1) { s.rank++; s.points = Math.min(CARRY_MAX, s.points - PROMOTE_POINTS); }
    else s.points = PROMOTE_POINTS;
  } else if (s.points < 0) {
    if (s.rank > 0) { s.rank--; s.points = DEMOTE_TO; } else s.points = 0;
  }
  return s;
}
export function replay(events) {
  let s = {rank: 0, points: 0};
  for (const e of events) s = applyResult(s, e.rank, e.won, e.margin);
  const {last, ...standing} = s; return {...standing, last: last ?? null};
}
// Wins per tier (the record before 12-04, wins only) as ordered events.
export const legacyEvents = wins => wins.flatMap((n, rank) => Array.from({length: n || 0}, () => ({rank, won: true})));

const prefix = 'minton-ranked-win:', LOG = 'minton-ranked-log';
function localLog(storage) { try { return JSON.parse(storage.getItem(LOG) || '[]'); } catch { return []; } }
function localEvents(storage) {
  const wins = tiers.map(()=>0);
  for (let i=0;i<storage.length;i++) {
    const key=storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const rank=Number(key.slice(prefix.length).split(':')[0]);
    if (Number.isInteger(rank) && tiers[rank]) wins[rank]++;
  }
  return [...legacyEvents(wins), ...localLog(storage).map(e => ({rank: e.r, won: e.w, margin: e.g}))];
}
export function guestPlayCount(storage){
  const matches=new Set(localLog(storage).map(entry=>entry.m));
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key.startsWith('minton-play:guest:')||key.startsWith(prefix))matches.add(key.split(':').pop());
  }
  return matches.size;
}
export function career(storage){return replay(localEvents(storage));}
export function rankedRecord(events){
  let wins=0,best=0,streak=0;
  for(const e of events){
    if(e.won){wins++;best=Math.max(best,++streak);}else streak=0;
  }
  return {wins,losses:events.length-wins,best,recent:events.slice(-5).reverse().map(e=>e.won?'w':'l')};
}
export function localRecord(storage){return rankedRecord(localEvents(storage));}
// margin: the score difference of the game (both sides' points).
export function recordResult(storage,matchId,rank,won,margin) {
  const log=localLog(storage);
  if (log.some(e=>e.m===matchId)||[...Array(storage.length).keys()].some(i=>storage.key(i)?.endsWith(':'+matchId)&&storage.key(i).startsWith(prefix))) return career(storage);
  log.push({m:matchId,r:rank,w:Boolean(won),...(Number.isFinite(margin)?{g:Math.max(0,Math.min(30,Math.round(margin)))}:{})});
  storage.setItem(LOG,JSON.stringify(log.slice(-2000)));
  return career(storage);
}

// "승급전" when the smallest win (12 points) would promote. The top tier has no promotion.
export function promotionMatch(standing) {
  return standing.rank < tiers.length - 1 && standing.points + pointsFor(true, 0) >= PROMOTE_POINTS;
}
// Ranked single play: own tier and below. AI practice: any tier.
export function selectable(rank, standing, practice = false) {
  return practice || rank <= standing.rank;
}
