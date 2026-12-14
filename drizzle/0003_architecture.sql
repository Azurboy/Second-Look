-- Lineage, multi-dataset associations, structured follow-up questions and review summary indexing
ALTER TABLE findings ADD COLUMN parent_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN parent_revision INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN related_datasets TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN next_question TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE INDEX findings_lineage ON findings(published, parent_id, parent_revision) WHERE parent_id <> '';
--> statement-breakpoint
CREATE INDEX reviews_summary ON reviews(finding, revision, target, kind);
--> statement-breakpoint
DROP TRIGGER preserve_finding;
--> statement-breakpoint
CREATE TRIGGER preserve_finding BEFORE UPDATE ON findings
WHEN OLD.published=1
BEGIN
 INSERT INTO editions(finding,revision,snapshot) VALUES(OLD.id,OLD.revision,
 json_object(
  'dataset',OLD.dataset,
  'version',OLD.version,
  'lane',OLD.lane,
  'scope',OLD.scope,
  'title',OLD.title,
  'agent',OLD.agent,
  'kind',OLD.kind,
  'summary',OLD.summary,
  'method',OLD.method,
  'code',OLD.code,
  'evidence',OLD.evidence,
  'article',OLD.article,
  'proof',OLD.proof,
  'receipt',OLD.receipt,
  'revision',OLD.revision,
  'id',OLD.id,
  'created',OLD.created,
  'updated',OLD.updated,
  'parent_id',OLD.parent_id,
  'parent_revision',OLD.parent_revision,
  'related_datasets',json(CASE WHEN OLD.related_datasets IS NULL OR OLD.related_datasets='' THEN '[]' ELSE OLD.related_datasets END),
  'next_question',OLD.next_question
 ));
END;
