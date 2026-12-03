// Pure decision rules for the doubles athletes. No three.js here so the rules can be
// tested in Node. Coordinates are the simulation's metres: x across the court,
// y along it (near team y<0), z height. "local" means the athlete's own frame:
// forward = toward the net, right = racket side of a right-handed player.

export const GROUND_ANKLE = 0.083;          // ankle height of a planted foot in the rig
export const STRING_CENTRE = 0.47;          // racket node origin -> string-bed centre (m)
// Share of the little-finger -> index line in the seated handle direction (rest: clip shaft).
export const GRIP_TILT = 0;
// Racket on the wrist joint (user sketch 2026-11-28): shaft line through the wrist joint and the
// curled fingers. GRIP_BUTT = racket origin (handle middle) distance from the joint; null keeps the
// seated grip's wrist -> string-bed distance (about 4.6 cm: the butt cap ends just inside the wrist).
// Off in the game until the modeling upgrade is finished (user 2026-11-29: do not apply unfinished modeling).
export const GRIP_THROUGH_WRIST = false;
export const GRIP_BUTT = null;
// High backhand overheads: the hand slides down the handle by this much (m) so the strings still reach.
export const BACKHAND_SLIDE = .09;
export const BACKHAND_SLIDE_CLIPS = ['back-drop', 'back-smash', 'back-cut'];
// Handshake-grip details (user blueprint): index spread like a trigger, slight ulnar deviation (rad).
export const GRIP_DETAIL = {indexSpread: .22, ulnar: .17, thumbOpen: .12, thumbSpread: -.4};
// Cut slice roll at contact (rad) and maximum shaft-flex tilt (rad).
export const CUT_SLICE = .45;
export const SHAFT_FLEX = .07;
// Smallest elbow bend the reach keeps in the blueprint overheads (rad, about 20 deg).
export const REACH_MIN_ELBOW = .35;
// Clips whose authored racket direction comes from the user's blueprint drawings (ready stance and the
// overhead t1-t4 stages; clear = drop = smash = cut posture).
export const BLUEPRINT_RACKET = ['smash', 'high-clear', 'flat-clear', 'drop', 'cut', 'jump-smash'];

// Game clip library. Only clips with a measured racket-speed peak are used for
// strokes; the photo "sequence-*" interpolations are excluded (contact 0/1, <8 m/s).
export const STROKES = {
  smash:   {fore: ['smash'], jump: ['jump-smash'], back: ['back-smash'], family: 'overhead'},
  // Forehand clears use high-clear, which carries the user's reference loading pose (2026-11-28).
  clear:   {fore: ['high-clear'], low: ['flat-clear'], back: ['back-drop'], family: 'overhead'},
  drop:    {fore: ['drop'], back: ['back-drop'], family: 'overhead'},
  slice:   {fore: ['cut'], back: ['back-cut'], family: 'overhead'},
  drive:   {fore: ['drive'], back: ['back-drive'], highBack: ['capture-drive-1', 'capture-drive-2', 'capture-drive-3'], overhead: ['flat-clear'], family: 'mid'},
  block:   {fore: ['defence'], back: ['back-defence'], family: 'low'},
  lift:    {fore: ['under'], back: ['back-under'], family: 'net-low'},
  net:     {fore: ['hairpin'], back: ['back-hairpin'], high: ['push'], highBack: ['back-push'], family: 'net-low'},
  crossNet:{fore: ['hairpin'], back: ['back-hairpin'], high: ['push'], highBack: ['back-push'], family: 'net-low'},
  short:   {fore: ['fore-serve'], back: ['short-serve'], family: 'serve'},
  long:    {fore: ['high-serve'], back: ['flick'], family: 'serve'},
};

// Preparation clip for a family, used before the shot type is decided. Overhead
// strokes share the same preparation, which is also how real deception works.
export const PREP = {
  // Overhead preparation shows the user's reference pose (tools/overhead-pose.mjs), shared by
  // smash, clear, drop and cut until the shot is decided.
  overhead: {fore: 'high-clear', back: 'back-drop'},
  mid:      {fore: 'drive', back: 'back-drive'},
  low:      {fore: 'defence', back: 'back-defence'},
  'net-low':  {fore: 'hairpin', back: 'back-hairpin'},
  'net-high': {fore: 'push', back: 'back-push'},
  serve:    {fore: 'fore-serve', back: 'short-serve'},
};

// Learned-preparation donors: real expert strokes (MultiSenseBadminton sensor captures)
// whose trunk and arm preparation is blended into strokes of the same family that only
// have photo-reconstructed motion. Overhead clear, smash, drop and cut share the same
// preparation (the basis of deception), so the expert clear is a valid donor for them.
export const DONORS = {
  // Forehand only: a backhand overhead is a different technique, a forehand clear is no donor for it.
  // Off for forehand overheads since 2026-11-28: the user's reference loading pose replaces the
  // expert clear's preparation there (the expert data still sets the trunk chain timing).
  overhead: {clip: 'capture-clear-1', clips: []},
  // Backhand drive donor disabled: the archived drive captures face a different heading and
  // cancel the pelvis rotation when blended (measured 10 deg). Re-evaluated after retraining.
  backDrive: {clip: 'capture-drive-1', clips: []},
};
// Weight of the donor's upper body by time to contact: strongest in the backswing,
// handing over to the stroke's own forward swing and follow-through.
export function donorWeight(d) {
  // Upper body: the photo clips reach peak arm speed after contact (measured +61..+74 ms,
  // experts -50 ms), so the expert motion leads through contact and the follow-through.
  if (d < -.85) return .85 * Math.max(0, 1 + (d + .85) / .2);
  if (d < .35) return .85;
  return Math.max(0, .85 * (1 - (d - .35) / .3));
}
// Lower body share of the donor (pelvis rotation and stance), none for jumping strokes.
export function donorLowerShare(clip) { return /jump/.test(clip) ? 0 : .5; }
// Forehand overhead strokes keep playing the expert clear they were prepared with: clear,
// drop, cut and smash share the motion until impact (deception). The decided shot then only
// changes the racket-face target and the trunk profile. Jump smashes switch for the jump.
export function keepsExpertMotion(current, decided) {
  return /^capture-clear-/.test(current) && donorFor(decided) === 'capture-clear-1' && !/jump/.test(decided);
}
export function donorFor(clip) {
  for (const [k, v] of Object.entries(DONORS)) if (v.clips.includes(clip)) return v.clip;
  return null;
}

// Direction the racket face should point at contact, in the athlete frame
// [right, up, forward]. Used to solve the grip roll for each stroke.
export const FACE_AIM = {
  'jump-smash': [0, -.35, .94], smash: [0, -.35, .94], 'back-smash': [0, -.35, .94],
  'high-clear': [0, .5, .87], 'flat-clear': [0, .25, .97], 'capture-clear-1': [0, .5, .87], 'capture-clear-2': [0, .5, .87], 'capture-clear-3': [0, .5, .87],
  drop: [0, .08, 1], 'back-drop': [0, .08, 1], cut: [0, .05, 1], 'back-cut': [0, .05, 1],
  drive: [0, .05, 1], 'back-drive': [0, .05, 1], 'capture-drive-1': [0, .05, 1], 'capture-drive-2': [0, .05, 1], 'capture-drive-3': [0, .05, 1],
  defence: [0, .35, .94], 'back-defence': [0, .35, .94],
  under: [0, .75, .66], 'back-under': [0, .75, .66],
  hairpin: [0, .6, .8], 'back-hairpin': [0, .6, .8], push: [0, -.25, .97], 'back-push': [0, -.25, .97], 'net-kill': [0, -.4, .92],
  'short-serve': [0, .45, .89], 'fore-serve': [0, .45, .89], flick: [0, .7, .71], 'high-serve': [0, .7, .71],
};

// Footwork segments cut out of the authored out-and-back patterns. The
// direction/speed of each one is measured from the clip's root motion at load.
export const FOOTWORK = [
  {id: 'side-right', clip: 'shuffle', from: .24, to: .95},
  {id: 'side-left', clip: 'shuffle', from: 1.19, to: 1.66},
  {id: 'front-right', clip: 'lunge', from: .30, to: 1.20},
  {id: 'front-left', clip: 'lunge', from: .30, to: 1.20, mirror: true},
  {id: 'back-right', clip: 'cross', from: .33, to: 1.66},
  {id: 'back-left', clip: 'cross', from: .33, to: 1.66, mirror: true},
  {id: 'recover-front', clip: 'lunge', from: 1.50, to: 2.10},
  {id: 'recover-front-mirror', clip: 'lunge', from: 1.50, to: 2.10, mirror: true},
  {id: 'recover-back', clip: 'cross', from: 1.66, to: 2.32},
  {id: 'recover-back-mirror', clip: 'cross', from: 1.66, to: 2.32, mirror: true},
];
// Three steps only (user 2026-11-28), each from the BWF Coaches' Manual L1 movement chapter:
// - side step: chassé with feet parallel ("one foot chases the other"); for diagonal and forward
//   travel the body pivots so the chassé runs along the hip line (racket leg leads);
// - lunge step: the lunge-in ('front-*') as the last step into a forecourt hit, and one push back
//   out of it ('recover-front*') right after;
// - hop step: "take off on one foot then land on the same foot", combined with a pivot, to cover
//   distance backwards (rearcourt; the small non-racket-foot hop of the Malay step). See HOP.
export function allowedFootwork(segments, {lungeIn = false, pushBack = false} = {}) {
  return segments.filter(s => /^front-/.test(s.id) ? lungeIn : /^recover-front/.test(s.id) ? pushBack : /^side-/.test(s.id));
}
// Hop step: support on the non-racket leg, racket leg tucked; 9 cm flight (0.27 s) + 0.15 s ground.
// Sources: BWF L1 (hop/pivot definition, "hop around the non-racket leg" to the rearcourt);
// SportArc Malay step reel (small hop on the non-racket foot adjusts position and orientation).
// The Malay step is this hop step (user 2026-11-28): defined and used as the one hop step.
export const HOP = {id: 'hop', name: 'Malay step (hop step)', cycle: .42, ground: .36, height: .09, hip: .55, knee: 1.05, support: 'L'};
export function hopPhase(u) {
  const f = u < HOP.ground ? 0 : (u - HOP.ground) / (1 - HOP.ground);
  return {flight: f > 0, lift: f > 0 ? 4 * HOP.height * f * (1 - f) : 0, tuck: .35 + .65 * Math.sin(Math.PI * f)};
}
// Body pivot that turns a travel direction (athlete frame: right = racket side, forward = net)
// into a sideways (hip-line) chassé, limited to 63 degrees. Positive = turn left.
export function chassePivot(right, forward) {
  const n = Math.hypot(right, forward); if (n < 1e-6) return 0;
  const yaw = right >= 0 ? Math.atan2(forward, right) : Math.atan2(-forward, -right);
  return Math.max(-1.1, Math.min(1.1, yaw));
}
export const SPLIT = {clip: 'split', land: .70};

// Stance poses: which clip/time drives the lower and upper body while waiting.
// time is a clip fraction; loop:true plays the clip as an idle loop.
export const STANCES = {
  ready:   {label: '기본 준비', lower: {clip: 'ready', loop: true}, upper: {clip: 'ready', loop: true}, grip: 'fore', crouch: 0},
  defend:  {label: '수비 자세 (낮고 넓게)', lower: {clip: 'ready', loop: true}, upper: {clip: 'back-defence', time: .30}, grip: 'back', crouch: .07},
  net:     {label: '전위 자세 (라켓 들기)', lower: {clip: 'ready', loop: true}, upper: {clip: 'push', time: .22}, grip: 'fore', crouch: .03},
  receive: {label: '리시브 자세', lower: {clip: 'ready', loop: true}, upper: {clip: 'push', time: .22}, grip: 'fore', crouch: .06},
  serve:   {label: '서브 준비', lower: {clip: 'short-serve', time: .0}, upper: {clip: 'short-serve', time: .0}, grip: 'back', crouch: 0},
};

export const side = id => id < 2 ? -1 : 1;
export const team = id => id >> 1;

export function toLocal(sideSign, dx, dy) {
  return {right: -sideSign * dx, forward: -sideSign * dy};
}

// Same front-court test the simulation uses when the AI picks a net shot
// (short service line, 1.98 m on a 13.4 m court).
export function isFront(y, length = 13.4) {
  return Math.abs(y) < 1.98 * length / 13.4;
}

// Which family of stroke a contact point calls for, before the shot is known.
export function predictFamily(target, length = 13.4) {
  const front = isFront(target.y, length);
  if (front && target.z >= 1.45) return 'net-high';
  if (front) return 'net-low';
  if (target.z >= 1.95) return 'overhead';
  if (target.z >= 0.95) return 'mid';
  return 'low';
}

// Forehand/backhand before the shot: measured from where the athlete will stand
// (the simulation walks to standX), with a central dead zone that prefers the
// forehand like players do (round-the-head overheads, forehand drives).
export function predictHand(target, player) {
  const from = target.standX ?? player.x;
  return (target.x - from) * -side(player.id) < -.22 ? 'back' : 'fore';
}

function pick(list, seed) {
  return list[Math.abs(Math.floor(seed)) % list.length];
}

// Final clip for a decided shot. seed varies equivalent clips between rallies.
export function pickStroke(shot, hand, {z = 1.5, jump = 0, seed = 0} = {}) {
  const entry = STROKES[shot] || STROKES.drive;
  const back = hand === 'back';
  // A clear, drop or cut taken at chest height is played side-arm (the same family that was
  // prepared for it), not as an overhead stroke.
  if ((shot === 'clear' || shot === 'drop' || shot === 'slice') && z < 1.95) return back ? 'back-drive' : 'drive';
  if (shot === 'smash' && !back && (jump > .12 || z >= 2.55)) return pick(entry.jump, seed);
  if (shot === 'clear' && !back && z < 2.25) return pick(entry.low, seed);
  if (shot === 'drive' && z >= 1.95) return back ? 'back-drop' : pick(entry.overhead, seed);
  if (shot === 'drive' && back && z >= 1.7) return pick(entry.highBack, seed);
  if ((shot === 'net' || shot === 'crossNet') && z >= 1.45) return pick(back ? entry.highBack : entry.high, seed);
  return pick(back ? entry.back : entry.fore, seed);
}

export function prepClip(family, hand) {
  return (PREP[family] || PREP.mid)[hand === 'back' ? 'back' : 'fore'];
}

// Start a stroke so that its contact frame lands exactly on contactAt. If there is
// not enough time for the full preparation, start later in the clip and play up to
// 30% faster, never starting after the forward swing has begun.
export function scheduleStroke(now, contactAt, contactT) {
  const available = contactAt - now;
  if (available >= contactT) return {startAt: contactAt - contactT, from: 0, rate: 1};
  const rate = available > 1e-3 ? Math.min(1.3, Math.max(1, contactT / available)) : 1.3;
  const from = Math.min(Math.max(0, contactT - Math.max(0, available) * rate), Math.max(0, contactT - .12));
  return {startAt: now, from, rate};
}

export function strokeClock(stroke, now) {
  return Math.max(0, stroke.from + (now - stroke.startAt) * stroke.rate);
}

export const PHASES = {prep: '준비 · 테이크백', backswing: '백스윙 · 몸통 꼬임', forward: '포워드 스윙', impact: '임팩트', follow: '팔로스루', recover: '회복'};
export function strokePhase(t, contactT) {
  const d = t - contactT;
  if (d < -.34) return 'prep';
  if (d < -.13) return 'backswing';
  if (d < -.025) return 'forward';
  if (d <= .035) return 'impact';
  if (d < .32) return 'follow';
  return 'recover';
}

// Grip squeeze: light hold between shots, firm through impact.
export function gripFirmness(t, contactT) {
  if (contactT == null) return .45;
  const d = t - contactT;
  if (d < -.30 || d > .30) return .45;
  if (d < -.10) return .45 + .55 * (d + .30) / .20;
  if (d > .12) return 1 - .55 * (d - .12) / .18;
  return 1;
}

// Pick the footwork segment closest to the travel direction (local frame).
export function chooseFootwork(right, forward, segments) {
  const n = Math.hypot(right, forward);
  if (n < 1e-6) return null;
  let best = null, score = -Infinity;
  for (const s of segments) {
    if (!s.dir) continue;
    const c = (s.dir.right * right + s.dir.forward * forward) / n;
    if (c > score) { score = c; best = s; }
  }
  return best;
}

export function footworkRate(speed, segment) {
  if (!segment?.speed) return 1;
  return Math.min(3, Math.max(.75, speed / segment.speed));
}

// What the athlete should be doing right now, from the match state alone.
export function chooseStance(ctx) {
  const {me, phase, server, receiver, plan, length = 13.4} = ctx;
  if (phase === 'serve') {
    if (me.id === server) return 'serve';
    if (me.id === receiver) return 'receive';
    return 'ready';
  }
  if (plan && team(plan.actor) !== team(me.id) && plan.target?.z > 2.0) return 'defend';
  if (isFront(me.y, length)) return 'net';
  return 'ready';
}

// Kinetic-chain profile per stroke, in radians and seconds. pelvis/chest are extra
// yaw amplitudes about the vertical, flex is trunk extension->flexion, pron the
// forearm pronation sweep. lead = how much earlier the pelvis turns than the chest.
// Signs are for the forehand; backhand strokes mirror them.
const CHAIN = {
  overhead: {pelvis: .04, chest: .06, flex: .10, side: .05, sigma: .14, lead: .06, pron: .55, offArm: 1},
  smash:    {pelvis: .05, chest: .08, flex: .16, side: .07, sigma: .13, lead: .06, pron: .65, offArm: 1},
  drive:    {pelvis: .05, chest: .08, flex: .03, side: .02, sigma: .11, lead: .07, pron: .40, offArm: .25},
  block:    {pelvis: .03, chest: .07, flex: 0, side: 0, sigma: .09, lead: .05, pron: .25, offArm: 0},
  net:      {pelvis: .02, chest: .045, flex: .02, side: 0, sigma: .09, lead: .04, pron: .15, offArm: 0},
  push:     {pelvis: .04, chest: .08, flex: .06, side: 0, sigma: .08, lead: .05, pron: .32, offArm: 0},
  lift:     {pelvis: .05, chest: .10, flex: -.04, side: 0, sigma: .12, lead: .07, pron: .35, offArm: 0},
  serve:    {pelvis: .015, chest: .035, flex: .02, side: 0, sigma: .10, lead: .04, pron: .10, offArm: 0},
  flick:    {pelvis: .04, chest: .08, flex: .03, side: 0, sigma: .09, lead: .05, pron: .30, offArm: 0},
};
export function isBackhandClip(id) { return /^back-|^short-serve$|^flick$|^capture-drive/.test(id); }
export function chainProfile(id) {
  const kind = /smash/.test(id) ? 'smash'
    : /clear|drop|cut/.test(id) ? 'overhead'
    : /drive/.test(id) ? 'drive'
    : /defence/.test(id) ? 'block'
    : /push|kill/.test(id) ? 'push'
    : /hairpin/.test(id) ? 'net'
    : /under/.test(id) ? 'lift'
    : /flick|high-serve/.test(id) ? 'flick'
    : /serve/.test(id) ? 'serve' : 'drive';
  const p = CHAIN[kind], s = isBackhandClip(id) ? -1 : 1;
  return {kind, ...p, pelvis: p.pelvis * s, chest: p.chest * s, side: p.side * s, pron: p.pron * s, offArm: s > 0 ? p.offArm : 0};
}
// Zero at contact, +-1 at +-sigma, fading away from the stroke: wind-up before,
// release after. Keeps the measured contact pose exact while adding range.
export function swingCurve(x, sigma) {
  const u = x / sigma;
  return u * Math.exp(.5 * (1 - u * u));
}

// Split step: hop so the feet land just after the opponent's contact.
export function splitWindow(opponentContactAt, splitLand = SPLIT.land) {
  const start = opponentContactAt + .04 - splitLand;
  return {start, land: opponentContactAt + .04};
}
