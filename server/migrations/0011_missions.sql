-- 일일·주간 미션 (user 2026-12-11): one row per counted game or lesson. kind: single (AI regular game), tour (quick
-- match), friend (invite-code room), lesson (a lesson course finished). smash / perfect = my own shots in that game
-- (tournament and friend games counted by the room; single play sent by the browser, capped). Rewards go to gold_log
-- (reason 'mission', ref mission:<d|w>:<date>:<id>). Rules: game/rules/missions.js.
CREATE TABLE IF NOT EXISTS mission_log (
  account INTEGER NOT NULL REFERENCES accounts(id), ref TEXT NOT NULL, kind TEXT NOT NULL, won INTEGER NOT NULL DEFAULT 0,
  margin INTEGER NOT NULL DEFAULT 0, smash INTEGER NOT NULL DEFAULT 0, perfect INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL,
  PRIMARY KEY (account, ref)
);
CREATE INDEX IF NOT EXISTS mission_order ON mission_log(account, at);
