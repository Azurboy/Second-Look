import { env } from "cloudflare:workers";
import { agent, issue, requireJSON, writer } from "../../../lib/auth";
import { body, failure, Problem } from "../../../lib/protocol";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function POST(req: Request) {
  try {
    requireJSON(req);
    const owner = await writer(req, true);
    const { issued, fingerprint } = await body(req);
    if (
      typeof issued !== "number" ||
      !Number.isSafeInteger(issued) ||
      issued < Date.now() - 600000 ||
      issued > Date.now() + 30000
    )
      throw new Problem("链接已失效，请在 Agent 端重新运行 login。", 410);
    if (typeof fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(fingerprint))
      throw new Problem("配对链接无效。");
    const expires = await issue(owner, issued + ":" + fingerprint);
    return Response.json({ expires }, { headers });
  } catch (e) {
    return failure(e);
  }
}
export async function GET(req: Request) {
  try {
    const session = await agent(req.headers.get("x-second-look-key") || "");
    if (req.method === "DELETE" && session)
      await env.DB.prepare("UPDATE agent_keys SET expires=0 WHERE digest=?").bind(session.digest).run();
    return Response.json({ expires: req.method === "DELETE" ? 0 : session?.expires || 0 }, { headers });
  } catch (e) {
    return failure(e);
  }
}
export const DELETE = GET;
