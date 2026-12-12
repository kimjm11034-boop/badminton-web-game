// 공원 계절 (user 12-07): 지금 달로 공원 풍경과 날씨를 바꾼다.
// 3~5월 봄(벚꽃, 원래 원화) · 6~8월 여름(화창한 낮, 뭉게구름, 햇살) · 9~11월 가을(단풍, 낙엽) · 12~2월 겨울(눈 덮인 공원, 눈 내림).
// 풍경 원화는 lobby/park/park-<계절>.webp(PC)와 park-mobile-<계절>.webp(세로 화면), 봄은 기존 원화 그대로.
// 12-08 (user): 휴대폰 세로 화면은 park-mobile-full[-계절].webp - 세로 원화 위로 하늘을 768px 이어 그린 판(tools/extend-park-sky.py).
// 화면 폭에 맞춰 아래에 붙이므로 건물이 하나도 잘리지 않는다(park.css .portrait-park, park-live.js measure).
// PC 창을 세로로 좁힌 경우는 예전 그대로(park-mobile[-계절].webp, cover).
// 미리보기: 주소에 ?season=spring|summer|autumn|winter 를 붙이면 그 계절로 보이고, 왼쪽 아래에 계절 고르기 칩이 나온다.
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_NAMES = {spring: '봄', summer: '여름', autumn: '가을', winter: '겨울'};
export function seasonOf(date = new Date()) {
  const m = date.getMonth() + 1;
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}
const ART = s => s === 'spring' ? '/lobby/park/park-riverside-v2.webp' : `/lobby/park/park-${s}.webp`;
const MOBILE = s => `/lobby/park/park-mobile${document.documentElement.dataset.device === 'touch' ? '-full' : ''}${s === 'spring' ? '' : '-' + s}.webp`;

// 목적지(체육관·아카데미·상점) 외관 포스터·문 열림 영상·실내. 봄은 원래 파일, 다른 계절은 <곳>-<계절>.
// 실내는 체육관·상점은 계절과 상관없이 같고, 아카데미만 창밖 나무가 바뀐다.
// 12-08 (user): a phone held upright gets the -portrait versions (720 × 1080): their own upright art (Codex, spring)
// with the whole building in the middle 66% of the width, painted for each season like the wide art, and door films
// rendered from it (tools/render-door-portrait.py). No blur, nothing important cut off.
export const tallArt = () => document.documentElement.dataset.device === 'touch' && matchMedia('(orientation:portrait)').matches;
export function destArt(k, s = document.documentElement.dataset.season || seasonOf(), tall = tallArt()) {
  const tag = s === 'spring' ? '' : '-' + s, base = '/lobby/park/' + k + tag, t = tall ? '-portrait' : '';
  return {poster: base + t + '-0.jpg', film: base + t + '.mp4', inside: '/lobby/park/' + k + (k === 'lesson' ? tag : '') + t + '-in.jpg'};
}
export function initSeason({lobby, img}) {
  const asked = new URLSearchParams(location.search).get('season');
  const portrait = matchMedia('(orientation:portrait) and (max-width:1024px)');
  portrait.addEventListener?.('change', () => { if (!portrait.matches && !img.getAttribute('src')) img.src = ART(season); });
  let season = SEASONS.includes(asked) ? asked : seasonOf();
  const canvas = document.createElement('canvas'); canvas.className = 'weather'; canvas.setAttribute('aria-hidden', 'true');
  lobby.append(canvas);
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const isLite = () => reduce || document.documentElement.dataset.perf === 'lite';
  const isPaused = () => !lobby.classList.contains('is-on') || document.hidden || document.body.classList.contains('lobby-paused');
  // P0 (12-13): pre-render soft radial glow sprites once instead of per-particle ctx.shadowBlur (10x+ faster on PC & mobile WebView).
  function makeGlowSprite(inner, outer, size = 32) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), half = size / 2;
    const grad = g.createRadialGradient(half, half, half * .12, half, half, half);
    grad.addColorStop(0, inner); grad.addColorStop(.55, inner); grad.addColorStop(1, outer);
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
    return c;
  }
  const snowSoft = makeGlowSprite('rgba(255,255,255,.95)', 'rgba(255,255,255,0)', 32);
  const snowCrisp = makeGlowSprite('rgba(255,255,255,.98)', 'rgba(255,255,255,0)', 16);
  const sunMote = makeGlowSprite('rgba(255,246,208,.95)', 'rgba(255,240,180,0)', 32);
  let parts = [], W = 0, H = 0, dpr = 1, last = performance.now(), running = false;

  function apply(s) {
    season = s;
    document.documentElement.dataset.season = s;
    const src = ART(s);
    // A portrait phone shows the tall art (CSS); the wide one is only fetched once the screen is landscape.
    if (portrait.matches && !img.getAttribute('src')) { /* not needed yet */ }
    else if (!img.src.endsWith(src)) {
      // 바꾸는 동안 깜빡이지 않게 새 원화를 다 받은 뒤 교체
      const next = new Image(); next.onload = () => { img.src = src; }; next.src = src;
    }
    document.documentElement.style.setProperty('--park-mobile', `url('${MOBILE(s)}')`); lobby.style.removeProperty('--park-mobile');
    seed();
    for (const b of chips?.querySelectorAll('button') ?? []) b.setAttribute('aria-pressed', String(b.dataset.season === s));
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); W = lobby.clientWidth; H = lobby.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); seed();
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  // 계절마다 다른 입자: 겨울 눈(먼 눈·가까운 눈 두 겹), 가을 낙엽, 여름 빛 알갱이. 봄은 기존 꽃잎(DOM)을 쓴다.
  function make(fresh) {
    const y = fresh ? rnd(-H, H) : rnd(-60, -10);
    if (season === 'winter') {
      const near = Math.random() < .3, r = near ? rnd(3, 5.5) : rnd(1.3, 2.6);
      return {x: rnd(-40, W + 40), y, r, vy: near ? rnd(38, 70) : rnd(16, 34), sway: rnd(.4, 1.3), ph: rnd(0, 6.3), a: near ? rnd(.8, 1) : rnd(.55, .85), blur: near};
    }
    if (season === 'autumn') {
      const c = ['#e8502e', '#f08a24', '#f6b928', '#c8361f', '#d9702a'][Math.floor(Math.random() * 5)];
      return {x: rnd(-40, W + 40), y, s: rnd(7, 13), vy: rnd(30, 58), sway: rnd(18, 42), ph: rnd(0, 6.3), rot: rnd(0, 6.3), vr: rnd(-2.4, 2.4), flip: rnd(1.5, 3.2), c};
    }
    if (season === 'summer') return {x: rnd(0, W), y: rnd(0, H * .9), r: rnd(1, 2.6), vy: rnd(-9, -3), ph: rnd(0, 6.3), tw: rnd(.6, 1.6)};
    return null;
  }
  function seed() {
    const area = W * H / (1440 * 800);
    const touch = document.documentElement.dataset.device === 'touch';
    const n = isLite() ? 0 : season === 'winter' ? Math.round((touch ? 115 : 190) * Math.max(area, .45)) : season === 'autumn' ? Math.round((touch ? 22 : 30) * Math.max(area, .5)) : season === 'summer' ? Math.round((touch ? 28 : 40) * Math.max(area, .5)) : 0;
    parts = Array.from({length: n}, () => make(true)).filter(Boolean);
    if (!n) ctx.clearRect(0, 0, canvas.width, canvas.height); else wake();
  }
  function leaf(p) {
    // 단풍잎: 다섯 갈래 잎을 뒤집히듯(가로로 납작해졌다 펴졌다) 회전
    const sx = Math.cos(p.ph * p.flip); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(Math.abs(sx) < .15 ? .15 : sx, 1);
    ctx.fillStyle = p.c; ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * .62, b = a + .31;
      ctx.lineTo(Math.cos(a) * p.s, Math.sin(a) * p.s); ctx.lineTo(Math.cos(b) * p.s * .45, Math.sin(b) * p.s * .45);
    }
    ctx.lineTo(0, p.s * .35); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,30,10,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, p.s * .9); ctx.lineTo(0, -p.s * .6); ctx.stroke();
    ctx.restore();
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    // 공원을 떠나 있으면 지우고 멈춘다. 모달/전환(lobby-paused) 중에는 뒷배경 프레임을 유지한 채 rAF만 일시정지한다.
    if (!parts.length || isLite() || !lobby.classList.contains('is-on')) { running = false; ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    if (document.hidden || document.body.classList.contains('lobby-paused')) { running = false; return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const t = now / 1000;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (season === 'winter') {
        p.y += p.vy * dt; p.x += Math.sin(t * p.sway + p.ph) * 14 * dt + 6 * dt;
        ctx.globalAlpha = p.a;
        const spr = p.blur ? snowSoft : snowCrisp, rad = p.blur ? p.r * 2.1 : p.r * 1.45;
        ctx.drawImage(spr, p.x - rad, p.y - rad, rad * 2, rad * 2);
        if (p.y > H + 10) parts[i] = make(false);
      } else if (season === 'autumn') {
        p.ph += dt; p.y += p.vy * dt; p.x += Math.sin(p.ph * 1.3) * p.sway * dt + 10 * dt; p.rot += p.vr * dt;
        ctx.globalAlpha = .92; leaf(p);
        if (p.y > H + 20) parts[i] = make(false);
      } else if (season === 'summer') {
        // 햇빛에 반짝이는 공기 알갱이: 천천히 떠오르며 깜빡임
        p.y += p.vy * dt; p.x += Math.sin(t * .6 + p.ph) * 4 * dt;
        ctx.globalAlpha = .35 + .35 * Math.sin(t * p.tw * 3 + p.ph);
        const rad = p.r * 2.6;
        ctx.drawImage(sunMote, p.x - rad, p.y - rad, rad * 2, rad * 2);
        if (p.y < -10) { p.y = H * rnd(.4, .9); p.x = rnd(0, W); }
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  // 미리보기용 계절 고르기 (주소에 ?season= 이 있을 때만)
  let chips = null;
  if (asked !== null) {
    chips = document.createElement('div'); chips.className = 'season-pick'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '계절 미리보기');
    chips.innerHTML = '<span>계절 미리보기</span>' + SEASONS.map(s => `<button type="button" data-season="${s}">${SEASON_NAMES[s]}</button>`).join('') + `<small>지금 달: ${SEASON_NAMES[seasonOf()]}</small>`;
    chips.addEventListener('click', e => {
      const b = e.target.closest('[data-season]'); if (!b) return;
      apply(b.dataset.season); const u = new URL(location.href); u.searchParams.set('season', b.dataset.season); history.replaceState(null, '', u);
    });
    lobby.append(chips);
  }
  const wake = () => { if (!running && parts.length && !isLite() && !isPaused()) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  new MutationObserver(wake).observe(lobby, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(wake).observe(document.body, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(seed).observe(document.documentElement, {attributes: true, attributeFilter: ['data-perf']});
  document.addEventListener('visibilitychange', wake);
  new ResizeObserver(resize).observe(lobby);
  // 계절은 저장하지 않고 늘 지금 날짜로 정한다. 탭을 켜 둔 채 달이 바뀌어도(2월 → 3월 등) 다시 볼 때 바뀌도록,
  // 탭으로 돌아올 때와 1시간마다 날짜를 다시 확인한다 (미리보기 ?season= 중에는 그대로).
  const recheck = () => { if (asked === null && !document.hidden && seasonOf() !== season) apply(seasonOf()); };
  document.addEventListener('visibilitychange', recheck);
  setInterval(recheck, 3600e3);
  resize(); apply(season);
  return {get season() { return season; }, set: apply};
}
