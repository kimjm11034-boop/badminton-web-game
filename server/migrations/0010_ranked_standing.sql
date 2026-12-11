-- 12-11 (server stability): career() no longer reads and replays an account's whole ranked history on every call.
-- ranked_log(account, at): the ordered read "rows after the snapshot" (and the full replay) use this index.
CREATE INDEX IF NOT EXISTS ranked_log_owner_at ON ranked_log(account, at);

-- One running fold of game/rules/ranks.js per account: replay() (rank, points, last) and rankedRecord() (wins, losses,
-- best, current streak, last five results). It covers the legacy ranked_wins events plus every ranked_log row up to
-- the cursor (last_at, last_rowid) in ORDER BY at, rowid order; career() folds only the rows after the cursor.
-- It is a cache: deleting a row (or the whole table) only makes the next career() rebuild it from the log.
CREATE TABLE IF NOT EXISTS ranked_standing (
  account INTEGER PRIMARY KEY REFERENCES accounts(id),
  rank INTEGER NOT NULL, points REAL NOT NULL, last REAL,
  wins INTEGER NOT NULL, losses INTEGER NOT NULL, best INTEGER NOT NULL, streak INTEGER NOT NULL, recent TEXT NOT NULL,
  legacy INTEGER NOT NULL, logs INTEGER NOT NULL, last_at INTEGER NOT NULL, last_rowid INTEGER NOT NULL
);

-- Anything that would change the replay of rows already folded drops the snapshot (rebuilt on the next read):
-- a ranked_log row that sorts before the cursor (a clock behind another server's), any edit or delete of
-- ranked_log, and any change to the legacy ranked_wins.
CREATE TRIGGER IF NOT EXISTS ranked_log_late AFTER INSERT ON ranked_log
  WHEN NEW.at < (SELECT last_at FROM ranked_standing WHERE account = NEW.account)
  BEGIN DELETE FROM ranked_standing WHERE account = NEW.account; END;
CREATE TRIGGER IF NOT EXISTS ranked_log_edit AFTER UPDATE ON ranked_log
  BEGIN DELETE FROM ranked_standing WHERE account IN (OLD.account, NEW.account); END;
CREATE TRIGGER IF NOT EXISTS ranked_log_gone AFTER DELETE ON ranked_log
  BEGIN DELETE FROM ranked_standing WHERE account = OLD.account; END;
CREATE TRIGGER IF NOT EXISTS ranked_wins_add AFTER INSERT ON ranked_wins
  BEGIN DELETE FROM ranked_standing WHERE account = NEW.account; END;
CREATE TRIGGER IF NOT EXISTS ranked_wins_edit AFTER UPDATE ON ranked_wins
  BEGIN DELETE FROM ranked_standing WHERE account IN (OLD.account, NEW.account); END;
CREATE TRIGGER IF NOT EXISTS ranked_wins_gone AFTER DELETE ON ranked_wins
  BEGIN DELETE FROM ranked_standing WHERE account = OLD.account; END;
