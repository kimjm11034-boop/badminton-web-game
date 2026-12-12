// Equipment (user 12-04). Rackets and shoes carry stats that change play; uniforms, grips and costumes are looks only.
// Stats run 0-100 with 50 as neutral. The shop (lobby/home.js) lists these, the match applies them
// (simulation.js gearEffect) and the online room looks the same ids up so a client cannot invent stats.
//
// Racket design follows the user's reference sheet (12-04): slim dark frame, a neon accent band on the inner sides of
// the head, a fine string grid in the accent colour, a thin shaft with an accent line, a wrapped grip with a ring.

export const RACKET_STATS = [['power', '파워'], ['control', '컨트롤'], ['defense', '수비'], ['speed', '스피드']];
export const SHOE_STATS = [['stability', '안정감'], ['forward', '전진 속도'], ['lateral', '좌우 속도']];

const racket = (id, name, type, [power, control, defense, speed], frame, accent, price = 0, owned = false) =>
  ({id, name, type, stats: {power, control, defense, speed}, frame, accent, price, owned});
export const RACKETS = [
  // 12-04 (user): the starter racket every new player begins with - all white, modest stats across the board.
  racket('starter', '스타터 화이트', '입문용', [40, 42, 40, 40], '#f3f4f1', '#ffffff', 0, true),
  racket('thunder', '썬더 스트라이크', '공격형', [86, 36, 30, 74], '#15161b', '#ff3b3b', 1800),
  racket('blaze', '블레이즈 X', '공격형', [92, 40, 34, 58], '#3a0f12', '#ff8a2a', 1900),
  racket('bolt', '볼트 제트', '공격형', [72, 42, 40, 90], '#f2f4f7', '#2f7dff', 1800),
  racket('phoenix', '피닉스 엣지', '공격형', [80, 64, 34, 56], '#141414', '#f5c542', 1700),
  racket('ironwall', '아이언 월', '수비형', [34, 80, 92, 40], '#173326', '#5ff2b0', 1700),
  racket('mist', '미스트 가드', '수비형', [40, 86, 80, 46], '#2b2140', '#c9a7ff', 1600),
  racket('shield', '실드 카운터', '수비형', [36, 60, 82, 74], '#103b44', '#f4fbff', 1600),
  racket('silk', '실크 터치', '컨트롤형', [46, 92, 60, 54], '#f5f1e8', '#d4a017', 1600),
  racket('airwave', '에어 웨이브', '스피드형', [50, 60, 56, 86], '#7fc8f5', '#ffffff', 1500),
  racket('core', '코어 올라운드', '올라운드', [60, 60, 60, 58], '#4b5563', '#3fe0e0', 1200),
  racket('balance', '밸런스 프로', '올라운드', [66, 66, 66, 66], '#1a2340', '#d7f65a', 2400),
];

const shoe = (id, name, type, [stability, forward, lateral], color, accent, price = 0, owned = false) =>
  ({id, name, type, stats: {stability, forward, lateral}, color, accent, price, owned});
export const SHOES = [
  shoe('basic', '기본 코트화', '균형', [50, 50, 50], '#f4f4f0', '#e6e7e2', 0, true),
  shoe('grip', '그립 프로', '안정형 · 흔들림 없이 때리기', [86, 44, 54], '#2b2f3a', '#ffb02e', 1100),
  shoe('light', '라이트 스텝', '전진형 · 앞뒤로 빠르게', [44, 86, 54], '#ffffff', '#ff4f7b', 1100),
  shoe('switch', '사이드 스위치', '좌우형 · 옆으로 빠르게', [50, 50, 90], '#1c6dd0', '#ffffff', 1100),
  shoe('cushion', '에어 쿠션', '안정 + 전진', [72, 70, 44], '#e8e3d9', '#2fb67c', 1300),
  shoe('sprint', '스프린트 X', '전진 특화', [34, 96, 60], '#ff5a1f', '#1c1c1c', 1400),
  shoe('allcourt', '올코트', '균형 강화', [66, 66, 66], '#111827', '#7dd3fc', 1600),
];

// Uniforms: colours only - jersey, trim band, shorts.
const uniform = (id, name, jersey, trim, shorts, price = 0, owned = false) => ({id, name, jersey, trim, shorts, price, owned});
export const UNIFORMS = [
  // Reference club kit and the original white outfit are both starter looks.
  uniform('basic', '클럽 블루', '#3158b7', '#fbfaf4', '#191e29', 0, true),
  uniform('white', '기본 흰 티', '#f4f4f0', '#f4f4f0', '#d6d8d3', 0, true),
  uniform('blue', '블루 경기복', '#2f7de1', '#ffffff', '#1b2735', 500),
  uniform('lime', '라임 스트라이프', '#c8f03c', '#1b2735', '#1b2735', 600),
  uniform('redwhite', '화이트 레드', '#f6f6f2', '#e23b3b', '#e23b3b', 600),
  uniform('blackgold', '블랙 골드', '#17181c', '#f5c542', '#17181c', 800),
  uniform('sky', '스카이 블루', '#8fd3ff', '#ffffff', '#24476b', 600),
  uniform('pink', '파스텔 핑크', '#ffb7cf', '#ffffff', '#6b4b5e', 600),
  uniform('purple', '미드나잇 퍼플', '#4b2c83', '#c9a7ff', '#1c1330', 700),
  uniform('sunset', '오렌지 썬셋', '#ff8a3d', '#ffe08a', '#3b2316', 700),
];

// Grips: any colour; these are the shelf colours (a custom colour can be picked too).
export const GRIP_COLORS = ['#f4f4f0', '#1f2a38', '#111111', '#e23b3b', '#ff8a2a', '#f5c542', '#c8f03c', '#2fb67c', '#3fe0e0', '#2f7dff', '#7b5cff', '#ff6fa8'];
export const GRIP_PRICE = 200;

// Costumes: one per slot (head, face).
const costume = (id, name, slot, price) => ({id, name, slot, price});
export const COSTUMES = [
  costume('cap', '야구 모자', 'head', 500), costume('beanie', '비니', 'head', 500), costume('headband', '헤드밴드', 'head', 300),
  costume('visor', '썬캡', 'head', 400), costume('bucket', '버킷햇', 'head', 500), costume('crown', '왕관', 'head', 1500),
  costume('round', '동그란 안경', 'face', 400), costume('sunglasses', '선글라스', 'face', 500), costume('goggles', '스포츠 고글', 'face', 600),
];

export const racketById = id => RACKETS.find(r => r.id === id) ?? RACKETS[0];
export const shoeById = id => SHOES.find(s => s.id === id) ?? SHOES[0];
export const uniformById = id => UNIFORMS.find(u => u.id === id) ?? UNIFORMS[0];
// Stats a player brings to a match: racket + shoes by id (unknown ids fall back to the starter kit).
export function gearStats(equipment = {}) {
  return {...racketById(equipment?.racket).stats, ...shoeById(equipment?.shoes).stats};
}

// 기타 (user 12-06): how my banner looks in matches, how my profile card looks, and the nickname change ticket.
// Looks change the design only. The basic look is free; master accounts own everything.
const look = (id, name, price, note) => ({id, name, price, note, owned: price === 0});
export const BANNER_LOOKS = [
  look('basic', '기본 배너', 0, '원본 배너'), look('gold', '황금 배너', 800, '금빛 테두리가 반짝입니다'),
  look('neon', '네온 배너', 800, '푸른 네온이 은은하게 빛납니다'), look('sakura', '벚꽃 배너', 1000, '분홍빛 벚꽃 배너'),
  look('flame', '불꽃 배너', 1200, '붉은 불꽃이 일렁입니다'), look('aurora', '오로라 배너', 1500, '색이 천천히 바뀝니다'),
];
export const PROFILE_LOOKS = [
  look('basic', '기본 카드', 0, '원본 선수 카드'), look('holo', '홀로그램 코팅', 800, '무지개 코팅이 더 진해집니다'),
  look('gold', '골드 프레임', 1000, '카드가 금빛으로 빛납니다'), look('sakura', '벚꽃 카드', 1000, '분홍빛 벚꽃 코팅'),
  look('galaxy', '별빛 카드', 1200, '밤하늘 별이 반짝입니다'), look('flame', '불꽃 오라', 1500, '붉은 오라가 타오릅니다'),
];
export const RENAME_TICKET = {id: 'rename', name: '닉네임 변경권', price: 1000};

// 스매시 연출 (user 12-13): PERFECT 스매시 타격 시 발동.
// - 기본 무료(1종): 아케이드 펀치
// - 상점 금화 판매(5종): 등급 1 (1,200) · 등급 2 (2,000) · 등급 3 (3,200)
// - 랭킹 급수 달성 전용 혜택(4종 · 구매 불가): A조(블레이즈) · 자강조(하이볼트) · 실업 선수(잔상 메테오) · 국가대표(수묵 일섬)
const smashFx = (id, name, price, accent, hitStopMs, note, {grade = 0, unlockTier = 0, benefitOnly = false} = {}) =>
  ({id, name, price, accent, hitStopMs, note, owned: price === 0 && !benefitOnly, ...(grade ? {grade, type: '등급 ' + grade} : {}), ...(unlockTier ? {unlockTier} : {}), ...(benefitOnly ? {benefitOnly} : {})});
export const SMASH_EFFECTS = [
  smashFx('arcade', '아케이드 펀치', 0, '#fbbf24', 48, '기본 지급 · 화이트 8광선 & 골드·핑크 링'),
  smashFx('sonic', '마하 소닉붐', 1200, '#5eead4', 42, '마하 콘 공기 충격파 & 나선 기류', {grade: 1}),
  smashFx('paint', '페인트 스플래시', 1200, '#ff3b7f', 46, '3색 페인트 방울 & 코트 스플랫 자국', {grade: 1}),
  smashFx('comic', '코믹 팝 버스트', 2000, '#a3e635', 56, '방사형 집중선 · 깃털 비산 · SMASH!!', {grade: 2}),
  smashFx('prism', '크리스탈 파쇄', 2000, '#a5f3fc', 50, '다면체 보석 파편 16개 & 프리즘 궤적', {grade: 2}),
  smashFx('laser', '네온 레이저', 3200, '#e879f9', 45, '직선 관통 레이저 빔 & 육각 홀로그램', {grade: 3}),
  smashFx('blaze', '블레이즈 피니시', 0, '#fb7185', 65, '화염 혜성 & 크레이터 · A조 달성 전용 혜택', {unlockTier: 4, benefitOnly: true}),
  smashFx('volt', '하이볼트 전격', 0, '#38bdf8', 52, '3D 7갈래 번개 & 지면 전격 아크 · 자강조 전용 혜택', {unlockTier: 5, benefitOnly: true}),
  smashFx('meteor', '팬텀 잔상 메테오', 0, '#a855f7', 62, '라켓·셔틀 잔상 & 3중 중력파 · 실업 선수 전용 혜택', {unlockTier: 6, benefitOnly: true}),
  smashFx('ink', '수묵 일섬', 0, '#f43f5e', 60, '먹물 일섬 검기 & 낙인 · 국가대표 전용 혜택', {unlockTier: 7, benefitOnly: true}),
];
export const smashEffectById = id => SMASH_EFFECTS.find(s => s.id === id) ?? SMASH_EFFECTS[0];
