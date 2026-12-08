-- 12-09 (user): 금화. Every gain and spend is one row; the balance is their sum. `ref` makes each payment happen once
-- (single:<match>, tour:<room>, promote:<tier>, salary:<YYYY-MM>, signup, buy:<item>, rename:<time>).
CREATE TABLE IF NOT EXISTS gold_log (
  id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), amount INTEGER NOT NULL,
  reason TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(account, ref)
);
CREATE INDEX IF NOT EXISTS gold_owner ON gold_log(account, reason, at);
-- Items bought in the shop ("racket:thunder", "grip:#e23b3b", "banner:gold" ...). Kept after a demotion.
CREATE TABLE IF NOT EXISTS owned_items (
  account INTEGER NOT NULL REFERENCES accounts(id), item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(account, item)
);
