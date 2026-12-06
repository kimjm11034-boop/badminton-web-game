// Minton Web Game server (Cloudflare Worker, 12-02).
//   /api/account/*        accounts and saved player data (D1); GET /api/account/nickname?name= checks a nickname
//   POST /api/room/create  {target}  -> {code, ticket, ws}
//   POST /api/room/join    {code}    -> {code, ticket, ws}
//   GET  /ws/room/:code?t=ticket     -> WebSocket into the room's Durable Object
//   GET  /ws/room/:code?resume=key   -> the same seat again after a dropped connection (room.js resume)
//   GET  /api/match/active           -> {game}: the signed-in account's running online game and its seat key, so
//                                       another device can take the seat back (room.js /seat, D1 active_games)
//   POST /api/match/rejoin {code, pin} -> {game}: the same, for anyone (guests too) holding the 이어하기 코드
//   POST /api/match/quick {mode}    -> {ticket, ws}: quick match queue (singles | doubles, 21 points)
//   GET  /ws/queue?mode=&t=ticket    -> WebSocket into the queue; it answers {t:'matched', code, ticket, ws}
//   POST /api/park/enter {name}      -> {ticket, ws}: the live park (park.js), web and phone together
//   GET  /ws/park?t=ticket&device=   -> WebSocket into the one park Durable Object
import {career, handleAccount, sessionAccount, allowedOrigin, json, deny} from './accounts.js';
import {nicknameProblem} from '../../game/rules/nickname.js';
export {Room} from './room.js';

import {ticket, readTicket, newCode, wsBase} from './tickets.js';
export {Queue} from './queue.js';
export {Park} from './park.js';

async function playerName(env, request, body) {
  const account = await sessionAccount(env, request);
  if (account) return {name: account.name, account: account.id};
  const n = typeof body?.name === 'string' ? body.name.trim().normalize('NFC') : '';
  // A guest's chosen name follows the nickname rules, so nobody poses as 코치님 or the master's 아우라 (12-06).
  return {name: !nicknameProblem(n) ? n : '게스트' + Math.floor(1000 + Math.random() * 9000), account: null};
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname;
    try {
      if(path==='/api/lobby/status' && request.method==='GET'){
        const counts=await Promise.all(['global','park-15'].map(async name=>{
          const queue=env.QUEUE.get(env.QUEUE.idFromName(name));
          return (await queue.fetch('https://lobby/status')).json();
        }));
        return json(200,{waiting:counts[0].waiting+counts[1].waiting,courts:counts[0].courts});
      }
      if (path.startsWith('/api/account/')) return handleAccount(request, env, path.slice('/api/account/'.length));
      if (path === '/api/room/create' || path === '/api/room/join') {
        if (request.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if (!allowedOrigin(env, request)) deny(403, '이 주소에서 요청할 수 없습니다.');
        const body = await request.json().catch(() => ({}));
        const who = await playerName(env, request, body);
        let code;
        if (path.endsWith('create')) {
          code = newCode();
          await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch('https://room/init', {method: 'POST', body: JSON.stringify({code, target: Number(body.target) || 21, doubles: !!body.doubles})});
        } else {
          code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (code.length !== 5) deny(400, '방 코드 5자리를 확인해 주세요.');
          const info = await (await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch('https://room/info')).json();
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
        const seat = await (await env.ROOMS.get(env.ROOMS.idFromName(row.code)).fetch('https://room/seat?account=' + account.id)).json();
        if (!seat.found) { await env.DB.prepare('DELETE FROM active_games WHERE account = ? AND code = ?').bind(account.id, row.code).run(); return json(200, {game: null}); }
        return json(200, {game: {code: row.code, ws: wsBase(request.url) + '/ws/room/' + row.code, key: seat.key, seat: seat.seat, away: seat.away, doubles: seat.doubles, target: seat.target, quick: seat.quick}});
      }
      if (path === '/api/match/rejoin') {
        if (request.method !== 'POST') deny(405, '지원하지 않는 요청 방식입니다.');
        if (!allowedOrigin(env, request)) deny(403, '이 주소에서 요청할 수 없습니다.');
        const body = await request.json().catch(() => ({}));
        const code = String(body.code || '').toUpperCase(), pin = String(body.pin || '');
        if (!/^[A-Z0-9]{5}$/.test(code) || !/^\d{6}$/.test(pin)) deny(400, '이어하기 코드(방 코드 5자리 + 숫자 6자리)를 확인해 주세요.');
        const seat = await (await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch('https://room/pin?pin=' + pin)).json();
        if (!seat.found) deny(404, seat.ended ? '이미 끝났거나 60초가 지나 이어할 수 없는 경기입니다.' : '이어하기 코드를 확인해 주세요.');
        return json(200, {game: {code, ws: wsBase(request.url) + '/ws/room/' + code, key: seat.key, seat: seat.seat, away: seat.away, doubles: seat.doubles, target: seat.target, quick: seat.quick}});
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
        return json(200, {name: who.name, ticket: await ticket(env, 'PARK', who.name, who.account), ws: wsBase(request.url) + '/ws/park'});
      }
      if (path === '/ws/park') {
        if (!allowedOrigin(env, request)) return new Response('forbidden origin', {status: 403});
        const t = await readTicket(env, url.searchParams.get('t'));
        if (!t || t.code !== 'PARK') return new Response('bad ticket', {status: 401});
        const headers = new Headers(request.headers); headers.set('X-Player-Name', encodeURIComponent(t.name)); headers.set('X-Account', t.account || '');
        // An account's standing comes from its saved results; a guest's tier is only what its own browser shows.
        if (t.account) {
          const [c, o] = await Promise.all([career(env, t.account), env.DB.prepare('SELECT count(*) AS games, coalesce(sum(won), 0) AS wins FROM online_results WHERE account = ?').bind(t.account).first()]);
          headers.set('X-Rank', String(c.standing.rank)); headers.set('X-Points', String(c.standing.points));
          headers.set('X-Games', String(c.record.wins + c.record.losses + (o?.games || 0))); headers.set('X-Wins', String(c.record.wins + (o?.wins || 0)));
        } else for (const k of ['rank', 'points', 'games', 'wins']) headers.set('X-' + k[0].toUpperCase() + k.slice(1), url.searchParams.get(k) || '0');
        return env.PARK.get(env.PARK.idFromName('main')).fetch(new Request(request, {headers}));
      }
      if (path === '/ws/queue') {
        if (!allowedOrigin(env, request)) return new Response('forbidden origin', {status: 403});
        const t = await readTicket(env, url.searchParams.get('t'));
        if (!t || t.code !== 'QUEUE') return new Response('bad ticket', {status: 401});
        const headers = new Headers(request.headers); headers.set('X-Player-Name', encodeURIComponent(t.name)); headers.set('X-Account', t.account || ''); headers.set('X-WS-Base', wsBase(request.url));
        return env.QUEUE.get(env.QUEUE.idFromName(url.searchParams.get('target')==='15'?'park-15':'global')).fetch(new Request(request, {headers}));
      }
      const m = path.match(/^\/ws\/room\/([A-Z0-9]{5})$/);
      if (m) {
        if (!allowedOrigin(env, request)) return new Response('forbidden origin', {status: 403});
        // Reconnect (12-06): the private key the room gave this seat in hello takes the place of a ticket.
        if (url.searchParams.has('resume')) {
          if (!/^[0-9a-f-]{36}$/.test(url.searchParams.get('resume'))) return new Response('bad key', {status: 401});
          return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
        }
        const t = await readTicket(env, url.searchParams.get('t'));
        if (!t || t.code !== m[1]) return new Response('bad ticket', {status: 401});
        const headers = new Headers(request.headers); headers.set('X-Player-Name', encodeURIComponent(t.name)); headers.set('X-Account', t.account || '');
        headers.set('X-Player-Rank',String(t.account?(await career(env,t.account)).standing.rank:0));
        return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(new Request(request, {headers}));
      }
      if (path === '/' || path === '/health') return json(200, {ok: true, service: 'mwg-server'});
      return json(404, {error: 'not found'});
    } catch (error) {
      return json(error.status || 500, {error: error.status ? error.message : '요청을 처리하지 못했습니다.'});
    }
  },
};
