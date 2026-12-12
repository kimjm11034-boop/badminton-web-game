// 운영 관측성 (2026-12-12, Track C-1):
//   - GET /api/health readiness 점검 (D1, Queue DO, TICKET_SECRET, 200 vs 503, 시크릿 비노출)
//   - 5xx 비동기 Webhook 알림 + 5분 쿨다운 중복 억제(Alert Deduplication) + 4xx 무알림 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/src/index.js';
import { checkHealth, notifyAlert, resetAlertState } from '../server/src/health.js';
import { migratedD1 } from './d1-sqlite.mjs';

const okQueue = () => ({ idFromName: k => k, get: () => ({ fetch: async () => Response.json({ waiting: 0, courts: 0 }) }) });
const badQueue = () => ({ idFromName: k => k, get: () => ({ fetch: async () => { throw new Error('DO unreachable'); } }) });

test('health: GET /api/health returns 200 when secret, D1 and Queue DO are ready', async () => {
  const { d1 } = migratedD1();
  const env = { DB: d1, QUEUE: okQueue(), TICKET_SECRET: 'super-secret-value' };
  const res = await worker.fetch(new Request('http://w/api/health'), env);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text.includes('super-secret-value'), false, 'must never leak TICKET_SECRET');
  const body = JSON.parse(text);
  assert.equal(body.ok, true);
  assert.equal(body.checks.secret.ok, true);
  assert.equal(body.checks.db.ok, true);
  assert.equal(body.checks.queue.ok, true);
  assert.ok(Number.isFinite(body.checks.db.ms));
});

test('health: GET /api/health returns 503 when secret, D1 or Queue DO fails', async () => {
  const { d1 } = migratedD1();
  // Missing secret
  const noSec = await checkHealth({ DB: d1, QUEUE: okQueue() });
  assert.equal(noSec.status, 503);
  assert.equal(noSec.body.ok, false);
  assert.equal(noSec.body.checks.secret.ok, false);

  // Broken D1
  const badDb = { prepare: () => ({ first: async () => { throw new Error('D1 timeout'); } }) };
  const dbFail = await checkHealth({ DB: badDb, QUEUE: okQueue(), TICKET_SECRET: 's' });
  assert.equal(dbFail.status, 503);
  assert.equal(dbFail.body.checks.db.ok, false);

  // Broken Queue DO
  const qFail = await checkHealth({ DB: d1, QUEUE: badQueue(), TICKET_SECRET: 's' });
  assert.equal(qFail.status, 503);
  assert.equal(qFail.body.checks.queue.ok, false);
});

test('alerting: 5xx fires async webhook with 5-minute deduplication; 4xx never alerts', async () => {
  resetAlertState();
  const sent = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return new Response('ok'); };
  try {
    const waits = [];
    const ctx = { waitUntil: p => waits.push(p) };
    const env = { ALERT_WEBHOOK_URL: 'https://hooks.example.test/alert' };

    // First 5xx sends immediately
    assert.equal(notifyAlert(env, ctx, { at: 'worker', method: 'POST', path: '/api/room/join', status: 500, error: 'DO overloaded' }, 1000), true);
    // Repeated identical 5xx inside 5 minutes are suppressed
    assert.equal(notifyAlert(env, ctx, { at: 'worker', method: 'POST', path: '/api/room/join', status: 500, error: 'DO overloaded' }, 2000), false);
    assert.equal(notifyAlert(env, ctx, { at: 'worker', method: 'POST', path: '/api/room/join', status: 500, error: 'DO overloaded' }, 3000), false);
    // Different path still alerts independently
    assert.equal(notifyAlert(env, ctx, { at: 'worker', method: 'GET', path: '/api/ranking/leaderboard', status: 500, error: 'D1 down' }, 4000), true);
    // After 5 minutes cooldown, next alert fires and reports suppressed count (2)
    assert.equal(notifyAlert(env, ctx, { at: 'worker', method: 'POST', path: '/api/room/join', status: 500, error: 'DO overloaded' }, 1000 + 300001), true);

    await Promise.all(waits);
    assert.equal(sent.length, 3);
    assert.equal(sent[0].body.suppressed, 0);
    assert.equal(sent[2].body.suppressed, 2);
    assert.match(sent[2].body.content, /동일 오류 2건 억제됨/);

    // Worker 4xx (e.g. 404/400) must not trigger webhook
    const beforeCount = sent.length;
    const res404 = await worker.fetch(new Request('http://w/api/does-not-exist'), env, ctx);
    assert.equal(res404.status, 404);
    assert.equal(sent.length, beforeCount);
  } finally {
    globalThis.fetch = origFetch;
    resetAlertState();
  }
});
