-- 랭킹 급수 (user 2026-12-11): tournament games (quick match) get their own public tier, everyone from 초심.
-- One row per player per tournament room: won (1/0) and the score margin (a leaver: the full target).
CREATE TABLE IF NOT EXISTS ranking_log (
  account INTEGER NOT NULL REFERENCES accounts(id), room TEXT NOT NULL, won INTEGER NOT NULL, margin INTEGER NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (account, room)
);
CREATE INDEX IF NOT EXISTS ranking_order ON ranking_log(account, at);
-- Single play is AI games only from now on: the tournament results that used to count there are removed (user:
-- "예전 기록은 그냥 없애" - no players yet, nobody starts with them on the new ranking either).
DELETE FROM ranked_log WHERE match LIKE 'tour:%';
