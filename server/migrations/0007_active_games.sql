-- 12-06 (user "다른 기기에서도 재접속"): the online game each signed-in account is playing right now, so another device
-- can find the room and take the seat back (GET /api/match/active). Rows go when the game ends or the player leaves.
CREATE TABLE IF NOT EXISTS active_games (
  account INTEGER PRIMARY KEY REFERENCES accounts(id), code TEXT NOT NULL, at INTEGER NOT NULL
);
