// 운영 관측성(2026-12-12, Track C-1):
//   1. Readiness 헬스체크 (GET /api/health): D1(SELECT 1), Queue DO, TICKET_SECRET 바인딩 점검.
//   2. 5xx 장애 비동기 Webhook 알림(ALERT_WEBHOOK_URL 선택 시크릿) + 동일 장애 5분 쿨다운 중복 억제.

const ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const ALERT_TIMEOUT_MS = 4000;
const DO_APAC = {locationHint: 'apac'};

// Isolate-level deduplication state: key -> { lastAt, suppressed }
const alertState = new Map();

export function resetAlertState() {
  alertState.clear();
}

export async function checkHealth(env) {
  const started = Date.now();
  const secretOk = Boolean(env?.TICKET_SECRET) || env?.DEV_INSECURE_TICKETS === '1';

  const dbCheck = async () => {
    if (!env?.DB) return {ok: false, ms: 0, error: 'DB binding missing'};
    const t0 = Date.now();
    try {
      const row = await env.DB.prepare('SELECT 1 AS ok').first();
      return {ok: Number(row?.ok) === 1, ms: Date.now() - t0};
    } catch (e) {
      return {ok: false, ms: Date.now() - t0, error: e?.message || String(e)};
    }
  };

  const queueCheck = async () => {
    if (!env?.QUEUE) return {ok: false, ms: 0, error: 'QUEUE binding missing'};
    const t0 = Date.now();
    try {
      const res = await env.QUEUE.get(env.QUEUE.idFromName('park-15'), DO_APAC).fetch('https://lobby/status');
      return {ok: res.ok, ms: Date.now() - t0, ...(res.ok ? {} : {status: res.status})};
    } catch (e) {
      return {ok: false, ms: Date.now() - t0, error: e?.message || String(e)};
    }
  };

  const [db, queue] = await Promise.all([dbCheck(), queueCheck()]);
  const ok = secretOk && db.ok && queue.ok;
  return {
    status: ok ? 200 : 503,
    body: {
      ok,
      service: 'mwg-server',
      at: started,
      ms: Date.now() - started,
      checks: {
        secret: {ok: secretOk},
        db,
        queue,
      },
    },
  };
}

// Fire-and-forget Discord/Slack-compatible webhook notification for 5xx server failures.
// Never throws or blocks the player response; deduplicates repeated failures per key for 5 minutes.
export function notifyAlert(env, ctx, entry, now = Date.now()) {
  const url = env?.ALERT_WEBHOOK_URL;
  if (!url || typeof url !== 'string' || !/^https:\/\//.test(url)) return false;

  // Prune stale entries (> 30 min) to keep isolate memory bounded.
  for (const [k, v] of alertState) if (now - v.lastAt > ALERT_COOLDOWN_MS * 6) alertState.delete(k);

  const key = [entry.at || 'worker', entry.path || entry.action || '', entry.status || 500].join(':');
  const prev = alertState.get(key);
  if (prev && now - prev.lastAt < ALERT_COOLDOWN_MS) {
    prev.suppressed++;
    return false;
  }
  const suppressed = prev?.suppressed || 0;
  alertState.set(key, {lastAt: now, suppressed: 0});

  const where = entry.path || (entry.action ? '/api/account/' + entry.action : entry.at || 'worker');
  const suffix = suppressed > 0 ? ` (직전 5분간 동일 오류 ${suppressed}건 억제됨)` : '';
  const summary = `[Shuttle Park ${entry.status || 500}] ${entry.method ? entry.method + ' ' : ''}${where} — ${entry.error || 'unknown error'}${suffix}`;
  const payload = JSON.stringify({
    content: summary,   // Discord webhook field
    text: summary,      // Slack / generic webhook field
    service: 'mwg-server',
    at: now,
    ...entry,
    suppressed,
  });

  const task = fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: payload,
    signal: AbortSignal.timeout?.(ALERT_TIMEOUT_MS),
  }).catch(() => {});

  if (ctx?.waitUntil) ctx.waitUntil(task);
  return true;
}
