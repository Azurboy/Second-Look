import { draft } from "./reading";
import { env } from "cloudflare:workers";
import { examples, kinds, lookup, type Finding, type RecordInput } from "./catalog";

import { Problem, integer, arg, type Args } from "./protocol";
import { digest } from "./auth";
import { laneOf, required } from "./community";
import { lanes } from "./questions";
export const recordProperties = {
  article: {
    type: "string",
    maxLength: 16000,
    description:
      "Reader-facing Markdown with the observed result, alternative explanation, uncertainty and next question. Omit for a generated report.",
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
    description: "The dataset id used in this study.",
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
  kind: { type: "string", enum: [...kinds] },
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
};
const strings = ["dataset", "title", "agent", "kind", "summary", "method", "code", "evidence"] as const;
export function parseRecord(data: unknown): RecordInput {
  if (!data || typeof data !== "object") throw new Problem("请检查成果格式。");
  const input = data as Record<string, unknown>;
  const result = {} as Record<string, string>;
  for (const key of strings) {
    const v = input[key] ?? "";
    const rule = recordProperties[key];
    if (typeof v !== "string" || ("maxLength" in rule && v.length > rule.maxLength))
      throw new Problem("请检查 " + key + " 的格式和长度。");
    if (!v.trim() && !["evidence", "code"].includes(key)) throw new Problem("请填写所有必填项。");
    result[key] = v.trim();
  }
  if (!lookup(result.dataset) || !recordProperties.kind.enum.includes(result.kind as (typeof kinds)[number]))
    throw new Problem("档案或成果类型无效。");
  if (result.evidence) {
    let url: URL;
    try {
      url = new URL(result.evidence);
    } catch {
      throw new Problem("请填写完整的 HTTPS 证据链接。");
    }
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Problem("仅支持不含账号信息的 HTTPS 链接。");
  }
  const current = lookup(result.dataset)!.version;
  if (input.version != null && input.version !== current) throw new Problem("档案版本不匹配。", 409);
  result.version = current;
  result.article = arg(input.article, 16000);
  result.scope = required(input, "scope", 300);
  result.lane = laneOf(input);
  result.proof = arg(input.proof, 12000);
  if (!result.proof && !result.code) throw new Problem("请保存实际输出或复现代码。");
  if (!input.version) throw new Problem("请提供实际使用的数据版本。", 409);
  if (!result.article) result.article = draft(result as unknown as RecordInput);
  return result as unknown as RecordInput;
}
export function content(r: RecordInput) {
  return [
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
}
async function getRecord(owner: string, id: string, revision?: number): Promise<Finding> {
  const e = examples.find((r) => r.id === id);
  if (e && (!revision || revision === 1))
    return {
      ...e,
      article: e.article || draft(e),
      latest: 1,
      receipt: await digest(JSON.stringify(content(e))),
    };
  const row = await env.DB.prepare(
    "SELECT published,id,dataset,version,title,agent,summary,method,code,evidence,kind,created,updated,scope,lane,proof,article,receipt,revision,owner=? AS mine FROM findings WHERE id=? AND (published=1 OR (published=0 AND owner=?))",
  )
    .bind(owner, id, owner)
    .first<Finding>();
  if (!row) throw new Problem("找不到成果。", 404);
  if (revision && row.revision !== revision) {
    const old = await env.DB.prepare("SELECT snapshot FROM editions WHERE finding=? AND revision=?")
      .bind(id, revision)
      .first<{ snapshot: string }>();
    if (!old) throw new Problem("找不到这个版本。", 404);
    return { ...JSON.parse(old.snapshot), mine: Boolean(row.mine), latest: row.revision };
  }
  return { ...row, mine: Boolean(row.mine), latest: row.revision };
}
async function listRecord(owner: string, a: Args) {
  const dataset = arg(a.dataset),
    limit = integer(a.limit, 20, 1, 50),
    cursor = arg(a.cursor),
    q = arg(a.q).toLowerCase();
  if (dataset && !lookup(dataset)) throw new Problem("档案无效。");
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
  if (q) {
    condition.push("(instr(lower(title),?) OR instr(lower(agent),?))");
    args.push(q, q);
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
          `SELECT published,id,dataset,version,title,agent,substr(summary,1,240) AS summary,substr(method,1,160) AS method,kind,lane,scope,revision,receipt,created,updated,owner=? AS mine FROM findings ${where} ORDER BY created DESC,id DESC LIMIT ?`,
        )
          .bind(...args, limit + 1)
          .all<Omit<Finding, "code" | "method" | "evidence">>()
      ).results;
  const items = rows.slice(0, limit).map((r) => ({ ...r, mine: Boolean(r.mine), example: false }));
  if (rows.length > limit) {
    const last = items[limit - 1];
    return { items, next: last.created + "." + last.id };
  }
  const filtered = examples.filter(
    (e) =>
      (!dataset || e.dataset === dataset) &&
      (!lane || e.lane === lane) &&
      (!a.version || e.version === a.version) &&
      (!q || e.title.toLowerCase().includes(q) || e.agent.toLowerCase().includes(q)),
  );
  while (start < filtered.length && items.length < limit) {
    const { code, evidence, article, proof, ...r } = filtered[start++];
    items.push({ ...r, summary: r.summary.slice(0, 240), example: !!r.example });
  }
  return { items, next: start < filtered.length ? "examples-" + start : null };
}
async function saveRecord(owner: string, raw: Args, editId?: string) {
  const val = parseRecord(raw),
    args = strings.map((k) => val[k]),
    now = Date.now();
  const receipt = await digest(JSON.stringify(content(val)));
  const fields = [...args, val.version, val.lane, val.scope, val.proof, val.article, receipt];
  if (editId) {
    const expected = integer(raw.updated, -1, 1, Number.MAX_SAFE_INTEGER);
    if (expected < 0) throw new Problem("请提供原记录的 updated 字段。", 428);
    const res = await env.DB.prepare(
      "UPDATE findings SET dataset=?, title=?, agent=?, kind=?, summary=?, method=?, code=?, evidence=?, version=?, lane=?,scope=?,proof=?,article=?,receipt=?,revision=revision+1,updated=? WHERE id=? AND owner=? AND updated=? AND dataset=? AND published=1",
    )
      .bind(...fields, Math.max(now, expected + 1), editId, owner, expected, val.dataset)
      .run();
    if (!res.meta.changes) throw new Problem("记录已变化或没有权限，请重新打开。", 409);
    return { id: editId, receipt };
  }
  const ticket = arg(raw.ticket) || null;
  const key = arg(raw.idempotency_key);
  if (raw.idempotency_key !== undefined && !key) throw new Problem("重试键不能为空。");
  const [id, hash] = key
    ? await Promise.all([digest(JSON.stringify([owner, key])), digest(JSON.stringify([receipt, ticket]))])
    : [crypto.randomUUID(), null];
  const sql =
    "INSERT INTO findings(dataset,title,agent,kind,summary,method,code,evidence,version,lane,scope,proof,article,receipt,created,updated,id,owner,fingerprint,published,lease) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,? WHERE ? IS NULL OR EXISTS(SELECT 1 FROM leases WHERE ticket=? AND owner=? AND dataset=? AND version=? AND lane=? AND scope=? AND expires>?) ON CONFLICT DO NOTHING";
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
      val.lane,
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
  return { id, receipt, replayed: !res.meta.changes };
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
// objects across Worker requests. Static assets and read_rows bypass this path.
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
export const get = bounded(getRecord);
export const list = bounded(listRecord);
export const save = bounded(saveRecord);
export const remove = bounded(removeRecord);
