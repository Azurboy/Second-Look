ALTER TABLE findings ADD COLUMN research_question TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE findings ADD COLUMN question_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE INDEX findings_questions ON findings(dataset, version, question_id, created DESC) WHERE published=1 AND question_id<>'';
--> statement-breakpoint
CREATE INDEX review_authors ON reviews(finding, revision, owner, created DESC);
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
  'next_question',OLD.next_question,
  'research_question',OLD.research_question,
  'question_id',OLD.question_id
 ));
END;
