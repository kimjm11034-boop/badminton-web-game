-- 친구 관계 및 1클릭 대전 초대 (2026-12-12, Track F-3):
-- friendships: 양방향 친구 및 대기 요청(requester -> addressee).
-- friend_invites: 공원 다중 채널(main..main-16)·다른 화면 간에도 누락 없이 전달되는 5분 TTL 대전 초대.
CREATE TABLE IF NOT EXISTS friendships (
  requester INTEGER NOT NULL REFERENCES accounts(id),
  addressee INTEGER NOT NULL REFERENCES accounts(id),
  status TEXT NOT NULL CHECK(status IN ('pending', 'accepted')),
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (requester, addressee),
  CHECK (requester <> addressee)
);
CREATE INDEX IF NOT EXISTS friendships_addressee ON friendships(addressee, status, updated DESC);
CREATE INDEX IF NOT EXISTS friendships_requester ON friendships(requester, status, updated DESC);

CREATE TABLE IF NOT EXISTS friend_invites (
  id TEXT PRIMARY KEY,
  from_account INTEGER NOT NULL REFERENCES accounts(id),
  to_account INTEGER NOT NULL REFERENCES accounts(id),
  room_code TEXT NOT NULL,
  doubles INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  CHECK (from_account <> to_account)
);
CREATE INDEX IF NOT EXISTS friend_invites_to ON friend_invites(to_account, expires DESC);
CREATE INDEX IF NOT EXISTS friend_invites_pair ON friend_invites(from_account, to_account);
