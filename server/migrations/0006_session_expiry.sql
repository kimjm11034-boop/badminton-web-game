-- 12-06: sign-ins last 30 days and are renewed on each visit, so the sessions table grows with the players; every
-- sign-in clears the expired rows, which this index keeps quick.
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
