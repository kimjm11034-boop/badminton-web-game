// Shared rate limit (12-11, server stability): one tiny Durable Object per key (accounts.js uses 'auth:<IP>'), so the
// count is the same for every Worker isolate and survives isolate restarts - the in-memory Map in accounts.js only
// saw the requests that happened to land on one isolate.
//   POST https://limiter/hit {limit, windowMs} -> {ok, count, retryMs}
// A fixed window starts with the first hit; an alarm at its end deletes the stored count, so idle keys keep nothing.
const MAX_WINDOW_MS = 3600000;

export class Limiter {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    const body = await request.json().catch(() => ({}));
    const limit = Math.max(1, Math.min(10000, Number(body.limit) || 25));
    const windowMs = Math.max(1000, Math.min(MAX_WINDOW_MS, Number(body.windowMs) || 600000));
    const now = Date.now();
    let e = this.entry ?? await this.ctx.storage.get('e');
    const fresh = !e || e.until <= now;
    if (fresh) e = {count: 0, until: now + windowMs};
    e.count++; this.entry = e;
    await this.ctx.storage.put('e', e);
    if (fresh) await this.ctx.storage.setAlarm(e.until);
    return Response.json({ok: e.count <= limit, count: e.count, retryMs: Math.max(0, e.until - now)});
  }
  async alarm() {
    this.entry = null;
    await this.ctx.storage.deleteAll();
  }
}
