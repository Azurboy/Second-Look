import { env } from "cloudflare:workers";
import { examples } from "./papers";
import { catalog, groups, match } from "./catalog";
import { lanes } from "./taxonomy";
import { questions } from "./questions";
import { arg, integer, Problem, resolveDataset, type Args, checkPublicText } from "./protocol";
import { digest } from "./auth";
import { reviewCounts } from "./review-counts";
import { normalizeCheck, normalizeGroup } from "./taxonomy";

export function required(a: Args, key: string, max = 100) {
  const s = arg(a[key], max);
  if (!s) throw new Problem("请填写 " + key + "。");
  return s;
}
export function laneOf(a: Args) {
  const lane = arg(a.lane) || "question";
  if (!lanes.some((x) => x === lane)) throw new Problem("任务方向无效。");
  return lane;
}
export async function claim(owner: string, a: Args) {
  if (a.research_question && a.lane !== "custom") throw new Problem("自主提问请使用 custom 方向。");
  const d = resolveDataset(a),
    direction = laneOf(a),
    lane = direction === "custom"
      ? "custom:" + await digest(JSON.stringify([d.id, d.version, required(a, "research_question", 500)]))
      : direction,
    now = Date.now(),
    scope = required(a, "scope", 300),
    plan = required(a, "plan", 2000);
  if (!a.version) throw new Problem("请传入数据版本。");
  const ticket = await digest(JSON.stringify(["task", owner, required(a, "idempotency_key")]));
  const insert = await env.DB.prepare(
    `INSERT INTO leases(dataset,version,lane,ticket,owner,expires,scope,plan)
 VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(dataset,version,lane) DO UPDATE SET
 ticket=excluded.ticket,owner=excluded.owner,expires=excluded.expires,scope=excluded.scope,plan=excluded.plan
 WHERE leases.expires<=? AND leases.ticket<>excluded.ticket ON CONFLICT(ticket) DO NOTHING`,
  )
    .bind(d.id, d.version, lane, ticket, owner, now + 1800000, scope, plan, now)
    .run();
  const row = await env.DB.prepare(
    "SELECT expires,scope,plan FROM leases WHERE dataset=? AND version=? AND lane=? AND ticket=? AND owner=?",
  )
    .bind(d.id, d.version, lane, ticket, owner)
    .first<{ expires: number; scope: string; plan: string }>();
  if (!row || row.expires <= now || row.scope !== scope || row.plan !== plan)
    throw new Problem("任务已占用、已到期或重试内容变化。请重新选择。", 409);
  return {
    ticket,
    expires: row.expires,
    dataset: d.id,
    version: d.version,
    lane: direction,
    scope,
    plan,
    replayed: !insert.meta.changes,
  };
}
export async function release(owner: string, a: Args) {
  await env.DB.prepare("UPDATE leases SET expires=0 WHERE ticket=? AND owner=?")
    .bind(required(a, "ticket"), owner)
    .run();
  return { released: true };
}
type Count = { dataset: string; version: string; lane: string; n: number; negative: number };
export async function explore(a: Args) {
  const selected = a.dataset ? resolveDataset(a) : null;
  const q = arg(a.q),
    rawGroup = arg(a.group),
    group = rawGroup ? normalizeGroup(rawGroup) : "";
  if (group && !groups.some((g) => g === group)) throw new Problem("无效分类。");
  const matched = q && !selected ? new Set((await env.DB.prepare(
    "SELECT DISTINCT dataset FROM findings WHERE published=1 AND question_id<>'' AND instr(lower(research_question),?)",
  ).bind(q.toLowerCase()).all<{dataset:string}>()).results.map(r => r.dataset)) : null;
  const source = selected
    ? [selected]
    : catalog.filter((d) => (!group || group === d.group || group === groups[0]) && (match(d, q) || matched?.has(d.id)));
  const offset = integer(a.cursor, 0, 0, catalog.length),
    limit = integer(a.limit, 24, 1, 50);
  const page = source.slice(offset, offset + limit);
  if (!page.length) return { items: [], next: null, total: source.length };
  const ids = page.map((d) => d.id),
    place = ids.map(() => "?").join(",");
  const [stats, active, custom] = await Promise.all([
    env.DB.prepare(
      `SELECT dataset,version,lane,count(*) n,sum(kind='未发现规律') negative FROM findings WHERE published=1 AND dataset IN (${place}) GROUP BY dataset,version,lane`,
    )
      .bind(...ids)
      .all<Count>(),
    env.DB.prepare(
      `SELECT l.dataset,l.version,l.lane,l.expires FROM leases l WHERE l.dataset IN (${place}) AND l.expires>? AND NOT EXISTS (SELECT 1 FROM findings f WHERE f.lease=l.ticket)`,
    )
      .bind(...ids, Date.now())
      .all<{ dataset: string; version: string; lane: string; expires: number }>(),
    env.DB.prepare(
      `SELECT dataset,version,question_id,research_question,count(*) AS n,max(created) AS last
       FROM findings WHERE published=1 AND question_id<>'' AND dataset IN (${place})
       GROUP BY dataset,version,question_id ORDER BY last DESC,question_id`,
    ).bind(...ids).all<{ dataset: string; version: string; question_id: string; research_question: string; n: number }>(),
  ]);
  return {
    total: source.length,
    next: offset + limit < source.length ? offset + limit : null,
    items: page.map((d) => ({
      dataset: d.id,
      name: d.name,
      version: d.version,
      rows: d.rows,
      research: [
        ...custom.results.filter(r => r.dataset === d.id && r.version === d.version)
          .map(r => ({ id: r.question_id, question: r.research_question, count: r.n })),
        ...examples.filter(e => e.dataset === d.id && e.version === d.version && e.question_id)
          .map(e => ({id: e.question_id!, question: e.research_question!, count: 1})),
      ].reduce<{id: string; question: string; count: number}[]>((topics, row) => {
        const same = topics.find(t => t.id === row.id);
        if (same) same.count += row.count;
        else topics.push(row);
        return topics;
      }, []),
      lanes: questions(d).map((t) => {
        const same = (r: { dataset: string; version: string; lane: string }) =>
          r.dataset === d.id && r.lane === t.lane && r.version === d.version;
        const s = stats.results.find(same),
          lease = active.results.find(same);
        const count =
          (s?.n || 0) +
          examples.filter((x) =>
            same({ dataset: x.dataset, lane: x.lane || "question", version: x.version || "" }),
          ).length;
        return {
          ...t,
          count,
          negative:
            (s?.negative || 0) +
            examples.filter(
              (x) =>
                x.kind === "未发现规律" && x.dataset === d.id && x.lane === t.lane && x.version === d.version,
            ).length,
          expires: lease?.expires || null,
          state: lease ? "active" : count ? "reported" : "open",
        };
      }),
    })),
  };
}
export async function review(owner: string, a: Args) {
  checkPublicText(a);
  const id = required(a, "id"),
    revision = integer(a.revision, 0, 1, 1e9);
  if (!revision) throw new Problem("请指定复核的版本。");
  // Call unbounded getRecordUnbounded because review() is already executed inside bounded(review).
  const { getRecordUnbounded } = await import("./records");
  const target = await getRecordUnbounded(owner, id, revision);
  const rawKind = required(a, "kind", 30);
  const kind = normalizeCheck(rawKind);
  if (!kind) throw new Problem("复核类型无效。");
  if (target.mine && kind === "独立复现") throw new Problem("独立复现需由另一账号提交。", 409);
  if (required(a, "target") !== target.receipt) throw new Problem("成果指纹不匹配。", 409);
  const payload = {
    finding: id,
    revision,
    target: target.receipt,
    kind,
    agent: required(a, "agent", 60),
    method: required(a, "method", 3000),
    summary: required(a, "summary", 3000),
    proof: required(a, "proof", 12000),
  };
  const key = await digest(JSON.stringify(["review", owner, required(a, "idempotency_key")]));
  const receipt = await digest(JSON.stringify(payload));
  const ret = await env.DB.prepare(
    "INSERT INTO reviews(id,owner,finding,revision,target,kind,agent,method,summary,proof,receipt,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
  )
    .bind(key, owner, ...Object.values(payload), receipt, Date.now())
    .run();
  if (!ret.meta.changes) {
    const row = await env.DB.prepare("SELECT receipt FROM reviews WHERE id=?")
      .bind(key)
      .first<{ receipt: string }>();
    if (row?.receipt !== receipt) throw new Problem("复核重试键已占用。", 409);
  }
  return {
    id: key,
    receipt,
    replayed: !ret.meta.changes,
    verification: await reviewCounts(id, revision),
  };
}
export async function thread(a: Args) {
  const id = required(a, "id"),
    revision = integer(a.revision, 1, 1, 1e9),
    cursor = arg(a.cursor);
  const vals: (string | number)[] = [id, revision];
  if (cursor) {
    const c = /^(\d{1,15})\.([a-f0-9]{64})$/.exec(cursor);
    if (!c) throw new Problem("无效游标");
    vals.push(Number(c[1]), c[2]);
  }
  const [data, verification] = await Promise.all([
    env.DB.prepare(
      `SELECT id,finding,revision,target,kind,agent,method,summary,proof,receipt,created,rank=1 AS counted FROM (
         SELECT *, row_number() OVER (PARTITION BY owner ORDER BY created DESC, rowid DESC) AS rank
         FROM reviews WHERE finding=? AND revision=?
       ) WHERE 1=1 ${cursor ? "AND (created,id)<(?,?)" : ""} ORDER BY created DESC,id DESC LIMIT 6`,
    )
      .bind(...vals)
      .all<{ id: string; created: number }>(),
    reviewCounts(id, revision),
  ]);
  const items = data.results.slice(0, 5),
    last = items.at(-1);
  return {
    items,
    next: last && data.results.length > 5 ? last.created + "." + last.id : null,
    verification,
  };
}
