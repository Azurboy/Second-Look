import { allowedPublicOrigins, pagesOrigin } from "../../../lib/links";
import { get, list, bounded } from "../../../lib/records";
import { explore, thread } from "../../../lib/community";
import { arg, integer, failure, Problem, type Args } from "../../../lib/protocol";

export const dynamic = "force-dynamic";
const map = bounded(explore);
const reviews = bounded(thread);

// Only public reads. Never accept account identity, cookies or Agent keys here.
function read(resource: string | null, params: Args) {
  switch (resource) {
    case "map":
      return map(params);
    case "reviews":
      return reviews(params);
    case "results":
      return params.id
        ? get("", arg(params.id), integer(params.revision, 0, 1, 1e9))
        : list("", params);
    default:
      throw new Problem("未知的公开资源。", 404);
  }
}
export async function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  let response: Response;
  try {
    const resource = query.get("resource");
    const data = await read(resource, Object.fromEntries(query));
    response = Response.json(data, {
      headers: {
        "Cache-Control": resource === "results" ? "no-store" : "public, max-age=5",
      },
    });
  } catch (e) {
    response = failure(e);
  }
  const reqOrigin = req.headers.get("origin")?.replace(/\/+$/, "") || "";
  const allowList = allowedPublicOrigins();
  const corsOrigin = reqOrigin && allowList.includes(reqOrigin) ? reqOrigin : pagesOrigin;
  response.headers.set("Access-Control-Allow-Origin", corsOrigin);
  response.headers.set("Vary", "Origin");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}
