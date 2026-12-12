// 트랙 E-2/E-3 (2026-12-12):
//   - E-2: court.js 단일 적응형 품질 컨트롤러(중복 adaptResolution 제거), 프레임당 projectionMatrix/GC 핫스팟 가드 검증
//   - E-3: RFC 3550 지터 EWMA, 적응형 보간 버퍼(32ms..110ms), 고지연 이동 중 부드러운 위치 보정 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MIN_INTERP_SEC, MAX_INTERP_SEC, updateJitter, interpDelay, reconcilePosition } from '../game/online/jitter.js';

test('E-3 netcode: RFC 3550 jitter EWMA ignores pauses and tracks noisy links', () => {
  const st = { lastArrival: null, jitter: null };
  // Steady 60Hz arrivals (16.67ms apart) -> ~0ms jitter
  let t = 1000;
  for (let i = 0; i < 30; i++) { updateJitter(st, t); t += 1000 / 60; }
  assert.ok(st.jitter < 0.5, `steady arrivals should have near-zero jitter, got ${st.jitter}`);

  // Tab switch gap (800ms) must be ignored and NOT poison jitter
  updateJitter(st, t + 800);
  assert.ok(st.jitter < 0.5, 'large tab-switch gap must not poison jitter EWMA');

  // Jittery link alternating 5ms and 38ms gaps -> jitter rises smoothly
  t += 800;
  for (let i = 0; i < 40; i++) { t += i % 2 ? 38 : 5; updateJitter(st, t); }
  assert.ok(st.jitter > 10 && st.jitter < 25, `jittery link should measure ~15ms jitter, got ${st.jitter}`);
});

test('E-3 netcode: adaptive interpolation buffer stays 32ms on clean links and expands up to 110ms on jittery links', () => {
  assert.equal(interpDelay(0), MIN_INTERP_SEC);
  assert.equal(interpDelay(4), MIN_INTERP_SEC);
  const mid = interpDelay(20); // 32ms + 2*(20-4)ms = 64ms
  assert.ok(Math.abs(mid - 0.064) < 1e-6, `expected 0.064s, got ${mid}`);
  assert.equal(interpDelay(100), MAX_INTERP_SEC);
  assert.equal(interpDelay(NaN), MIN_INTERP_SEC);
});

test('E-3 netcode: smooth local position reconciliation protects crisp feel while preventing drift', () => {
  // Moving with small drift (<= 0.25m): untouched
  const small = reconcilePosition({ x: 1.0, y: -3.0 }, { x: 1.15, y: -3.0 }, 1 / 60, true);
  assert.deepEqual(small, { x: 1.0, y: -3.0 });

  // Moving with moderate drift (0.8m): gently converges toward authoritative position
  const mod = reconcilePosition({ x: 1.0, y: -3.0 }, { x: 1.8, y: -3.0 }, 0.05, true);
  assert.ok(mod.x > 1.05 && mod.x < 1.25, `expected gentle pull, got x=${mod.x}`);

  // Stopped: settles faster toward authoritative position
  const stop = reconcilePosition({ x: 1.0, y: -3.0 }, { x: 1.2, y: -3.0 }, 0.05, false);
  assert.ok(stop.x > 1.06 && stop.x < 1.15, `expected faster stop settle, got x=${stop.x}`);
});

test('E-2 render invariants: single quality controller and guarded projection matrix in court.js', () => {
  const src = fs.readFileSync(new URL('../game/render/court.js', import.meta.url), 'utf8');
  assert.equal(src.includes('function adaptResolution'), false, 'duplicate adaptResolution controller must remain removed');
  assert.match(src, /if\(cam\.fov!==m\.fov\)\{cam\.fov=m\.fov;cam\.updateProjectionMatrix\(\);\}/, 'chase() must guard updateProjectionMatrix on fov change');
  assert.match(src, /f\.meshes=\[\]/, 'figures must cache meshes array instead of calling traverse() every fade frame');
});
