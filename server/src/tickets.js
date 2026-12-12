// Signed join tickets (12-02): room code, player name, account id and expiry, HMAC-signed with TICKET_SECRET - so the
// socket endpoints need no cookie. Shared by the Worker (rooms, quick-match queue) and the queue Durable Object.
// 12-11 (stability): fail closed. Without TICKET_SECRET nothing is signed or accepted (503) - the old fallback to a
// fixed 'dev-only-secret' let anyone forge tickets on a Worker deployed without the secret. Local development opts in
// explicitly with DEV_INSECURE_TICKETS=1 (`npm run dev` passes it with --var; it is never in wrangler.toml).
const enc = new TextEncoder();
const DEV_SECRET = 'dev-only-secret';
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export function ticketSecret(env) {
  if (env?.TICKET_SECRET) return env.TICKET_SECRET;
  if (env?.DEV_INSECURE_TICKETS === '1') return DEV_SECRET;
  throw Object.assign(new Error('서버 설정이 끝나지 않아 접속할 수 없습니다.'), {status: 503, config: 'TICKET_SECRET is not set'});
}
const key = env => crypto.subtle.importKey('raw', enc.encode(ticketSecret(env)), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
// Ticket text is base64 of UTF-8 bytes (names may be Korean).
const toB64 = text => btoa(String.fromCharCode(...enc.encode(text))).replace(/=+$/, '');
const fromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0)));

export async function ticket(env, code, name, account) {
  const body = [code, encodeURIComponent(name), account ?? '', Date.now() + 120000].join('|');
  return toB64(body) + '.' + b64url(await crypto.subtle.sign('HMAC', await key(env), enc.encode(body)));
}
export async function readTicket(env, t) {
  const k = await key(env);   // throws (503) before looking at the ticket when the secret is missing
  const [b, sig] = String(t || '').split('.'); if (!b || !sig) return null;
  let body, mac; try { body = fromB64(b); mac = unb64url(sig); } catch { return null; }
  // verify() compares in constant time (the old string compare did not).
  if (!await crypto.subtle.verify('HMAC', k, mac, enc.encode(body))) return null;
  const [code, name, account, exp] = body.split('|');
  return Number(exp) > Date.now() ? {code, name: decodeURIComponent(name), account: account || null} : null;
}
// Single-play match token (12-11, QA-02): issued on POST /api/account/start and verified on POST /api/account/result.
// Binds account + match id + start timestamp with HMAC-SHA256 so fabricated/instant single-play results are refused.
export const SINGLE_MIN_MS = 20_000, SINGLE_MAX_MS = 4 * 3600_000;
export async function singleToken(env, account, match, now = Date.now()) {
  const body = ['SINGLE', String(account), String(match), String(now)].join('|');
  return toB64(body) + '.' + b64url(await crypto.subtle.sign('HMAC', await key(env), enc.encode(body)));
}
export async function readSingleToken(env, t, now = Date.now()) {
  const k = await key(env);
  const [b, sig] = String(t || '').split('.'); if (!b || !sig) return null;
  let body, mac; try { body = fromB64(b); mac = unb64url(sig); } catch { return null; }
  if (!await crypto.subtle.verify('HMAC', k, mac, enc.encode(body))) return null;
  const [kind, account, match, issued] = body.split('|'), issuedAt = Number(issued);
  if (kind !== 'SINGLE' || !account || !match || !Number.isFinite(issuedAt)) return null;
  if (issuedAt > now + 5000 || now - issuedAt > SINGLE_MAX_MS) return null;
  return {account, match, issuedAt};
}
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => CODE_CHARS[b % CODE_CHARS.length]).join('');
export const wsBase = url => { const u = new URL(url); return (u.protocol === 'https:' ? 'wss://' : 'ws://') + u.host; };
