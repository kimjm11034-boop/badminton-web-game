// Impact timing and shot quality (user prompt 2026-11-30). The ideal contact is the moment the shuttle's
// predicted path comes closest to the player's sweet spot (in front of the racket shoulder). A hit before
// that moment is EARLY, after it LATE; within the windows PERFECT / GOOD. Fewer whiffs: a swing inside the
// hit zone always connects, and the timing changes speed, height and accuracy instead.
import {CONFIG} from './config.js';
import {predict} from './shuttle.js';

const T = CONFIG.timing;
export function createTiming() {
  let best = null;      // closest approach seen so far in this incoming flight: {t, d}
  function reset() { best = null; }
  // Called every frame while the shuttle comes toward the player: tracks the closest approach to `spot`.
  function track(now, shuttleP, spot) {
    const d = Math.hypot(shuttleP.x - spot.x, shuttleP.y - spot.y, shuttleP.z - spot.z);
    if (!best || d < best.d) best = {t: now, d};
  }
  // Offset of a swing at `now` from the ideal contact (ms; negative = early, positive = late).
  function offsetMs(now, shuttle, spot) {
    const {path} = predict(shuttle.p, shuttle.v, .6, 1);
    let ahead = {t: 0, d: Infinity};
    for (const q of path) { const d = Math.hypot(q.x - spot.x, q.y - spot.y, q.z - spot.z); if (d < ahead.d) ahead = {t: q.t, d}; }
    if (ahead.t > 1 / 120) return -ahead.t * 1000;                  // still approaching: early by the time left
    return best ? (now - best.t) * 1000 : 0;                         // past the closest point: late since then
  }
  function judge(ms) {
    const a = Math.abs(ms);
    if (a <= T.perfectMs) return 'PERFECT';
    if (a <= T.goodMs) return 'GOOD';
    return ms < 0 ? 'EARLY' : 'LATE';
  }
  return {reset, track, offsetMs, judge};
}
