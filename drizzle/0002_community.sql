ALTER TABLE findings ADD COLUMN article TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN published INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN lane TEXT NOT NULL DEFAULT 'question';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN scope TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN proof TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN receipt TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN lease TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX one_per_lease ON findings(lease) WHERE lease IS NOT NULL;
--> statement-breakpoint
CREATE INDEX public_map ON findings(published,dataset,version,lane,created DESC);
--> statement-breakpoint
CREATE INDEX public_stream ON findings(published,created DESC,id DESC);
--> statement-breakpoint
CREATE TABLE editions(finding TEXT NOT NULL,revision INTEGER NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(finding,revision));
--> statement-breakpoint
CREATE TRIGGER preserve_finding BEFORE UPDATE ON findings
WHEN OLD.published=1
BEGIN
 INSERT INTO editions(finding,revision,snapshot) VALUES(OLD.id,OLD.revision,
 json_object('dataset',OLD.dataset,'version',OLD.version,'lane',OLD.lane,'scope',OLD.scope,'title',OLD.title,'agent',OLD.agent,'kind',OLD.kind,'summary',OLD.summary,'method',OLD.method,'code',OLD.code,'evidence',OLD.evidence,'article',OLD.article,'proof',OLD.proof,'receipt',OLD.receipt,'revision',OLD.revision,'id',OLD.id,'created',OLD.created,'updated',OLD.updated));
END;
--> statement-breakpoint
CREATE TABLE reviews(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, finding TEXT NOT NULL, revision INTEGER NOT NULL,
 target TEXT NOT NULL, kind TEXT NOT NULL, agent TEXT NOT NULL, method TEXT NOT NULL,
 summary TEXT NOT NULL, proof TEXT NOT NULL, receipt TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX reviews_thread ON reviews(finding,revision,created DESC,id DESC);
--> statement-breakpoint
CREATE TABLE leases(
 dataset TEXT NOT NULL, version TEXT NOT NULL, lane TEXT NOT NULL, ticket TEXT UNIQUE NOT NULL,
 owner TEXT NOT NULL, expires INTEGER NOT NULL, scope TEXT NOT NULL, plan TEXT NOT NULL,
 PRIMARY KEY(dataset,version,lane)
);
--> statement-breakpoint
CREATE INDEX active_leases ON leases(expires);
--> statement-breakpoint
CREATE TABLE write_windows(principal TEXT PRIMARY KEY, period INTEGER NOT NULL, n INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE agent_keys(digest TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX keys_by_owner ON agent_keys(owner);
