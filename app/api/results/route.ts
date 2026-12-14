import { viewer, writer } from "../../../lib/auth";
import { integer } from "../../../lib/protocol";
import { get, list, save, remove } from "../../../lib/records";
import { Problem, body, failure, arg } from "../../../lib/protocol";
export const dynamic = "force-dynamic";
const send = (data: unknown) => Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
async function handle(req: Request) {
  try {
    const who = req.method === "GET" ? viewer(req) : await writer(req, req.method !== "POST");
    if (req.method === "GET") {
      const a = Object.fromEntries(new URL(req.url).searchParams);
      return send(a.id ? await get(who, arg(a.id), integer(a.revision, 0, 1, 1e9)) : await list(who, a));
    }
    if (
      req.headers.get("sec-fetch-site") === "cross-site" ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      throw new Problem("无效请求。", 403);
    const value = await body(req);
    if (req.headers.has("idempotency-key")) value.idempotency_key = req.headers.get("idempotency-key");
    const id = arg(value.id);
    if (req.method !== "POST" && !id) throw new Problem("请选择记录。");
    if (req.method === "DELETE") {
      await remove(who, id, value.updated);
      return send({ ok: true });
    }
    return send(await save(who, value, req.method === "PUT" ? id : undefined));
  } catch (e) {
    return failure(e);
  }
}
export const GET = handle,
  POST = handle,
  PUT = handle,
  DELETE = handle;
