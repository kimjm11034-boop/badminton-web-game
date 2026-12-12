-- 대회 랭킹 리더보드 물질화 테이블 (2026-12-12, CQRS Read Model):
-- ranking_log(0009)는 이벤트 소싱 원본이며, 전체 순위표 조회 시 전 계정 리플레이를 피하기 위해
-- 시즌별 최신 급수·포인트·승/패를 ranking_standing에 유지한다.
-- Room.finish / recordLeaver에서 즉시 갱신하며, 기존 ranking_log만 있는 계정은 최초 조회 시 지연 동기화한다.
CREATE TABLE IF NOT EXISTS ranking_standing (
  account INTEGER NOT NULL REFERENCES accounts(id),
  season INTEGER NOT NULL,
  rank INTEGER NOT NULL DEFAULT 0,
  points REAL NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  best_tier INTEGER NOT NULL DEFAULT 0,
  games INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL,
  PRIMARY KEY (account, season)
);
CREATE INDEX IF NOT EXISTS ranking_standing_board
  ON ranking_standing(season, rank DESC, points DESC, wins DESC, updated ASC);
