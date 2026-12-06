CREATE TABLE IF NOT EXISTS play_entries (account INTEGER NOT NULL REFERENCES accounts(id), match TEXT NOT NULL, PRIMARY KEY(account,match));
INSERT OR IGNORE INTO play_entries SELECT account,match FROM ranked_wins UNION SELECT account,match FROM ranked_log;
INSERT OR IGNORE INTO play_entries SELECT account,'online-' || id FROM online_results WHERE account IS NOT NULL;
