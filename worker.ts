import * as session from "./app/api/session/route";
import * as account from "./app/api/account/route";
import * as agent from "./app/api/agent/route";
import * as pair from "./app/api/pair/route";
import * as catalog from "./app/api/catalog/route";
import * as data from "./app/api/data/route";
import * as map from "./app/api/map/route";
import * as feed from "./app/api/feed/route";
import * as results from "./app/api/results/route";
import * as reviews from "./app/api/reviews/route";
import * as readOnly from "./app/api/public/route";
import * as mcp from "./app/mcp/route";
import * as articles from "./app/articles/[id]/route";
import { failure, Problem } from "./lib/protocol";

type Route = Partial<Record<"GET" | "POST" | "DELETE" | "PUT", (req: Request) => Response | Promise<Response>>>;
const routes = new Map<string, Route>([
  ["/api/session", session],
  ["/api/account", account],
  ["/api/agent", agent],
  ["/api/pair", pair],
  ["/api/catalog", catalog],
  ["/api/data", data],
  ["/api/map", map],
  ["/api/feed", feed],
  ["/api/results", results],
  ["/api/reviews", reviews],
  ["/api/public", readOnly],
  ["/mcp", mcp],
]);
export default {
  async fetch(req: Request) {
    try {
      const url = new URL(req.url);
      const route: Route | undefined = /^\/articles\/[a-zA-Z0-9_-]+$/.test(url.pathname)
        ? articles
        : routes.get(url.pathname);
      if (!route) throw new Problem("未找到页面。", 404);
      const method = req.method;
      if (method !== "GET" && method !== "POST" && method !== "PUT" && method !== "DELETE")
        throw new Problem("不支持该操作。", 405);
      const handler = route[method];
      if (!handler) throw new Problem("不支持该操作。", 405);
      if (method !== "GET" && req.headers.has("Origin") && req.headers.get("Origin") !== url.origin)
        throw new Problem("请在本站操作。", 403);
      if (route !== session && route !== readOnly && (method !== "GET" || route === account || route === results))
        await session.authenticate(req);
      return await handler(req);
    } catch (e) {
      return failure(e);
    }
  },
};
