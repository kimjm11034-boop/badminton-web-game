// Third-person mode: every tunable in one place (user prompt 2026-11-30: swing sensitivity, landing-marker
// thresholds, timing windows and per-timing shot modifiers live in one config object).
// Units: metres, seconds, m/s. Court frame: x across (right +), y up, z along the court; the net is z = 0,
// the player's half is z > 0 and the camera looks toward -z.
export const CONFIG = {
  court: {halfLength: 6.7, singlesHalfWidth: 2.59, doublesHalfWidth: 3.05, shortServe: 1.98, longServeSingles: 6.7,
    netHeightCentre: 1.524, netHeightPost: 1.55},
  physics: {
    gravity: 9.81,
    terminalVelocity: 6.8,       // shuttle terminal speed (feather skirt drag): k = g / vt^2
    substep: 1 / 240,
    predictHorizon: 3.5,         // s of look-ahead for landing / contact prediction
  },
  player: {walkSpeed: 4.6, accel: 26, jumpSpeed: 4.3, jumpGravity: 13, turnRate: 9, maxBodyTurn: .6,
    shoulderHeight: 1.18, reach: 1.15, contactAhead: .42},
  swing: {
    mode: 'move',                // 'move' = no-click: cursor movement itself swings the racket (prompt)
    sensitivity: .004,           // m of hand travel per px of mouse movement (8th round: wider, freer head)
    handSpring: 10, handDamping: 7,
    minSpeed: 820,               // px/s: the racket counts as swinging above this
    fullSpeed: 3200,             // px/s for full power
    window: .12,                 // s of mouse history used for the swing direction
    trackRate: 7,                // idle: how fast the racket turns toward the shuttle
  },
  hitZone: {radius: 1.2, minHeight: .12, maxHeight: 2.75, jumpBonus: .55},
  marker: {showBelowHeight: 2.3, showWithinTime: .75, minScale: .35},   // landing marker only late in the fall, every difficulty
  timing: {perfectMs: 45, goodMs: 115, hitStopMs: 50},   // hitStopMs: my PERFECT smash freezes the match (user 12-07)
  quality: {                     // per-timing shot modifiers
    PERFECT: {speed: 1, spread: .08, depth: 1, apexAdd: 0, label: 'PERFECT', color: '#ddff58'},
    GOOD:    {speed: .88, spread: .3, depth: .95, apexAdd: 0, label: 'GOOD', color: '#7fe3ff'},
    EARLY:   {speed: .72, spread: .75, depth: 1.05, apexAdd: 1.3, label: 'EARLY', color: '#ffb84d'},
    LATE:    {speed: .62, spread: .6, depth: .62, apexAdd: -.3, label: 'LATE', color: '#ff7a59'},
  },
  shots: {   // target depth on the far half (fraction of the half length), launch elevation (deg), base speed (m/s)
    clear: {depth: .9, elevation: 52, speed: 26}, lift: {depth: .84, elevation: 58, speed: 22}, drive: {depth: .64, elevation: 6, speed: 30},
    smash: {depth: .55, elevation: -14, speed: 42}, drop: {depth: .25, elevation: 22, speed: 12}, net: {depth: .12, elevation: 38, speed: 6},
    serveShort: {depth: .33, elevation: 24, speed: 9}, serveLong: {depth: .95, elevation: 55, speed: 24},
  },
  camera: {back: 4.3, up: 2.45, lookAhead: 3.2, lookUp: 1.05, follow: 6},
  match: {pointsToWin: 21, cap: 30},
};
