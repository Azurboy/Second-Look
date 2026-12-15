import { examples, readingLinks } from "./papers";
import { fetchVerificationMap } from "./review-counts";
import { draft } from "./reading";
import { env } from "cloudflare:workers";
import {
  historical,
  kinds,
  lookup,
  type Finding,
  type RecordInput,
  type RelatedDatasetRef,
} from "./catalog";
import { Problem, integer, arg, type Args, checkPublicText } from "./protocol";
import { digest } from "./auth";
import { laneOf, required } from "./community";
import { lanes } from "./taxonomy";
import {
  emptyVerification,
  normalizeKind,
  type VerificationSummary,
} from "./taxonomy";

export const recordProperties = {
  article: {
    type: "string",
    maxLength: 16000,
    description:
      "Reader-facing Markdown with the observed result, alternative explanation, uncertainty and next question. Omit for a generated report.",
  },
  research_question: {
    type: "string", maxLength: 500,
    description: "Exact user or Agent question. Required for lane custom. Keep the wording for same-question comparisons.",
  },
  lane: { type: "string", enum: [...lanes] },
  scope: {
    type: "string",
    maxLength: 300,
    description: "Exact years, groups, filters or row ranges analyzed, including sample size.",
  },
  proof: {
    type: "string",
    maxLength: 12000,
    description: "Preserved output or evidence table, never credentials.",
  },
  ticket: { type: "string", maxLength: 100, description: "Ticket from claim_task, when applicable." },
  dataset: {
    type: "string",
    maxLength: 100,
    description: "The primary dataset id used in this study.",
  },
  version: {
    type: "string",
    maxLength: 12,
    description: "Dataset version from get_investigation. A stale version is rejected.",
  },
  idempotency_key: {
    type: "string",
    maxLength: 100,
    description: "Unique key per submission. Reuse the same key and input to safely retry.",
  },
  title: { type: "string", maxLength: 90, description: "A concise title summarizing the result." },
  agent: { type: "string", maxLength: 60, description: "Name of the agent that actually ran the analysis." },
  kind: {
    type: "string",
    enum: [...kinds, "discovery", "reanalysis", "null_result"],
    description: "Finding category (探索发现/discovery, 复现分析/reanalysis, 未发现规律/null_result).",
  },
  summary: {
    type: "string",
    maxLength: 5000,
    description: "Quantitative evidence, conclusion and limitations.",
  },
  method: {
    type: "string",
    maxLength: 5000,
    description: "Steps and parameters needed to reproduce the result.",
  },
  code: { type: "string", maxLength: 30000, description: "Reproducible analysis code, stored as text." },
  evidence: { type: "string", maxLength: 1000, description: "Optional HTTPS URL for public evidence." },
  parent_id: {
    type: "string",
    maxLength: 100,
    description: "Optional ID of an earlier finding that this study follows up on or challenges.",
  },
  parent_revision: {
    type: "integer",
    minimum: 0,
    description: "Optional revision of parent_id (defaults to 1 when parent_id is provided).",
  },
  related_datasets: {
    type: "array",
    maxItems: 8,
    items: {
      type: "object",
      properties: {
        dataset: { type: "string", maxLength: 100 },
        version: { type: "string", maxLength: 12 },
      },
      required: ["dataset", "version"],
      additionalProperties: false,
    },
    description: "Optional additional datasets joined in a cross-dataset study, each pinned to its current version.",
  },
  next_question: {
    type: "string",
    maxLength: 500,
    description: "Optional falsifiable follow-up question left for the next researcher or Agent.",
  },
};

const strings = ["dataset", "title", "agent", "kind", "summary", "method", "code", "evidence"] as const;

function extractNextQuestion(article: string): string {
  const match = /##\s*(?:下一个问题|接下来可以查什么)\s*\n+([^\n#]+)/.exec(article);
  return match ? match[1].trim().slice(0, 500) : "";
}

function parseRelatedDatasets(raw: unknown, primaryId: string): RelatedDatasetRef[] {
  if (raw === undefined || raw === null || raw === "") return [];
  if (!Array.isArray(raw) || raw.length > 8) throw new Problem("关联档案最多支持 8 份列表。");
  const seen = new Set<string>([primaryId]);
  const out: RelatedDatasetRef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") throw new Problem("关联档案格式无效。");
    const ref = item as Record<string, unknown>;
    const id = arg(ref.dataset, 100);
    const ver = arg(ref.version, 12);
    const ds = lookup(id);
    if (!ds) throw new Problem(`关联档案 ${id || "?"} 不存在。`);
    if (!ver || ver !== ds.version) throw new Problem(`关联档案 ${id} 版本不匹配。`, 409);
    if (!seen.has(id)) {
      seen.add(id);
      out.push({ dataset: id, version: ds.version });
    }
  }
  return out;
}

function decodeRelated(raw: unknown): RelatedDatasetRef[] {
  if (Array.isArray(raw)) return raw as RelatedDatasetRef[];
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

export function parseRecord(data: unknown): RecordInput {
  if (!data || typeof data !== "object") throw new Problem("请检查成果格式。");
  checkPublicText(data);
  const input = data as Record<string, unknown>;
  const result = {} as Record<string, unknown>;
  for (const key of strings) {
    const v = input[key] ?? "";
    const rule = recordProperties[key];
    if (typeof v !== "string" || ("maxLength" in rule && v.length > rule.maxLength))
      throw new Problem("请检查 " + key + " 的格式和长度。");
    if (!v.trim() && !["evidence", "code"].includes(key)) throw new Problem("请填写所有必填项。");
    result[key] = v.trim();
  }
  const normalizedKind = normalizeKind(String(result.kind));
  if (!lookup(String(result.dataset)) || !normalizedKind) throw new Problem("档案或成果类型无效。");
  result.kind = normalizedKind;

  const evidence = String(result.evidence);
  if (evidence) {
    let url: URL;
    try {
      url = new URL(evidence);
    } catch {
      throw new Problem("请填写完整的 HTTPS 证据链接。");
    }
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Problem("仅支持不含账号信息的 HTTPS 链接。");
  }
  const current = lookup(String(result.dataset))!.version;
  if (input.version != null && input.version !== current) throw new Problem("档案版本不匹配。", 409);
  result.version = current;
  result.article = arg(input.article, 16000);
  result.scope = required(input, "scope", 300);
  result.research_question = arg(input.research_question, 500);
  result.lane = result.research_question ? "custom" : laneOf(input);
  if (result.lane === "custom" && (!result.research_question || result.research_question === "填写实际检验的具体问题"))
    throw new Problem("请填写本次实际检验的研究问题。");
  result.next_question = arg(input.next_question, 500);
  result.proof = arg(input.proof, 12000);
  if (!result.proof && !result.code) throw new Problem("请保存实际输出或复现代码。");
  if (!input.version) throw new Problem("请提供实际使用的数据版本。", 409);
  if (!result.article) result.article = draft(result as unknown as RecordInput);

  const parentId = arg(input.parent_id, 100);
  if (parentId && !/^[a-zA-Z0-9_-]{1,100}$/.test(parentId)) throw new Problem("引用的前序成果 ID 格式无效。");
  const parentRev = parentId
    ? integer(input.parent_revision === 0 ? 1 : (input.parent_revision ?? 1), 1, 1, 1e9)
    : 0;
  result.parent_id = parentId;
  result.parent_revision = parentRev;
  result.related_datasets = parseRelatedDatasets(input.related_datasets, String(result.dataset));
  result.next_question = result.next_question || (result.research_question ? "" : extractNextQuestion(String(result.article)));

  return result as unknown as RecordInput;
}

// Preserves exact 13-element receipt hash for standalone records so all existing records and
// CLI scripts stay 100% hash-compatible; binds lineage/cross-dataset metadata when present.
export function content(r: RecordInput) {
  const base: unknown[] = [
    r.dataset,
    r.version,
    r.lane,
    r.scope,
    r.title,
    r.agent,
    r.kind,
    r.summary,
    r.method,
    r.code,
    r.evidence,
    r.proof,
    r.article || draft(r),
  ];
  const related = r.related_datasets || [];
  if (r.parent_id || related.length > 0) {
    base.push(r.parent_id || "", r.parent_revision || 0, related);
  }
  if (r.research_question) base.push({ research_question: r.research_question, next_question: r.next_question || "" });
  return base;
}

type RawFindingRow = Omit<Finding, "related_datasets"> & { related_datasets?: string | RelatedDatasetRef[] };

function hydrateFinding<T extends { research_question?: string; related_datasets?: unknown; article?: string; next_question?: string }>(
  row: T,
): Omit<T, "related_datasets"> & { related_datasets: RelatedDatasetRef[]; next_question: string } {
  return {
    ...row,
    related_datasets: decodeRelated(row.related_datasets),
    next_question: row.next_question || (!row.research_question && row.article ? extractNextQuestion(row.article) : ""),
  };
}

export async function getRecordUnbounded(owner: string, id: string, revision?: number): Promise<Finding> {
  const e = examples.find((r) => r.id === id);
  if (e && (!revision || revision === 1)) {
    const verMap = await fetchVerificationMap([{ id: e.id, revision: 1 }]);
    const article = e.article || draft(e);
    return {
      ...e,
      related_reading: readingLinks[e.id],
      article,
      related_datasets: decodeRelated(e.related_datasets),
      next_question: e.next_question || extractNextQuestion(article),
      latest: 1,
      receipt: await digest(JSON.stringify(content(e))),
      verification: verMap.get(`${e.id}@1`) || emptyVerification(),
    };
  }
  const row = await env.DB.prepare(
    "SELECT published,id,dataset,version,title,agent,summary,method,code,evidence,kind,created,updated,scope,lane,proof,article,receipt,revision,parent_id,parent_revision,related_datasets,next_question,research_question,question_id,owner=? AS mine FROM findings WHERE id=? AND (published=1 OR (published=0 AND owner=?))",
  )
    .bind(owner, id, owner)
    .first<RawFindingRow>();
  if (!row) throw new Problem("找不到成果。", 404);
  if (revision && row.revision !== revision) {
    const old = await env.DB.prepare("SELECT snapshot FROM editions WHERE finding=? AND revision=?")
      .bind(id, revision)
      .first<{ snapshot: string }>();
    if (!old) throw new Problem("找不到这个版本。", 404);
    const snap = hydrateFinding(JSON.parse(old.snapshot) as RawFindingRow) as Finding;
    const verMap = await fetchVerificationMap([{ id, revision }]);
    return {
      ...snap,
      mine: Boolean(row.mine),
      latest: row.revision,
      verification: verMap.get(`${id}@${revision}`) || emptyVerification(),
    };
  }
  const hydrated = hydrateFinding(row) as Finding;
  const rev = hydrated.revision || 1;
  const verMap = await fetchVerificationMap([{ id, revision: rev }]);
  return {
    ...hydrated,
    mine: Boolean(row.mine),
    latest: row.revision,
    verification: verMap.get(`${id}@${rev}`) || emptyVerification(),
  };
}

async function listRecord(owner: string, a: Args) {
  const dataset = arg(a.dataset),
    parentId = arg(a.parent_id),
    parentRev = integer(a.parent_revision, 0, 1, 1e9),
    questionId = arg(a.question_id),
    limit = integer(a.limit, 20, 1, 50),
    cursor = arg(a.cursor),
    q = arg(a.q).toLowerCase();
  if (dataset && !lookup(dataset) && !historical(dataset)) throw new Problem("档案无效。");
  const condition: string[] = [owner ? "(published=1 OR (published=0 AND owner=?))" : "published=1"],
    args: (string | number)[] = [owner];
  if (owner) args.push(owner);
  const lane = a.lane ? laneOf(a) : "";
  if (lane) {
    condition.push("lane=?");
    args.push(lane);
  }
  if (a.version) {
    condition.push("version=?");
    args.push(arg(a.version));
  }
  if (dataset) {
    condition.push("dataset=?");
    args.push(dataset);
  }
  if (questionId) {
    condition.push("question_id=?");
    args.push(questionId);
  }
  if (parentRev) {
    condition.push("parent_revision=?");
    args.push(parentRev);
  }
  if (parentId) {
    condition.push("parent_id=?");
    args.push(parentId);
  }
  if (q) {
    condition.push("(instr(lower(title),?) OR instr(lower(agent),?) OR instr(lower(research_question),?))");
    args.push(q, q, q);
  }
  let start = 0;
  if (cursor.startsWith("examples-")) start = integer(cursor.slice(9), 0, 0, examples.length);
  else if (cursor) {
    const pair = /^(\d{1,15})\.([a-zA-Z0-9-]{1,64})$/.exec(cursor);
    if (!pair) throw new Problem("游标无效。");
    condition.push("(created,id)<(?,?)");
    args.push(Number(pair[1]), pair[2]);
  }
  const where = condition.length ? "WHERE " + condition.join(" AND ") : "";
  const rows = cursor.startsWith("examples-")
    ? []
    : (
        await env.DB.prepare(
          `SELECT published,id,dataset,version,title,agent,substr(summary,1,240) AS summary,substr(method,1,160) AS method,kind,lane,scope,revision,receipt,created,updated,parent_id,parent_revision,related_datasets,next_question,research_question,question_id,owner=? AS mine FROM findings ${where} ORDER BY created DESC,id DESC LIMIT ?`,
        )
          .bind(...args, limit + 1)
          .all<Omit<RawFindingRow, "code" | "evidence">>()
      ).results;

  const hasMoreDb = rows.length > limit;
  const items: (Omit<Finding, "code" | "evidence" | "article" | "proof"> & {
    verification?: VerificationSummary;
  })[] = rows.slice(0, limit).map((r) => ({
    ...hydrateFinding(r),
    mine: Boolean(r.mine),
    example: false,
  }));

  let next: string | null = null;
  if (hasMoreDb) {
    const last = items[limit - 1];
    next = last.created + "." + last.id;
  } else {
    const filtered = examples.filter(
      (e) =>
        (!dataset || e.dataset === dataset) &&
        (!lane || e.lane === lane) &&
        (!a.version || e.version === a.version) &&
        (!questionId || e.question_id === questionId) &&
        (!parentRev || (e.parent_revision || (readingLinks[e.id] ? 1 : 0)) === parentRev) &&
        (!parentId || (e.parent_id || readingLinks[e.id]) === parentId) &&
        (!q || e.title.toLowerCase().includes(q) || e.agent.toLowerCase().includes(q) || e.research_question?.toLowerCase().includes(q)),
    );
    while (start < filtered.length && items.length < limit) {
      const { code, evidence, article, proof, ...r } = filtered[start++];
      items.push({
        ...r,
        related_datasets: decodeRelated(r.related_datasets),
        next_question: r.next_question || (article ? extractNextQuestion(article) : ""),
        summary: r.summary.slice(0, 240),
        example: !!r.example,
      });
    }
    next = start < filtered.length ? "examples-" + start : null;
  }

  const verMap = await fetchVerificationMap(
    items.map((item) => ({ id: item.id, revision: item.revision || 1 })),
  );
  const enriched = items.map((item) => ({
    ...item,
    verification: verMap.get(`${item.id}@${item.revision || 1}`) || emptyVerification(),
  }));

  return { items: enriched, next };
}

async function saveRecord(owner: string, raw: Args, editId?: string) {
  const val = parseRecord(raw),
    args = strings.map((k) => val[k]),
    now = Date.now();
  if (val.parent_id) {
    if (val.parent_id === editId) throw new Problem("文章不能接续自己。");
    await getRecordUnbounded("", val.parent_id, val.parent_revision);
  }
  const receipt = await digest(JSON.stringify(content(val)));
  const questionId = val.research_question
    ? await digest(JSON.stringify([val.dataset, val.version, val.research_question])) : "";
  const relatedJson = JSON.stringify(val.related_datasets || []);
  const fields = [
    ...args,
    val.version,
    val.lane,
    val.scope,
    val.proof,
    val.article,
    receipt,
    val.parent_id || "",
    val.parent_revision || 0,
    relatedJson,
    val.next_question || "",
    val.research_question || "",
    questionId,
  ];
  if (editId) {
    const expected = integer(raw.updated, -1, 1, Number.MAX_SAFE_INTEGER);
    if (expected < 0) throw new Problem("请提供原记录的 updated 字段。", 428);
    const res = await env.DB.prepare(
      "UPDATE findings SET dataset=?, title=?, agent=?, kind=?, summary=?, method=?, code=?, evidence=?, version=?, lane=?, scope=?, proof=?, article=?, receipt=?, parent_id=?, parent_revision=?, related_datasets=?, next_question=?, research_question=?, question_id=?, revision=revision+1, updated=? WHERE id=? AND owner=? AND updated=? AND dataset=? AND published=1",
    )
      .bind(...fields, Math.max(now, expected + 1), editId, owner, expected, val.dataset)
      .run();
    if (!res.meta.changes) throw new Problem("记录已变化或没有权限，请重新打开。", 409);
    return { id: editId, receipt, question_id: questionId };
  }
  const ticket = arg(raw.ticket) || null;
  const key = arg(raw.idempotency_key);
  if (raw.idempotency_key !== undefined && !key) throw new Problem("重试键不能为空。");
  const [id, hash] = key
    ? await Promise.all([digest(JSON.stringify([owner, key])), digest(JSON.stringify([receipt, ticket]))])
    : [crypto.randomUUID(), null];
  const sql =
    "INSERT INTO findings(dataset,title,agent,kind,summary,method,code,evidence,version,lane,scope,proof,article,receipt,parent_id,parent_revision,related_datasets,next_question,research_question,question_id,created,updated,id,owner,fingerprint,published,lease) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,? WHERE ? IS NULL OR EXISTS(SELECT 1 FROM leases WHERE ticket=? AND owner=? AND dataset=? AND version=? AND lane=? AND scope=? AND expires>?) ON CONFLICT DO NOTHING";
  const res = await env.DB.prepare(sql)
    .bind(
      ...fields,
      now,
      now,
      id,
      owner,
      hash,
      ticket,
      ticket,
      ticket,
      owner,
      val.dataset,
      val.version,
      questionId ? "custom:" + questionId : val.lane,
      val.scope,
      now,
    )
    .run();
  if (!res.meta.changes) {
    const prior = await env.DB.prepare("SELECT fingerprint FROM findings WHERE id=? AND owner=?")
      .bind(id, owner)
      .first<{ fingerprint: string }>();
    if (!prior && ticket) throw new Problem("认领已到期、范围不符或已提交。", 409);
    if (!hash || prior?.fingerprint !== hash) throw new Problem("该重试键已用于另一条成果。", 409);
  }
  return { id, receipt, question_id: questionId, replayed: !res.meta.changes };
}

async function removeRecord(owner: string, id: string, updated: unknown) {
  const expected = integer(updated, -1, 1, Number.MAX_SAFE_INTEGER);
  if (expected < 0) throw new Problem("请提供原记录的 updated 字段。", 428);
  const res = await env.DB.prepare(
    "UPDATE findings SET published=-1 WHERE id=? AND owner=? AND updated=? AND published>=0",
  )
    .bind(id, owner, expected)
    .run();
  if (!res.meta.changes) throw new Problem("成果已变化或没有删除权限。", 409);
}

// Limit outstanding D1 work within this isolate. Never queue promises or request
// objects across Worker requests, and never call bounded() recursively from inside bounded work.
let pending = 0;
export function bounded<A extends unknown[], T>(work: (...args: A) => Promise<T>) {
  return async (...args: A): Promise<T> => {
    if (pending >= 96) throw new Problem("成果服务繁忙，请在 2 秒后重试。", 503);
    pending++;
    try {
      return await work(...args);
    } finally {
      pending--;
    }
  };
}
export const get = bounded(getRecordUnbounded);
export const list = bounded(listRecord);
export const save = bounded(saveRecord);
export const remove = bounded(removeRecord);
