import { env } from "cloudflare:workers";
import { digest, identify, requireJSON } from "../../../lib/auth";
import { body, failure, Problem } from "../../../lib/protocol";

const cookie = "__Host-second-look";
const ttl = 30 * 86400;
const alphabet = "23456789abcdefghijkmnpqrstuvwxyz";
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => alphabet[n & 31]).join("");
const sessionValue = (req: Request) =>
  req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-second-look=([a-z2-9]{32})(?:;|$)/)?.[1];
const respond = (result: object, token: string) =>
  Response.json(result, {
    headers: {
      "Cache-Control": "private, no-store",
      "Set-Cookie":
        cookie + "=" + token + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + (token ? ttl : 0),
    },
  });

type Member = { id: string; name: string };
export async function authenticate(req: Request) {
  const token = sessionValue(req);
  if (!token || req.headers.has("x-second-look-key")) return;
  const user = await env.DB.prepare(
    "SELECT m.id,m.name FROM sessions s JOIN members m ON m.id=s.owner WHERE s.digest=? AND s.expires>?",
  )
    .bind(await digest(token), Date.now())
    .first<Member>();
  if (user) identify(req, user.id, user.name);
}

// Keep only a rotating, hashed per-network bucket. Requests with no trusted client IP share one bucket.
async function throttle(req: Request, create: boolean) {
  const period = Math.floor(Date.now() / 600000);
  const principal = await digest([period, create, req.headers.get("CF-Connecting-IP") || "local"].join("/"));
  const result = await env.DB.prepare(
    "INSERT INTO sign_in_windows(principal,period,n) VALUES(?,?,1) ON CONFLICT(principal) DO UPDATE SET n=n+1 WHERE n<?",
  )
    .bind(principal, period, create ? 10 : 80)
    .run();
  if (!result.meta.changes) throw new Problem("操作过于频繁，请稍后再试。", 429);
  if (create) {
    await env.DB.prepare("DELETE FROM sign_in_windows WHERE period<?")
      .bind(period - 1)
      .run();
    await env.DB.prepare("DELETE FROM sessions WHERE expires<=?").bind(Date.now()).run();
  }
}

export async function POST(req: Request) {
  try {
    requireJSON(req);
    const { action, key, name } = await body(req);
    const previous = sessionValue(req);
    if (action === "logout") {
      if (previous)
        await env.DB.prepare("DELETE FROM sessions WHERE digest=?")
          .bind(await digest(previous))
          .run();
      return respond({ signedIn: false }, "");
    }
    if (action !== "create" && action !== "login") throw new Problem("请选择登录或注册。");
    await throttle(req, action === "create");
    let identity: Member | null;
    let issued: string | undefined;
    if (action === "create") {
      const nickname = typeof name === "string" ? name.trim() : "";
      if (nickname.length > 32 || /[\u0000-\u001f]/.test(nickname)) throw new Problem("昵称最长 32 个字符。");
      const id = "user_" + crypto.randomUUID();
      identity = { id, name: nickname || "研究者 " + id.slice(5, 10) };
      issued = "look-" + random().match(/.{4}/g)!.join("-");
      await env.DB.prepare("INSERT INTO members(id,name,secret,created) VALUES(?,?,?,?)")
        .bind(id, identity.name, await digest(issued), Date.now())
        .run();
    } else {
      const input = typeof key === "string" ? key.trim().toLowerCase() : "";
      if (!/^look(?:-[a-z2-9]{4}){8}$/.test(input)) throw new Problem("请粘贴以 look- 开头的完整登录密钥。");
      identity = await env.DB.prepare("SELECT id,name FROM members WHERE secret=?")
        .bind(await digest(input))
        .first<Member>();
      if (!identity) throw new Problem("登录密钥无效，请检查后重试。", 401);
    }
    const token = random();
    await env.DB.prepare("INSERT INTO sessions(digest,owner,expires) VALUES(?,?,?)")
      .bind(await digest(token), identity.id, Date.now() + ttl * 1000)
      .run();
    if (previous)
      await env.DB.prepare("DELETE FROM sessions WHERE digest=?")
        .bind(await digest(previous))
        .run();
    return respond({ signedIn: true, name: identity.name, key: issued }, token);
  } catch (error) {
    return failure(error);
  }
}
