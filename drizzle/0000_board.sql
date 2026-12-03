CREATE TABLE board_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL CHECK (version >= 0),
  demo INTEGER NOT NULL CHECK (demo IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE board_entry (
  kind TEXT NOT NULL CHECK (kind IN ('listing', 'thread', 'message')),
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
