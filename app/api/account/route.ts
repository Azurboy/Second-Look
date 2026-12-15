import { env } from "cloudflare:workers";
import { digest, viewer, writer, requireJSON } from "../../../lib/auth";
import { currentDataset } from "../../../lib/catalog";
import { body, failure, Problem, resolveDataset } from "../../../lib/protocol";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

async function profile(req: Request, owner: string) {
  if (!owner || req.headers.has("x-second-look-key"))
    return Response.json({ signedIn: false, saved: [] }, { headers });
  const list = await env.DB.prepare("SELECT dataset FROM bookmarks WHERE owner=? ORDER BY created DESC")
    .bind(owner)
    .all<{ dataset: string }>();
  const saved = [...new Set(list.results.flatMap(({ dataset }) => currentDataset(dataset)?.id || []))];
  let name = req.headers.get("oai-authenticated-user-full-name") || "";
  if (req.headers.get("oai-authenticated-user-full-name-encoding") === "percent-encoded-utf-8") {
    try {
      name = decodeURIComponent(name);
    } catch {
      name = "";
    }
  }
  return Response.json(
    { signedIn: true, name: name.trim().slice(0, 60) || "研究者 " + (await digest(owner)).slice(0, 5), saved },
    { headers },
  );
}
export async function GET(req: Request) {
  try {
    return await profile(req, viewer(req));
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    requireJSON(req);
    const owner = await writer(req, true);
    const input = await body(req);
    if (Array.isArray(input.datasets) && input.datasets.length > 0 && input.datasets.length <= 500) {
      const ids = [...new Set(input.datasets.map((dataset) => resolveDataset({ dataset }).id))];
      await env.DB.prepare(
        "INSERT OR IGNORE INTO bookmarks(owner,dataset,created) SELECT ?,value,? FROM json_each(?)",
      )
        .bind(owner, Date.now(), JSON.stringify(ids))
        .run();
    } else {
      const { id } = resolveDataset(input);
      if (typeof input.saved !== "boolean") throw new Problem("请选择收藏或取消收藏。");
      if (input.saved)
        await env.DB.prepare("INSERT OR IGNORE INTO bookmarks VALUES (?,?,?)").bind(owner, id, Date.now()).run();
      else await env.DB.prepare("DELETE FROM bookmarks WHERE owner=? AND dataset=?").bind(owner, id).run();
    }
    return await profile(req, owner);
  } catch (e) {
    return failure(e);
  }
}
