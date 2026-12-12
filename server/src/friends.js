// 친구 관계 및 1클릭 크로스채널 대전 초대 (2026-12-12, Track F-3).
// Cloudflare Worker(D1)와 로컬 개발 서버(lobby/accounts.mjs)가 동일한 D1 API로 공유한다.
import { displayName, MASTER_NICKNAME } from '../../game/rules/nickname.js';
import { isMaster } from '../../game/rules/masters.js';
import { seasonOf } from '../../game/rules/ladder.js';
import { tiers } from '../../game/rules/ranks.js';

export const MAX_FRIENDS = 100;
export const MAX_OUTGOING_PENDING = 50;
export const INVITE_TTL_MS = 5 * 60 * 1000;
export const SEARCH_LIMIT = 10;
const ROOM_CODE_RE = /^[A-Z0-9]{5}$/;
const MASTER_TIER = tiers.length - 1;

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const escapeLike = s => s.replace(/[\\%_]/g, '\\$&');
const intId = v => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

function tierOf(row) {
  if (isMaster(row.name)) return MASTER_TIER;
  return Number.isInteger(row.rank) ? row.rank : 0;
}

async function relationBetween(db, a, b) {
  return db.prepare(
    `SELECT requester, addressee, status, created, updated
     FROM friendships
     WHERE (requester = ? AND addressee = ?) OR (requester = ? AND addressee = ?)`
  ).bind(a, b, b, a).first();
}

async function acceptedCount(db, accountId) {
  const row = await db.prepare(
    `SELECT count(*) AS n FROM friendships
     WHERE (requester = ? OR addressee = ?) AND status = 'accepted'`
  ).bind(accountId, accountId).first();
  return Number(row?.n ?? 0);
}

// 닉네임 부분 검색 (최소 2자, 최대 10명, 본인 제외). 로그인 ID(name)는 외부에 노출하지 않고 displayName만 반환한다.
export async function searchUsers(db, viewerId, rawQuery, now = Date.now()) {
  const q = typeof rawQuery === 'string' ? rawQuery.trim().normalize('NFC') : '';
  if (q.length < 2 || q.length > 20) return { users: [] };
  const season = seasonOf(now);
  const pattern = '%' + escapeLike(q) + '%';
  const matchMaster = MASTER_NICKNAME.toLowerCase().includes(q.toLowerCase());

  const { results: rows } = await db.prepare(
    `SELECT a.id, a.name, a.nickname, rs.rank
     FROM accounts a
     LEFT JOIN ranking_standing rs ON rs.account = a.id AND rs.season = ?
     WHERE a.id <> ?
       AND (
         (a.nickname IS NOT NULL AND a.nickname LIKE ? ESCAPE '\\')
         OR (a.nickname IS NULL AND lower(a.name) NOT IN ('kimjaemin', 'kimjaemin1') AND a.name LIKE ? ESCAPE '\\')
         ${matchMaster ? "OR lower(a.name) IN ('kimjaemin', 'kimjaemin1')" : ''}
       )
     ORDER BY CASE WHEN lower(coalesce(a.nickname, a.name)) = lower(?) THEN 0 ELSE 1 END, a.id ASC
     LIMIT ?`
  ).bind(season, viewerId, pattern, pattern, q, SEARCH_LIMIT).all();

  if (!rows.length) return { users: [] };

  const { results: rels } = await db.prepare(
    `SELECT requester, addressee, status FROM friendships WHERE requester = ? OR addressee = ?`
  ).bind(viewerId, viewerId).all();
  const relMap = new Map();
  for (const r of rels) {
    const other = r.requester === viewerId ? r.addressee : r.requester;
    relMap.set(other, r.status === 'accepted' ? 'friend' : r.requester === viewerId ? 'outgoing' : 'incoming');
  }

  return {
    users: rows.map(r => ({
      account: r.id,
      nickname: displayName(r),
      tier: tierOf(r),
      master: isMaster(r.name),
      relation: relMap.get(r.id) ?? 'none',
    })),
  };
}

// 내 친구 목록 + 받은/보낸 요청 + 만료되지 않은 대전 초대 목록
export async function listFriends(db, accountId, now = Date.now()) {
  const season = seasonOf(now);
  await db.prepare('DELETE FROM friend_invites WHERE to_account = ? AND expires <= ?').bind(accountId, now).run();

  const [{ results: relRows }, { results: invRows }] = await Promise.all([
    db.prepare(
      `SELECT f.requester, f.addressee, f.status, f.created, f.updated,
              a.id AS other_id, a.name, a.nickname, rs.rank, rs.points
       FROM friendships f
       JOIN accounts a ON a.id = CASE WHEN f.requester = ? THEN f.addressee ELSE f.requester END
       LEFT JOIN ranking_standing rs ON rs.account = a.id AND rs.season = ?
       WHERE f.requester = ? OR f.addressee = ?
       ORDER BY f.updated DESC, a.id ASC`
    ).bind(accountId, season, accountId, accountId).all(),
    db.prepare(
      `SELECT i.id, i.from_account, i.room_code, i.doubles, i.created, i.expires,
              a.name, a.nickname, rs.rank
       FROM friend_invites i
       JOIN accounts a ON a.id = i.from_account
       LEFT JOIN ranking_standing rs ON rs.account = a.id AND rs.season = ?
       WHERE i.to_account = ? AND i.expires > ?
       ORDER BY i.created DESC`
    ).bind(season, accountId, now).all(),
  ]);

  const friends = [], incoming = [], outgoing = [];
  for (const r of relRows) {
    const entry = {
      account: r.other_id,
      nickname: displayName(r),
      tier: tierOf(r),
      master: isMaster(r.name),
      since: r.updated,
    };
    if (r.status === 'accepted') friends.push(entry);
    else if (r.addressee === accountId) incoming.push(entry);
    else outgoing.push(entry);
  }

  const invites = invRows.map(r => ({
    id: r.id,
    fromAccount: r.from_account,
    nickname: displayName(r),
    tier: tierOf(r),
    master: isMaster(r.name),
    code: r.room_code,
    doubles: !!r.doubles,
    created: r.created,
    expires: r.expires,
  }));

  return {
    friends,
    incoming,
    outgoing,
    invites,
    counts: {
      friends: friends.length,
      incoming: incoming.length,
      outgoing: outgoing.length,
      invites: invites.length,
      alerts: incoming.length + invites.length,
    },
  };
}

// 친구 요청 전송 (상대가 이미 내게 요청을 보낸 상태면 즉시 수락)
export async function requestFriend(db, fromId, { account, nickname } = {}, now = Date.now()) {
  let target = null;
  const targetId = intId(account);
  if (targetId) {
    target = await db.prepare('SELECT id, name, nickname FROM accounts WHERE id = ?').bind(targetId).first();
  } else if (typeof nickname === 'string' && nickname.trim()) {
    const clean = nickname.trim().normalize('NFC');
    target = await db.prepare(
      `SELECT id, name, nickname FROM accounts
       WHERE nickname = ? OR (nickname IS NULL AND lower(name) NOT IN ('kimjaemin', 'kimjaemin1') AND name = ?)
       LIMIT 1`
    ).bind(clean, clean).first();
  } else {
    fail(400, '추가할 친구의 닉네임을 입력해 주세요.');
  }
  if (!target) fail(404, '해당 플레이어를 찾을 수 없습니다.');
  if (target.id === fromId) fail(400, '자기 자신은 친구로 추가할 수 없습니다.');

  const existing = await relationBetween(db, fromId, target.id);
  if (existing) {
    if (existing.status === 'accepted') fail(409, '이미 친구입니다.');
    if (existing.requester === fromId) fail(409, '이미 친구 요청을 보냈습니다.');
    // 상대가 이미 내게 보낸 요청이 있으면 자동 수락한다.
    const [myCount, theirCount] = await Promise.all([acceptedCount(db, fromId), acceptedCount(db, target.id)]);
    if (myCount >= MAX_FRIENDS) fail(409, `친구는 최대 ${MAX_FRIENDS}명까지 등록할 수 있습니다.`);
    if (theirCount >= MAX_FRIENDS) fail(409, '상대방의 친구 목록이 가득 찼습니다.');
    await db.prepare(
      `UPDATE friendships SET status = 'accepted', updated = ?
       WHERE requester = ? AND addressee = ? AND status = 'pending'`
    ).bind(now, target.id, fromId).run();
    return { status: 'accepted', account: target.id, nickname: displayName(target) };
  }

  const [myCount, outRow] = await Promise.all([
    acceptedCount(db, fromId),
    db.prepare(`SELECT count(*) AS n FROM friendships WHERE requester = ? AND status = 'pending'`).bind(fromId).first(),
  ]);
  if (myCount >= MAX_FRIENDS) fail(409, `친구는 최대 ${MAX_FRIENDS}명까지 등록할 수 있습니다.`);
  if (Number(outRow?.n ?? 0) >= MAX_OUTGOING_PENDING) fail(429, '보낸 친구 요청이 너무 많습니다. 기존 요청을 정리한 뒤 시도해 주세요.');

  await db.prepare(
    `INSERT INTO friendships(requester, addressee, status, created, updated) VALUES(?, ?, 'pending', ?, ?)`
  ).bind(fromId, target.id, now, now).run();
  return { status: 'pending', account: target.id, nickname: displayName(target) };
}

// 받은 친구 요청 수락/거절
export async function respondFriend(db, meId, requesterId, accept, now = Date.now()) {
  const fromId = intId(requesterId);
  if (!fromId || typeof accept !== 'boolean') fail(400, '요청 정보를 확인해 주세요.');

  const row = await db.prepare(
    `SELECT requester, addressee FROM friendships
     WHERE requester = ? AND addressee = ? AND status = 'pending'`
  ).bind(fromId, meId).first();
  if (!row) fail(404, '받은 친구 요청을 찾을 수 없습니다.');

  if (!accept) {
    await db.prepare(
      `DELETE FROM friendships WHERE requester = ? AND addressee = ? AND status = 'pending'`
    ).bind(fromId, meId).run();
    return { status: 'declined', account: fromId };
  }

  const [myCount, theirCount] = await Promise.all([acceptedCount(db, meId), acceptedCount(db, fromId)]);
  if (myCount >= MAX_FRIENDS) fail(409, `친구는 최대 ${MAX_FRIENDS}명까지 등록할 수 있습니다.`);
  if (theirCount >= MAX_FRIENDS) fail(409, '상대방의 친구 목록이 가득 찼습니다.');

  await db.prepare(
    `UPDATE friendships SET status = 'accepted', updated = ?
     WHERE requester = ? AND addressee = ? AND status = 'pending'`
  ).bind(now, fromId, meId).run();
  return { status: 'accepted', account: fromId };
}

// 친구 삭제 또는 보낸 요청 취소
export async function removeFriend(db, meId, otherId) {
  const targetId = intId(otherId);
  if (!targetId) fail(400, '대상 플레이어를 확인해 주세요.');
  const res = await db.prepare(
    `DELETE FROM friendships
     WHERE (requester = ? AND addressee = ?) OR (requester = ? AND addressee = ?)`
  ).bind(meId, targetId, targetId, meId).run();
  if (!res?.meta?.changes) fail(404, '친구 또는 요청을 찾을 수 없습니다.');
  await db.prepare(
    `DELETE FROM friend_invites
     WHERE (from_account = ? AND to_account = ?) OR (from_account = ? AND to_account = ?)`
  ).bind(meId, targetId, targetId, meId).run();
  return { removed: true, account: targetId };
}

// 1클릭 크로스채널 대전 초대 전송 (5분 TTL, 같은 친구에게 재초대 시 최신 방 코드로 교체)
export async function sendInvite(db, fromId, toAccount, { code, doubles = false } = {}, now = Date.now()) {
  const toId = intId(toAccount);
  const cleanCode = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!toId || toId === fromId) fail(400, '초대할 친구를 확인해 주세요.');
  if (!ROOM_CODE_RE.test(cleanCode)) fail(400, '방 코드 5자리를 확인해 주세요.');

  const rel = await relationBetween(db, fromId, toId);
  if (!rel || rel.status !== 'accepted') fail(403, '친구로 등록된 플레이어에게만 대전을 초대할 수 있습니다.');

  const id = crypto.randomUUID();
  const expires = now + INVITE_TTL_MS;
  await db.batch([
    db.prepare('DELETE FROM friend_invites WHERE to_account = ? AND expires <= ?').bind(toId, now),
    db.prepare('DELETE FROM friend_invites WHERE from_account = ? AND to_account = ?').bind(fromId, toId),
    db.prepare(
      `INSERT INTO friend_invites(id, from_account, to_account, room_code, doubles, created, expires)
       VALUES(?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, fromId, toId, cleanCode, doubles ? 1 : 0, now, expires),
  ]);
  return { id, toAccount: toId, code: cleanCode, doubles: !!doubles, created: now, expires };
}

// 초대 수락/거절 시 알림 정리
export async function dismissInvite(db, meId, inviteId) {
  if (typeof inviteId !== 'string' || !inviteId || inviteId.length > 64) fail(400, '초대 번호를 확인해 주세요.');
  await db.prepare(
    'DELETE FROM friend_invites WHERE id = ? AND (to_account = ? OR from_account = ?)'
  ).bind(inviteId, meId, meId).run();
  return { dismissed: true, id: inviteId };
}
