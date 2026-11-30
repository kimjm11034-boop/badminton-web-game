// No-click mouse swing (user prompt 2026-11-30): no mouse buttons at all - the cursor's movement (pointer
// lock deltas) moves the hand and racket in real time; its speed is the swing speed and its direction over
// the last ~120 ms is the swing direction. Idle, the racket turns toward the shuttle on its own.
import {CONFIG} from './config.js';

const S = CONFIG.swing;
export function createSwing() {
  const history = [];                     // {t, dx, dy}
  let speed = 0, offX = 0, offY = 0, velX = 0, velY = 0;
  function onMove(dx, dy, t) {
    history.push({t, dx, dy});
    while (history.length && t - history[0].t > S.window) history.shift();
    velX += dx * S.sensitivity * 60; velY += -dy * S.sensitivity * 60;
  }
  function update(dt, t) {
    while (history.length && t - history[0].t > S.window) history.shift();
    let sx = 0, sy = 0; for (const h of history) { sx += h.dx; sy += h.dy; }
    const inst = Math.hypot(sx, sy) / S.window;                    // px/s over the window
    speed += (inst - speed) * Math.min(1, dt * 18);
    // Hand offset: driven by the mouse, springing back to the tracking pose.
    velX += (-S.handSpring * offX - S.handDamping * velX) * dt; velY += (-S.handSpring * offY - S.handDamping * velY) * dt;
    // Wider range (user 2026-11-30, 8th round): the hand offset reaches about +-1.
    offX = Math.max(-1, Math.min(1, offX + velX * dt)); offY = Math.max(-.9, Math.min(1, offY + velY * dt));
  }
  // Direction of the recent swing in screen space (right +, up +), unit length.
  function direction() { let sx = 0, sy = 0; for (const h of history) { sx += h.dx; sy += h.dy; } const l = Math.hypot(sx, sy) || 1; return {x: sx / l, y: -sy / l}; }
  return {onMove, update, direction,
    get speed() { return speed; }, get swinging() { return speed > S.minSpeed; },
    get power() { return Math.max(.3, Math.min(1, speed / S.fullSpeed)); },
    get offset() { return {x: offX, y: offY}; }};
}
