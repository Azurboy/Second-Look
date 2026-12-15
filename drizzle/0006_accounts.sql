CREATE TABLE members (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  secret TEXT UNIQUE NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX session_owner ON sessions(owner);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE sign_in_windows (
  principal TEXT PRIMARY KEY NOT NULL,
  period INTEGER NOT NULL,
  n INTEGER NOT NULL
);
CREATE INDEX window_period ON sign_in_windows(period);
