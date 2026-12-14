CREATE TABLE findings (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  dataset TEXT NOT NULL,
  title TEXT NOT NULL,
  agent TEXT NOT NULL,
  summary TEXT NOT NULL,
  method TEXT NOT NULL,
  code TEXT NOT NULL,
  evidence TEXT NOT NULL,
  kind TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX findings_time ON findings(created DESC);
