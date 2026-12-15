import { env } from "cloudflare:workers";
import { emptyVerification, summarizeVerification, type VerificationSummary } from "./taxonomy";

// Keep the full public history. Only the latest opinion per account and revision counts.
export async function fetchVerificationMap(
  targets: { id: string; revision: number }[],
): Promise<Map<string, VerificationSummary>> {
  const map = new Map<string, VerificationSummary>();
  if (!targets.length) return map;
  const uniqueIds = Array.from(new Set(targets.map((t) => t.id)));
  const placeholders = uniqueIds.map(() => "?").join(",");
  const rows = (
    await env.DB.prepare(
      `SELECT finding, revision, kind, count(*) AS n FROM (
         SELECT finding, revision, kind, row_number() OVER (
           PARTITION BY finding, revision, owner ORDER BY created DESC, rowid DESC
         ) AS rank FROM reviews WHERE finding IN (${placeholders})
       ) WHERE rank=1 GROUP BY finding, revision, kind`,
    )
      .bind(...uniqueIds)
      .all<{ finding: string; revision: number; kind: string; n: number }>()
  ).results;

  const grouped = new Map<
    string,
    { replicated: number; unreplicated: number; challenged: number; falsified: number }
  >();
  for (const row of rows) {
    const key = `${row.finding}@${row.revision}`;
    let acc = grouped.get(key);
    if (!acc) {
      acc = { replicated: 0, unreplicated: 0, challenged: 0, falsified: 0 };
      grouped.set(key, acc);
    }
    if (row.kind === "独立复现") acc.replicated += row.n;
    else if (row.kind === "未能复现") acc.unreplicated += row.n;
    else if (row.kind === "提出质疑") acc.challenged += row.n;
    else if (row.kind === "证伪") acc.falsified += row.n;
  }

  for (const t of targets) {
    const key = `${t.id}@${t.revision}`;
    const counts = grouped.get(key);
    map.set(key, counts ? summarizeVerification(counts) : emptyVerification());
  }
  return map;
}

export async function reviewCounts(id: string, revision: number) {
  const counts = await fetchVerificationMap([{ id, revision }]);
  return counts.get(`${id}@${revision}`) || emptyVerification();
}
