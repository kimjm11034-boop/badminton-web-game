-- Nicknames (12-06): the name other players see, separate from the login ID and unique (case-insensitive).
-- Existing accounts keep their ID as the nickname; master accounts show 아우라 (NULL = not chosen, see game/rules/nickname.js).
ALTER TABLE accounts ADD COLUMN nickname TEXT COLLATE NOCASE;
UPDATE accounts SET nickname = name WHERE nickname IS NULL AND lower(name) NOT IN ('kimjaemin', 'kimjaemin1');
CREATE UNIQUE INDEX IF NOT EXISTS accounts_nickname ON accounts(nickname);
