// The same request dispatcher as production, with a private in-memory SQLite database.
const { load } = require("./sqlite.cjs");
const worker = load("worker").default;
module.exports = async (req, res, next) => {
  try {
    const url = new URL(req.url, "http://" + req.headers.host);
    if (url.pathname.startsWith("/data/") && url.pathname.endsWith(".csv")) {
      const old = require("./retired.cjs")(null, url.pathname);
      if (old) {
        res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8" });
        return res.end(old);
      }
    }
    if (!/^\/(api\/|mcp$|articles\/)/.test(url.pathname)) return next();
    const headers = new Headers();
    for (const k of [
      "content-type",
      "if-none-match",
      "idempotency-key",
      "sec-fetch-site",
      "content-length",
      "x-second-look-key",
      "origin",
      "cookie",
    ])
      if (req.headers[k]) headers.set(k, req.headers[k]);
    const response = await worker.fetch(
      new Request(url, {
        method: req.method,
        headers,
        ...(req.method === "GET" || req.method === "HEAD" ? {} : { body: req, duplex: "half" }),
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    next(e);
  }
};
