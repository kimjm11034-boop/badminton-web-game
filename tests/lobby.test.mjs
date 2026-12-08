import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAccounts } from '../lobby/accounts.mjs';
import { createMatch, defaults } from '../game/rules/simulation.js';

// 2026-12-01: AI practice keeps real scoring (service courts, consecutive serves) to a chosen 11 / 15 / 21.
test('AI practice keeps real scoring and ends at the chosen target', () => {
  for (const target of [11, 15]) {
    const game = createMatch({...defaults, target, singles: true}, () => .1, true), s = game.s;
    game.start();
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 200) {
      if (s.phase === 'serve' && s.server === 0) game.swing('fore', [{x:0,y:0,t:0},{x:0,y:-60,t:80}], .08);
      for (let i = 0; i < 2400 && s.phase !== 'point' && s.phase !== 'over'; i++) game.tick(1/120);
      for (let i = 0; i < 400 && s.phase === 'point'; i++) game.tick(1/120);
    }
    assert.equal(s.phase, 'over');
    assert.equal(Math.max(...s.score), target);
    // The human never returns, so after losing the serve the opponents keep serving, alternating service courts.
    assert.equal(s.server >> 1, 1);
  }
});

test('account sessions survive reopening, record successful logins and invalidate on logout',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'astra-lobby-'));
  const file=path.join(dir,'accounts.sqlite');
  let accounts=createAccounts(file);
  const server=http.createServer((req,res)=>accounts.handle(req,res,new URL(req.url,'http://localhost')));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));accounts.close();
    await rm(dir,{recursive:true,force:true});
  });
  const root='http://127.0.0.1:'+server.address().port+'/api/account/';
  const credentials={name:'리시버',password:'test-password-123'};
  const send=(action,data,cookie='',headers={})=>fetch(root+action,data ? {method:'POST',headers:{'Content-Type':'application/json',cookie,...headers},body:JSON.stringify(data)}:{headers:{cookie}});
  const created=await send('register',credentials);
  assert.equal(created.status,201);
  assert.match(created.headers.get('set-cookie'),/HttpOnly/);
  const firstCookie=created.headers.get('set-cookie').split(';')[0];
  for(const [match,expected] of [['12-34-56-78',1],['12-34-56-78',1],['12-34-56-79',2]]){
    const response=await send('play',{match},firstCookie);
    assert.equal((await response.json()).plays,expected);
  }
  assert.equal((await (await send('me',null,firstCookie)).json()).user.plays,2);
  assert.equal((await created.json()).user.logins.length,1);
  assert.equal((await send('register',credentials)).status,409);
  assert.equal((await send('login',{...credentials,password:'wrong-password'})).status,401);
  assert.equal((await send('logout',{},firstCookie,{origin:'http://different.example'})).status,403);
  assert.equal((await send('logout',{},firstCookie)).status,200);
  assert.equal((await (await send('me',null,firstCookie)).json()).user,null);
  const login=await send('login',credentials);
  const nextCookie=login.headers.get('set-cookie').split(';')[0];
  assert.notEqual(firstCookie,nextCookie);
  assert.equal((await login.json()).user.logins.length,2);
  accounts.close();accounts=createAccounts(file);
  assert.equal((await (await send('me',null,nextCookie)).json()).user.name,credentials.name);
  const stored=new DatabaseSync(file,{readOnly:true});
  try {
    const row=stored.prepare('SELECT verifier,salt FROM accounts').get();
    assert.equal(row.verifier.length,64);assert.equal(row.salt.length,32);
    assert.equal(stored.prepare('SELECT count(*) AS n FROM logins').get().n,2);
    assert.notEqual(stored.prepare('SELECT token FROM sessions').get().token,nextCookie.split('=')[1]);
  } finally { stored.close(); }
});

test('master accounts: short password allowed only for the master names, profile flagged master', async t => {
  const { isMaster, minPassword } = await import('../game/rules/masters.js');
  assert.ok(isMaster('kimjaemin') && isMaster('KimJaemin1') && !isMaster('kimjaemin2') && !isMaster(null));
  assert.equal(minPassword('kimjaemin'), 4); assert.equal(minPassword('someone'), 8);
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-master-'));
  const accounts = createAccounts(path.join(dir, 'accounts.sqlite'));
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); await rm(dir, { recursive: true, force: true }); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const send = (action, data) => fetch(root + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  assert.equal((await send('register', { name: 'ordinary', password: 'abcd' })).status, 400);
  const made = await send('register', { name: 'kimjaemin', password: 'abcd' });
  assert.equal(made.status, 201);
  assert.equal((await made.json()).user.master, true);
  const other = await send('register', { name: 'ordinary', password: 'abcdefgh' });
  assert.equal((await other.json()).user.master, false);
});

test('nicknames: checked before sign-up, never shared, masters show 아우라 at 국가대표 with 9999 coins', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-nick-'));
  const accounts = createAccounts(path.join(dir, 'accounts.sqlite'));
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); await rm(dir, { recursive: true, force: true }); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const send = (action, data, cookie = '') => fetch(root + action, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) });
  const check = async name => (await (await fetch(root + 'nickname?name=' + encodeURIComponent(name))).json());
  assert.equal((await check('스매시왕')).available, true);
  for (const bad of ['코치님', '아우라', '게스트1234', 'a', '공백 있음']) assert.equal((await check(bad)).available, false, bad);
  const made = await send('register', { name: 'player_one', password: 'abcdefgh', nickname: '스매시왕' });
  assert.equal(made.status, 201);
  assert.equal((await made.json()).user.nickname, '스매시왕');
  assert.deepEqual(await check('스매시왕'), { available: false, message: '이미 사용 중인 닉네임입니다.' });
  assert.equal((await check('SMASH')).available, true);
  // Same nickname (any letter case) under another ID is refused.
  assert.equal((await send('register', { name: 'player_two', password: 'abcdefgh', nickname: '스매시왕' })).status, 409);
  await send('register', { name: 'player_three', password: 'abcdefgh', nickname: 'Smash' });
  assert.equal((await send('register', { name: 'player_four', password: 'abcdefgh', nickname: 'SMASH' })).status, 409);
  // 12-09: the rename ticket costs 1,000 금화 - the 500 sign-up gift is not enough (402). Masters rename for free and
  // are 아우라, 국가대표, 9999 coins, a year-long session.
  const plain = made.headers.get('set-cookie').split(';')[0];
  assert.equal((await send('nickname', { nickname: '새이름' }, plain)).status, 402);
  const master = await send('register', { name: 'kimjaemin', password: 'abcd', nickname: '무시됨' });
  assert.match(master.headers.get('set-cookie'), /Max-Age=31536000/);
  const mu = (await master.json()).user;
  assert.deepEqual([mu.nickname, mu.standing.rank, mu.coins, mu.master], ['아우라', 7, 9999, true]);
  const mc = master.headers.get('set-cookie').split(';')[0];
  assert.equal((await send('nickname', { nickname: '스매시왕' }, mc)).status, 409);
  assert.equal((await (await send('nickname', { nickname: '오로라' }, mc)).json()).user.nickname, '오로라');
  assert.equal((await (await send('nickname', { nickname: '아우라' }, mc)).json()).user.nickname, '아우라');
});
