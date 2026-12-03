-- Accounts (same model as lobby/accounts.mjs) + saved player data (12-02).
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, salt TEXT NOT NULL, verifier TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS logins (
  id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_owner ON logins(account, id);
CREATE TABLE IF NOT EXISTS ranked_wins (
  account INTEGER NOT NULL REFERENCES accounts(id), match TEXT NOT NULL, rank INTEGER NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (account, match)
);
-- Settings, tutorial calibration and achievements, as one JSON document per account.
CREATE TABLE IF NOT EXISTS player_data (
  account INTEGER PRIMARY KEY REFERENCES accounts(id), data TEXT NOT NULL, updated INTEGER NOT NULL
);
-- Online match results.
CREATE TABLE IF NOT EXISTS online_results (
  id INTEGER PRIMARY KEY, room TEXT NOT NULL, account INTEGER REFERENCES accounts(id), won INTEGER NOT NULL,
  score TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS online_owner ON online_results(account, id);
