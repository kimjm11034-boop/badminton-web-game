// Third-person controls guide (user 2026-11-30): the same animated-illustration style as the first-person
// guide (game/screen/court.css .move-art), rewritten for swing-only play. Desktop: the mouse is only moved, never
// clicked. Mobile: left-bottom joystick to move, drag on the right side to swing.
// The stroke table matches readFlick() in game/rules/simulation.js.

const art = (path, {from, bird, net = false, press = false} = {}) => `<svg class="move-art" viewBox="0 0 120 84" aria-hidden="true">
<rect class="scr" x="1" y="1" width="118" height="82" rx="5"/>
${net ? '<path class="g3-net" d="M8 60H112"/><text class="g3-tag" x="112" y="56" text-anchor="end">네트 앞</text>' : ''}
${bird === 'high' ? '<circle class="g3-bird" cx="100" cy="14" r="3.6"/><text class="g3-tag" x="94" y="17" text-anchor="end">높은 콕</text>' : ''}
${bird === 'low' ? '<circle class="g3-bird low" cx="100" cy="72" r="3.6"/><text class="g3-tag" x="94" y="75" text-anchor="end">낮은 콕</text>' : ''}
${bird === 'smash' ? '<circle class="g3-bird" cx="100" cy="10" r="3.6"/><text class="g3-tag" x="94" y="13" text-anchor="end">2m 이상</text>' : ''}
<path class="ghost" d="${path}" marker-end="url(#guide-arrow)"/>
<circle class="origin" cx="${from[0]}" cy="${from[1]}" r="2.6"/>
<path class="trail" pathLength="1" d="${path}"/>
${press ? `<circle class="press" cx="${from[0]}" cy="${from[1]}" r="5"/>` : ''}
<circle class="cursor" r="3.6" style="offset-path:path('${path}')"/></svg>`;

const STROKES = [
  {name: '헤어핀', gesture: '네트 앞에서 작게', path: 'M60 52V38', from: [60, 52], net: true, line: '네트 앞에서 위로 짧게 살짝 흔들기', note: '옆으로 작게 = 크로스 헤어핀'},
  {name: '언더 (리프트)', gesture: '위로', path: 'M60 72V16', from: [60, 72], bird: 'low', line: '낮은 콕(1.55m 아래)에서 위로 흔들기', note: '길게 흔들수록 깊게'},
  {name: '클리어', gesture: '위로 크게', path: 'M60 72V12', from: [60, 72], bird: 'high', line: '높은 콕(1.55m 이상)에서 위로 흔들기', note: '파워가 클수록 엔드라인 가까이'},
  {name: '스매시', gesture: '아래로 크고 빠르게', path: 'M60 10V74', from: [60, 10], bird: 'smash', line: '2m 이상 높은 콕에서 아래로 크게 (파워 60% 이상)', note: '1.55~2m 콕이면 공격 드라이브'},
  {name: '드롭', gesture: '아래로 짧게', path: 'M60 22V46', from: [60, 22], bird: 'high', line: '높은 콕에서 아래로 짧고 부드럽게 (파워 60% 미만)', note: '네트를 살짝 넘어 1~2m'},
  {name: '푸시', gesture: '네트 앞 높은 콕 · 아래로', path: 'M60 24V48', from: [60, 24], net: true, bird: 'high', line: '네트 앞에서 높은 콕을 아래로 눌러 미드코트로', note: '위쪽 칸 · 뒤에서 아래로 크게 치면 스매시'},
  {name: '커트', gesture: '옆·대각선으로 작게', path: 'M46 28L72 50', from: [46, 28], line: '왼쪽 위에서 오른쪽 아래로 작게 (반대쪽은 오른쪽 위 → 왼쪽 아래)', note: '1.25m 이상 = 공격 커트, 낮으면 수비 커트 · 네트 앞 낮은 콕은 크로스 헤어핀'},
  {name: '드라이브', gesture: '옆·대각선으로 크게', path: 'M16 30L104 56', from: [16, 30], line: '옆이나 대각선으로 크게 흔들기, 어떤 높이에서도', note: '왼쪽·오른쪽 = 코스 · 작게 흔들면 커트'},
];

// Zones around the character (user drawings, 7th round): left = backhand, right = forehand; three rows by the
// shuttle height. The racket drawn in each zone is the ready pose there (circle = head).
const ZONES = [
  ['스매시 · 드롭 · 클리어 · 드라이브 · 푸시 · 커트', '1.55m 이상'],
  ['커트 · 드라이브 · 언더 · 헤어핀', '0.8~1.55m'],
  ['수비 · 언더 리프트 · 수비 커트', '0.8m 아래'],
];
const zoneArt = () => {
  const rk = (x1, y1, x2, y2) => `<path class="g3-racket" d="M${x1} ${y1}L${x2} ${y2}"/><circle class="g3-zhead" cx="${x2}" cy="${y2}" r="7"/>`;
  return `<svg class="g3-zones" viewBox="0 0 320 200" aria-hidden="true">
<rect class="scr" x="1" y="1" width="318" height="198" rx="6"/>
<path class="g3-zline" d="M160 8V192M30 72H290M30 132H290"/>
<text class="g3-ztag" x="95" y="20" text-anchor="middle">왼쪽</text><text class="g3-ztag" x="225" y="20" text-anchor="middle">오른쪽</text>
${rk(132, 62, 112, 38)}${rk(188, 62, 208, 38)}${rk(140, 102, 108, 102)}${rk(180, 102, 212, 102)}${rk(132, 142, 112, 166)}${rk(188, 142, 208, 166)}
<circle class="g3-zbody" cx="160" cy="80" r="11"/><rect class="g3-zbody" x="149" y="93" width="22" height="34" rx="9"/>
<text class="g3-zrow" x="300" y="44" text-anchor="end">위</text><text class="g3-zrow" x="300" y="104" text-anchor="end">중간</text><text class="g3-zrow" x="300" y="164" text-anchor="end">아래</text></svg>`;
};

// One stroke's animated gesture card for the tutorial (same art as the stroke table).
export function strokeArt(name, {mobile = false} = {}) {
  const s = STROKES.find(x => x.name.startsWith(name));
  return s ? art(s.path, {...s, press: mobile}) : '';
}

// Keyboard controls guide (user 2026-12-02): arrows move, the left hand's twelve keys each play one shot.
// Keyboard guide: key caps show the player's own bindings (설정 → 키 설정), labels default to Q W E / A S D.
const KEYMAP = [
  [['clear', '클리어'], ['smash', '스매시'], ['drop', '드롭']],
  [['drive', '드라이브'], ['lift', '언더 · 롱 서브'], ['net', '헤어핀 · 쇼트 서브']],
];
const DEFAULT_LABELS = {clear: 'Q', smash: 'W', drop: 'E', drive: 'A', lift: 'S', net: 'D', jump: 'SPACE', up: '↑', down: '↓', left: '←', right: '→'};
function keyboardGuide(labels = {}) {
  const K = {...DEFAULT_LABELS, ...labels};
  const rows = KEYMAP.map((row, r) => `<div class="g3-krow" style="--shift:${r * 18}px">${row.map(([k, n]) => `<span class="g3-key"><kbd>${K[k]}</kbd><small>${n}</small></span>`).join('')}</div>`).join('');
  return `<p class="g3-beta"><b>키보드 조작</b> 설정 → 조작 방식에서 마우스와 바꾸고, 설정 → 키 설정에서 키를 바꿀 수 있습니다.</p>
<h3 class="guide-h">이동</h3><div class="keys">
 <div class="keyset"><span class="cap blank"></span><kbd class="cap">${K.up}</kbd><span class="cap blank"></span><kbd class="cap">${K.left}</kbd><kbd class="cap">${K.down}</kbd><kbd class="cap">${K.right}</kbd><em>이동 (${K.up} = 네트 쪽)</em></div>
 <div class="keyset"><kbd class="cap">${K.right}</kbd><kbd class="cap">${K.right}</kbd><em>같은 방향 두 번 · 대시</em></div>
 <div class="keyset"><kbd class="cap wide">${K.jump}</kbd><em>점프</em></div>
 <div class="keyset"><kbd class="cap">ESC</kbd><em>메뉴</em></div></div>
<h3 class="guide-h">샷 키 <small>왼손 6개 · 윗줄 머리 위 공 / 가운데 줄 아래·네트 앞</small></h3>
<div class="g3-keymap">${rows}</div>
<ul class="g3-rows g3-keytips">
<li><b>머리 위로 온 공</b><span><em>${K.smash}</em> 스매시 · <em>${K.clear}</em> 클리어 · <em>${K.drop}</em> 드롭</span></li>
<li><b>가슴~허리 높이</b><span><em>${K.drive}</em> 드라이브 · <em>${K.lift}</em> 언더</span></li>
<li><b>네트 앞</b><span><em>${K.net}</em> 헤어핀 (${K.left}/${K.right} 누르면 크로스) · 높게 뜬 공은 <em>${K.net}</em> 푸시</span></li>
<li><b>서브</b><span><em>${K.lift}</em> 롱 서브 · <em>${K.net}</em> 쇼트 서브</span></li>
<li class="g3-rownote">경기 중에는 화면 왼쪽 아래에 지금 공에 맞는 <b>추천 키</b>가 나옵니다.</li></ul>
<h3 class="guide-h">치는 법</h3><ol class="steps">
<li><div><b>① 누르고 있기 = 백스윙</b><span>샷 키를 누르는 동안 라켓을 뒤로 젖히며 파워가 찹니다. 0.5초면 100%, 너무 오래 누르면 70%로 떨어집니다.</span></div></li>
<li><div><b>② 떼는 순간 = 스윙</b><span>콕이 타점에 올 때 키를 떼세요. 그 순간으로 PERFECT · GOOD · EARLY · LATE를 판정합니다. 짧게 톡 치면 약한 샷입니다.</span></div></li>
<li><div><b>③ 방향키로 코스</b><span>떼는 순간 ${K.left} 누르면 왼쪽, ${K.right} 오른쪽, ${K.up} 길게, ${K.down} 짧게 갑니다.</span></div></li></ol>
<p class="g3-rownote">그 높이에서 칠 수 없는 샷은 가장 가까운 샷으로 바뀝니다. 예: 2m 아래 스매시는 드라이브, 머리 아래 클리어는 언더, 네트에서 먼 헤어핀은 블록. 라켓은 콕이 있는 쪽으로 자동으로 갑니다.</p>
<h3 class="guide-h">파워 게이지</h3>
<div class="g3-power"><span class="g3-cells"><i></i><i></i><i></i><i></i><i></i><i></i></span><div><b>스매시·드라이브 타이밍으로 충전</b><span>빨간색까지 차면 다음 <em>${K.smash} 스매시</em>나 <em>${K.drive} 드라이브</em>가 파워 샷으로 나갑니다.</span></div></div>`;
}

export function thirdGuide({mobile = false, keyboard = false, keys = {}} = {}) {
  if (keyboard && !mobile) return keyboardGuide(keys);
  const move = mobile
    ? `<div class="keyset g3-pad"><span class="g3-stick"><i></i></span><em>왼쪽 아래 조이스틱 · 이동</em></div>
       <div class="keyset g3-pad"><span class="g3-drag"><i></i></span><em>오른쪽 화면 드래그 · 스윙</em></div>
       <div class="keyset"><kbd class="cap wide">↗ ↗</kbd><em>조이스틱 같은 방향 두 번 · 대시</em></div>
       <div class="keyset"><kbd class="cap">Ⅱ</kbd><em>일시정지</em></div>`
    : `<div class="keyset"><span class="cap blank"></span><kbd class="cap">W</kbd><span class="cap blank"></span><kbd class="cap">A</kbd><kbd class="cap">S</kbd><kbd class="cap">D</kbd><em>이동</em></div>
       <div class="keyset"><kbd class="cap wide">SPACE</kbd><em>점프</em></div>
       <div class="keyset"><kbd class="cap">W</kbd><kbd class="cap">W</kbd><em>같은 방향 두 번 · 대시</em></div>
       <div class="keyset"><kbd class="cap">ESC</kbd><em>메뉴</em></div>
       <div class="keyset mouse-key"><svg class="mouse-art g3-mouse" viewBox="0 0 64 84" aria-hidden="true"><rect class="body" x="8" y="6" width="48" height="72" rx="24"/><path class="seam" d="M32 6v30M8 36h48"/></svg><em>클릭 없이 <b class="r">흔들기</b>만</em></div>`;
  const act = mobile ? '드래그하고 손을 떼면' : '빠르게 흔들면';
  const strokes = STROKES.map(s => `<li>${art(s.path, {...s, press: mobile})}<div class="move-copy"><b class="gesture">${mobile ? s.gesture.replace('흔들기', '드래그') : s.gesture}</b><strong>${s.name}</strong><span>${mobile ? s.line.replace(/흔들기/g, '드래그') : s.line}</span><small>${s.note}</small></div></li>`).join('');
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><marker id="guide-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8fa7ad"/></marker></defs></svg>
<p class="g3-beta"><b>업데이트 중</b> 조작감과 판정은 계속 다듬고 있습니다.</p>
<h3 class="guide-h">기본 조작</h3><div class="keys">${move}</div>
<h3 class="guide-h">스윙은 3단계</h3><ol class="steps">
<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/><circle class="g3-bird" cx="92" cy="20" r="3.6"/><g class="g3-follow"><path class="g3-racket" d="M44 66L58 44"/><ellipse class="g3-head" cx="62" cy="38" rx="7" ry="9" transform="rotate(32 62 38)"/></g></svg><div><b>① 라켓이 콕을 따라감</b><span>라켓은 콕이 있는 쪽과 높이를 알아서 따라갑니다. ${mobile ? '드래그' : '마우스'}는 라켓을 직접 움직이지 않고, 흔드는 방향으로 어떤 샷을 칠지만 고릅니다.</span></div></li>
<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/><circle class="target" cx="60" cy="40" r="20"/><circle class="grow" cx="60" cy="40" r="20"/><text class="go" x="60" y="77" text-anchor="middle">지금!</text></svg><div><b>② 타점에서 ${act}</b><span>콕이 몸 가까이 왔을 때 스윙합니다. 그러면 캐릭터가 그 샷의 정해진 동작(백스윙 → 타격 → 마무리)으로 콕이 있는 쪽에서 휘두릅니다.</span></div></li>
<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/><text class="g3-q perfect" x="60" y="30" text-anchor="middle">PERFECT</text><text class="g3-q good" x="60" y="46" text-anchor="middle">GOOD</text><text class="g3-q early" x="36" y="64" text-anchor="middle">EARLY</text><text class="g3-q late" x="84" y="64" text-anchor="middle">LATE</text></svg><div><b>③ 타이밍 판정</b><span><em>PERFECT</em>는 잠깐 멈추며 강하게 맞습니다. 이르면 EARLY, 늦으면 LATE로 약해집니다.</span></div></li></ol>
<h3 class="guide-h">파워 게이지 <small>${mobile ? '화면 위' : '화면 오른쪽 가운데'}</small></h3>
<div class="g3-power"><span class="g3-cells"><i></i><i></i><i></i><i></i><i></i><i></i></span><div><b>스매시·드라이브를 타이밍 맞춰 치면 충전</b><span>LATE·EARLY는 조금, GOOD은 어느 정도, PERFECT는 가장 많이 찹니다. 빨간색까지 다 차면 <em>준비 완료</em>: 다음 스매시나 드라이브가 <em>파워 샷</em>(더 세고 빠름)으로 나가고 게이지가 비워집니다. 상대도 타이밍이 맞으면 받아낼 수 있습니다.</span></div></div>
<h3 class="guide-h">구역 <small>콕이 있는 쪽으로 라켓이 갑니다 · 콕 높이로 위·중간·아래</small></h3>
<div class="g3-zone-wrap">${zoneArt()}<ol class="g3-rows">${ZONES.map(([list, h], i) => `<li><b>${['위', '중간', '아래'][i]} <small>${h}</small></b><span>${list}</span></li>`).join('')}
<li class="g3-rownote">콕이 가까워지면 라켓이 그 높이에 맞춰 위로 세우거나, 옆으로 눕히거나, 아래로 내립니다. 떨어지는 콕은 처음엔 위 칸 샷, 타이밍이 늦으면 중간 칸, 더 늦으면 아래 칸 샷이 나갑니다.</li></ol></div>
<h3 class="guide-h">타법표 <small>${mobile ? '드래그' : '흔드는'} 방향 + 콕 높이로 결정 · 서브는 짧게 = 쇼트, 위로 크게 = 롱</small></h3><ul class="moves">${strokes}</ul>`;
}
