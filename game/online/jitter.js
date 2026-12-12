// 온라인 넷코드 지터 측정 및 적응형 보간 버퍼 (2026-12-12, Track E-3):
//   - RFC 3550 방식의 패킷 도착 간격 지터 EWMA(ms) 계산
//   - 저지터(LAN/광랜)에서는 32ms 최소 지연을 유지하고, 고지터/우회 경로(예: LAX 160ms+ 모바일 LTE)에서는
//     보간 버퍼를 최대 110ms까지 부드럽게 확장해 원격 선수 끊김·순간이동을 방지한다.
//   - 이동 중에도 미세 오차(0.25~1.6m)를 완만히 수렴시켜 멈출 때 갑자기 끌리는 현상을 완화한다.

export const MIN_INTERP_SEC = 0.032;
export const MAX_INTERP_SEC = 0.110;
export const SNAP_INTERVAL_MS = 1000 / 60; // Room SNAP_MS = 16.67ms (60Hz)

// Update RFC 3550 inter-arrival jitter EWMA (in ms) from consecutive snapshot arrival timestamps.
// Large gaps (> 250ms, e.g. tab switch or reconnect) are ignored so they do not poison the estimate.
export function updateJitter(state, arrivalMs, expectedGapMs = SNAP_INTERVAL_MS) {
  if (state.lastArrival != null) {
    const gap = arrivalMs - state.lastArrival;
    if (gap > 0 && gap < 250) {
      const dev = Math.abs(gap - expectedGapMs);
      state.jitter = state.jitter == null ? dev : state.jitter + (dev - state.jitter) / 16;
    }
  }
  state.lastArrival = arrivalMs;
  return state.jitter ?? 0;
}

// Compute adaptive interpolation delay in seconds from measured jitter (ms).
// Clean network (jitter <= 4ms) stays pinned at MIN_INTERP_SEC (32ms); noisy links expand up to MAX_INTERP_SEC (110ms).
export function interpDelay(jitterMs) {
  const excess = Math.max(0, (Number(jitterMs) || 0) - 4);
  return Math.min(MAX_INTERP_SEC, Math.max(MIN_INTERP_SEC, MIN_INTERP_SEC + (excess * 2) / 1000));
}

// Smoothly pull local predicted coordinates toward authoritative server coordinates.
// - Stopped: faster settle (rate 9/s)
// - Moving with small drift (<= 0.25m): leave local prediction untouched for crisp input feel
// - Moving with moderate drift (0.25..1.6m): gentle convergence (rate 2.5/s) to avoid hitting hard snap
export function reconcilePosition(local, auth, dt, moving) {
  const dx = auth.x - local.x, dy = auth.y - local.y;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < 1e-4) return local;
  if (!moving) {
    const k = 1 - Math.exp(-dt * 9);
    return { x: local.x + dx * k, y: local.y + dy * k };
  }
  if (dist <= 0.25) return local;
  const k = 1 - Math.exp(-dt * 2.5);
  return { x: local.x + dx * k, y: local.y + dy * k };
}
