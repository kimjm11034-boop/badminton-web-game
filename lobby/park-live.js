// Live park (user 12-06): everyone on the lobby - web and phone - walks the park in real time as a small soft 3D
// miniature of the match player, with a floating racket hand and a coloured jersey, moving
// very slightly. Walking is automatic, like NPCs; hovering someone shows their profile and clicking opens
// 대화하기 / 대결 신청 / 프로필 보기.
//
// No positions travel over the network. The server (server/src/park.js) gives each visitor a seed and a join time;
// every screen replays the same seeded walk on the park paths, so all web and phone screens agree and nothing has to
// buffer or catch up. The desktop park and the phone park are different pictures, so each has its own path graph
// (node positions in % of its artwork).
//
// Smoothness: visitors share instanced body, shirt, walking legs and shadows; every frame is drawn
// (no frame skipping), labels move with `transform` only, and nothing is laid out or measured per frame.
//
// Simulation (user 12-06): `?bots=N` adds N pretend visitors on this screen only (local dev servers add 14 unless
// `?bots=0`). They wander, show profiles and answer chat with a canned line; they cannot be challenged.
import * as T from 'three';
import {loadMiniatures} from '/game/render/park-miniatures.js';
import {uniformById} from '/game/rules/gear.js';

// 12-06 (user, 2nd pass): every paved path in the artwork is walkable - the walkway along the arena's left side, the
// plaza under its steps, the riverside strip between the lawn and the railing, the lesson court, the shop front - and
// the doors (`doors`) of the arena, the lesson hall and the shop are nodes too: people walk in, stay inside a while
// and come back out (see walker()).
const GRAPHS = {
  web: {w: 1568, h: 1100, size: 52, speed: 38, doors: 'AD D SD', nodes: {
    W1: [7, 24.5], W2: [12, 28.5], W3: [18, 31.5], W4: [28, 35], P: [34, 37.5], A: [40, 37], AD: [41, 30], B: [47, 38],
    C1: [51, 33.5], C2: [55.5, 27.5], C3: [53, 22.5], CT: [52, 18.5], D: [61.5, 22], U1: [56, 34.5], U2: [62.5, 35],
    M1: [70, 40], S1: [74, 38.3], G: [78, 37], SD: [78.5, 34], M2: [71, 46], M3: [70, 51.5],
    R1: [42, 39.5], R2: [48, 43.3], R3: [55, 45.8], R4: [62, 48.4], H: [74, 56], I: [79, 61.5], J: [84, 68], K: [83, 80], L: [80, 93]},
    edges: 'W1-W2 W2-W3 W3-W4 W4-P P-A A-AD A-B A-R1 B-R1 B-C1 C1-U1 C1-C2 C2-C3 C3-CT C3-D U1-U2 U2-M1 M1-S1 S1-G G-SD M1-M2 M2-M3 R1-R2 R2-R3 R3-R4 R4-M3 M3-H H-I I-J J-K K-L'},
  touch: {w: 1024, h: 1536, size: 60, speed: 30, doors: 'AD LD SD', nodes: {
    a: [44, 58.5], b: [53, 58], AD: [44, 53.5], c1: [61, 51], c2: [72, 49], c3: [88, 44], c4: [84, 38.5], L: [74, 37.5], LD: [76, 35], c5: [93, 40.5],
    m1: [41, 64], r1: [27, 66], r2: [18, 72], r3: [6, 78], m2: [50, 71], m3: [64, 76], s: [70, 71], SD: [86, 68.5], m4: [80, 79.5], m5: [92, 80]},
    edges: 'a-b a-AD b-c1 c1-c2 c2-c3 c3-c4 c4-L L-LD c3-c5 a-m1 b-m1 m1-r1 r1-r2 r2-r3 m1-m2 m2-m3 m3-s s-SD m3-m4 m4-m5'},
};
for (const g of Object.values(GRAPHS)) {
  g.ids = Object.keys(g.nodes); g.next = Object.fromEntries(g.ids.map(id => [id, []]));
  for (const e of g.edges.split(' ')) { const [a, b] = e.split('-'); g.next[a].push(b); g.next[b].push(a); }
  g.doors = new Set(g.doors.split(' ')); g.starts = g.ids.filter(id => !g.doors.has(id));
}
// Seeded random numbers (mulberry32): the same seed gives the same walk and colour on every screen.
function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// One visitor's walk: rest at a node, walk to a neighbour (rarely straight back), rest again. `at(time)` gives the
// position in artwork pixels; it only ever moves forward through the plan, so replaying from the join time is cheap.
// Doors: walking to a door ends exactly on it and the figure shrinks away over the last stretch (going in); the rest
// there is spent inside (`shown` 0, 5-15 s), then the figure grows back out on the way to the only neighbour.
const DOOR_FADE = 700;
function walker(graph, seed, since) {
  const r = random(seed), px = id => [graph.nodes[id][0] / 100 * graph.w, graph.nodes[id][1] / 100 * graph.h];
  // Each stop is a little away from the path node (a different spot every time), so people standing at the same
  // corner spread out instead of piling up. Doors are exact.
  const spot = id => graph.doors.has(id) ? [0, 0] : [(r() - .5) * graph.size * 2.4, (r() - .5) * graph.size * 1.1];
  const pace = .8 + r() * .45;
  let from = graph.starts[Math.floor(r() * graph.starts.length)], prev = null, to = from, t0 = since, t1 = since, rest = since + r() * 4000;
  let offFrom = spot(from), offTo = offFrom;
  function plan() {
    const options = graph.next[from].filter(n => n !== prev || graph.next[from].length === 1);
    to = options[Math.floor(r() * options.length)]; offTo = spot(to);
    const [ax, ay] = px(from), [bx, by] = px(to);
    t0 = rest; t1 = t0 + Math.hypot(bx + offTo[0] - ax - offFrom[0], by + offTo[1] - ay - offFrom[1]) / (graph.speed * pace) * 1000;
    rest = t1 + (graph.doors.has(to) ? 5000 + r() * 10000 : r() < .18 ? 7000 + r() * 9000 : 900 + r() * 3800);
  }
  plan();
  return {at(now) {
    while (now >= rest) { prev = from; from = to; offFrom = offTo; plan(); }
    const [ax, ay] = px(from), [bx, by] = px(to), k = Math.max(0, Math.min(1, (now - t0) / (t1 - t0))), e = k * k * (3 - 2 * k);
    const sx = ax + offFrom[0], sy = ay + offFrom[1], dx = bx + offTo[0] - sx, dy = by + offTo[1] - sy;
    let shown = 1;
    if (graph.doors.has(to)) shown = Math.min(shown, Math.max(0, (t1 - now) / DOOR_FADE));     // going in (0 while inside)
    if (graph.doors.has(from)) shown = Math.min(shown, Math.max(0, (now - t0) / DOOR_FADE));   // coming out
    return {x: sx + dx * e, y: sy + dy * e, moving: shown > 0 && now > t0 && now < t1, heading: Math.atan2(-dx,-dy), shown};
  }};
}
// Each person's own colour, the same on every screen (from the seed): any hue, soft and bright like the reference.
const colourOf = seed => { const r = random(seed ^ 0x5bd1e995); return new T.Color().setHSL(r(), .72 + r() * .2, .47 + r() * .07); };
const cssColour = seed => '#' + colourOf(seed).getHexString();

// A tiny studio for reflections: a bright soft box above-left and a cool sky, for the soft plastic shine.
function studio(renderer) {
  const room = new T.Scene(), sky = new T.Mesh(new T.SphereGeometry(10, 24, 12), new T.MeshBasicMaterial({side: T.BackSide, vertexColors: true}));
  const pos = sky.geometry.attributes.position, colors = [];
  for (let i = 0; i < pos.count; i++) { const k = (pos.getY(i) / 10 + 1) / 2; colors.push(.2 + .6 * k, .2 + .6 * k, .24 + .62 * k); }
  sky.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); room.add(sky);
  for (const [x, y, z, w, h, c] of [[-4, 6, 5, 6, 3, 4], [6, 2, 4, 3, 5, 1.2]]) {
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(c, c, c), side: T.DoubleSide}));
    panel.position.set(x, y, z); panel.lookAt(0, 0, 0); room.add(panel);
  }
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(room, .04).texture; pm.dispose();
  return env;
}

const BOT_NAMES = ['민턴러', '셔틀콕왕', '스매시장인', '헤어핀요정', '클리어맨', '드롭의신', '네트지기', '강변러너', '배드민턴초보', '라켓수집가',
  '점프스매시', '수비달인', '푸시킹', '언더마스터', '코트위바람', '새벽운동', '퇴근후한판', '주말선수', '드라이브왕', '복식파트너'];
const BOT_LINES = ['안녕하세요! 저는 시뮬레이션 유저예요 🙂', '오늘 날씨 좋네요. 한 판 하실래요? (시뮬레이션)', '스매시 연습 중이에요!', '레슨장 가보셨어요?'];

const css = `
.live-layer{position:absolute;left:0;top:0;pointer-events:none;z-index:2}
.portrait-park>button{z-index:3}
.live-layer canvas{position:absolute;inset:0;width:100%;height:100%}
.live-layer .live-hit{position:absolute;left:0;top:0;display:block;pointer-events:auto;margin:0;border:0;padding:0;min-height:0;background:none;box-shadow:none;cursor:pointer;border-radius:40% 40% 30% 30%;-webkit-tap-highlight-color:transparent;will-change:transform}
.live-layer .live-hit:focus-visible{outline:2px solid #ffe3a5;outline-offset:2px}
.live-name{position:absolute;left:0;top:0;pointer-events:none;font:800 11px/1.2 var(--font,sans-serif);color:#fff;white-space:nowrap;text-shadow:0 1px 3px #000c,0 0 2px #000;will-change:transform}
.live-name.me{color:#9ff5dc}
.live-layer.narrow .live-name:not(.me){display:none}
.live-bubble{position:absolute;left:0;top:0;max-width:180px;padding:5px 9px;border-radius:12px;background:#fffdf3;color:#24304a;font:700 12px/1.35 var(--font,sans-serif);box-shadow:0 3px 10px #0005;pointer-events:none;white-space:normal;word-break:keep-all;will-change:transform}
.live-bubble::after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:#fffdf3}
.live-tip,.live-menu,.live-card,.live-chat,.live-ask{position:fixed;z-index:60;color:#fff;font-family:var(--font,sans-serif);background:linear-gradient(160deg,#21304aee,#161c30f2);border:1px solid #ffe3a566;border-radius:14px;box-shadow:0 10px 28px #0008;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.live-tip{left:0;top:0;pointer-events:none;padding:9px 12px;min-width:160px}
.live-tip .who,.live-card .who,.live-menu .who,.live-ask .who{display:flex;align-items:center;gap:11px;justify-content:center}
.live-menu .who{justify-content:flex-start}
.live-tip .who{justify-content:flex-start}
.live-tip b,.live-card b{font-size:15px}
.live-tip small,.live-card small{display:block;color:#c9d6e8;font-size:12px;margin-top:3px}
.live-tier{display:inline-block;padding:2px 8px;border-radius:99px;background:#ffe3a5;color:#3a2a10;font-weight:800;font-size:12px;line-height:1.2}
.live-gauge{height:6px;border-radius:9px;background:#ffffff22;margin-top:6px;overflow:hidden}.live-gauge i{display:block;height:100%;background:linear-gradient(90deg,#7af0d0,#ffe3a5)}
.live-menu{left:0;top:0;display:grid;gap:4px;padding:8px;min-width:170px}
.live-menu header{display:flex;align-items:center;gap:7px;padding:2px 6px 6px;font-weight:800;font-size:14px;border-bottom:1px solid #ffffff22;margin-bottom:2px}
.live-menu button,.live-chat button,.live-ask button,.live-card button{min-height:40px;padding:8px 12px;border:0;border-radius:10px;background:#ffffff14;color:#fff;font:700 14px var(--font,sans-serif);text-align:left;cursor:pointer}
.live-menu button:hover,.live-menu button:focus-visible{background:#ffe3a533}
.live-card{left:50%;top:50%;transform:translate(-50%,-50%);padding:18px 20px;min-width:250px;text-align:center}
.live-card .live-avatar{width:64px;height:64px;margin:0 auto 8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff9,transparent 30%),var(--c,#3b6fd6);box-shadow:0 6px 16px #0006}
.live-card dl{display:grid;grid-template-columns:auto auto;gap:4px 14px;margin:12px 0;text-align:left;font-size:13px}.live-card dt{color:#c9d6e8}.live-card dd{margin:0;font-weight:800;text-align:right}
.live-card .row{display:flex;gap:6px;justify-content:center}
/* 12-06 (user): the chat sits in the bottom-right corner (the LAB notes button moved to the bottom-left). */
.live-chat{right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:min(360px,calc(100vw - 24px));padding:10px;display:grid;gap:8px}
.live-chat header{display:flex;justify-content:space-between;align-items:center;font-weight:800}.live-chat header button{min-height:32px;padding:4px 10px}
.live-log{max-height:150px;overflow:auto;display:grid;gap:4px;font-size:13px}
.live-log p{margin:0;padding:5px 9px;border-radius:10px;background:#ffffff14;justify-self:start;max-width:85%}.live-log p.mine{justify-self:end;background:#7af0d033}
.live-chat form{display:flex;gap:6px}.live-chat input{flex:1;min-width:0;min-height:40px;padding:0 10px;border-radius:10px;border:1px solid #ffffff33;background:#0006;color:#fff;font:600 14px var(--font,sans-serif)}
.live-chat form button{background:#ffe3a5;color:#3a2a10;text-align:center}
.live-ask{left:50%;top:max(70px,12vh);transform:translateX(-50%);padding:14px 16px;display:grid;gap:10px;text-align:center;width:min(320px,calc(100vw - 24px))}
.live-ask .row{display:flex;gap:8px;justify-content:center}.live-ask .ok{background:#ffe3a5;color:#3a2a10}
.live-note{position:fixed;left:50%;top:max(70px,12vh);transform:translateX(-50%);z-index:61;padding:9px 14px;border-radius:99px;background:#161c30f0;color:#fff;font:700 13px var(--font,sans-serif);box-shadow:0 6px 18px #0007;cursor:pointer;max-width:calc(100vw - 24px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };

// hooks: {me(), tierName(i), scene(), friendMatch(code|null), openMyProfile(), counter(n)}
export function startLive(hooks) {
  document.head.append(el('style', '', css));
  const people = new Map();      // id -> {person, walk:{web,touch}, hit, name, bubble, colour}
  let myId = null, myChannel = 1, fullRetries = 0, offset = 0, ws = null, retry = 0, replyTo = null, chatWith = null;
  const logs = new Map();        // id -> [{mine, text}]

  /* ───── 3D layer: one renderer, moved between the desktop park and the phone park ───── */
  const renderer = new T.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene3 = new T.Scene(), camera = new T.OrthographicCamera(0, 1, 0, -1, -4000, 4000);
  camera.position.z = 2000;
  scene3.environment = studio(renderer);
  scene3.add(new T.HemisphereLight(0xfff6e8, 0x40384c, .7));
  const key = new T.DirectionalLight(0xfff0d8, 1.5); key.position.set(-.5, 1, .9); scene3.add(key);
  const rim = new T.DirectionalLight(0xbfe4ff, .6); rim.position.set(.8, .5, -.5); scene3.add(rim);
  const CAP = 256;
  let minis;
  loadMiniatures(CAP,scene3).then(model=>{minis=model;}).catch(error=>console.error('공원 선수 모델',error));
  const shadows = new T.InstancedMesh(new T.CircleGeometry(.5, 28), new T.MeshBasicMaterial({color: 0x0a1020, transparent: true, opacity: .26, depthWrite: false}), CAP);
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shadows.count=0;shadows.frustumCulled=false;
  const ring = new T.Mesh(new T.TorusGeometry(.56, .045, 8, 48), new T.MeshBasicMaterial({color: 0x7af0d0})); ring.visible = false;
  scene3.add(shadows,ring);
  const layers = {web: el('div', 'live-layer'), touch: el('div', 'live-layer narrow')};   // the narrow phone park shows only my own name tag
  document.getElementById('park-cam').append(layers.web);
  document.querySelector('.portrait-park').append(layers.touch);
  const portrait = matchMedia('(orientation:portrait) and (max-width:1024px)');
  const mode = () => portrait.matches ? 'touch' : 'web';
  // Where the artwork sits in its layer: desktop - the image spans the park width; phone - the art spans the width,
  // fixed to the bottom (12-08, park.css .portrait-park; the continued sky above is not part of the path graph);
  // a PC window made narrow and upright keeps the older `cover` placement.
  // Measured only when the window changes, never per frame.
  let view = null;
  function measure() {
    const m = mode(), g = GRAPHS[m], layer = layers[m];
    let w, h, s, ox = 0, oy = 0;
    if (m === 'web') { w = document.getElementById('park-cam').clientWidth; h = w * g.h / g.w; s = w / g.w; }
    else {
      const box = layer.parentElement; w = box.clientWidth; h = box.clientHeight;
      if (document.documentElement.dataset.device === 'touch') { s = w / g.w; oy = h - g.h * s; }
      else { s = Math.max(w / g.w, h / g.h); ox = (w - g.w * s) / 2; oy = (h - g.h * s) / 2; }   // PC window made narrow: cover
    }
    view = {m, g, layer, w, h, s, ox, oy};
    if (!w || !h) return;
    layer.style.width = w + 'px'; layer.style.height = h + 'px';
    if (renderer.domElement.parentElement !== layer) layer.prepend(renderer.domElement);
    for (const v of people.values()) for (const n of [v.hit, v.name, v.bubble]) if (n && n.parentElement !== layer) layer.append(n);
    renderer.setSize(w, h, false);
    camera.right = w; camera.bottom = -h; camera.updateProjectionMatrix();
    for (const v of people.values()) v.box = null;
  }
  addEventListener('resize', () => { view = null; });
  portrait.addEventListener?.('change', () => { view = null; });

  /* ───── people ───── */
  function add(person) {
    if (people.has(person.id)) return;
    const mine = person.id === myId;
    const hit = el('button', 'live-hit'); hit.type = 'button'; hit.setAttribute('aria-label', person.name + (mine ? ' (나)' : '') + ' 프로필');
    // 12-07 (user): my own label is just my name - the "(나)" stays in the hover card and the button label.
    const name = el('span', 'live-name' + (mine ? ' me' : ''), esc(person.name));
    const v = {person, mine, hit, name, bubble: null, colour: colourOf(person.seed), walk: {web: walker(GRAPHS.web, person.seed, person.since), touch: walker(GRAPHS.touch, person.seed, person.since)}};
    hit.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(v); });
    hit.addEventListener('pointerleave', hideTip);
    hit.addEventListener('focus', () => showTip(v)); hit.addEventListener('blur', hideTip);
    hit.addEventListener('click', e => { e.stopPropagation(); hideTip(); mine ? hooks.openMyProfile() : openMenu(v); });
    if (view?.layer) view.layer.append(hit, name);
    people.set(person.id, v);
    hooks.counter?.(people.size, myChannel);
  }
  function remove(id) {
    const v = people.get(id); if (!v) return;
    v.hit.remove(); v.name.remove(); v.bubble?.remove(); people.delete(id);
    if (menu?.v === v) closeMenu();
    if (tip?.v === v) hideTip();
    hooks.counter?.(people.size, myChannel);
  }

  /* ───── each frame ───── */
  const M = new T.Matrix4(), S = new T.Matrix4(), TILT = new T.Matrix4().makeRotationX(.42), FLAT = new T.Matrix4().makeRotationX(-Math.PI / 2);
  const LIFT = new T.Matrix4(), TURN = new T.Matrix4(), SH = new T.Matrix4();
  const myShirt = new T.Color();let lastTick=performance.now()/1000, rafActive = false;
  const lobbyEl = document.getElementById('lobby');
  const shouldRun = () => hooks.scene() === 'lobby' && !document.hidden && !document.body.classList.contains('lobby-paused');
  function wakeLive() {
    if (rafActive || !shouldRun()) return;
    rafActive = true;
    lastTick = performance.now() / 1000;
    requestAnimationFrame(tick);
  }
  function tick() {
    if (!shouldRun()) { rafActive = false; return; }
    requestAnimationFrame(tick);
    if (!view) measure();
    const f = view; if (!f.w || !f.h) return;
    const now = Date.now() + offset, t = performance.now() / 1000;
    const dt=Math.min(.1,Math.max(0,t-lastTick));lastTick=t;
    myShirt.set(uniformById(hooks.me().equip?.uniform).jersey);
    let i = 0; ring.visible = false;
    for (const v of people.values()) {
      if (i >= CAP) break;
      const p = v.walk[f.m].at(now), x = f.ox + p.x * f.s, y = f.oy + p.y * f.s;
      // Inside a building: nothing drawn, labels and the click target hidden (toggled only when it changes).
      const inside = p.shown <= .02;
      if (v.inside !== inside) { v.inside = inside; for (const n of [v.hit, v.name, v.bubble]) if (n) n.style.visibility = inside ? 'hidden' : ''; }
      if (inside) continue;
      const depth=.72+.5*(p.y/f.g.h), sz=f.g.size*f.s*depth*.41*(.3+.7*p.shown), phase=v.person.seed%628/100;
      const fade = p.shown < 1 ? p.shown.toFixed(2) : ''; if (v.fade !== fade) { v.fade = fade; v.name.style.opacity = fade; }
      v.heading??=p.heading;
      const turn=p.heading-v.heading;
      v.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-8*dt));
      v.walkWeight=(v.walkWeight??0)+((p.moving?1:0)-(v.walkWeight??0))*(1-Math.exp(-10*dt));
      const step=Math.sin(t*7+phase)*v.walkWeight;
      M.makeTranslation(x,-y,y);S.makeScale(sz,sz,sz*.3);M.multiply(S).multiply(TILT);
      SH.copy(M).multiply(FLAT).multiply(S.makeScale(.84,.49,1));
      shadows.setMatrixAt(i,SH);
      M.multiply(LIFT.makeTranslation(0,.012+Math.abs(step)*.032,0)).multiply(TURN.makeRotationY(v.heading));
      minis?.place(i,M,step*.34,v.mine?myShirt:v.colour);
      if (v.mine) { ring.visible = true; ring.position.set(x, -y, y); ring.scale.set(sz*.8, sz*.8, sz*.24); ring.rotation.set(.42 - Math.PI / 2, 0, 0); }
      // Labels: transform only (no layout), sizes updated only when they change noticeably.
      const bw = Math.max(24,Math.round(sz * 1.25)), bh = Math.max(28,Math.round(sz * 1.68));
      if (v.box !== bw) { v.box = bw; v.hit.style.width = bw + 'px'; v.hit.style.height = bh + 'px'; }
      v.hit.style.transform = `translate3d(${(x - bw / 2).toFixed(1)}px,${(y - bh + sz * .12).toFixed(1)}px,0)`;
      const z = Math.round(y); if (v.z !== z) { v.z = z; v.hit.style.zIndex = v.name.style.zIndex = z; }
      const top = y - sz * 1.64;
      v.name.style.transform = `translate3d(${x.toFixed(1)}px,${top.toFixed(1)}px,0) translate(-50%,-100%)`;
      if (v.bubble) v.bubble.style.transform = `translate3d(${x.toFixed(1)}px,${(top - 16).toFixed(1)}px,0) translate(-50%,-100%)`;
      v.at = {x, y: top};
      i++;
    }
    minis?.update(i);shadows.count=i;shadows.instanceMatrix.needsUpdate=true;
    renderer.render(scene3, camera);
    if (tip?.v) follow(tip.node, tip.v);
    if (menu?.v) follow(menu.node, menu.v);
  }
  if (lobbyEl) new MutationObserver(wakeLive).observe(lobbyEl, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(wakeLive).observe(document.body, {attributes: true, attributeFilter: ['class']});
  document.addEventListener('visibilitychange', wakeLive);
  wakeLive();
  // Floating panels follow their person; the layer's page position is read once per frame only while one is open.
  function follow(node, v) {
    if (!v.at || !view) return;
    const r = view.layer.getBoundingClientRect();
    node.style.transform = `translate3d(${(r.left + v.at.x).toFixed(1)}px,${(r.top + v.at.y - 6).toFixed(1)}px,0) translate(-50%,-100%)`;
  }

  /* ───── hover profile, menu, profile card ───── */
  const record = p => p.games ? `${p.games}전 ${p.wins}승 · 승률 ${Math.round(p.wins / p.games * 100)}%` : '기록 없음';
  const device = p => p.device === 'touch' ? '모바일' : '웹';
  // 12-11: the park shows the ranking tier (tournament games). Guests have none: 손님, no points.
  const ranked = p => p.bot || p.account;
  const who = p => `<span class="who"><b>${esc(p.name)}${p.id === myId ? ' (나)' : ''}</b><span class="live-tier tier-fx" data-tier="${ranked(p) ? p.tier : 0}">${esc(ranked(p) ? hooks.tierName(p.tier) : '손님')}</span></span>`;
  const points = p => ranked(p) ? `랭킹 ${p.points}/100P` : '랭킹 없음';
  let tip = null, menu = null, card = null;
  function showTip(v) {
    hideTip();
    const p = v.person, node = el('div', 'live-tip', `${who(p)}<small>${points(p)} · ${record(p)}</small><small>${device(p)}에서 접속 · ${p.bot ? '시뮬레이션' : p.account ? '계정' : '게스트'}</small><div class="live-gauge"><i style="width:${p.points}%"></i></div>`);
    document.body.append(node); tip = {node, v}; follow(node, v);
  }
  function hideTip() { tip?.node.remove(); tip = null; }
  function openMenu(v) {
    closeMenu();
    const node = el('div', 'live-menu', `<header>${who(v.person)}</header><button data-a="chat">💬 대화하기</button><button data-a="duel">🏸 대결 신청 <small>(단식 15점)</small></button><button data-a="card">🪪 프로필 보기</button>`);
    node.setAttribute('role', 'menu');
    node.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; closeMenu(); if (a === 'chat') openChat(v.person.id); if (a === 'duel') challenge(v.person.id); if (a === 'card') openCard(v.person); };
    document.body.append(node); menu = {node, v}; follow(node, v);
    node.querySelector('button').focus();
  }
  function closeMenu() { menu?.node.remove(); menu = null; }
  function openCard(p) {
    card?.remove();
    card = el('div', 'live-card', `<div class="live-avatar" style="--c:${cssColour(p.seed)}"></div>${who(p)}
      <div class="live-gauge"><i style="width:${ranked(p) ? p.points : 0}%"></i></div><small>${points(p)}</small>
      <dl><dt>전적</dt><dd>${p.games ? p.games + '전 ' + p.wins + '승' : '기록 없음'}</dd><dt>승률</dt><dd>${p.games ? Math.round(p.wins / p.games * 100) + '%' : '—'}</dd><dt>접속</dt><dd>${device(p)} · ${Math.max(1, Math.round((Date.now() + offset - p.since) / 60000))}분째</dd><dt>계정</dt><dd>${p.bot ? '시뮬레이션' : p.account ? '로그인' : '게스트'}</dd></dl>
      <div class="row">${p.id === myId ? '' : '<button data-a="chat">대화하기</button><button data-a="duel">대결 신청</button>'}<button data-a="close">닫기</button></div>`);
    card.setAttribute('role', 'dialog');
    card.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; card.remove(); card = null; if (a === 'chat') openChat(p.id); if (a === 'duel') challenge(p.id); };
    document.body.append(card); card.querySelector('button').focus();
  }
  addEventListener('pointerdown', e => { if (menu && !menu.node.contains(e.target)) closeMenu(); if (card && !card.contains(e.target)) { card.remove(); card = null; } }, true);
  addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (menu || card || chat) { e.stopImmediatePropagation(); closeMenu(); card?.remove(); card = null; closeChat(); } }, true);

  /* ───── chat ───── */
  let chat = null;
  function bubble(id, text) {
    const v = people.get(id); if (!v) return;
    v.bubble?.remove(); clearTimeout(v.bubbleTimer);
    v.bubble = el('div', 'live-bubble'); v.bubble.textContent = text;
    v.bubble.style.zIndex = 5000; if (v.inside) v.bubble.style.visibility = 'hidden';
    (view?.layer || layers[mode()]).append(v.bubble);
    v.bubbleTimer = setTimeout(() => { v.bubble?.remove(); v.bubble = null; }, 5000);
  }
  function paintLog() {
    if (!chat) return;
    const box = chat.querySelector('.live-log');
    box.innerHTML = (logs.get(chatWith) || []).map(m => `<p class="${m.mine ? 'mine' : ''}">${esc(m.text)}</p>`).join('') || '<small style="color:#c9d6e8">인사를 건네 보세요.</small>';
    box.scrollTop = box.scrollHeight;
  }
  function openChat(id) {
    const v = people.get(id); if (!v) return;
    closeChat(); chatWith = id;
    chat = el('div', 'live-chat', `<header><span>💬 ${esc(v.person.name)}</span><button type="button" aria-label="대화 닫기">닫기</button></header><div class="live-log" aria-live="polite"></div><form><input maxlength="80" placeholder="메시지 입력 (80자)" aria-label="메시지" enterkeyhint="send"><button>보내기</button></form>`);
    chat.querySelector('header button').onclick = closeChat;
    chat.querySelector('form').onsubmit = e => {
      e.preventDefault(); const input = chat.querySelector('input'), text = input.value.trim(); if (!text) return;
      input.value = '';
      if (people.get(chatWith)?.person.bot) return botChat(chatWith, text);
      send({t: 'chat', to: chatWith, text});
    };
    chat.addEventListener('keydown', e => e.stopPropagation());
    document.body.append(chat); paintLog(); chat.querySelector('input').focus();
  }
  function closeChat() { chat?.remove(); chat = null; chatWith = null; }
  function logLine(other, mine, text) {
    if (!logs.has(other)) logs.set(other, []);
    const log = logs.get(other); log.push({mine, text}); log.splice(0, log.length - 40);
  }
  let noteTimer = 0;
  function note(text, onClick) {
    document.querySelector('.live-note')?.remove(); clearTimeout(noteTimer);
    const n = el('div', 'live-note'); n.textContent = text; n.setAttribute('role', 'status');
    if (onClick) n.onclick = () => { n.remove(); onClick(); };
    document.body.append(n); noteTimer = setTimeout(() => n.remove(), 4500);
  }
  function receiveChat(from, to, text) {
    const mine = from === myId, other = mine ? to : from;
    logLine(other, mine, text); bubble(from, text);
    if (chatWith === other) paintLog();
    else if (!mine) note(`💬 ${people.get(from)?.person.name}: ${text}`, () => openChat(from));
  }

  /* ───── challenge ───── */
  let ask = null;
  function challenge(id) {
    if (hooks.scene() === 'match') return;
    const v = people.get(id);
    if (v?.person.bot) return note(v.person.name + '님은 시뮬레이션 유저라 대결할 수 없습니다.');
    send({t: 'challenge', to: id});
    note(v?.person.name + '님에게 단식 대결을 신청했습니다. 응답을 기다리는 중…');
  }
  function incomingChallenge(from) {
    const v = people.get(from); if (!v) return;
    if (hooks.scene() === 'match' || ask) return send({t: 'reply', to: from, ok: false, busy: true});
    ask = el('div', 'live-ask', `${who(v.person)}<span>단식 15점 대결 신청이 왔습니다.</span><div class="row"><button class="ok">수락</button><button>거절</button></div>`);
    ask.setAttribute('role', 'alertdialog');
    const answer = ok => {
      ask?.remove(); ask = null; clearTimeout(timer);
      if (!ok) return send({t: 'reply', to: from, ok: false});
      // The one who accepts opens the friend room; its code goes back to the challenger as soon as the room exists.
      replyTo = from; hooks.friendMatch(null);
    };
    const [yes, no] = ask.querySelectorAll('button'); yes.onclick = () => answer(true); no.onclick = () => answer(false);
    const timer = setTimeout(() => answer(false), 20000);
    document.body.append(ask); yes.focus();
  }

  /* ───── simulation visitors (this screen only) ───── */
  const params = new URLSearchParams(location.search), dev = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);
  const botCount = Math.max(0, Math.min(60, params.has('bots') ? Number(params.get('bots')) || 0 : dev ? 14 : 0));
  function addBots() {
    for (let k = 0; k < botCount; k++) {
      const r = random(k * 7919 + 17), games = Math.floor(r() * 60);
      add({id: 'bot' + k, bot: true, name: BOT_NAMES[k % BOT_NAMES.length] + (k >= BOT_NAMES.length ? k : ''), account: true, tier: Math.floor(r() * 6),
        points: Math.round(r() * 95), games, wins: Math.floor(games * (.3 + r() * .4)), device: r() < .45 ? 'touch' : 'web', seed: Math.floor(r() * 2 ** 31), since: Date.now() + offset - Math.floor(r() * 1800000)});
    }
  }
  function botChat(id, text) {
    receiveChat(myId, id, text);
    setTimeout(() => receiveChat(id, myId, BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)]), 900 + Math.random() * 900);
  }
  // Pretend visitors say something now and then, so the simulation shows the speech bubbles too.
  if (botCount) setInterval(() => {
    if (hooks.scene() !== 'lobby' || document.hidden) return;
    const bots = [...people.values()].filter(v => v.person.bot);
    const v = bots[Math.floor(Math.random() * bots.length)];
    if (v) bubble(v.person.id, ['안녕하세요!', '한 판 할 사람~', '오늘도 스매시!', '레슨 가요', '🏸'][Math.floor(Math.random() * 5)]);
  }, 6000);

  /* ───── connection ───── */
  function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }
  // connecting: an enter request is on its way. redo: my identity changed (login, logout) - drop this connection
  // and enter again at once with the new name and standing, not after the back-off.
  let connecting = false, redo = false;
  async function connect() {
    if (connecting) return;
    connecting = true;
    try {
      const me = hooks.me();
      // 12-08: a request that hangs (half-dead network) is given up after 10 s and retried with the back-off.
      const res = await fetch('/api/park/enter', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: me.name === '게스트' ? '' : me.name}), signal: AbortSignal.timeout?.(10000)});
      if (!res.ok) throw Error(res.status);
      const info = await res.json();
      myChannel = info.channel || 1;
      const q = new URLSearchParams({t: info.ticket, device: matchMedia('(pointer:coarse)').matches ? 'touch' : 'web', rank: me.tier, points: me.points, games: me.games || 0, wins: me.wins || 0});
      ws = new WebSocket(info.ws + '?' + q);
    } catch { connecting = false; redo = false; return later(); }   // the retry reads the new identity anyway
    connecting = false;
    // 12-06: a connection that stops answering pings (a phone that slept, a dead Wi-Fi) is closed and reopened.
    let heard = Date.now();
    const ping = setInterval(() => { if (ws?.readyState !== 1) return; if (Date.now() - heard > 60000) return ws.close(); ws.send('ping'); }, 25000);
    ws.onmessage = e => {
      heard = Date.now();
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') {
        retry = 0; fullRetries = 0; myId = m.id; myChannel = m.channel || myChannel || 1; offset = m.now - Date.now();
        for (const [id, v] of [...people]) if (!v.person.bot) remove(id);
        for (const p of m.people) add(p);
        hooks.counter?.(people.size, myChannel);
      }
      // Proposal C (12-12): if this channel filled up between /api/park/enter and the WS upgrade, immediately re-enter
      // to be placed into the next open channel instead of waiting on reconnect back-off.
      if (m.t === 'full' && fullRetries < 3) { fullRetries++; redo = true; }
      if (m.t === 'join') add(m.person);
      if (m.t === 'leave') remove(m.id);
      if (m.t === 'chat') receiveChat(m.from, m.to, m.text);
      if (m.t === 'challenge') incomingChallenge(m.from);
      if (m.t === 'reply') {
        const name = people.get(m.from)?.person.name || '상대';
        if (m.ok && m.code) { note(name + '님이 수락했습니다. 친구 대전 방으로 이동합니다.'); hooks.friendMatch(m.code); }
        else note(name + (m.busy ? '님은 지금 경기 중입니다.' : '님이 대결을 거절했습니다.'));
      }
      if (m.t === 'slow') note('잠시 후 다시 보내 주세요.');
    };
    ws.onclose = () => { clearInterval(ping); ws = null; if (redo) { redo = false; retry = 0; connect(); } else if (!away) later(); };
    lastHeard = () => heard;
    // Asked to re-enter while this one was being opened: it still carries the old name.
    if (redo) ws.close();
  }
  function rejoin() {
    redo = true;
    if (ws) ws.close();
    else if (!connecting) { redo = false; clearTimeout(again); again = null; retry = 0; connect(); }
  }
  let again = null;
  function later() { clearTimeout(again); again = setTimeout(connect, Math.min(30000, 2000 * 2 ** retry++)); }
  // Back online or back to the tab while disconnected: reconnect now rather than at the end of the back-off.
  const hurry = () => { if (!ws && again && document.visibilityState !== 'hidden') { clearTimeout(again); again = null; retry = 0; connect(); } };
  addEventListener('online', hurry); document.addEventListener('visibilitychange', hurry);
  // 12-08 (phones / app): hidden for 30 s (app in the background, screen off, another tab) - leave the park, so others
  // do not see a walker who is not there and the phone keeps no socket open. Coming back enters again at once; a
  // socket that went quiet while hidden (a phone that slept) is replaced rather than waited on for its 60 s ping.
  let away = false, awayTimer = null, lastHeard = () => Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(awayTimer);
      awayTimer = setTimeout(() => { away = true; clearTimeout(again); again = null; if (ws) ws.close(); }, 30000);
      return;
    }
    clearTimeout(awayTimer);
    if (away) { away = false; retry = 0; if (!ws && !connecting) connect(); return; }
    if (ws?.readyState === 1 && Date.now() - lastHeard() > 30000) ws.close();   // onclose reconnects with the back-off from 2 s
  });
  addBots();
  connect();

  return {
    // The friend room the accepter opened now has a code: send it to the challenger.
    roomCode(code) { if (replyTo && /^[A-Z0-9]{5}$/.test(code || '')) { send({t: 'reply', to: replyTo, ok: true, code}); replyTo = null; } },
    get count() { return people.size; },
    rejoin,
  };
}
