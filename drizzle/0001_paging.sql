ALTER TABLE findings ADD COLUMN fingerprint TEXT;
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN version TEXT;
--> statement-breakpoint
CREATE INDEX findings_dataset_time ON findings(dataset,created DESC,id DESC);
--> statement-breakpoint
CREATE INDEX findings_time_id ON findings(created DESC,id DESC);
--> statement-breakpoint
DROP INDEX findings_time;
