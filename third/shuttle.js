// Shuttle physics: gravity + quadratic drag from the feather skirt (a = g - k|v|v, k = g / vt^2), so it
// leaves the racket fast, loses speed quickly and falls steeply after the apex. Net tape and court lines.
import {CONFIG} from './config.js';

const P = CONFIG.physics, C = CONFIG.court;
const K = () => P.gravity / (P.terminalVelocity ** 2);
export const netHeightAt = x => C.netHeightCentre + (C.netHeightPost - C.netHeightCentre) * Math.min(1, Math.abs(x) / C.doublesHalfWidth);
export const inCourt = (x, z, half = C.singlesHalfWidth) => Math.abs(x) <= half && Math.abs(z) <= C.halfLength;

// One integration step on plain {x,y,z} objects (used by the live shuttle and by the predictor).
export function step(p, v, dt) {
  const k = K(), s = Math.hypot(v.x, v.y, v.z);
  v.x += -k * s * v.x * dt; v.z += -k * s * v.z * dt; v.y += (-P.gravity - k * s * v.y) * dt;
  p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
}

// Simulate forward without touching the live state. Returns the path (every `every` substeps) and the
// landing point / time (null if it lands beyond the horizon).
export function predict(p0, v0, horizon = P.predictHorizon, every = 2) {
  const p = {...p0}, v = {...v0}, path = [{t: 0, x: p.x, y: p.y, z: p.z}];
  let t = 0, n = 0, crossedNet = null;
  while (t < horizon) {
    const z0 = p.z; step(p, v, P.substep); t += P.substep; n++;
    if (crossedNet == null && Math.sign(z0) !== Math.sign(p.z) && z0 !== 0) crossedNet = {t, y: p.y, x: p.x};
    if (p.y <= 0) { return {path, landing: {x: p.x, z: p.z, t}, crossedNet}; }
    if (n % every === 0) path.push({t, x: p.x, y: p.y, z: p.z});
  }
  return {path, landing: null, crossedNet};
}

// Launch velocity toward a landing target (x, z) at a given elevation: bisection on speed against the
// simulated range. Falls back to a straight aim (smash) when the elevation points downward.
export function launchToward(from, target, elevationDeg, maxSpeed = 60) {
  const dx = target.x - from.x, dz = target.z - from.z, dist = Math.hypot(dx, dz) || 1, hx = dx / dist, hz = dz / dist;
  const el = elevationDeg * Math.PI / 180;
  if (el < 0) {   // aimed down at the target: straight line, the speed decides how far it flies
    const dy = -from.y, len = Math.hypot(dist, dy);
    return s => ({x: s * dx / len, y: s * dy / len, z: s * dz / len});
  }
  const vel = s => ({x: s * Math.cos(el) * hx, y: s * Math.sin(el), z: s * Math.cos(el) * hz});
  const range = s => { const r = predict(from, vel(s), 6, 4).landing; return r ? Math.hypot(r.x - from.x, r.z - from.z) : Infinity; };
  let lo = .5, hi = maxSpeed;
  if (range(hi) < dist) return () => vel(hi);          // cannot reach: as far as it goes
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (range(m) < dist) lo = m; else hi = m; }
  const s0 = (lo + hi) / 2;
  return () => vel(s0);
}

export function createShuttle() {
  const state = {p: {x: 0, y: 1, z: 3}, v: {x: 0, y: 0, z: 0}, flying: false, lastHitter: null, landed: null, netHit: false};
  function launch(p, v, hitter) { state.p = {...p}; state.v = {...v}; state.flying = true; state.lastHitter = hitter; state.landed = null; state.netHit = false; }
  function update(dt) {
    if (!state.flying) return null;
    let t = 0, event = null;
    while (t < dt && state.flying) {
      const h = Math.min(P.substep, dt - t), z0 = state.p.z;
      step(state.p, state.v, h); t += h;
      if (!state.netHit && Math.sign(z0) !== Math.sign(state.p.z) && z0 !== 0 && state.p.y < netHeightAt(state.p.x) && state.p.y > 0) {
        state.netHit = true; state.v.x *= .15; state.v.z = -Math.sign(state.v.z || 1) * .6; state.v.y = Math.min(0, state.v.y) * .3; state.p.z = Math.sign(z0) * .02;
        event = {type: 'net'};
      }
      if (state.p.y <= 0) { state.p.y = 0; state.flying = false; state.landed = {x: state.p.x, z: state.p.z}; event = {type: 'land', ...state.landed}; }
    }
    return event;
  }
  return {state, launch, update, predict: () => predict(state.p, state.v)};
}
