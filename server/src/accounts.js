// Accounts on Cloudflare D1 - the same API as lobby/accounts.mjs (me, register, login, logout, result) plus
// `data`, the player's saved settings / tutorial calibration / achievements (12-02).
// Passwords: PBKDF2-SHA256 (Workers' WebCrypto; 100k iterations is the platform maximum), per-account salt.
import {tiers, replay, legacyEvents} from '../../game/rules/ranks.js';
import {isMaster, minPassword} from '../../game/rules/masters.js';

const cookieName = 'astra_session', week = 7 * 24 * 3600, DATA_LIMIT = 32 * 1024;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async v => hex(await crypto.subtle.digest('SHA-256', enc.encode(v)));
async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000}, key, 256));
}
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export const deny = (status, message) => { throw Object.assign(new Error(message), {status}); };
export const json = (status, value, headers = {}) => new Response(JSON.stringify(value), {status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers}});

const attempts = new Map();
function throttle(ip) {
  const now = Date.now();
  for (const [k, e] of attempts) if (e.until <= now) attempts.delete(k);
  const u = attempts.get(ip) ?? {count: 0, until: now + 600000}; attempts.set(ip, u);
  if (++u.count > 25) deny(429, '잠시 후 다시 시도해 주세요.');
}
export function sessionToken(request) {
  return (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1) || '';
}
export async function sessionAccount(env, request) {
  const token = sessionToken(request); if (!token) return null;
  const row = await env.DB.prepare('SELECT a.id, a.name FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.token = ? AND s.expires > ?').bind(await sha256(token), Date.now()).first();
  return row ?? null;
}
async function career(env, account) {
  // Wins recorded before 12-04 (ranked_wins), then every ranked result in order (ranked_log) - see ranks.js replay.
  const wins = tiers.map(() => 0);
  const {results} = await env.DB.prepare('SELECT rank, count(*) AS n FROM ranked_wins WHERE account = ? GROUP BY rank').bind(account).all();
  for (const r of results) if (tiers[r.rank]) wins[r.rank] = r.n;
  const {results: log} = await env.DB.prepare('SELECT rank, won FROM ranked_log WHERE account = ? ORDER BY at, rowid').bind(account).all();
  return replay([...legacyEvents(wins), ...log.map(e => ({rank: e.rank, won: !!e.won}))]);
}
async function profile(env, account) {
  const user = await env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(account).first();
  const {results} = await env.DB.prepare('SELECT at FROM logins WHERE account = ? ORDER BY id DESC LIMIT 5').bind(account).all();
  const online = await env.DB.prepare('SELECT count(*) AS games, coalesce(sum(won), 0) AS wins FROM online_results WHERE account = ?').bind(account).first();
  return {name: user.name, master: isMaster(user.name), logins: results.map(r => r.at), standing: await career(env, account), online: {games: online.games, wins: online.wins}};
}
async function readJson(request, limit = 2048) {
  const text = await request.text(); if (text.length > limit) deny(413, '입력 내용이 너무 깁니다.');
  try { return JSON.parse(text); } catch { deny(400, '입력을 확인해 주세요.'); }
}
export function allowedOrigin(env, request) {
  const origin = request.headers.get('Origin'); if (!origin) return true;
  const list = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return list.includes(origin) || new URL(origin).host === new URL(request.url).host;
}

export async function handleAccount(request, env, action) {
  try {
    const now = Date.now(), secure = new URL(request.url).protocol === 'https:' || request.headers.get('X-Forwarded-Proto') === 'https';
    const token = sessionToken(request), tokenHash = await sha256(token);
    const session = token ? await env.DB.prepare('SELECT account FROM sessions WHERE token = ? AND expires > ?').bind(tokenHash, now).first() : null;
    if (request.method === 'GET' && action === 'me') return json(200, {user: session ? await profile(env, session.account) : null});
    if (request.method === 'GET' && action === 'data') {
      if (!session) deny(401, '로그인이 필요합니다.');
      const row = await env.DB.prepare('SELECT data, updated FROM player_data WHERE account = ?').bind(session.account).first();
      return json(200, {data: row ? JSON.parse(row.data) : null, updated: row?.updated ?? null});
    }
    if (!['register', 'login', 'logout', 'result', 'data'].includes(action)) deny(404, '지원하지 않는 요청입니다.');
    if (!['POST', 'PUT'].includes(request.method)) deny(405, '지원하지 않는 요청 방식입니다.');
    if (!allowedOrigin(env, request) || request.headers.get('Sec-Fetch-Site') === 'cross-site') deny(403, '이 주소에서 요청할 수 없습니다.');
    if ((request.headers.get('Content-Type') || '').split(';')[0] !== 'application/json') deny(415, 'JSON 요청이 필요합니다.');
    const cookie = (value, age) => ({'Set-Cookie': `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`});
    if (action === 'logout') {
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(tokenHash).run();
      return json(200, {user: null}, cookie('', 0));
    }
    if (action === 'data') {
      // Saved player data: settings, tutorial calibration, achievements - one JSON document, last write wins.
      if (!session) deny(401, '로그인이 필요합니다.');
      const data = await readJson(request, DATA_LIMIT);
      if (!data || typeof data !== 'object' || Array.isArray(data)) deny(400, '저장할 내용을 확인해 주세요.');
      await env.DB.prepare('INSERT INTO player_data VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(session.account, JSON.stringify(data), now).run();
      return json(200, {updated: now});
    }
    if (action === 'result') {
      if (!session) deny(401, '로그인 후 계정에 등급이 저장됩니다.');
      const r = await readJson(request);
      if (typeof r?.match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(r.match) || !Number.isInteger(r.rank) || !tiers[r.rank] || typeof r.won !== 'boolean') deny(400, '경기 결과를 확인해 주세요.');
      // Every result is logged once per match (wins and losses - losses can demote, 12-04).
      const old = await env.DB.prepare('SELECT 1 FROM ranked_wins WHERE account = ? AND match = ?').bind(session.account, r.match).first();
      if (!old) await env.DB.prepare('INSERT OR IGNORE INTO ranked_log VALUES(?,?,?,?,?)').bind(session.account, r.match, r.rank, r.won ? 1 : 0, now).run();
      return json(200, {user: await profile(env, session.account)});
    }
    throttle(request.headers.get('CF-Connecting-IP') || 'local');
    const data = await readJson(request);
    const name = typeof data?.name === 'string' ? data.name.trim().normalize('NFC') : '', password = data?.password;
    if (!/^[가-힣a-zA-Z0-9_]{2,20}$/u.test(name) || typeof password !== 'string' || password.length < minPassword(name) || password.length > 128)
      deny(400, '아이디는 한글·영문·숫자·밑줄 2~20자, 비밀번호는 8~128자로 입력하세요.');
    const registering = action === 'register';
    let account = await env.DB.prepare('SELECT * FROM accounts WHERE name = ?').bind(name).first();
    const salt = registering ? random(16) : account?.salt ?? '0'.repeat(32);
    const verifier = await derive(password, salt);
    if (!registering && (!account || !same(verifier, account.verifier))) deny(401, '아이디 또는 비밀번호를 확인하세요.');
    if (registering) {
      const ins = await env.DB.prepare('INSERT INTO accounts(name, salt, verifier, created) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING').bind(name, salt, verifier, now).run();
      if (!ins.meta.changes) deny(409, '이미 사용 중인 아이디입니다.');
      account = {id: ins.meta.last_row_id};
    }
    const fresh = random(32);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires <= ? OR token = ?').bind(now, tokenHash),
      env.DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await sha256(fresh), account.id, now + week * 1000),
      env.DB.prepare('INSERT INTO logins(account, at) VALUES(?,?)').bind(account.id, now),
      env.DB.prepare('DELETE FROM logins WHERE account = ? AND id NOT IN (SELECT id FROM logins WHERE account = ? ORDER BY id DESC LIMIT 20)').bind(account.id, account.id),
    ]);
    return json(registering ? 201 : 200, {user: await profile(env, account.id)}, cookie(fresh, week));
  } catch (error) {
    if (!error.status) console.error('accounts:', error.message);
    return json(error.status || 500, {error: error.status ? error.message : '계정 요청을 처리하지 못했습니다.'});
  }
}
