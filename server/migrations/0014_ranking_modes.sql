-- 단식·복식 분리 랭킹 레이팅 및 MMR 매칭 (2026-12-13):
-- 1) ranking_log에 doubles(0=단식, 1=복식) 열을 추가해 기존 프리시즌 기록은 단식(0)으로 보존한다.
-- 2) ranking_mode_standing에 (account, season, mode) 단위로 급수·포인트·MMR·승/패를 물질화한다.
--    기존 ranking_standing(0012)은 하위 호환을 위해 유지하며 동기화 시 함께 갱신한다.
ALTER TABLE ranking_log ADD COLUMN doubles INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS ranking_log_account_mode
  ON ranking_log(account, doubles, at);

CREATE TABLE IF NOT EXISTS ranking_mode_standing (
  account INTEGER NOT NULL REFERENCES accounts(id),
  season INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('singles', 'doubles')),
  rank INTEGER NOT NULL DEFAULT 0,
  points REAL NOT NULL DEFAULT 0,
  mmr INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  best_tier INTEGER NOT NULL DEFAULT 0,
  games INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL,
  PRIMARY KEY (account, season, mode)
);

CREATE INDEX IF NOT EXISTS ranking_mode_standing_board
  ON ranking_mode_standing(season, mode, rank DESC, points DESC, mmr DESC, wins DESC, updated ASC);
