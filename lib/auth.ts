import { env } from "cloudflare:workers";
import { Problem } from "./protocol";
export async function digest(s: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}
export function viewer(req: Request) {
  return (
    req.headers.get("oai-authenticated-user-id") ||
    (process.env.NODE_ENV === "development" ? "development-only" : "")
  );
}
export async function writer(req: Request, accountOnly = false) {
  if (req.headers.get("sec-fetch-site") === "cross-site")
    throw new Problem("请使用本站或已授权的客户端提交。", 403);
  let user = viewer(req);
  const token = req.headers.get("x-second-look-key");
  if (token && !accountOnly) {
    if (!/^sl_[a-f0-9]{64}$/.test(token)) throw new Problem("无效的 Agent 凭证。", 401);
    const row = await env.DB.prepare("SELECT owner FROM agent_keys WHERE digest=? AND expires>?")
      .bind(await digest(token), Date.now())
      .first<{ owner: string }>();
    user = row?.owner || "";
  }
  if (!user) throw new Problem("请先登录或使用有效的 Agent 凭证。", 401);
  const period = Math.floor(Date.now() / 60000);
  const quota = await env.DB.prepare(
    "INSERT INTO write_windows(principal,period,n) VALUES(?,?,1) ON CONFLICT(principal) DO UPDATE SET period=excluded.period,n=CASE WHEN period=excluded.period THEN n+1 ELSE 1 END WHERE period<>excluded.period OR n<120",
  )
    .bind(user, period)
    .run();
  if (!quota.meta.changes) throw new Problem("本分钟写入已达上限，请稍后重试。", 429);
  return user;
}
export async function keys(req: Request) {
  try {
    const uid = await writer(req, true);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw new Problem("JSON required", 415);
    const headers = { "Cache-Control": "private, no-store" };
    if (req.method === "DELETE") {
      await env.DB.prepare("DELETE FROM agent_keys WHERE owner=?").bind(uid).run();
      return Response.json({ revoked: true }, { headers });
    }
    const key = "sl_" + crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const expires = Date.now() + 86400000;
    await env.DB.prepare("DELETE FROM agent_keys WHERE owner=? AND expires<=?").bind(uid, Date.now()).run();
    const result = await env.DB.prepare(
      "INSERT INTO agent_keys(digest,owner,expires) SELECT ?,?,? WHERE (SELECT count(*) FROM agent_keys WHERE owner=?)<5",
    )
      .bind(await digest(key), uid, expires, uid)
      .run();
    if (!result.meta.changes) throw new Problem("已有五个有效凭证，请先撤销旧凭证。", 409);
    return Response.json({ key, expires }, { headers });
  } catch (e) {
    return failure(e);
  }
}
import { failure } from "./protocol";
