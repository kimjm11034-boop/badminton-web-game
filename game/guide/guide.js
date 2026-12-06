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
const DEFAULT_LABELS = {lift: 'Q', attack: 'W', place: 'E', dash: 'L-SHIFT', jump: 'SPACE', up: '↑', down: '↓', left: '←', right: '→'};
const MOUSE_LABELS = {up: 'W', down: 'S', left: 'A', right: 'D', dash: 'L-SHIFT', jump: 'SPACE'};
// Course lanes (user drawing 12-04): the far half from above, two opponents (red), the three course zones (green).
function laneArt() {
  return `<svg class="g3-lanes" viewBox="0 0 220 150" aria-hidden="true">
<rect x="20" y="8" width="180" height="134" fill="none" stroke="#8fa7ad" stroke-width="2"/><line x1="110" y1="8" x2="110" y2="56" stroke="#8fa7ad" stroke-width="1.5"/><line x1="20" y1="56" x2="200" y2="56" stroke="#8fa7ad" stroke-width="1.5"/><line x1="20" y1="142" x2="200" y2="142" stroke="#ddff58" stroke-width="3"/>
<ellipse cx="44" cy="40" rx="17" ry="30" fill="#5ad16a33" stroke="#5ad16a" stroke-width="2"/><ellipse cx="108" cy="40" rx="15" ry="30" fill="#5ad16a33" stroke="#5ad16a" stroke-width="2"/><ellipse cx="182" cy="40" rx="12" ry="30" fill="#5ad16a33" stroke="#5ad16a" stroke-width="2"/>
<circle cx="74" cy="34" r="11" fill="none" stroke="#e0505a" stroke-width="3"/><circle cx="148" cy="34" r="11" fill="none" stroke="#e0505a" stroke-width="3"/>
<text x="44" y="86" text-anchor="middle" font-size="12" fill="#eef4ee">왼쪽</text><text x="108" y="86" text-anchor="middle" font-size="12" fill="#eef4ee">가운데</text><text x="182" y="86" text-anchor="middle" font-size="12" fill="#eef4ee">오른쪽</text>
<text x="110" y="136" text-anchor="middle" font-size="11" fill="#8fa7ad">네트 · 아래쪽이 나</text></svg>`;
}
// Keyboard guide (user 12-03): three shot keys - attack, lift, place - and the game picks the stroke by where the
// shuttle is met.
// touch (user 12-04): the same three shots as buttons on the phone, course from the fixed joystick's direction.
function keyboardGuide(labels = {}, touch = false) {
  const K = touch ? {attack: '공격', lift: '올리기', place: '놓기', left: '조이스틱 ←', right: '조이스틱 →', up: '조이스틱 가운데'} : {...DEFAULT_LABELS, ...labels};
  const key = (k, name, list) => `<li><span class="g3-key big"><kbd>${touch ? '●' : K[k]}</kbd><small>${name}</small></span><span>${list}</span></li>`;
  const thing = touch ? '버튼' : '키', arrows = touch ? '조이스틱' : '방향키';
  const top = touch
    ? `<p class="g3-beta"><b>터치 조작</b> 왼쪽 아래 조이스틱으로 움직이고, 오른쪽 아래 버튼으로 칩니다.</p>
<h3 class="guide-h">이동</h3><div class="keys">
 <div class="keyset g3-pad"><span class="g3-stick"><i></i></span><em>왼쪽 아래 고정 조이스틱 · 이동</em></div>
 <div class="keyset"><kbd class="cap wide">↗ ↗</kbd><em>조이스틱을 같은 방향으로 두 번 빠르게 · 대시</em></div>
 <div class="keyset"><kbd class="cap wide">점프</kbd><em>점프 버튼 (놓기 오른쪽 위)</em></div>
 <div class="keyset"><kbd class="cap">Ⅱ</kbd><em>일시정지</em></div></div>`
    : `<p class="g3-beta"><b>키보드 조작</b> 설정 → 키 설정에서 모든 키를 바꿀 수 있습니다.</p>
<h3 class="guide-h">이동</h3><div class="keys">
 <div class="keyset"><span class="cap blank"></span><kbd class="cap">${K.up}</kbd><span class="cap blank"></span><kbd class="cap">${K.left}</kbd><kbd class="cap">${K.down}</kbd><kbd class="cap">${K.right}</kbd><em>이동 (${K.up} = 네트 쪽)</em></div>
 <div class="keyset"><kbd class="cap wide">${K.dash}</kbd><em>대시 (방향키와 함께)</em></div>
 <div class="keyset"><kbd class="cap wide">${K.jump}</kbd><em>점프</em></div>
 <div class="keyset"><kbd class="cap">ESC</kbd><em>메뉴</em></div></div>`;
  return `${top}
<h3 class="guide-h">샷 ${thing} 3개 <small>콕 위치에 맞는 샷이 알아서 나갑니다</small></h3>
<ul class="g3-keylist">
${key('attack', '공격', '머리 위 → <em>스매시</em> · 옆·수비 → <em>드라이브</em> · 네트 앞 높은 콕 → <em>푸시</em>')}
${key('lift', '올리기', '머리 위 → <em>클리어</em> · 아래 → <em>언더</em> · 서브 → <em>롱 서브</em>')}
${key('place', '놓기', `머리 위 코트 뒤쪽 → <em>드롭</em> · 머리 위 코트 중간~앞 → <em>커트</em> (드롭보다 빠름) · 네트 앞 → <em>헤어핀</em> (${K.left}/${K.right} 함께면 크로스 헤어핀) · 수비 → <em>수비 커트</em> · 서브 → <em>쇼트 서브</em>`)}
</ul>
<p class="g3-rownote">경기 중에는 ${touch ? '각 버튼 아래에' : '화면 아래에'} 지금 공에서 그 ${thing}가 어떤 샷이 되는지 나옵니다. 조금 늦게 눌러도 방금 지나간 콕은 칠 수 있습니다.</p>
<h3 class="guide-h">치는 법</h3><ol class="steps">
<li><div><b>① 타이밍에 맞춰 누르기 = 스윙</b><span>콕이 몸 가까이 올 때 샷 ${thing}를 누르세요. 누르는 순간 빠르게 백스윙하고 바로 칩니다. 꾹 누르고 있을 필요는 없습니다.</span></div></li>
<li><div><b>② 파워는 타이밍과 거리</b><span>누른 순간으로 5단계 판정을 하고 그에 따라 파워가 정해집니다(아래 표). 콕이 몸에서 알맞은 거리일 때 가장 셉니다.</span></div></li>
<li><div><b>③ ${arrows}로 코스</b><span>누르는 순간 ${touch ? '조이스틱을 왼쪽으로 밀면 왼쪽, 오른쪽이면 오른쪽, 가운데(또는 안 밀면) 가운데' : `${K.left} 왼쪽, ${K.right} 오른쪽, ${K.up}(또는 안 누르면) 가운데`}로 보냅니다. 샷 ${thing}를 누르는 동안은 ${arrows}를 움직여도 캐릭터가 움직이지 않습니다.</span></div></li></ol>
<h3 class="guide-h">타이밍 5단계 <small>이른 쪽 → 늦은 쪽</small></h3>
<ul class="g3-rows g3-grades">
<li><b class="g-early">EARLY</b><span>많이 이름 · 파워 약함 · 삑샷 날 확률 높음</span></li>
<li><b class="g-good">GOOD</b><span>조금 이름 · 파워 준수 · 삑샷 확률 조금</span></li>
<li><b class="g-perfect">PERFECT</b><span>딱 맞음 · 파워 셈 · 삑샷 없음</span></li>
<li><b class="g-bad">BAD</b><span>조금 늦음 · 파워 준수 · 삑샷 확률 조금</span></li>
<li><b class="g-late">LATE</b><span>많이 늦음 · 파워 약함 · 삑샷 날 확률 높음</span></li>
<li class="g3-rownote"><b>삑샷</b>은 정확도가 무너진 공입니다. 코스가 빗나가고 콕이 짧고 힘없이 갑니다.</li></ul>
<h3 class="guide-h">코스는 상대 위치를 보고 <small>내가 보는 방향 기준</small></h3>
${laneArt()}
<ul class="g3-rows g3-keytips">
<li><b>${K.left} 왼쪽</b><span>왼쪽 상대의 바깥쪽 (왼쪽 상대와 왼쪽 사이드라인 사이)</span></li>
<li><b>${K.up} 가운데</b><span>두 상대 사이</span></li>
<li><b>${K.right} 오른쪽</b><span>오른쪽 상대의 바깥쪽 (오른쪽 상대와 오른쪽 사이드라인 사이)</span></li>
<li class="g3-rownote">상대가 앞뒤로 한 줄로 서 있거나 단식이면 코트의 왼쪽 · 가운데 · 오른쪽으로 보냅니다. 모든 샷에 똑같이 적용됩니다.</li></ul>
<h3 class="guide-h">파워 게이지</h3>
<div class="g3-power"><span class="g3-cells"><i></i><i></i><i></i><i></i><i></i><i></i></span><div><b>스매시·드라이브 타이밍으로 충전</b><span>가득 차면 다음 <em>${touch ? '' : K.attack + ' '}스매시</em>가 파워 샷으로 나갑니다.</span></div></div>`;
}

export function thirdGuide({mobile = false, keyboard = false, keys = {}} = {}) {
  // 12-06 (user): the mouse controls were removed - the desktop always shows the keyboard guide.
  if (!mobile) return keyboardGuide(keys);
  if (mobile) return keyboardGuide({}, true);
  const K = {...MOUSE_LABELS, ...keys};
  const move = mobile
    ? `<div class="keyset g3-pad"><span class="g3-stick"><i></i></span><em>왼쪽 아래 조이스틱 · 이동</em></div>
       <div class="keyset g3-pad"><span class="g3-drag"><i></i></span><em>오른쪽 화면 드래그 · 스윙</em></div>
       <div class="keyset"><kbd class="cap wide">↗ ↗</kbd><em>조이스틱 같은 방향 두 번 · 대시</em></div>
       <div class="keyset"><kbd class="cap">Ⅱ</kbd><em>일시정지</em></div>`
    : `<div class="keyset"><span class="cap blank"></span><kbd class="cap">${K.up}</kbd><span class="cap blank"></span><kbd class="cap">${K.left}</kbd><kbd class="cap">${K.down}</kbd><kbd class="cap">${K.right}</kbd><em>이동</em></div>
       <div class="keyset"><kbd class="cap wide">${K.jump}</kbd><em>점프</em></div>
       <div class="keyset"><kbd class="cap wide">${K.dash}</kbd><em>대시 (이동 키와 함께)</em></div>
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
<li><svg class="move-art" viewBox="0 0 120 84" aria-hidden="true"><rect class="scr" x="1" y="1" width="118" height="82" rx="5"/><text class="g3-q perfect" x="60" y="30" text-anchor="middle">PERFECT</text><text class="g3-q good" x="60" y="46" text-anchor="middle">GOOD</text><text class="g3-q early" x="36" y="64" text-anchor="middle">EARLY</text><text class="g3-q late" x="84" y="64" text-anchor="middle">LATE</text></svg><div><b>③ 타이밍 판정</b><span>이른 쪽부터 EARLY · GOOD · <em>PERFECT</em> · BAD · LATE 5단계입니다. PERFECT는 세고 삑샷이 없고, GOOD·BAD는 준수, EARLY·LATE는 약하고 삑샷(코스가 빗나가고 짧게 가는 공)이 잘 납니다.</span></div></li></ol>
<h3 class="guide-h">파워 게이지 <small>${mobile ? '화면 위' : '화면 오른쪽 가운데'}</small></h3>
<div class="g3-power"><span class="g3-cells"><i></i><i></i><i></i><i></i><i></i><i></i></span><div><b>스매시·드라이브를 타이밍 맞춰 치면 충전</b><span>LATE·EARLY는 조금, GOOD은 어느 정도, PERFECT는 가장 많이 찹니다. 빨간색까지 다 차면 <em>준비 완료</em>: 다음 스매시가 <em>파워 샷</em>(더 세고 빠름)으로 나가고 게이지가 비워집니다. 상대도 타이밍이 맞으면 받아낼 수 있습니다.</span></div></div>
<h3 class="guide-h">구역 <small>콕이 있는 쪽으로 라켓이 갑니다 · 콕 높이로 위·중간·아래</small></h3>
<div class="g3-zone-wrap">${zoneArt()}<ol class="g3-rows">${ZONES.map(([list, h], i) => `<li><b>${['위', '중간', '아래'][i]} <small>${h}</small></b><span>${list}</span></li>`).join('')}
<li class="g3-rownote">콕이 가까워지면 라켓이 그 높이에 맞춰 위로 세우거나, 옆으로 눕히거나, 아래로 내립니다. 떨어지는 콕은 처음엔 위 칸 샷, 타이밍이 늦으면 중간 칸, 더 늦으면 아래 칸 샷이 나갑니다.</li></ol></div>
<h3 class="guide-h">타법표 <small>${mobile ? '드래그' : '흔드는'} 방향 + 콕 높이로 결정 · 서브는 짧게 = 쇼트, 위로 크게 = 롱</small></h3><ul class="moves">${strokes}</ul>`;
}
