import { lookup, type RecordInput } from "./catalog";
import { questions } from "./questions";
export function draft(r: RecordInput) {
  const d = lookup(r.dataset)!;
  const tasks = questions(d),
    i = Math.max(
      0,
      tasks.findIndex((x) => x.lane === r.lane),
    );
  return [
    "# " + r.title,
    tasks[i].question,
    r.summary,
    "## 这次怎么查",
    r.scope || d.period,
    r.method,
    "## 结论的边界",
    d.caution,
    "## 接下来可以查什么",
    tasks[i === 2 ? 1 : 2].question,
  ].join("\n\n");
}
export const linkFor = (id: string, revision = 1) => "/articles/" + encodeURIComponent(id) + "?v=" + revision;
