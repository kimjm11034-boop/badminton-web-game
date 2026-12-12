// Shuttle Park game server (Cloudflare Worker, 12-02; the game was called Minton Web Game until 12-08).
//   /api/account/*        accounts and saved player data (D1); GET /api/account/nickname?name= checks a nickname
//   POST /api/room/create  {target}  -> {code, ticket, ws}
//   POST /api/room/join    {code}    -> {code, ticket, ws}
//   GET  /ws/room/:code?t=ticket     -> WebSocket into the room's Durable Object
//   GET  /ws/room/:code?resume=key   -> the same seat again after a dropped connection (room.js resume)
//   GET  /api/match/active           -> {game}: the signed-in account's running online game and its seat key, so
//                                       another device can take the seat back (room.js /seat, D1 active_games)
//   POST /api/match/quick {mode}    -> {ticket, ws}: quick match queue (singles | doubles, 21 points)
//   GET  /ws/queue?mode=&t=ticket    -> WebSocket into the queue; it answers {t:'matched', code, ticket, ws}
//   POST /api/park/enter {name}      -> {ticket, ws}: the live park (park.js), web and phone together
//   GET  /ws/park?t=ticket&device=   -> WebSocket into the one park Durable Object
import {ladder, handleAccount, sessionAccount, allowedOrigin, json, deny, logError, throttle, sharedThrottle, readJson} from './accounts.js';
import {getLeaderboard} from './leaderboard.js';
import {rankingFeed} from './ranking-feed.js';
export {RankingFeed} from './ranking-feed.js';
import {checkHealth} from './health.js';
import {searchUsers, listFriends, requestFriend, respondFriend, removeFriend, sendInvite, dismissInvite} from './friends.js';
import {nicknameProblem} from '../../game/rules/nickname.js';
export {Room} from './room.js';

import {ticket, readTicket, newCode, wsBase} from './tickets.js';
export {Queue} from './queue.js';
import {Park, MAX_PEOPLE, MAX_CHANNELS, parkChannelName, parkTicketCode} from './park.js';
export {Park};
export {Limiter} from './limiter.js';

// QA-05: hint Cloudflare to place newly created Room/Queue/Park DOs in Asia-Pacific (near Korean players) to reduce RTT.
const DO_APAC = {locationHint: 'apac'};

async function playerName(env, request, body) {
  const account = await sessionAccount(env, request);
  if (account) return {name: account.name, account: account.id};
  const n = typeof body?.name === 'string' ? body.name.trim().normalize('NFC') : '';
  // A guest's chosen name follows the nickname rules, so nobody poses as 코치님 or the master's 아우라 (12-06).
  return {name: !nicknameProblem(n) ? n : '게스트' + Math.floor(1000 + Math.random() * 9000), account: null};
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname;
    try {
      if (path === '/api/health' && request.method === 'GET') {
        const res = await checkHealth(env);
        return json(res.status, res.body);
      }
      if(path==='/api/lobby/status' && request.method==='GET'){
        const counts=await Promise.all(['global','park-15'].map(async name=>{
          const queue=env.QUEUE.get(env.QUEUE.idFromName(name),DO_APAC);
          return (await queue.fetch('https://lobby/status')).json();
        }));
        return json(200,{waiting:counts[0].waiting+counts[1].waiting,courts:counts[0].courts});
      }
      if (path === '/api/ranking/leaderboard' && request.method === 'GET') {
        if (!allowedOrigin(env, request)) deny(403, '이 주소에서 요청할 수 없습니다.');
        const viewer = await sessionAccount(env, request);
        const sParam = url.searchParams.get('season');
        const season = sParam !== null && sParam !== '' && /^\d+$/.test(sParam) ? Number(sParam) : null;
        const mode = url.searchParams.get('mode') === 'doubles' ? 'doubles' : 'singles';
        const limit = Number(url.searchParams.get('limit')) || 50;
        const board = await getLeaderboard(env.DB, {season, mode, viewerAccount: viewer?.id ?? null, limit});
        return json(200, {...board, updates: wsBase(request.url) + '/ws/ranking'});
      }
      if (path === '/ws/ranking' && request.method === 'GET') {
        if (!allowedOrigin(env, request)) return new Response(null, {status: 403});
        return rankingFeed(env).fetch(request);
      }
      if (path === '/api/friends' || path.startsWith('/api/friends/')) {
        if (!allowedOrigin(env, request) || request.headers.get('Sec-Fetch-Site') === 'cross-site') deny(403, '이 주소에서 요청할 수 없습니다.');
        const account = await sessionAccount(env, request);
        if (!account) deny(401, '로그인이 필요합니다.');
        const sub = path === '/api/friends' ? '' : path.slice('/api/friends/'.length);
        if (request.method === 'GET' && sub === '') return json(200, await listFriends(env.DB, account.id));
        if (request.method === 'GET' && sub === 'search') {
          throttle(String(account.id), 'friend-search', 30, 60000);
          return json(200, await searchUsers(env.DB, account.id, url.searchParams.get('q')));
        }
        if (!['request', 'respond', 'remove', 'invite', 'invite/dismiss'].includes(sub)) deny(404, '지원하지 않는 요청입니다.');
        if (request.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if ((request.headers.get('Content-Type') || '').split(';')[0] !== 'application/json') deny(415, 'JSON 요청이 필요합니다.');
        const body = await readJson(request);
        if (sub === 'request') {
          throttle(String(account.id), 'friend-req', 20, 600000);
          await sharedThrottle(env, String(account.id), 'friend-req', 20, 600000);
          return json(200, await requestFriend(env.DB, account.id, body));
        }
        if (sub === 'respond') return json(200, await respondFriend(env.DB, account.id, body?.account, body?.accept));
        if (sub === 'remove') return json(200, await removeFriend(env.DB, account.id, body?.account));
        if (sub === 'invite') {
          throttle(String(account.id), 'friend-inv', 30, 600000);
          await sharedThrottle(env, String(account.id), 'friend-inv', 30, 600000);
          return json(200, await sendInvite(env.DB, account.id, body?.account, {code: body?.code, doubles: !!body?.doubles}));
        }
        if (sub === 'invite/dismiss') return json(200, await dismissInvite(env.DB, account.id, body?.id));
      }
      if (path.startsWith('/api/account/')) return handleAccount(request, env, path.slice('/api/account/'.length), ctx);
      if (path === '/api/room/create' || path === '/api/room/join') {
        if (request.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if (!allowedOrigin(env, request)) deny(403, '이 주소에서 요청할 수 없습니다.');
        const body = await request.json().catch(() => ({}));
        const who = await playerName(env, request, body);
        let code;
        if (path.endsWith('create')) {
          // 12-11: a code that is still a live room answers 409 (room.js /init); try another code.
          for (let tries = 0; ; tries++) {
            code = newCode();
            const init = await env.ROOMS.get(env.ROOMS.idFromName(code), DO_APAC).fetch('https://room/init', {method: 'POST', body: JSON.stringify({code, target: Number(body.target) || 21, doubles: !!body.doubles})});
            if (init.ok) break;
            if (init.status !== 409 || tries >= 4) throw new Error('room init ' + init.status);
          }
        } else {
          code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (code.length !== 5) deny(400, '방 코드 5자리를 확인해 주세요.');
          const info = await (await env.ROOMS.get(env.ROOMS.idFromName(code), DO_APAC).fetch('https://room/info')).json();
          if (!info.exists || info.over) deny(404, '없는 방이거나 이미 끝난 방입니다.');
          if (info.started) deny(409, '이미 경기가 시작된 방입니다.');
          if (info.players.length >= info.capacity) deny(409, '방이 가득 찼습니다.');
        }
        return json(200, {code, name: who.name, ticket: await ticket(env, code, who.name, who.account), ws: wsBase(request.url) + '/ws/room/' + code});
      }
      if (path === '/api/match/active') {
        if (request.method !== 'GET') deny(405, '지원하지 않는 요청 방식입니다.');
        if (!allowedOrigin(env, request) || request.headers.get('Sec-Fetch-Site') === 'cross-site') deny(403, '이 주소에서 요청할 수 없습니다.');
        const account = await sessionAccount(env, request);
        if (!account) return json(200, {game: null});
        const row = await env.DB.prepare('SELECT code FROM active_games WHERE account = ?').bind(account.id).first();
        if (!row) return json(200, {game: null});
        const seat = await (await env.ROOMS.get(env.ROOMS.idFromName(row.code), DO_APAC).fetch('https://room/seat?account=' + account.id)).json();
        if (!seat.found) { await env.DB.prepare('DELETE FROM active_games WHERE account = ? AND code = ?').bind(account.id, row.code).run(); return json(200, {game: null}); }
        return json(200, {game: {code: row.code, ws: wsBase(request.url) + '/ws/room/' + row.code, key: seat.key, seat: seat.seat, away: seat.away, doubles: seat.doubles, target: seat.target, quick: seat.quick}});
      }
      if (path === '/api/match/quick') {
        if (request.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if (!allowedOrigin(env, request)) deny(403, '이 주소에서 요청할 수 없습니다.');
        const body = await request.json().catch(() => ({}));
        const who = await playerName(env, request, body), mode = body.mode === 'doubles' ? 'doubles' : 'singles';
        return json(200, {name: who.name, mode, ticket: await ticket(env, 'QUEUE', who.name, who.account), ws: wsBase(request.url) + '/ws/queue?mode=' + mode + (body.target===15?'&target=15':'')});
      }
      if (path === '/api/park/enter') {
        if (request.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if (!allowedOrigin(env, request)) deny(403, '이 주소에서 요청할 수 없습니다.');
        const body = await request.json().catch(() => ({}));
        const who = await playerName(env, request, body);
        // Proposal C (12-12): shard the live park into channels of MAX_PEOPLE (200) each.
        // Channel 1 ('main', /ws/park) is checked first; overflow goes to 'main-2' (/ws/park/2), etc.
        // Players in different channels do not see each other.
        let ch = 1;
        if (env.PARK) {
          ch = 0;
          for (let n = 1; n <= MAX_CHANNELS; n++) {
            const st = await env.PARK.get(env.PARK.idFromName(parkChannelName(n)), DO_APAC).fetch('https://park/status').then(r => r.json()).catch(() => ({people: 0}));
            if ((st?.people ?? 0) < MAX_PEOPLE) { ch = n; break; }
          }
          if (!ch) deny(503, '공원이 가득 찼습니다. 잠시 후 다시 시도해 주세요.');
        }
        return json(200, {name: who.name, channel: ch, ticket: await ticket(env, parkTicketCode(ch), who.name, who.account), ws: wsBase(request.url) + (ch > 1 ? '/ws/park/' + ch : '/ws/park')});
      }
      const pm = path.match(/^\/ws\/park(?:\/(\d+))?$/);
      if (pm) {
        if (!allowedOrigin(env, request)) return new Response('forbidden origin', {status: 403});
        const ch = pm[1] ? Number(pm[1]) : 1;
        if (!Number.isInteger(ch) || ch < 1 || ch > MAX_CHANNELS) return new Response('bad channel', {status: 404});
        const t = await readTicket(env, url.searchParams.get('t'));
        if (!t || t.code !== parkTicketCode(ch)) return new Response('bad ticket', {status: 401});
        const headers = new Headers(request.headers);
        headers.set('X-Player-Name', encodeURIComponent(t.name)); headers.set('X-Account', t.account || ''); headers.set('X-Park-Channel', String(ch));
        // 12-11: the park shows each account's ranking tier and tournament record (game/rules/ladder.js). Guests have
        // no ranking: they show as 손님 (park.js person.account = false), with zeros.
        if (t.account) {
          const r = await ladder(env, t.account);
          headers.set('X-Rank', String(r.rank)); headers.set('X-Points', String(r.points)); headers.set('X-Games', String(r.games)); headers.set('X-Wins', String(r.wins));
        } else for (const k of ['Rank', 'Points', 'Games', 'Wins']) headers.set('X-' + k, '0');
        return env.PARK.get(env.PARK.idFromName(parkChannelName(ch)), DO_APAC).fetch(new Request(request, {headers}));
      }
      if (path === '/ws/queue') {
        if (!allowedOrigin(env, request)) return new Response('forbidden origin', {status: 403});
        const t = await readTicket(env, url.searchParams.get('t'));
        if (!t || t.code !== 'QUEUE') return new Response('bad ticket', {status: 401});
        const mode = url.searchParams.get('mode') === 'doubles' ? 'doubles' : 'singles';
        const headers = new Headers(request.headers); headers.set('X-Player-Name', encodeURIComponent(t.name)); headers.set('X-Account', t.account || ''); headers.set('X-WS-Base', wsBase(request.url));
        if (t.account) {
          const r = await ladder(env, t.account);
          const ms = mode === 'doubles' ? r.doubles : r.singles;
          headers.set('X-Player-Mmr', String(ms?.mmr ?? 1000));
          headers.set('X-Player-Rank', String(ms?.rank ?? 0));
        } else {
          headers.set('X-Player-Mmr', '1000');
          headers.set('X-Player-Rank', '0');
        }
        return env.QUEUE.get(env.QUEUE.idFromName(url.searchParams.get('target')==='15'?'park-15':'global'), DO_APAC).fetch(new Request(request, {headers}));
      }
      const m = path.match(/^\/ws\/room\/([A-Z0-9]{5})$/);
      if (m) {
        if (!allowedOrigin(env, request)) return new Response('forbidden origin', {status: 403});
        // Reconnect (12-06): the private key the room gave this seat in hello takes the place of a ticket.
        if (url.searchParams.has('resume')) {
          if (!/^[0-9a-f-]{36}$/.test(url.searchParams.get('resume'))) return new Response('bad key', {status: 401});
          return env.ROOMS.get(env.ROOMS.idFromName(m[1]), DO_APAC).fetch(request);
        }
        const t = await readTicket(env, url.searchParams.get('t'));
        if (!t || t.code !== m[1]) return new Response('bad ticket', {status: 401});
        const headers = new Headers(request.headers); headers.set('X-Player-Name', encodeURIComponent(t.name)); headers.set('X-Account', t.account || '');
        headers.set('X-Player-Rank',String(t.account?(await ladder(env,t.account)).rank:0));   // ranking tier (12-11); guests 0
        return env.ROOMS.get(env.ROOMS.idFromName(m[1]), DO_APAC).fetch(new Request(request, {headers}));
      }
      if (path === '/' || path === '/health') return json(200, {ok: true, service: 'mwg-server'});
      return json(404, {error: 'not found'});
    } catch (error) {
      // 12-11: unexpected failures (and 5xx such as a missing TICKET_SECRET) leave one structured line in the Worker
      // log (wrangler tail / Workers Logs) so the cause can be traced; the player still gets a plain message.
      logError('worker', {method: request.method, path}, error, env, ctx);
      return json(error.status || 500, {error: error.status ? error.message : '요청을 처리하지 못했습니다.'});
    }
  },
};
