import { questions } from "./questions";
import { readRows } from "./rows";
import { mission } from "./mission";
import { sample } from "./tasks";
import { directory, resolveDataset, Problem, failure, type Args } from "./protocol";

export async function investigation(a: Args) {
  const ds = resolveDataset(a);
  const { plate, trend, ...metadata } = ds;
  const opts = questions(ds),
    i = opts.findIndex((x) => x.lane === (a.lane || "question"));
  if (i < 0) throw new Problem("无效任务方向。");
  const meta = {
    ...metadata,
    question: opts[i].question,
    steps: opts[i].method,
    lane: opts[i].lane,
    questions: opts,
    usage: "Use the cited source terms. Verify units and missingness. Report sample scope.",
  };
  switch (a.format ?? "markdown") {
    case "metadata":
      return meta;
    case "json":
      return { ...meta, csv: sample(metadata.id) };
    case "csv":
      return sample(metadata.id);
    case "rows":
      return await readRows(a);
    case "markdown":
      return mission(ds, sample(metadata.id), i);
    default:
      throw new Problem("format 无效。");
  }
}

export async function serve(req: Request, isCatalog = false) {
  try {
    const a = Object.fromEntries(new URL(req.url).searchParams);
    const v = isCatalog ? directory(a) : await investigation(a);
    const text = typeof v === "string" ? v : JSON.stringify(v);
    const isCSV = typeof v === "string" && a.format === "csv";
    const mime = typeof v === "string" ? (isCSV ? "text/csv" : "text/markdown") : "application/json";
    const headers = new Headers({
      "Cache-Control": "public, max-age=300",
      "Content-Type": mime + "; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    });
    if (isCSV) headers.set("Content-Disposition", 'attachment; filename="' + a.dataset + '.csv"');
    return await cached(req, headers, text);
  } catch (e) {
    return failure(e);
  }
}

async function cached(req: Request, headers: Headers, text: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const tag = '"' + Array.from(hash, (x) => x.toString(16).padStart(2, "0")).join("") + '"';
  headers.set("ETag", tag);
  if (req.headers.get("if-none-match") === tag) return new Response(null, { headers, status: 304 });
  return new Response(text, { headers });
}
