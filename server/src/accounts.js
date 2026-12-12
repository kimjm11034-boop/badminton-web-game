// Accounts on Cloudflare D1 - the same API as lobby/accounts.mjs (me, register, login, logout, result) plus
// `data`, the player's saved settings / tutorial calibration / achievements (12-02).
// Passwords: PBKDF2-SHA256 (Workers' WebCrypto; 100k iterations is the platform maximum), per-account salt.
import {tiers} from '../../game/rules/ranks.js';
import {career} from './standing.js';
import {notifyRankingChange} from './ranking-feed.js';
import {isMaster, minPassword} from '../../game/rules/masters.js';
import {cleanNickname, nicknameProblem, displayName, MASTER_NICKNAME} from '../../game/rules/nickname.js';
import {replaySplitLadder, MAX_MMR} from '../../game/rules/ladder.js';
import {validSingleScore} from '../../game/rules/gold.js';
import {balance, ownedItems, settle, paySingle, buy, payRename} from './gold.js';
import {singleToken, readSingleToken, SINGLE_MIN_MS} from './tickets.js';
import {missions, missionRow, claimMissions} from './missions.js';
import {SINGLE_SMASH_MAX, SINGLE_PERFECT_MAX} from '../../game/rules/missions.js';
import {notifyAlert} from './health.js';

// Masters stay signed in for a year on a device they have logged in on once (user 12-06: "내가 들어갈 때만 자동 로그인").
// Everyone else stays signed in for 30 days, renewed whenever they come back (user 12-06: "각 유저들 로그인 저장") -
// a player who visits at least once a month never has to sign in again on that device.
const cookieName = 'astra_session', month = 30 * 24 * 3600, year = 365 * 24 * 3600, day = 24 * 3600 * 1000, DATA_LIMIT = 32 * 1024;
const MASTER_COINS = 9999;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async v => hex(await crypto.subtle.digest('SHA-256', enc.encode(v)));
async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000}, key, 256));
}
// SQLite / D1: "UNIQUE constraint failed: accounts.nickname" (the accounts_nickname index, migration 0005).
export const uniqueNickname = e => /UNIQUE constraint failed: accounts\.nickname/i.test(String(e?.message ?? e));
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export const deny = (status, message) => { throw Object.assign(new Error(message), {status}); };
// 12-11: one JSON line per server-side failure (no status, or 5xx) for `wrangler tail` / Workers Logs. Expected
// refusals (4xx from deny) are not logged. `config` is the operator-facing cause of a configuration 503.
export function logError(at, fields, error, env = null, ctx = null) {
  if (error?.status && error.status < 500) return;
  const entry = {at, ...fields, status: error?.status || 500, error: error?.config || error?.message || String(error),
    stack: error?.status ? undefined : String(error?.stack || '').split('\n').slice(1, 4).map(s => s.trim()).join(' | ')};
  console.error(JSON.stringify(entry));
  if (env) notifyAlert(env, ctx, entry);
}
export const json = (status, value, headers = {}) => new Response(JSON.stringify(value), {status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers}});

// Sign-in / sign-up attempts: 25 per IP per 10 minutes.
// Layer 1 (this isolate's memory) answers at once but each Worker isolate has its own count, and a restart clears it.
// Layer 2 (12-11) is shared by every isolate: the Limiter Durable Object for this IP (limiter.js). If the limiter
// cannot be reached the request goes on (layer 1 still applies) - see DEVELOPER_GUIDE 10절 for the WAF rule on top.
const AUTH_LIMIT = 25, AUTH_WINDOW_MS = 600000;
const START_LIMIT = 60, RESULT_LIMIT = 20, RESULT_WINDOW_MS = 600000;
const attempts = new Map();
export function throttle(ip, bucket = 'auth', limit = AUTH_LIMIT, windowMs = AUTH_WINDOW_MS) {
  const now = Date.now(), k = bucket + ':' + ip;
  for (const [key, e] of attempts) if (e.until <= now) attempts.delete(key);
  const u = attempts.get(k) ?? {count: 0, until: now + windowMs}; attempts.set(k, u);
  if (++u.count > limit) deny(429, '잠시 후 다시 시도해 주세요.');
}
export async function sharedThrottle(env, ip, bucket = 'auth', limit = AUTH_LIMIT, windowMs = AUTH_WINDOW_MS) {
  if (!env.LIMITER) return;
  let verdict = null;
  try {
    const r = await env.LIMITER.get(env.LIMITER.idFromName(bucket + ':' + ip)).fetch('https://limiter/hit', {method: 'POST', body: JSON.stringify({limit, windowMs})});
    verdict = await r.json();
  } catch (e) { console.error(JSON.stringify({at: 'limiter', error: e.message})); return; }
  if (!verdict.ok) deny(429, '잠시 후 다시 시도해 주세요.');
}
export function sessionToken(request) {
  return (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1) || '';
}
export async function sessionAccount(env, request) {
  const token = sessionToken(request); if (!token) return null;
  const row = await env.DB.prepare('SELECT a.id, a.name, a.nickname FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.token = ? AND s.expires > ?').bind(await sha256(token), Date.now()).first();
  // `name` here is what other players see: the nickname.
  return row ? {id: row.id, name: displayName(row)} : null;
}
// career() lives in standing.js (12-11: snapshot + rows since, instead of replaying the whole log on every call).
export {career};
// 랭킹 급수 (12-11, 12-13 단식·복식 분리): singles & doubles rate independently while profile wins/losses stay combined.
export async function ladder(env, account, until = Number.MAX_SAFE_INTEGER) {
  const [{results: log}, owner] = await Promise.all([
    env.DB.prepare('SELECT won, margin, at, coalesce(doubles, 0) AS doubles FROM ranking_log WHERE account = ? AND at < ? ORDER BY at, rowid').bind(account, until).all(),
    env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(account).first()]);
  const ranking = replaySplitLadder(log.map(e => ({won: !!e.won, margin: e.margin, at: e.at, doubles: !!e.doubles})), Math.min(until, Date.now()));
  if (isMaster(owner?.name)) {
    const top = {rank: tiers.length - 1, points: 100, shield: 0, mmr: MAX_MMR};
    Object.assign(ranking, top);
    Object.assign(ranking.singles, top);
    Object.assign(ranking.doubles, top);
  }
  return ranking;
}
async function profile(env, account) {
  // 12-06 (optimisation): all profile reads at once, together with the career.
  const [user, {results}, online, {plays}, standing, ranking] = await Promise.all([
    env.DB.prepare('SELECT name, nickname FROM accounts WHERE id = ?').bind(account).first(),
    env.DB.prepare('SELECT at FROM logins WHERE account = ? ORDER BY id DESC LIMIT 5').bind(account).all(),
    env.DB.prepare('SELECT count(*) AS games, coalesce(sum(won), 0) AS wins FROM online_results WHERE account = ?').bind(account).first(),
    env.DB.prepare('SELECT count(*) AS plays FROM play_entries WHERE account=?').bind(account).first(),
    career(env, account), ladder(env, account)]);
  const master = isMaster(user.name);
  // 금화 (12-09): grants that are due (sign-up, promotions, last month's salary), then the balance and bought items.
  // Tier benefits follow the public (ranking) tier.
  if (!master) await settle(env.DB, account, ranking, Date.now(), async to => (await ladder(env, account, to)).rank);
  const [gold, owned, board] = await Promise.all([master ? MASTER_COINS : balance(env.DB, account), master ? [] : ownedItems(env.DB, account), missions(env.DB, account)]);
  // name = login ID (keys the saved data), nickname = what everyone sees.
  return {name: user.name, nickname: displayName(user), plays, master, coins: gold, owned, missions: board, logins: results.map(r => r.at), ...standing, ranking, online: {games: online.games, wins: online.wins}};
}
export async function readJson(request, limit = 2048) {
  const text = await request.text(); if (text.length > limit) deny(413, '입력 내용이 너무 깁니다.');
  try { return JSON.parse(text); } catch { deny(400, '입력을 확인해 주세요.'); }
}
// Proposal D (12-11): only when local `npm run dev` passes DEV_ALLOW_LAN=1 (never in wrangler.toml), allow private
// LAN / Android emulator (10.0.2.2) HTTP dev origins so phones and emulators can talk to the local PC server.
const PRIVATE_LAN = /^(?:localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;
export function allowedOrigin(env, request) {
  const origin = request.headers.get('Origin'); if (!origin) return true;
  const list = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  let parsed; try { parsed = new URL(origin); } catch { return false; }
  if (list.includes(origin) || parsed.host === new URL(request.url).host) return true;
  return env?.DEV_ALLOW_LAN === '1' && parsed.protocol === 'http:' && PRIVATE_LAN.test(parsed.hostname);
}

export async function handleAccount(request, env, action, ctx = null) {
  try {
    const now = Date.now(), secure = new URL(request.url).protocol === 'https:' || request.headers.get('X-Forwarded-Proto') === 'https';
    const token = sessionToken(request), tokenHash = await sha256(token);
    const session = token ? await env.DB.prepare('SELECT account, expires FROM sessions WHERE token = ? AND expires > ?').bind(tokenHash, now).first() : null;
    const cookie = (value, age) => ({'Set-Cookie': `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`});
    if (request.method === 'GET' && action === 'me') {
      if (!session) return json(200, {user: null});
      const user = await profile(env, session.account), age = user.master ? year : month;
      // Sliding sign-in: at most once a day, push the expiry back to a full period and send the cookie again.
      if (session.expires < now + age * 1000 - day) {
        await env.DB.prepare('UPDATE sessions SET expires = ? WHERE token = ?').bind(now + age * 1000, tokenHash).run();
        return json(200, {user}, cookie(token, age));
      }
      return json(200, {user});
    }
    if (request.method === 'GET' && action === 'data') {
      if (!session) deny(401, '로그인이 필요합니다.');
      const row = await env.DB.prepare('SELECT data, updated FROM player_data WHERE account = ?').bind(session.account).first();
      return json(200, {data: row ? JSON.parse(row.data) : null, updated: row?.updated ?? null});
    }
    if (request.method === 'GET' && action === 'nickname') {
      // 중복 확인 (12-06): is this nickname free? Sign-up only goes ahead with a free one; register checks again.
      const nickname = cleanNickname(new URL(request.url).searchParams.get('name'));
      const problem = nicknameProblem(nickname);
      if (problem) return json(200, {available: false, message: problem});
      const taken = await env.DB.prepare('SELECT 1 FROM accounts WHERE nickname = ?').bind(nickname).first();
      return json(200, taken ? {available: false, message: '이미 사용 중인 닉네임입니다.'} : {available: true, message: '사용할 수 있는 닉네임입니다.'});
    }
    if (!['register', 'login', 'logout', 'start', 'result', 'data', 'play', 'nickname', 'buy', 'lesson', 'mission', 'delete'].includes(action)) deny(404, '지원하지 않는 요청입니다.');
    if (!['POST', 'PUT'].includes(request.method)) deny(405, '지원하지 않는 요청 방식입니다.');
    if (!allowedOrigin(env, request) || request.headers.get('Sec-Fetch-Site') === 'cross-site') deny(403, '이 주소에서 요청할 수 없습니다.');
    if ((request.headers.get('Content-Type') || '').split(';')[0] !== 'application/json') deny(415, 'JSON 요청이 필요합니다.');
    if (action === 'logout') {
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(tokenHash).run();
      return json(200, {user: null}, cookie('', 0));
    }
    if (action === 'delete') {
      if (!session) deny(401, '로그인이 필요합니다.');
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      throttle(ip, 'delete', 10, 600000);
      await sharedThrottle(env, ip, 'delete', 10, 600000);
      const {password} = (await readJson(request)) ?? {};
      if (typeof password !== 'string' || !password || password.length > 128) deny(400, '현재 비밀번호를 입력해 주세요.');
      const owner = await env.DB.prepare('SELECT id, name, salt, verifier FROM accounts WHERE id = ?').bind(session.account).first();
      if (!owner) deny(404, '계정을 찾을 수 없습니다.');
      if (isMaster(owner.name)) deny(403, '마스터 계정은 앱에서 삭제할 수 없습니다.');
      const verifier = await derive(password, owner.salt);
      if (!same(verifier, owner.verifier)) deny(401, '비밀번호가 일치하지 않습니다.');
      const id = owner.id;
      await env.DB.batch([
        env.DB.prepare('DELETE FROM friend_invites WHERE from_account = ? OR to_account = ?').bind(id, id),
        env.DB.prepare('DELETE FROM friendships WHERE requester = ? OR addressee = ?').bind(id, id),
        env.DB.prepare('DELETE FROM ranking_mode_standing WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM ranking_standing WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM mission_log WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM owned_items WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM gold_log WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM ranking_log WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM active_games WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM ranked_standing WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM ranked_log WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM ranked_wins WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM play_entries WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM player_data WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM online_results WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM logins WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM sessions WHERE account = ?').bind(id),
        env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(id),
      ]);
      ctx?.waitUntil(notifyRankingChange(env));
      return json(200, {user: null, deleted: true}, cookie('', 0));
    }
    if (action === 'data') {
      // Saved player data: settings, tutorial calibration, achievements - one JSON document, last write wins.
      if (!session) deny(401, '로그인이 필요합니다.');
      const data = await readJson(request, DATA_LIMIT);
      if (!data || typeof data !== 'object' || Array.isArray(data)) deny(400, '저장할 내용을 확인해 주세요.');
      await env.DB.prepare('INSERT INTO player_data VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(session.account, JSON.stringify(data), now).run();
      return json(200, {updated: now});
    }
    if (action === 'play') {
      if (!session) deny(401, '로그인이 필요합니다.');
      const {match} = (await readJson(request)) ?? {};
      if (typeof match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(match)) deny(400, '경기 번호를 확인해 주세요.');
      await env.DB.prepare('INSERT OR IGNORE INTO play_entries VALUES(?,?)').bind(session.account,match).run();
      return json(200, await env.DB.prepare('SELECT count(*) AS plays FROM play_entries WHERE account=?').bind(session.account).first());
    }
    if (action === 'start') {
      // Single-play match start token (12-11, QA-02): signed with account + match + start time.
      if (!session) deny(401, '로그인이 필요합니다.');
      throttle(String(session.account), 'start', START_LIMIT, RESULT_WINDOW_MS);
      await sharedThrottle(env, String(session.account), 'start', START_LIMIT, RESULT_WINDOW_MS);
      const {match} = (await readJson(request)) ?? {};
      if (typeof match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(match)) deny(400, '경기 번호를 확인해 주세요.');
      return json(200, {token: await singleToken(env, session.account, match, now)});
    }
    if (action === 'result') {
      if (!session) deny(401, '로그인 후 계정에 등급이 저장됩니다.');
      throttle(String(session.account), 'result', RESULT_LIMIT, RESULT_WINDOW_MS);
      await sharedThrottle(env, String(session.account), 'result', RESULT_LIMIT, RESULT_WINDOW_MS);
      const r = await readJson(request);
      if (typeof r?.match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(r.match) || !Number.isInteger(r.rank) || !tiers[r.rank] || typeof r.won !== 'boolean' || !validSingleScore(r.score, r.won))
        deny(400, '경기 결과를 확인해 주세요.');
      // One-time match token & minimum play duration check (12-11, QA-02).
      const tok = await readSingleToken(env, r.token, now);
      if (!tok || tok.account !== String(session.account) || tok.match !== r.match) deny(403, '경기 시작 확인이 필요합니다.');
      const rawMin = env?.SINGLE_MIN_MS;
      const minMs = rawMin !== undefined && rawMin !== null && rawMin !== '' && Number.isFinite(Number(rawMin)) ? Number(rawMin) : SINGLE_MIN_MS;
      if (now - tok.issuedAt < minMs) deny(403, '경기 시간이 너무 짧아 결과를 저장할 수 없습니다.');
      // Every result is logged once per match (wins and losses - losses can demote, 12-04).
      const [oldWin, oldLog] = await Promise.all([
        env.DB.prepare('SELECT 1 FROM ranked_wins WHERE account = ? AND match = ?').bind(session.account, r.match).first(),
        env.DB.prepare('SELECT 1 FROM ranked_log WHERE account = ? AND match = ?').bind(session.account, r.match).first()]);
      const old = !!(oldWin || oldLog);
      const [mine, theirs] = r.score, margin = Math.abs(mine - theirs);
      if (!old) await env.DB.prepare('INSERT OR IGNORE INTO ranked_log(account, match, rank, won, at, margin) VALUES(?,?,?,?,?,?)').bind(session.account, r.match, r.rank, r.won ? 1 : 0, now, margin).run();
      // 미션 (12-11): the game counts once (after QA-02 token/score checks); smashes / PERFECTs capped per game.
      const shots = (v, max) => Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0;
      if (!old) await missionRow(env.DB, session.account, {ref: 'single:' + r.match, kind: 'single', won: r.won, margin: margin ?? 0,
        smash: shots(r.stats?.smash, SINGLE_SMASH_MAX), perfect: shots(r.stats?.perfect, SINGLE_PERFECT_MAX)}, now).run();
      // 금화 (12-09, 12-12 1,000 daily 0-gold cap): paid once per match, at the tier played (never above the player's tier before this result).
      let gold = null;
      if (!old) {
        const owner = await env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(session.account).first();
        if (!isMaster(owner?.name)) {
          const {standing} = await career(env, session.account, now);
          gold = await paySingle(env.DB, session.account, {match: r.match, won: r.won, mine, theirs, doubles: r.doubles === true, rank: Math.min(r.rank, standing.rank)}, now);
        }
      }
      return json(200, {user: await profile(env, session.account), gold});
    }
    if (action === 'lesson') {
      // 미션 (12-11/12-12): a lesson course finished in the academy (game/screen/match.js), once per course id.
      if (!session) deny(401, '로그인하면 미션 진행이 기록됩니다.');
      throttle(String(session.account), 'lesson', RESULT_LIMIT, RESULT_WINDOW_MS);
      await sharedThrottle(env, String(session.account), 'lesson', RESULT_LIMIT, RESULT_WINDOW_MS);
      const {id} = (await readJson(request)) ?? {};
      if (typeof id !== 'string' || !/^[a-z0-9-]{6,40}$/.test(id)) deny(400, '레슨 기록을 확인해 주세요.');
      await missionRow(env.DB, session.account, {ref: 'lesson:' + id, kind: 'lesson'}, now).run();
      return json(200, {user: await profile(env, session.account)});
    }
    if (action === 'mission') {
      // 미션 보상 받기: one finished mission (ref) or all of them ('all'). Masters' gold is fixed.
      if (!session) deny(401, '로그인한 계정만 미션 보상을 받을 수 있습니다.');
      const {ref} = (await readJson(request)) ?? {};
      const owner = await env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(session.account).first();
      if (isMaster(owner?.name)) deny(403, '마스터 계정은 금화가 고정이라 미션 보상이 없습니다.');
      const gold = await claimMissions(env.DB, session.account, ref, now);
      return json(200, {user: await profile(env, session.account), gold});
    }
    if (action === 'buy') {
      // 상점 (12-09): one item for gold. Masters own everything already.
      if (!session) deny(401, '로그인한 계정만 금화로 살 수 있습니다.');
      const {item} = (await readJson(request)) ?? {};
      const owner = await env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(session.account).first();
      if (!isMaster(owner?.name)) { const r = await ladder(env, session.account); await buy(env.DB, session.account, item, Math.max(r.rank ?? 0, r.peak ?? 0), now); }
      return json(200, {user: await profile(env, session.account)});
    }
    if (action === 'nickname') {
      // 닉네임 변경권 (shop, 12-06). 12-09: paid with gold (1,000); masters change it for free.
      if (!session) deny(401, '로그인이 필요합니다.');
      const owner = await env.DB.prepare('SELECT name, nickname FROM accounts WHERE id = ?').bind(session.account).first();
      const paying = !isMaster(owner?.name);
      const nickname = cleanNickname((await readJson(request))?.nickname);
      const back = nickname === MASTER_NICKNAME;   // a master may go back to 아우라
      if (!back) { const problem = nicknameProblem(nickname); if (problem) deny(400, problem); }
      // QA-09: reject renaming to the current nickname before charging 1,000 gold.
      if (owner && nickname.toLowerCase() === displayName(owner).toLowerCase()) deny(400, '현재 사용 중인 닉네임과 같습니다.');
      const taken = back ? null : await env.DB.prepare('SELECT 1 FROM accounts WHERE nickname = ? AND id <> ?').bind(nickname, session.account).first();
      if (taken) deny(409, '이미 사용 중인 닉네임입니다.');
      if (paying && back) deny(400, '사용할 수 없는 닉네임입니다.');
      if (paying) await payRename(env.DB, session.account, nickname, now);
      else try { await env.DB.prepare('UPDATE accounts SET nickname = ? WHERE id = ?').bind(back ? null : nickname, session.account).run(); }
        catch (e) { if (/unique|constraint/i.test(String(e?.message))) deny(409, '이미 사용 중인 닉네임입니다.'); throw e; }
      return json(200, {user: await profile(env, session.account)});
    }
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    throttle(ip); await sharedThrottle(env, ip);
    const data = await readJson(request);
    const name = typeof data?.name === 'string' ? data.name.trim().normalize('NFC') : '', password = data?.password;
    if (!/^[가-힣a-zA-Z0-9_]{2,20}$/u.test(name) || typeof password !== 'string' || password.length < minPassword(name) || password.length > 128)
      deny(400, '아이디는 한글·영문·숫자·밑줄 2~20자, 비밀번호는 8~128자로 입력하세요.');
    const registering = action === 'register';
    // Sign-up nickname (masters are 아우라). Older clients that send none use the ID as the nickname.
    const nickname = registering && !isMaster(name) ? cleanNickname(data?.nickname) || name : null;
    if (nickname) {
      const problem = nicknameProblem(nickname); if (problem) deny(400, problem);
      if (await env.DB.prepare('SELECT 1 FROM accounts WHERE nickname = ?').bind(nickname).first()) deny(409, '이미 사용 중인 닉네임입니다.');
    }
    let account = await env.DB.prepare('SELECT * FROM accounts WHERE name = ?').bind(name).first();
    // A taken ID is refused before the (deliberately slow) password hash.
    if (registering && account) deny(409, '이미 사용 중인 아이디입니다.');
    const salt = registering ? random(16) : account?.salt ?? '0'.repeat(32);
    const verifier = await derive(password, salt);
    if (!registering && (!account || !same(verifier, account.verifier))) deny(401, '아이디 또는 비밀번호를 확인하세요.');
    if (registering) {
      // 12-11 (race): two sign-ups at once can pass the checks above together. Only an ID clash is "nothing to do"
      // (ON CONFLICT(name)); a nickname clash still raises the accounts_nickname UNIQUE error and gets its own 409
      // (it used to be swallowed by a bare ON CONFLICT DO NOTHING and reported as a taken ID).
      let ins;
      try {
        ins = await env.DB.prepare('INSERT INTO accounts(name, salt, verifier, created, nickname) VALUES(?,?,?,?,?) ON CONFLICT(name) DO NOTHING').bind(name, salt, verifier, now, nickname).run();
      } catch (e) {
        if (uniqueNickname(e)) deny(409, '이미 사용 중인 닉네임입니다.');
        throw e;
      }
      if (!ins.meta.changes) deny(409, '이미 사용 중인 아이디입니다.');
      account = {id: ins.meta.last_row_id};
    }
    const fresh = random(32), age = isMaster(name) ? year : month;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires <= ? OR token = ?').bind(now, tokenHash),
      env.DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await sha256(fresh), account.id, now + age * 1000),
      env.DB.prepare('INSERT INTO logins(account, at) VALUES(?,?)').bind(account.id, now),
      env.DB.prepare('DELETE FROM logins WHERE account = ? AND id NOT IN (SELECT id FROM logins WHERE account = ? ORDER BY id DESC LIMIT 20)').bind(account.id, account.id),
    ]);
    return json(registering ? 201 : 200, {user: await profile(env, account.id)}, cookie(fresh, age));
  } catch (error) {
    logError('accounts', {action, method: request.method}, error, env, ctx);
    return json(error.status || 500, {error: error.status ? error.message : '계정 요청을 처리하지 못했습니다.'});
  }
}
