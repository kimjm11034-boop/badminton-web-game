// Preview-only catalogue. Every reward and shop item stays locked until the progression update.

// Profile cosmetics granted on promotion, keyed by the tier index you reach (1 = D조 … 7 = 국가대표).
export const rewards = [
  { tier: 1, icon: 'palette', name: '프로필 테두리 · 그린 라인', detail: '프로필 카드에 코트 라인 테두리를 두릅니다.' },
  { tier: 2, icon: 'sparkles', name: '닉네임 색상', detail: '이름 색을 고를 수 있습니다.' },
  { tier: 3, icon: 'badge-check', name: '자기소개 문구', detail: '프로필에 한 줄 소개를 남길 수 있습니다.' },
  { tier: 4, icon: 'medal', name: '칭호 · 코트의 해결사', detail: '이름 위에 칭호를 표시합니다.' },
  { tier: 5, icon: 'gem', name: '프로필 배경 · 야간 경기장', detail: '프로필 카드 배경을 경기장 이미지로 바꿉니다.' },
  { tier: 6, icon: 'crown', name: '움직이는 네임플레이트', detail: '빛이 흐르는 이름표를 장착합니다.' },
  { tier: 7, icon: 'crown', name: '국가대표 엠블럼 · 골드 테두리', detail: '최고 등급 전용 엠블럼과 골드 테두리입니다.' },
];
// Shop items moved to game/rules/gear.js (12-04): rackets and shoes with stats, uniforms, grips, costumes.
