CREATE TABLE lgg_records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind,id));
--> statement-breakpoint
CREATE TABLE lgg_versions (version INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE lgg_sessions (digest TEXT PRIMARY KEY, staff TEXT NOT NULL, epoch TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX lgg_expiry ON lgg_sessions(expires);
--> statement-breakpoint
CREATE TABLE lgg_attempts (key TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires INTEGER NOT NULL);
