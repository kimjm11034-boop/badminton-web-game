import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { tiers, replay, rankedRecord, legacyEvents } from '../game/rules/ranks.js';
import { isMaster, minPassword } from '../game/rules/masters.js';
import { cleanNickname, nicknameProblem, displayName, MASTER_NICKNAME } from '../game/rules/nickname.js';
import { replaySplitLadder, MAX_MMR } from '../game/rules/ladder.js';
import { validSingleScore } from '../game/rules/gold.js';
import { balance, ownedItems, settle, paySingle, buy, payRename } from '../server/src/gold.js';
import { SINGLE_MIN_MS, SINGLE_MAX_MS } from '../server/src/tickets.js';
import { missions, missionRow, claimMissions } from '../server/src/missions.js';
import { SINGLE_SMASH_MAX, SINGLE_PERFECT_MAX } from '../game/rules/missions.js';
import { getLeaderboard } from '../server/src/leaderboard.js';
import { searchUsers, listFriends, requestFriend, respondFriend, removeFriend, sendInvite, dismissInvite } from '../server/src/friends.js';

const derive = promisify(scrypt);
const cookieName = 'astra_session';
const month = 30 * 24 * 3600, year = 365 * 24 * 3600, MASTER_COINS = 9999;
const digest = value => createHash('sha256').update(value).digest('hex');
const deny = (status, message) => { throw Object.assign(new Error(message), { status }); };

export function createAccounts(file, { minMatchMs = SINGLE_MIN_MS } = {}) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  const localSecret = randomBytes(32).toString('hex');
  const signMatch = (account, match, issuedAt) => {
    const body = Buffer.from(['SINGLE', String(account), String(match), String(issuedAt)].join('|')).toString('base64url');
    const sig = createHmac('sha256', localSecret).update(body).digest('base64url');
    return body + '.' + sig;
  };
  const verifyMatch = (t, now) => {
    const [b, sig] = String(t || '').split('.'); if (!b || !sig) return null;
    const expect = createHmac('sha256', localSecret).update(b).digest('base64url');
    const ab = Buffer.from(sig), bb = Buffer.from(expect);
    if (ab.length !== bb.length || !timingSafeEqual(ab, bb)) return null;
    const [kind, account, match, issued] = Buffer.from(b, 'base64url').toString('utf8').split('|'), issuedAt = Number(issued);
    if (kind !== 'SINGLE' || !account || !match || !Number.isFinite(issuedAt)) return null;
    if (issuedAt > now + 5000 || now - issuedAt > SINGLE_MAX_MS) return null;
    return { account, match, issuedAt };
  };
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, salt TEXT NOT NULL, verifier BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS logins (
      id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS login_owner ON logins(account,id);
    CREATE TABLE IF NOT EXISTS play_entries (account INTEGER NOT NULL REFERENCES accounts(id), match TEXT NOT NULL, PRIMARY KEY(account,match));
    CREATE TABLE IF NOT EXISTS ranked_log (
      account INTEGER NOT NULL REFERENCES accounts(id), match TEXT NOT NULL, rank INTEGER NOT NULL, won INTEGER NOT NULL, at INTEGER NOT NULL,
      margin INTEGER, PRIMARY KEY(account,match)
    );
    CREATE TABLE IF NOT EXISTS ranked_wins (
      account INTEGER NOT NULL REFERENCES accounts(id), match TEXT NOT NULL, rank INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY(account,match)
    );
  `);
  // Local databases made before 12-04 lack the margin column.
  try { db.exec('ALTER TABLE ranked_log ADD COLUMN margin INTEGER'); } catch {}
  // Nicknames (12-06, same as server/migrations/0005_nickname.sql).
  try {
    db.exec('ALTER TABLE accounts ADD COLUMN nickname TEXT COLLATE NOCASE');
    db.exec("UPDATE accounts SET nickname=name WHERE nickname IS NULL AND lower(name) NOT IN ('kimjaemin','kimjaemin1')");
  } catch {}
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS accounts_nickname ON accounts(nickname)');
  db.exec("INSERT OR IGNORE INTO play_entries SELECT account,match FROM ranked_wins UNION SELECT account,match FROM ranked_log;");
  // 랭킹 (12-11, 12-13 단식/복식 분리, same as server/migrations/0009 + 0014).
  db.exec(`CREATE TABLE IF NOT EXISTS ranking_log (account INTEGER NOT NULL REFERENCES accounts(id), room TEXT NOT NULL, won INTEGER NOT NULL,
    margin INTEGER NOT NULL, at INTEGER NOT NULL, doubles INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account, room))`);
  try { db.exec('ALTER TABLE ranking_log ADD COLUMN doubles INTEGER NOT NULL DEFAULT 0'); } catch {}
  db.exec("DELETE FROM ranked_log WHERE match LIKE 'tour:%'");
  // 금화 (12-09, same as server/migrations/0008_gold.sql).
  db.exec(`
    CREATE TABLE IF NOT EXISTS gold_log (
      id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), amount INTEGER NOT NULL,
      reason TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(account, ref)
    );
    CREATE INDEX IF NOT EXISTS gold_owner ON gold_log(account, reason, at);
    CREATE TABLE IF NOT EXISTS owned_items (
      account INTEGER NOT NULL REFERENCES accounts(id), item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(account, item)
    );
    CREATE TABLE IF NOT EXISTS mission_log (
      account INTEGER NOT NULL REFERENCES accounts(id), ref TEXT NOT NULL, kind TEXT NOT NULL, won INTEGER NOT NULL DEFAULT 0,
      margin INTEGER NOT NULL DEFAULT 0, smash INTEGER NOT NULL DEFAULT 0, perfect INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL,
      PRIMARY KEY (account, ref)
    );
    CREATE INDEX IF NOT EXISTS mission_order ON mission_log(account, at);
    CREATE TABLE IF NOT EXISTS player_data (
      account INTEGER PRIMARY KEY REFERENCES accounts(id), data TEXT NOT NULL, updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ranking_standing (
      account INTEGER NOT NULL REFERENCES accounts(id), season INTEGER NOT NULL, rank INTEGER NOT NULL DEFAULT 0,
      points REAL NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
      best_tier INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL,
      PRIMARY KEY (account, season)
    );
    CREATE INDEX IF NOT EXISTS ranking_standing_board ON ranking_standing(season, rank DESC, points DESC, wins DESC, updated ASC);
    CREATE TABLE IF NOT EXISTS ranking_mode_standing (
      account INTEGER NOT NULL REFERENCES accounts(id), season INTEGER NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('singles', 'doubles')),
      rank INTEGER NOT NULL DEFAULT 0, points REAL NOT NULL DEFAULT 0, mmr INTEGER NOT NULL DEFAULT 1000,
      wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, best_tier INTEGER NOT NULL DEFAULT 0,
      games INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, PRIMARY KEY (account, season, mode)
    );
    CREATE INDEX IF NOT EXISTS ranking_mode_standing_board ON ranking_mode_standing(season, mode, rank DESC, points DESC, mmr DESC, wins DESC, updated ASC);
    CREATE TABLE IF NOT EXISTS friendships (
      requester INTEGER NOT NULL REFERENCES accounts(id),
      addressee INTEGER NOT NULL REFERENCES accounts(id),
      status TEXT NOT NULL CHECK(status IN ('pending', 'accepted')),
      created INTEGER NOT NULL,
      updated INTEGER NOT NULL,
      PRIMARY KEY (requester, addressee),
      CHECK (requester <> addressee)
    );
    CREATE INDEX IF NOT EXISTS friendships_addressee ON friendships(addressee, status, updated DESC);
    CREATE INDEX IF NOT EXISTS friendships_requester ON friendships(requester, status, updated DESC);
    CREATE TABLE IF NOT EXISTS friend_invites (
      id TEXT PRIMARY KEY,
      from_account INTEGER NOT NULL REFERENCES accounts(id),
      to_account INTEGER NOT NULL REFERENCES accounts(id),
      room_code TEXT NOT NULL,
      doubles INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL,
      expires INTEGER NOT NULL,
      CHECK (from_account <> to_account)
    );
    CREATE INDEX IF NOT EXISTS friend_invites_to ON friend_invites(to_account, expires DESC);
    CREATE INDEX IF NOT EXISTS friend_invites_pair ON friend_invites(from_account, to_account);
  `);
  // The gold & mission ledgers (server/src/gold.js, missions.js) speak the D1 API; this gives node:sqlite the same shape.
  const wrapRun = r => ({ changes: Number(r.changes), meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } });
  const d1 = {
    prepare(sql) {
      const st = db.prepare(sql);
      const q = (...a) => ({ first: async () => st.get(...a) ?? null, all: async () => ({ results: st.all(...a) }), run: async () => wrapRun(st.run(...a)), now: () => wrapRun(st.run(...a)) });
      return { ...q(), bind: (...a) => q(...a) };
    },
    async batch(list) {
      db.exec('BEGIN IMMEDIATE');
      try { const out = list.map(q => q.now()); db.exec('COMMIT'); return out; } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  const attempts = new Map();
  function throttle(ip, bucket = 'auth', limit = 25, windowMs = 600000) {
    const now = Date.now(), k = bucket + ':' + ip;
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    const usage = attempts.get(k) ?? { count: 0, until: now + windowMs };
    attempts.set(k, usage);
    if (++usage.count > limit) deny(429, '잠시 후 다시 시도해 주세요.');
  }
  function career(account, until = Number.MAX_SAFE_INTEGER) {
    const wins = tiers.map(() => 0);
    for (const row of db.prepare('SELECT rank, count(*) AS n FROM ranked_wins WHERE account=? GROUP BY rank').all(account))
      if (tiers[row.rank]) wins[row.rank] = row.n;
    const log = db.prepare('SELECT rank, won, margin FROM ranked_log WHERE account=? AND at<? ORDER BY at, rowid').all(account, until);
    const events=[...legacyEvents(wins), ...log.map(e => ({ rank: e.rank, won: !!e.won, margin: e.margin ?? undefined }))];
    const standing = replay(events);
    if (isMaster(db.prepare('SELECT name FROM accounts WHERE id=?').get(account)?.name)) Object.assign(standing, { rank: tiers.length - 1, points: 100 });
    return {standing,record:rankedRecord(events)};
  }
  function ladder(account, until = Number.MAX_SAFE_INTEGER) {
    const ranking = replaySplitLadder(db.prepare('SELECT won, margin, at, coalesce(doubles, 0) AS doubles FROM ranking_log WHERE account=? AND at<? ORDER BY at, rowid').all(account, until).map(e => ({ won: !!e.won, margin: e.margin, at: e.at, doubles: !!e.doubles })), Math.min(until, Date.now()));
    if (isMaster(db.prepare('SELECT name FROM accounts WHERE id=?').get(account)?.name)) {
      const top = { rank: tiers.length - 1, points: 100, shield: 0, mmr: MAX_MMR };
      Object.assign(ranking, top);
      Object.assign(ranking.singles, top);
      Object.assign(ranking.doubles, top);
    }
    return ranking;
  }
  async function profile(account) {
    const row = db.prepare('SELECT name, nickname FROM accounts WHERE id=?').get(account);
    const user = { name: row.name, nickname: displayName(row) };
    user.logins = db.prepare('SELECT at FROM logins WHERE account=? ORDER BY id DESC LIMIT 5').all(account).map(row => row.at);
    Object.assign(user,career(account));
    user.plays = db.prepare('SELECT count(*) AS n FROM play_entries WHERE account=?').get(account).n;
    user.master = isMaster(user.name);
    user.ranking = ladder(account);
    if (!user.master) await settle(d1, account, user.ranking, Date.now(), async to => ladder(account, to).rank);
    user.coins = user.master ? MASTER_COINS : await balance(d1, account);
    user.owned = user.master ? [] : await ownedItems(d1, account);
    user.missions = await missions(d1, account);
    return user;
  }
  async function readJson(req) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 2048) deny(413, '입력 내용이 너무 깁니다.');
      chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { deny(400, '입력을 확인해 주세요.'); }
  }
  async function handle(req, res, url) {
    const reply = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(value));
    };
    try {
      const action = url.pathname.slice('/api/account/'.length);
      const token = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(cookieName+'='))?.slice(cookieName.length+1) || '';
      const tokenHash = digest(token);
      const now = Date.now();
      const session = db.prepare('SELECT account FROM sessions WHERE token=? AND expires>?').get(tokenHash, now);
      if (req.method === 'GET' && url.pathname === '/api/health') {
        const t0 = Date.now();
        const row = db.prepare('SELECT 1 AS ok').get();
        const ok = Number(row?.ok) === 1;
        return reply(ok ? 200 : 503, { ok, service: 'local-dev', at: now, ms: Date.now() - t0, checks: { secret: { ok: true }, db: { ok, ms: Date.now() - t0 } } });
      }
      if (req.method === 'GET' && url.pathname === '/api/ranking/leaderboard') {
        const sParam = url.searchParams.get('season');
        const season = sParam !== null && sParam !== '' && /^\d+$/.test(sParam) ? Number(sParam) : null;
        const mode = url.searchParams.get('mode') === 'doubles' ? 'doubles' : 'singles';
        const limit = Number(url.searchParams.get('limit')) || 50;
        return reply(200, await getLeaderboard(d1, { season, mode, viewerAccount: session?.account ?? null, limit, now }));
      }
      if (url.pathname === '/api/friends' || url.pathname.startsWith('/api/friends/')) {
        if ((req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) || req.headers['sec-fetch-site'] === 'cross-site') deny(403, '이 주소에서 요청할 수 없습니다.');
        if (!session) deny(401, '로그인이 필요합니다.');
        const sub = url.pathname === '/api/friends' ? '' : url.pathname.slice('/api/friends/'.length);
        if (req.method === 'GET' && sub === '') return reply(200, await listFriends(d1, session.account, now));
        if (req.method === 'GET' && sub === 'search') {
          throttle(String(session.account), 'friend-search', 30, 60000);
          return reply(200, await searchUsers(d1, session.account, url.searchParams.get('q'), now));
        }
        if (!['request', 'respond', 'remove', 'invite', 'invite/dismiss'].includes(sub)) deny(404, '지원하지 않는 요청입니다.');
        if (req.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') deny(415, 'JSON 요청이 필요합니다.');
        const body = await readJson(req);
        if (sub === 'request') {
          throttle(String(session.account), 'friend-req', 20, 600000);
          return reply(200, await requestFriend(d1, session.account, body, now));
        }
        if (sub === 'respond') return reply(200, await respondFriend(d1, session.account, body?.account, body?.accept, now));
        if (sub === 'remove') return reply(200, await removeFriend(d1, session.account, body?.account));
        if (sub === 'invite') {
          throttle(String(session.account), 'friend-inv', 30, 600000);
          return reply(200, await sendInvite(d1, session.account, body?.account, { code: body?.code, doubles: !!body?.doubles }, now));
        }
        if (sub === 'invite/dismiss') return reply(200, await dismissInvite(d1, session.account, body?.id));
      }
      if (req.method === 'GET' && action === 'me') return reply(200, { user: session ? await profile(session.account) : null });
      if (req.method === 'GET' && action === 'nickname') {
        const nickname = cleanNickname(url.searchParams.get('name')), problem = nicknameProblem(nickname);
        if (problem) return reply(200, { available: false, message: problem });
        const taken = db.prepare('SELECT 1 FROM accounts WHERE nickname=?').get(nickname);
        return reply(200, taken ? { available: false, message: '이미 사용 중인 닉네임입니다.' } : { available: true, message: '사용할 수 있는 닉네임입니다.' });
      }
      if (!['register', 'login', 'logout', 'start', 'result', 'play', 'nickname', 'buy', 'lesson', 'mission', 'delete'].includes(action)) deny(404, '지원하지 않는 요청입니다.');
      if (req.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
      if ((req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) || req.headers['sec-fetch-site'] === 'cross-site') deny(403, '이 주소에서 요청할 수 없습니다.');
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') deny(415, 'JSON 요청이 필요합니다.');
      const cookie = (value, age) => res.setHeader('Set-Cookie', cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(req.socket.encrypted?'; Secure':''));
      if (action === 'logout') {
        db.prepare('DELETE FROM sessions WHERE token=?').run(tokenHash);
        cookie('', 0);
        return reply(200, { user: null });
      }
      if (action === 'delete') {
        if (!session) deny(401, '로그인이 필요합니다.');
        throttle(req.socket.remoteAddress, 'delete', 10, 600000);
        const { password } = (await readJson(req)) ?? {};
        if (typeof password !== 'string' || !password || password.length > 128) deny(400, '현재 비밀번호를 입력해 주세요.');
        const owner = db.prepare('SELECT id, name, salt, verifier FROM accounts WHERE id=?').get(session.account);
        if (!owner) deny(404, '계정을 찾을 수 없습니다.');
        if (isMaster(owner.name)) deny(403, '마스터 계정은 앱에서 삭제할 수 없습니다.');
        const verifier = await derive(password, owner.salt, 64);
        if (!timingSafeEqual(verifier, owner.verifier)) deny(401, '비밀번호가 일치하지 않습니다.');
        const id = owner.id;
        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare('DELETE FROM friend_invites WHERE from_account=? OR to_account=?').run(id, id);
          db.prepare('DELETE FROM friendships WHERE requester=? OR addressee=?').run(id, id);
          db.prepare('DELETE FROM ranking_mode_standing WHERE account=?').run(id);
          db.prepare('DELETE FROM ranking_standing WHERE account=?').run(id);
          db.prepare('DELETE FROM mission_log WHERE account=?').run(id);
          db.prepare('DELETE FROM owned_items WHERE account=?').run(id);
          db.prepare('DELETE FROM gold_log WHERE account=?').run(id);
          db.prepare('DELETE FROM ranking_log WHERE account=?').run(id);
          db.prepare('DELETE FROM ranked_log WHERE account=?').run(id);
          db.prepare('DELETE FROM ranked_wins WHERE account=?').run(id);
          db.prepare('DELETE FROM play_entries WHERE account=?').run(id);
          db.prepare('DELETE FROM player_data WHERE account=?').run(id);
          db.prepare('DELETE FROM logins WHERE account=?').run(id);
          db.prepare('DELETE FROM sessions WHERE account=?').run(id);
          db.prepare('DELETE FROM accounts WHERE id=?').run(id);
          db.exec('COMMIT');
        } catch (err) { db.exec('ROLLBACK'); throw err; }
        cookie('', 0);
        return reply(200, { user: null, deleted: true });
      }
      if (action === 'play') {
        if (!session) deny(401, '로그인이 필요합니다.');
        const {match} = (await readJson(req)) ?? {};
        if (typeof match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(match)) deny(400, '경기 번호를 확인해 주세요.');
        db.prepare('INSERT OR IGNORE INTO play_entries VALUES(?,?)').run(session.account,match);
        return reply(200, db.prepare('SELECT count(*) AS plays FROM play_entries WHERE account=?').get(session.account));
      }
      if (action === 'start') {
        if (!session) deny(401, '로그인이 필요합니다.');
        throttle(String(session.account), 'start', 60, 600000);
        const { match } = (await readJson(req)) ?? {};
        if (typeof match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(match)) deny(400, '경기 번호를 확인해 주세요.');
        return reply(200, { token: signMatch(session.account, match, now) });
      }
      if (action === 'result') {
        // A ranked single-player result counts once per match, verified by start token + min play time + valid badminton score.
        if (!session) deny(401, '로그인 후 계정에 등급이 저장됩니다.');
        throttle(String(session.account), 'result', 20, 600000);
        const result = await readJson(req);
        if (typeof result?.match !== 'string' || !/^\d{1,10}(?:-\d{1,10}){3}$/.test(result.match) || !Number.isInteger(result.rank) || !tiers[result.rank] || typeof result.won !== 'boolean' || !validSingleScore(result.score, result.won))
          deny(400, '경기 결과를 확인해 주세요.');
        const tok = verifyMatch(result.token, now);
        if (!tok || tok.account !== String(session.account) || tok.match !== result.match) deny(403, '경기 시작 확인이 필요합니다.');
        if (now - tok.issuedAt < minMatchMs) deny(403, '경기 시간이 너무 짧아 결과를 저장할 수 없습니다.');
        // Every result is logged once per match (wins and losses - losses can demote, 12-04).
        const old = !!(db.prepare('SELECT 1 FROM ranked_wins WHERE account=? AND match=?').get(session.account, result.match)
          || db.prepare('SELECT 1 FROM ranked_log WHERE account=? AND match=?').get(session.account, result.match));
        const [mine, theirs] = result.score, margin = Math.abs(mine - theirs);
        if (!old) db.prepare('INSERT OR IGNORE INTO ranked_log(account, match, rank, won, at, margin) VALUES(?,?,?,?,?,?)').run(session.account, result.match, result.rank, result.won ? 1 : 0, now, margin);
        const shots = (v, max) => Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0;
        if (!old) await missionRow(d1, session.account, { ref: 'single:' + result.match, kind: 'single', won: result.won, margin,
          smash: shots(result.stats?.smash, SINGLE_SMASH_MAX), perfect: shots(result.stats?.perfect, SINGLE_PERFECT_MAX) }, now).run();
        // 금화 (12-09, 12-12 1,000 daily 0-gold cap): same rule as server/src/accounts.js.
        let gold = null;
        if (!old && !isMaster(db.prepare('SELECT name FROM accounts WHERE id=?').get(session.account)?.name))
          gold = await paySingle(d1, session.account, { match: result.match, won: result.won, mine, theirs, doubles: result.doubles === true, rank: Math.min(result.rank, career(session.account, now).standing.rank) }, now);
        return reply(200, { user: await profile(session.account), gold });
      }
      if (action === 'lesson') {
        if (!session) deny(401, '로그인하면 미션 진행이 기록됩니다.');
        throttle(String(session.account), 'lesson', 20, 600000);
        const { id } = (await readJson(req)) ?? {};
        if (typeof id !== 'string' || !/^[a-z0-9-]{6,40}$/.test(id)) deny(400, '레슨 기록을 확인해 주세요.');
        await missionRow(d1, session.account, { ref: 'lesson:' + id, kind: 'lesson' }, now).run();
        return reply(200, { user: await profile(session.account) });
      }
      if (action === 'mission') {
        if (!session) deny(401, '로그인한 계정만 미션 보상을 받을 수 있습니다.');
        const { ref } = (await readJson(req)) ?? {};
        if (isMaster(db.prepare('SELECT name FROM accounts WHERE id=?').get(session.account)?.name)) deny(403, '마스터 계정은 금화가 고정이라 미션 보상이 없습니다.');
        const gold = await claimMissions(d1, session.account, ref, now);
        return reply(200, { user: await profile(session.account), gold });
      }
      if (action === 'buy') {
        if (!session) deny(401, '로그인한 계정만 금화로 살 수 있습니다.');
        const { item } = (await readJson(req)) ?? {};
        if (!isMaster(db.prepare('SELECT name FROM accounts WHERE id=?').get(session.account)?.name)) { const r = ladder(session.account); await buy(d1, session.account, item, Math.max(r.rank ?? 0, r.peak ?? 0), now); }
        return reply(200, { user: await profile(session.account) });
      }
      if (action === 'nickname') {
        // 12-09: paid with gold (1,000); masters change it for free.
        if (!session) deny(401, '로그인이 필요합니다.');
        const owner = db.prepare('SELECT name, nickname FROM accounts WHERE id=?').get(session.account);
        const paying = !isMaster(owner?.name);
        const nickname = cleanNickname((await readJson(req))?.nickname), back = nickname === MASTER_NICKNAME;
        if (!back) { const problem = nicknameProblem(nickname); if (problem) deny(400, problem); }
        // QA-09: reject renaming to the current nickname before charging 1,000 gold.
        if (owner && nickname.toLowerCase() === displayName(owner).toLowerCase()) deny(400, '현재 사용 중인 닉네임과 같습니다.');
        if (!back && db.prepare('SELECT 1 FROM accounts WHERE nickname=? AND id<>?').get(nickname, session.account)) deny(409, '이미 사용 중인 닉네임입니다.');
        if (paying && back) deny(400, '사용할 수 없는 닉네임입니다.');
        if (paying) await payRename(d1, session.account, nickname, now);
        else try { db.prepare('UPDATE accounts SET nickname=? WHERE id=?').run(back ? null : nickname, session.account); }
          catch (e) { if (/unique|constraint/i.test(String(e?.message))) deny(409, '이미 사용 중인 닉네임입니다.'); throw e; }
        return reply(200, { user: await profile(session.account) });
      }
      throttle(req.socket.remoteAddress);
      const data = await readJson(req);
      const name = typeof data?.name === 'string' ? data.name.trim().normalize('NFC') : '';
      const password = data?.password;
      if (!/^[가-힣a-zA-Z0-9_]{2,20}$/u.test(name) || typeof password !== 'string' || password.length < minPassword(name) || password.length > 128)
        deny(400, '아이디는 한글·영문·숫자·밑줄 2~20자, 비밀번호는 8~128자로 입력하세요.');
      let account = db.prepare('SELECT * FROM accounts WHERE name=?').get(name);
      const registering = action === 'register';
      const nickname = registering && !isMaster(name) ? cleanNickname(data?.nickname) || name : null;
      if (nickname) {
        const problem = nicknameProblem(nickname); if (problem) deny(400, problem);
        if (db.prepare('SELECT 1 FROM accounts WHERE nickname=?').get(nickname)) deny(409, '이미 사용 중인 닉네임입니다.');
      }
      const salt = registering ? randomBytes(16).toString('hex') : account?.salt ?? '00000000000000000000000000000000';
      const verifier = await derive(password, salt, 64);
      if (!registering && (!account || !timingSafeEqual(verifier,account.verifier))) deny(401, '아이디 또는 비밀번호를 확인하세요.');
      const fresh = randomBytes(32).toString('hex'), age = isMaster(name) ? year : month;
      db.exec('BEGIN IMMEDIATE');
      try {
        if (registering) {
          // Same as server/src/accounts.js (12-11): only an ID clash is ignored; a nickname clash is its own 409.
          let insert;
          try { insert = db.prepare('INSERT INTO accounts(name,salt,verifier,nickname) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING').run(name,salt,verifier,nickname); }
          catch (error) { if (/UNIQUE constraint failed: accounts\.nickname/i.test(error.message)) deny(409, '이미 사용 중인 닉네임입니다.'); throw error; }
          if (!insert.changes) deny(409, '이미 사용 중인 아이디입니다.');
          account = { id: insert.lastInsertRowid };
        }
        db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(now, tokenHash);
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(fresh), account.id, now+age*1000);
        db.prepare('INSERT INTO logins(account,at) VALUES(?,?)').run(account.id, now);
        db.prepare('DELETE FROM logins WHERE account=? AND id NOT IN (SELECT id FROM logins WHERE account=? ORDER BY id DESC LIMIT 20)').run(account.id, account.id);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      cookie(fresh, age);
      reply(registering ? 201 : 200, { user: await profile(account.id) });
    } catch (error) {
      if (!error.status) console.error('Account service:', error.message);
      reply(error.status || 500, { error: error.status ? error.message : '계정 요청을 처리하지 못했습니다.' });
    }
  }
  return { handle, close: () => db.close() };
}

