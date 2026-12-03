// Signed join tickets (12-02): room code, player name, account id and expiry, HMAC-signed with TICKET_SECRET - so the
// socket endpoints need no cookie. Shared by the Worker (rooms, quick-match queue) and the queue Durable Object.
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(env, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.TICKET_SECRET || 'dev-only-secret'), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
// Ticket text is base64 of UTF-8 bytes (names may be Korean).
const toB64 = text => btoa(String.fromCharCode(...enc.encode(text))).replace(/=+$/, '');
const fromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0)));

export async function ticket(env, code, name, account) {
  const body = [code, encodeURIComponent(name), account ?? '', Date.now() + 120000].join('|');
  return toB64(body) + '.' + await hmac(env, body);
}
export async function readTicket(env, t) {
  const [b, sig] = String(t || '').split('.'); if (!b || !sig) return null;
  let body; try { body = fromB64(b); } catch { return null; }
  if (sig !== await hmac(env, body)) return null;
  const [code, name, account, exp] = body.split('|');
  return Number(exp) > Date.now() ? {code, name: decodeURIComponent(name), account: account || null} : null;
}
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => CODE_CHARS[b % CODE_CHARS.length]).join('');
export const wsBase = url => { const u = new URL(url); return (u.protocol === 'https:' ? 'wss://' : 'ws://') + u.host; };
