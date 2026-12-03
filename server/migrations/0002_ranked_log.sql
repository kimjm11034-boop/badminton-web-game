-- Every ranked single-player result, wins and losses, in order (12-04: three losses in a row demote).
CREATE TABLE IF NOT EXISTS ranked_log (
  account INTEGER NOT NULL REFERENCES accounts(id), match TEXT NOT NULL, rank INTEGER NOT NULL, won INTEGER NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (account, match)
);
