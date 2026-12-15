import { env } from "cloudflare:workers";
import { failure, Problem } from "./protocol";
export async function digest(s: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}
// Trusted adapters attach an identity after session validation. No HTTP header is an identity.
const identities = new WeakMap<Request, { id: string; name: string }>();
export function identify(req: Request, id: string, name = "") {
  identities.set(req, { id, name });
  return req;
}
export const viewer = (req: Request) => identities.get(req)?.id || "";
export const viewerName = (req: Request) => identities.get(req)?.name || "";
export async function writer(req: Request, accountOnly = false) {
  if (req.headers.get("sec-fetch-site") === "cross-site")
    throw new Problem("请使用本站或已授权的客户端提交。", 403);
  let user = viewer(req);
  const token = req.headers.get("x-second-look-key");
  if (token && !accountOnly) {
    user = (await agent(token))?.owner || "";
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
    requireJSON(req);
    const uid = await writer(req, true);
    const headers = { "Cache-Control": "private, no-store" };
    if (req.method === "DELETE") {
      await env.DB.prepare("UPDATE agent_keys SET expires=0 WHERE owner=?").bind(uid).run();
      return Response.json({ revoked: true }, { headers });
    }
    const key = "sl_" + crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const expires = await issue(uid, await digest(key));
    return Response.json({ key, expires }, { headers });
  } catch (e) {
    return failure(e);
  }
}

export function requireJSON(req: Request) {
  if (req.headers.has("x-second-look-key")) throw new Problem("请用个人账号登录。", 403);
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    throw new Problem("JSON required", 415);
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") throw new Problem("请在本站操作。", 403);
}

// The first 12 hex digits of a paired token encode its issuance time. The browser only
// sees the time and a public fingerprint. Editing the time produces an unusable grant.
export async function agent(token: string) {
  if (!/^sl_[a-f0-9]{64}$/.test(token)) throw new Problem("无效的 Agent 凭证。", 401);
  const hash = await digest(token);
  return env.DB.prepare("SELECT owner,expires,digest FROM agent_keys WHERE digest IN (?,?) AND expires>?")
    .bind(hash, parseInt(token.slice(3, 15), 16) + ":" + hash, Date.now())
    .first<{ owner: string; expires: number; digest: string }>();
}
export async function issue(uid: string, fingerprint: string) {
  const now = Date.now(),
    expires = now + 86400000;
  // Keep revoked challenges until their ten-minute approval window has closed.
  await env.DB.prepare(
    "DELETE FROM agent_keys WHERE owner=? AND expires<=? AND (instr(digest,':')=0 OR CAST(digest AS INTEGER)<?)",
  )
    .bind(uid, now, now - 600000)
    .run();
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO agent_keys(digest,owner,expires) SELECT ?,?,? WHERE (SELECT count(*) FROM agent_keys WHERE owner=? AND expires>?)<5",
  )
    .bind(fingerprint, uid, expires, uid, now)
    .run();
  if (!result.meta.changes) throw new Problem("链接已用过，或已有五个有效凭证。请先撤销旧授权，再重新配对。", 409);
  return expires;
}
