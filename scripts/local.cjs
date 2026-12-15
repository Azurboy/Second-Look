// Development only. No production sessions or credentials are accepted here.
const { load } = require("./sqlite.cjs");
const modules = Object.fromEntries(
  ["account", "pair", "agent", "catalog", "data", "map", "results", "reviews", "feed", "public"].map((k) => [
    "/api/" + k,
    load("app/api/" + k + "/route"),
  ]),
);
modules["/mcp"] = load("app/mcp/route");
modules["/articles"] = load("app/articles/[id]/route");
module.exports = async (req, res, next) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname.startsWith("/data/") && url.pathname.endsWith(".csv")) {
      const old = require("./retired.cjs")(null, url.pathname);
      if (old) {
        res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8" });
        return res.end(old);
      }
    }
    const route = modules[url.pathname.startsWith("/articles/") ? "/articles" : url.pathname];
    if (!route || !Object.hasOwn(modules, url.pathname.startsWith("/articles/") ? "/articles" : url.pathname))
      return next();
    if (!Object.hasOwn(route, req.method)) {
      res.writeHead(405);
      return res.end();
    }
    const headers = new Headers();
    for (const k of [
      "content-type",
      "if-none-match",
      "idempotency-key",
      "sec-fetch-site",
      "content-length",
      "x-second-look-key",
      "origin",
    ])
      if (req.headers[k]) headers.set(k, req.headers[k]);
    if (!headers.has("x-second-look-key")) {
      headers.set("oai-authenticated-user-id", "local-scientist");
    }
    const response = await route[req.method](
      new Request(url, {
        method: req.method,
        headers,
        ...(req.method === "GET" ? {} : { body: req, duplex: "half" }),
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    next(e);
  }
};
