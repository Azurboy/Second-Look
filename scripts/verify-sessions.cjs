// Exercise the deployed dispatcher against a disposable database, including public writes.
const assert = require("node:assert/strict");
const { load, db } = require("./sqlite.cjs");
const worker = load("worker").default;
const url = "https://second-look.test";
async function request(path, data, cookie = "", method = data ? "POST" : "GET", extra = {}) {
  const response = await worker.fetch(
    new Request(url + path, {
      method,
      headers: { "content-type": "application/json", cookie, origin: url, ...extra },
      body: data ? JSON.stringify(data) : undefined,
    }),
  );
  const session = (response.headers.get("set-cookie") || "").split(";")[0];
  const payload = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : null;
  return { status: response.status, payload, session, headers: response.headers };
}
async function run() {
  const auth = "/api/session";
  assert.equal((await request("/signin-with-chatgpt")).status, 404);
  assert.equal(
    (await request("/api/account", null, "", "GET", { "x-second-look-key": "not-a-user" })).payload.signedIn,
    false,
  );
  const profile = async (cookie) => (await request("/api/account", null, cookie)).payload;
  const forged = { "oai-authenticated-user-id": "pretend", "oai-authenticated-user-full-name": "Guest" };
  assert.equal((await request("/api/account", null, "", "GET", forged)).payload.signedIn, false);
  assert.equal(
    (await request(auth, { action: "create" }, "", "POST", { origin: "https://other.test" })).status,
    403,
  );
  assert.equal(
    (await request(auth, { action: "create" }, "", "POST", { "sec-fetch-site": "cross-site" })).status,
    403,
  );
  const first = await request(auth, { action: "create", name: "清晨" });
  assert.equal(first.status, 200);
  for (const part of ["Secure", "HttpOnly", "SameSite=Lax", "Path=/"])
    assert.ok(first.headers.get("set-cookie").includes(part));
  assert.ok(first.headers.get("cache-control").includes("no-store"));
  const a = first.session;
  const key = first.payload.key;
  assert.equal(key.length, 44);
  assert.notEqual(db.prepare("select secret from members").get().secret, key);
  assert.equal((await profile(a)).name, "清晨");
  const item = { dataset: "cherry", saved: true };
  assert.equal((await request("/api/account", item, "", "POST", forged)).status, 401);
  assert.equal((await request("/api/account", item, a)).status, 200);
  const b = (await request(auth, { action: "create", name: "清晨" })).session;
  assert.deepEqual((await profile(b)).saved, []);
  assert.equal((await request(auth, { action: "login", key: "look" + "-aaaa".repeat(8) })).status, 401);
  const again = await request(auth, { action: "login", key });
  assert.equal(again.status, 200);
  assert.ok(again.session !== a && !again.payload.key);
  assert.deepEqual((await profile(again.session)).saved, ["cherry"]);
  const submission = { ...require("../community/findings/berkeley.json"), title: "Integration test" };
  delete submission.date;
  assert.equal((await request("/api/results", submission)).status, 401);
  assert.equal((await request("/api/results", { ...submission, proof: key }, a)).status, 400);
  const saved = await request("/api/results", submission, a);
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  const path = "/api/results?id=" + saved.payload.id;
  const article = (await request(path, null, again.session)).payload;
  assert.ok(article.mine);
  assert.equal((await request(path, null, b)).payload.mine, false);
  assert.equal((await request("/api/results", article, b, "DELETE")).status, 409);
  assert.equal((await request("/api/results", article, again.session, "DELETE")).status, 200);
  const token = (await request("/api/agent", {}, a)).payload.key;
  const asAgent = { "x-second-look-key": token };
  assert.equal((await request("/api/account", null, a, "GET", asAgent)).payload.signedIn, false);
  assert.equal((await request("/api/account", item, a, "POST", asAgent)).status, 403);
  assert.equal((await request(auth, { action: "login", key: token })).status, 400);
  assert.equal((await request(auth, { action: "logout" }, a)).status, 200);
  assert.equal((await profile(a)).signedIn, false);
  assert.equal((await profile(again.session)).signedIn, true);
  db.exec("UPDATE sessions SET expires=0");
  assert.equal((await profile(again.session)).signedIn, false);
  for (let n = 2; n < 10; n++) assert.equal((await request(auth, { action: "create" })).status, 200);
  assert.equal((await request(auth, { action: "create" })).status, 429);
  console.log(
    "Independent accounts, multi-device bookmarks, sign-out, expiry, quotas, isolation and article ownership OK",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
