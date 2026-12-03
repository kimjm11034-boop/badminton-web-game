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
export const winsToPromote = 10;
// AI practice (user 12-03): every opponent plays sharper than the same tier in a ranked game.
export function practiceSkill(t) {
  return {...t, speed:t.speed*1.12, reaction:t.reaction*.75, miss:t.miss*.6,
    attack:Math.min(.92,t.attack+.08), placement:Math.min(.99,t.placement+.10)};
}
// Ranked results (12-04, user: demotion). The standing replays every ranked result in order:
//   win at my tier: +1 (10 wins = promotion to the next tier at 0/10); any win ends a losing streak;
//   loss at my tier: the streak grows, and every third loss in a row takes one win away - from 3/10 to 2/10 -
//   or, at 1/10 or 0/10, drops a tier (landing at DEMOTE_TO/10). 초심 cannot drop. Other tiers do not count.
export const LOSS_STREAK = 3, DEMOTE_TO = 5;
export function applyResult(state, rank, won) {
  const s = {...state};
  if (won) {
    s.streak = 0;
    if (rank === s.rank && s.wins < winsToPromote) {
      s.wins++;
      if (s.wins >= winsToPromote && s.rank < tiers.length - 1) { s.rank++; s.wins = 0; }
    }
    return s;
  }
  if (rank !== s.rank) return s;
  if (++s.streak >= LOSS_STREAK) {
    s.streak = 0;
    if (s.wins >= 2) s.wins--;
    else if (s.rank > 0) { s.rank--; s.wins = DEMOTE_TO; }
    else s.wins = 0;
  }
  return s;
}
export function replay(events) {
  let s = {rank: 0, wins: 0, streak: 0};
  for (const e of events) s = applyResult(s, e.rank, e.won);
  return s;
}
// Wins per tier (the record before 12-04, wins only) as ordered events.
export const legacyEvents = wins => wins.flatMap((n, rank) => Array.from({length: n || 0}, () => ({rank, won: true})));

const prefix = 'minton-ranked-win:', LOG = 'minton-ranked-log';
function localLog(storage) { try { return JSON.parse(storage.getItem(LOG) || '[]'); } catch { return []; } }
export function career(storage) {
  const wins = tiers.map(()=>0);
  for (let i=0;i<storage.length;i++) {
    const key=storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const rank=Number(key.slice(prefix.length).split(':')[0]);
    if (Number.isInteger(rank) && tiers[rank]) wins[rank]++;
  }
  return replay([...legacyEvents(wins), ...localLog(storage).map(e => ({rank: e.r, won: e.w}))]);
}
// Wins per tier -> current tier. The first tier short of the promotion target is the current one.
export function standing(wins) {
  const next=tiers.findIndex((_,i)=>(wins[i]||0)<winsToPromote);
  const rank=next<0?tiers.length-1:next;
  return {rank,wins:Math.min(wins[rank]||0,winsToPromote)};
}

export function recordResult(storage,matchId,rank,won) {
  const log=localLog(storage);
  if (log.some(e=>e.m===matchId)||[...Array(storage.length).keys()].some(i=>storage.key(i)?.endsWith(':'+matchId)&&storage.key(i).startsWith(prefix))) return career(storage);
  log.push({m:matchId,r:rank,w:Boolean(won)});
  storage.setItem(LOG,JSON.stringify(log.slice(-2000)));
  return career(storage);
}

// "승급전" only when the next win promotes (9/10). The top tier has no promotion.
export function promotionMatch(standing) {
  return standing.rank < tiers.length - 1 && standing.wins === winsToPromote - 1;
}
// Ranked single play: own tier and below. AI practice: any tier.
export function selectable(rank, standing, practice = false) {
  return practice || rank <= standing.rank;
}
