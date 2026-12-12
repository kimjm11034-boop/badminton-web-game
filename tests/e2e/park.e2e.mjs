// PC·모바일 Playwright E2E 회귀 테스트 (2026-12-12, Track C-2):
//   - 격리된 로컬 dev-server(별도 포트·임시 SQLite) + 시드된 랭킹 데이터로 실제 Chromium 검증
//   - PC(1280×800): 배지 가로 호버 펼침·[실시간|미션|랭킹] 순서, 랭킹 시상대/동적 목걸이 배너, 미션 2단, 프로필 뒷면 고리
//   - 모바일(360×748, touch): 시작 화면, 배지 1탭 드롭다운, 미션 헤더 정원 ×·금화 1줄, 일일↔주간 탭 무애니메이션 전환,
//     로그인 후 프로필 좌측 '랭킹' 버튼 → 모바일 랭킹 화면 진입
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.E2E_PORT) || 5199;
const BASE = `http://127.0.0.1:${PORT}`;

function findBrowserExecutable() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) return process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  return candidates.find(p => fs.existsSync(p));
}

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    const executablePath = findBrowserExecutable();
    if (!executablePath) throw new Error('No Chromium/Chrome executable found. Run: npx playwright install chromium');
    return chromium.launch({ headless: true, executablePath });
  }
}

async function waitForHealth(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return r.json();
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`Dev server did not become healthy at ${url}`);
}

test('E2E: PC (1280x800) & Mobile (360x748) core lobby, mission, ranking & profile flows', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'shuttlepark-e2e-'));
  const dbPath = path.join(dir, 'e2e.sqlite');
  const serverProc = spawn(process.execPath, [path.join(ROOT, 'dev-server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, MOTION_LAB_PORT: String(PORT), ASTRA_ACCOUNT_DB: dbPath },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErr = '';
  serverProc.stderr.on('data', d => { serverErr += d.toString(); });

  const browser = await launchBrowser();
  t.after(async () => {
    await browser.close().catch(() => {});
    serverProc.kill();
    await new Promise(r => setTimeout(r, 200));
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  });

  const health = await waitForHealth(`${BASE}/api/health`).catch(err => {
    throw new Error(`${err.message}\n${serverErr}`);
  });
  assert.equal(health.ok, true);

  // Seed 4 tournament players into the isolated SQLite DB so Ranking Podium & 4th row render real live data
  const db = new DatabaseSync(dbPath);
  const now = Date.now();
  const seeds = [
    [101, 'e2e_1', '셔틀왕', 4, 15, 'gold'],
    [102, 'e2e_2', '코트별', 3, 12, 'holo'],
    [103, 'e2e_3', '민트콕', 2, 10, 'basic'],
    [104, 'e2e_4', '새벽민턴', 1, 8, 'basic'],
  ];
  for (const [id, name, nick, wins, margin, card] of seeds) {
    db.prepare('INSERT INTO accounts(id, name, salt, verifier, nickname) VALUES(?,?,?,?,?)')
      .run(id, name, 's', Buffer.from('v'), nick);
    db.prepare('INSERT INTO player_data(account, data, updated) VALUES(?,?,?)')
      .run(id, JSON.stringify({ v: 1, keys: { 'astra-equipment': { card } } }), now);
    for (let i = 0; i < wins; i++) {
      db.prepare('INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(?,?,?,?,?,0)')
        .run(id, `E2E-${id}-${i}`, 1, margin, now - 5000 + i * 10);
    }
  }
  // Seed separate doubles tournament records so 단식 / 복식 leaderboards clearly diverge
  for (let i = 0; i < 3; i++) {
    db.prepare('INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(?,?,?,?,?,1)')
      .run(104, `E2E-D-104-${i}`, 1, 14, now - 4000 + i * 10);
  }
  db.prepare('INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(?,?,?,?,?,1)')
    .run(103, 'E2E-D-103-0', 1, 9, now - 3000);
  db.close();

  // ── 1. PC Web (1280x800, pointer) ─────────────────────────────────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    let feed;
    await page.routeWebSocket('**/ws/ranking', socket => { feed = socket; });
    await page.route('**/api/ranking/leaderboard*', async route => {
      const response = await route.fetch();
      await route.fulfill({response, json: {...await response.json(), updates: BASE.replace('http:', 'ws:') + '/ws/ranking'}});
    });
    const errors = [];
    const workerOnly = u => /\/api\/(?:lobby\/status|park\/enter|match\/active|account\/data)(?:\?|$)/.test(u);
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && !workerOnly(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#badge');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.device), 'pointer');

    // Hover badge: horizontal expansion to the left, live status LEFT of mission LEFT of ranking
    await page.hover('#badge');
    await page.waitForTimeout(350);
    const geom = await page.evaluate(() => {
      const r = id => document.querySelector(id).getBoundingClientRect();
      return {
        badge: r('#badge'),
        drawer: r('#badge-status'),
        live: r('.badge-live'),
        mission: r('#mission-open'),
        ranking: r('#ranking-open'),
        friends: r('#friends-open'),
      };
    });
    assert.ok(geom.drawer.width > 150, 'PC badge drawer must expand horizontally on hover');
    assert.ok(geom.drawer.right <= geom.badge.left + 2, 'PC badge drawer must sit to the left of #badge');
    assert.ok(geom.live.x < geom.mission.x && geom.mission.x < geom.ranking.x && geom.ranking.x < geom.friends.x, 'PC drawer order must be [live | mission | ranking | friends]');

    // Open Ranking UI from PC hover drawer
    await page.click('#ranking-open');
    await page.waitForSelector('#ranking:not([hidden]) .rk-slot.p1 .pdeco-gold');
    const rkText = await page.textContent('#ranking-shell');
    assert.match(rkText, /대회 랭킹/);
    assert.match(rkText, /셔틀왕/);
    assert.match(rkText, /코트별/);
    assert.match(rkText, /민트콕/);
    assert.match(rkText, /새벽민턴/);
    const hasGoldPass = await page.locator('.rk-slot.p1 .rk-pass.pdeco-gold').count();
    assert.equal(hasGoldPass, 1, 'Podium #1 dynamic lanyard card should reflect player shop card look');
    // Toggle 단식 -> 복식 -> 단식 in Ranking header
    await page.click('#ranking [data-rk-mode="doubles"]');
    await page.waitForFunction(() => document.querySelector('#ranking .rk-slot.p1 .rk-pass-name')?.textContent === '새벽민턴');
    assert.equal(await page.textContent('#ranking .rk-slot.p2 .rk-pass-name'), '민트콕');
    await page.click('#ranking [data-rk-mode="singles"]');
    await page.waitForFunction(() => document.querySelector('#ranking .rk-slot.p1 .rk-pass-name')?.textContent === '셔틀왕');
    const standings = new DatabaseSync(dbPath);
    const old = standings.prepare("SELECT rank FROM ranking_mode_standing WHERE account=102 AND season=0 AND mode='singles'").get();
    try {
      standings.prepare("UPDATE ranking_mode_standing SET rank=7 WHERE account=102 AND season=0 AND mode='singles'").run();
      feed.send('changed');
      await page.waitForSelector('.rk-slot.p1 .rk-pass.pdeco-holo', {timeout: 3500});
      assert.equal(await page.textContent('.rk-slot.p1 .rk-pass-name'), '코트별');
      assert.equal(await page.textContent('.rk-slot.p2 .rk-pass-name'), '셔틀왕');
    } finally {
      standings.prepare("UPDATE ranking_mode_standing SET rank=? WHERE account=102 AND season=0 AND mode='singles'").run(old.rank);
      standings.close();
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('#ranking[hidden]', { state: 'attached' });

    // Open Missions via keyboard 'M' and verify 2-column PC layout + circular close button
    await page.keyboard.press('m');
    await page.waitForSelector('#missions:not([hidden]) .m-cols');
    const xSize = await page.evaluate(() => {
      const b = document.querySelector('.mission-board .m-x');
      return { w: b.offsetWidth, h: b.offsetHeight };
    });
    assert.ok(Math.abs(xSize.w - xSize.h) <= 1 && xSize.w >= 30, `PC mission close button must be circular (got ${xSize.w}x${xSize.h})`);
    await page.click('.mission-board .m-x');
    await page.waitForSelector('#missions[hidden]', { state: 'attached' });

    // Open Profile card & flip to back -> verify lobby-paused P0 + PC silver clasp ::after exists
    await page.click('#badge');
    await page.waitForSelector('#profile:not([hidden])');
    assert.equal(await page.evaluate(() => document.body.classList.contains('lobby-paused')), true, 'Opening profile must pause background lobby WebGL/weather loops');
    await page.click('#flip');
    const claspContent = await page.evaluate(() => getComputedStyle(document.getElementById('card-back'), '::after').content);
    assert.ok(claspContent && claspContent !== 'none', 'PC #card-back must render silver clasp ::after');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('lobby-paused'));

    // Open PC Settings -> verify Controls Guide, Opponent Serve Delay slider & Performance Mode toggle
    await page.click('#gear-btn');
    await page.waitForSelector('#settings:not([hidden]) .pc-guide-sec');
    const setGuideText = await page.textContent('#set-body');
    assert.match(setGuideText, /조작법 안내/);
    assert.match(setGuideText, /3키 상황별 샷/);
    assert.match(setGuideText, /파워 스매시/);
    assert.match(setGuideText, /상대 서브 시작 시간/);
    const serveCheck = await page.evaluate(() => {
      const inp = document.querySelector('#set-body input[data-range="serveWait"]');
      const out = inp?.closest('label')?.querySelector('output');
      const before = out?.textContent;
      inp.value = '2';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      const after = out?.textContent;
      const saved = JSON.parse(localStorage.getItem('astra-third-settings') || '{}').serveWait;
      inp.value = '3.5';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return { before, after, saved };
    });
    assert.equal(serveCheck.before, '3.5초');
    assert.equal(serveCheck.after, '2.0초');
    assert.equal(serveCheck.saved, 2);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.perf), 'full');
    await page.click('#set-body [data-perf-mode]');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.perf), 'lite');
    await page.click('#set-body [data-perf-mode]');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.perf), 'full');
    await page.keyboard.press('Escape');

    assert.deepEqual(errors, [], `Unexpected PC page/console errors: ${errors.join('; ')}`);
    await ctx.close();
  }

  // ── 2. Mobile Web/App (360x748, touch) ───────────────────────────────────
  {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 748 },
      hasTouch: true,
      isMobile: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });
    const page = await ctx.newPage();
    const errors = [];
    const workerOnly = u => /\/api\/(?:lobby\/status|park\/enter|match\/active|account\/data)(?:\?|$)/.test(u);
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && !workerOnly(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });

    await page.goto(`${BASE}/?device=touch`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#mobile-arrival.ready', { timeout: 7000 });
    assert.equal(await page.evaluate(() => document.documentElement.dataset.device), 'touch');

    // 1-tap badge opens vertical dropdown below #badge; PC-only ranking button is hidden
    await page.click('#badge');
    await page.waitForSelector('#badge-wrap.open');
    const mDrop = await page.evaluate(() => ({
      badge: document.getElementById('badge').getBoundingClientRect(),
      drawer: document.getElementById('badge-status').getBoundingClientRect(),
      mission: document.getElementById('mission-open').getBoundingClientRect(),
      friends: document.getElementById('friends-open').getBoundingClientRect(),
      live: document.querySelector('.badge-live').getBoundingClientRect(),
      rankingDisplay: getComputedStyle(document.getElementById('ranking-open')).display,
    }));
    assert.ok(mDrop.drawer.top >= mDrop.badge.bottom - 2, 'Mobile dropdown must open below #badge');
    assert.equal(mDrop.rankingDisplay, 'none', 'PC-only ranking button must stay hidden in mobile dropdown');
    assert.ok(mDrop.friends.top > mDrop.mission.top && mDrop.friends.bottom < mDrop.live.top + 4, 'Mobile friends button must sit below mission and above live status');

    // Open Missions -> check header gold pill single-line, circular X button, and zero-animation tab switch
    await page.click('#mission-open');
    await page.waitForSelector('#missions:not([hidden]) .mission-board');
    const mHeader = await page.evaluate(() => {
      const paper = document.querySelector('.mission-board .paper');
      const gold = document.getElementById('mission-gold');
      const x = document.querySelector('.mission-board .m-x');
      window.__e2eBoard = document.querySelector('.mission-board');
      return {
        paperW: paper.clientWidth,
        goldH: gold.offsetHeight,
        xW: x.offsetWidth,
        xH: x.offsetHeight,
        overflow: paper.scrollWidth > paper.clientWidth + 1,
      };
    });
    assert.ok(mHeader.goldH <= 34, `Mobile gold pill must stay single-line (got height ${mHeader.goldH})`);
    assert.ok(Math.abs(mHeader.xW - mHeader.xH) <= 1 && mHeader.xW >= 28, `Mobile X button must be a circle (got ${mHeader.xW}x${mHeader.xH})`);
    assert.equal(mHeader.overflow, false, 'Mobile mission header must not overflow horizontally');

    // Switch Daily -> Weekly tab: .mission-board node must NOT be remounted (no entrance animation replay)
    await page.click('[data-mtab="weekly"]');
    const tabCheck = await page.evaluate(() => ({
      sameBoardNode: document.querySelector('.mission-board') === window.__e2eBoard,
      text: document.getElementById('mission-body').textContent,
    }));
    assert.equal(tabCheck.sameBoardNode, true, 'Switching mission tabs must reuse .mission-board without replaying entrance animation');
    assert.match(tabCheck.text, /매주 월요일 00:00 초기화/);
    await page.click('.mission-board .m-x');

    // Register a mobile user inside the browser context, reload, and verify Profile left button switches to '랭킹' -> opens Ranking
    const regStatus = await page.evaluate(async () => {
      const r = await fetch('/api/account/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'mob_e2e', password: 'abcdefgh', nickname: '모바일유저' }),
      });
      return r.status;
    });
    assert.equal(regStatus, 201);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#mobile-arrival.ready', { timeout: 7000 });
    await page.waitForFunction(() => document.querySelector('#badge .badge-name')?.textContent === '모바일유저');

    await page.click('#badge');
    await page.click('#badge-profile-open');
    await page.waitForSelector('#profile:not([hidden])');
    assert.equal(await page.textContent('#account-open'), '랭킹', 'Logged-in mobile profile left button must be 랭킹');

    await page.click('#account-open');
    await page.waitForSelector('#ranking:not([hidden]) .rk-row-card');
    assert.match(await page.textContent('#ranking-shell'), /셔틀왕/);
    assert.match(await page.textContent('#ranking-shell'), /내 순위/);
    // Mobile 단식 <-> 복식 toggle check
    await page.click('#ranking [data-rk-mode="doubles"]');
    await page.waitForFunction(() => document.querySelector('#ranking .rk-slot.p1 .rk-pass-name')?.textContent === '새벽민턴');
    await page.click('#ranking [data-rk-mode="singles"]');
    await page.waitForFunction(() => document.querySelector('#ranking .rk-slot.p1 .rk-pass-name')?.textContent === '셔틀왕');
    await page.click('.rk-back');
    await page.waitForSelector('#ranking[hidden]', { state: 'attached' });

    // Track F-3 Mobile E2E: Settings (also verify serveWait slider) -> Friends -> search '셔틀왕' -> send request -> accept + invite -> Alerts & Banner
    await page.click('#gear-btn');
    await page.waitForSelector('#settings:not([hidden]) #account-links');
    assert.equal(await page.locator('#set-body input[data-range="serveWait"]').count(), 1, 'Mobile Settings must include 상대 서브 시작 시간 slider');
    await page.click('#account-links button[data-link-key="friends"]');
    await page.waitForSelector('#account-panel[open][data-panel="friends"] .fr-search input');
    await page.fill('#account-panel .fr-search input', '셔틀왕');
    await page.click('#account-panel .fr-search button[type="submit"]');
    await page.waitForSelector('#account-panel .fr-results .fr-row');
    assert.match(await page.textContent('#account-panel .fr-results'), /셔틀왕/);
    await page.click('#account-panel .fr-results .fr-btn.gold');
    await page.waitForSelector('#account-panel .fr-results .fr-chip');
    assert.equal(await page.textContent('#account-panel .fr-results .fr-chip'), '요청 보냄');
    await page.click('#close');

    // Simulate 셔틀왕 accepting the request and sending a cross-channel match invite in DB
    const db2 = new DatabaseSync(dbPath);
    const mobAcc = db2.prepare("SELECT id FROM accounts WHERE name='mob_e2e'").get();
    const now2 = Date.now();
    db2.prepare("UPDATE friendships SET status='accepted', updated=? WHERE requester=? AND addressee=101").run(now2, mobAcc.id);
    db2.prepare('INSERT INTO friend_invites(id, from_account, to_account, room_code, doubles, created, expires) VALUES(?,?,?,?,?,?,?)')
      .run('e2e-inv-1', 101, mobAcc.id, 'E2E99', 1, now2, now2 + 300000);
    db2.close();

    // Simulate rank change in localStorage so mobile '!' ranking badge appears too
    await page.evaluate(() => localStorage.setItem('minton-rank-seen:mob_e2e:0', '1'));
    // Reload -> live invite banner appears, gear stays clean (settings-only), friends button shows count '1', profile shows '!'
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#mobile-arrival.ready', { state: 'attached', timeout: 7000 });
    await page.waitForSelector('.invite-banner');
    assert.match(await page.textContent('.invite-banner'), /셔틀왕님의 복식 대전 초대/);
    assert.match(await page.textContent('.invite-banner'), /E2E99/);
    assert.equal(await page.evaluate(() => document.getElementById('gear-btn').classList.contains('has-alert')), false, 'Gear button must remain pure settings-only');
    await page.waitForFunction(() => !document.getElementById('friends-ready-tag').hidden && document.getElementById('friends-ready-tag').textContent === '1');
    await page.waitForFunction(() => !document.getElementById('profile-rank-tag').hidden && document.getElementById('profile-rank-tag').textContent === '!');
    assert.equal(await page.evaluate(() => document.getElementById('account-open').classList.contains('has-rank-change')), true);

    // Open Alerts panel from Settings and verify invite card is listed
    await page.click('#gear-btn');
    await page.waitForSelector('#settings:not([hidden]) #account-links button[data-link-key="alerts"]');
    await page.click('#account-links button[data-link-key="alerts"]');
    await page.waitForSelector('#account-panel[open][data-panel="alerts"] .al-invite');
    assert.match(await page.textContent('#account-panel'), /E2E99/);
    await page.click('#account-panel .al-invite .fr-btn.ghost');
    await page.waitForSelector('#account-panel .fr-empty');
    await page.click('#close');

    // Track D-1 Mobile E2E: Settings -> 계정 관리 -> 계정 삭제 (self-service Play Store compliance)
    await page.click('#account-links button[data-link-key="profile"]');
    await page.waitForSelector('#account-panel[open][data-panel="profile"] .link.danger');
    await page.click('#account-panel .link.danger');
    await page.waitForSelector('#account-panel[open][data-panel="delete"] input[name="password"]');
    await page.fill('#account-panel input[name="password"]', 'abcdefgh');
    await page.click('#account-panel .danger-submit');
    await page.waitForFunction(() => !document.getElementById('account-panel').open);
    await page.waitForFunction(() => document.querySelector('#badge .badge-name')?.textContent === '게스트');

    assert.deepEqual(errors, [], `Unexpected mobile page/console errors: ${errors.join('; ')}`);
    await ctx.close();
  }
});
