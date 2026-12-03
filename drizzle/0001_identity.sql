CREATE TABLE identity_entry (
  kind TEXT NOT NULL CHECK (kind IN ('account', 'session', 'challenge')),
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
