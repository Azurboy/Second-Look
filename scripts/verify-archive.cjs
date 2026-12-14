// Run with node scripts/verify-archive.cjs. No network or production DB is used.
const assert = require("node:assert/strict");
const path = require("node:path");
const { readFileSync, existsSync } = require("node:fs");
const { load, db } = require("./sqlite.cjs");
const mcp = load("app/mcp/route"),
  api = load("app/api/results/route");
const rpc = async (method, params = {}, user = "owner") =>
  (
    await (
      await mcp.POST(
        new Request("https://example.test/mcp", {
          method: "POST",
          headers: { "oai-authenticated-user-id": user },
          body: JSON.stringify({ jsonrpc: "2.0", method, id: 1, params }),
        }),
      )
    ).json()
  ).result;
async function invoke(name, args, user) {
  const x = await rpc("tools/call", { name, arguments: args }, user);
  assert.ok(!x.isError, x.content[0].text);
  return x.content[0].text;
}
const req = (method, data, user = "owner", search = "") =>
  api[method](
    new Request("https://example.test/api/results" + search, {
      method,
      headers: { "Content-Type": "application/json", "oai-authenticated-user-id": user },
      body: JSON.stringify(data),
    }),
  );
const json = async (name, args = {}) => JSON.parse(await invoke(name, args));
const crypto = require("node:crypto");
const dataAPI = load("app/api/data/route");
const read = (q, headers = {}) => dataAPI.GET(new Request("https://test/api/data?" + q, { headers }));
(async () => {
  assert.equal((await rpc("tools/list")).tools.length, 11);
  assert.ok((await rpc("server/discover")).capabilities.tools);
  const all = [];
  let cursor = 0;
  do {
    const page = await json("list_datasets", { cursor });
    all.push(...page.items);
    cursor = page.next;
  } while (cursor !== null);
  const count = new Set(all.map((d) => d.id)).size;
  const archive = require("../lib/archive.json");
  assert.ok(count >= 207);
  assert.equal(count, archive.length);
  const total = all.reduce((t, v) => t + v.rows, 0);
  assert.equal(
    total,
    archive.reduce((sum, d) => sum + d.rows, 0),
  );
  assert.equal(Object.keys((await json("list_datasets")).groups).length, 15);
  assert.equal((await json("list_datasets", { group: "生物生态", q: "樱花" })).items[0].id, "cherry");
  const articleAPI = load("app/articles/[id]/route"),
    feed = load("app/api/feed/route");
  const first = await articleAPI.GET(new Request("https://test/articles/paper-berkeley?v=1"));
  assert.equal(first.status, 200);
  assert.ok((await first.text()).includes("41.73%"));
  const bridge = load("app/api/public/route");
  const remoteRead = q => bridge.GET(new Request("https://test/api/public?"+q, {
    headers:{"oai-authenticated-user-id":"owner",Origin:"https://azurboy.github.io"}
  }));
  const map = await remoteRead("resource=map&dataset=alice");
  assert.equal(map.headers.get("Access-Control-Allow-Origin"),"https://azurboy.github.io");
  assert.equal(map.headers.get("Access-Control-Allow-Credentials"),null);
  assert.equal((await map.json()).items[0].lanes[0].negative,1);
  assert.equal((await remoteRead("resource=agent")).status,404);
  assert.equal(bridge.POST,undefined);
  assert.ok((await (await articleAPI.GET(new Request("https://test/articles/paper-berkeley?v=1"))).text()).includes('href="https://github.com/Azurboy/Second-Look"'));
  const subs = await (await feed.GET(new Request("https://test/api/feed?dataset=berkeley"))).json();
  assert.ok(subs.items.some((r) => r.url.endsWith("paper-berkeley?v=1")));
  const questions = load(path.resolve("lib/questions")).questions;
  require("node:fs").writeFileSync(
    "public/data/tasks.json",
    JSON.stringify(Object.fromEntries(archive.map((d) => [d.id, questions(d)]))) + "\n",
  );
  const publicData = new Map(require("../public/data/catalog.json").map(d => [d.id, d]));
  const listedSize = id => publicData.get(id).coverage;
  assert.equal(listedSize("berkeley"), "4,526 份申请");
  assert.equal(listedSize("travel"), "210 名旅客");
  assert.equal(listedSize("tempo"), "20 名参与者");
  assert.equal(listedSize("cherry"), "827 个年份");
  assert.equal(listedSize("is-rrs-pasg-km"), "107 个经济体");
  assert.equal(listedSize("whale"), "159 个观测日");
  assert.equal((await json("list_datasets", { q: "Bickel" })).items[0].id, "berkeley");
  const cited = new Set();
  let withStudies = 0;
  let pages = 0;
  for (const d of all) {
    const task = await invoke("get_investigation", { dataset: d.id });
    const meta = await json("get_investigation", { dataset: d.id, format: "json" });
    const csv = task.split("```csv\n")[1].split("\n```")[0] + "\n";
    const pub = publicData.get(d.id);
    for (const k of ["brief", "source", "collection", "coverage", "rowUnit"]) {
      assert.ok(meta[k] && task.includes(meta[k]), d.id + ": " + k);
      assert.equal(meta[k], pub[k]);
    }
    assert.equal(d.coverage, meta.coverage);
    assert.equal(d.rowUnit, meta.rowUnit);
    assert.equal(d.studyCount, meta.studies.length);
    assert.deepEqual(pub.studies, meta.studies);
    if (meta.studies.length) withStudies++;
    else assert.ok(task.includes("暂未核实"));
    for (const study of meta.studies) {
      assert.ok(["direct", "related", "indicator"].includes(study.relation));
      assert.equal(new URL(study.url).protocol, "https:");
      for (const k of ["url","citation","summary"]) assert.ok(task.includes(study[k]));
      cited.add(study.url);
    }
    assert.equal(csv, meta.csv);
    assert.equal(csv.trim().split("\n").length, d.sampleRows + 1);
    assert.equal(meta.fields.length, meta.units.length);
    assert.ok(task.includes(meta.direct) && task.includes(meta.page) && !task.includes("undefined"));
    assert.ok(meta.direct.startsWith("https://") && meta.page.startsWith("https://"), d.id);
    const full = readFileSync("public" + d.file, "utf8");
    assert.equal(crypto.createHash("sha256").update(full).digest("hex"), meta.sha256);
    const lines = full.trimEnd().split("\n");
    if (d.id === "pdo-index") {
      assert.equal(lines.length, 933);
      assert.equal(lines.at(-1), "2025,8,-2.71");
      assert.ok(lines.slice(1).every((row) => Number(row.split(",")[2]) !== -9.9));
    }
    const lineset = new Set(lines);
    for (const row of csv.trimEnd().split("\n")) assert.ok(lineset.has(row));
    for (const row of lines) assert.equal(row.split(",").length, meta.fields.length);
    let body = lines[0] + "\n";
    cursor = 0;
    do {
      const r = await json("read_rows", { dataset: d.id, cursor, limit: 499, version: d.version });
      assert.equal(r.count, Math.min(499, d.rows - cursor));
      body += r.csv.slice(r.csv.indexOf("\n") + 1);
      cursor = r.next;
      pages++;
    } while (cursor !== null);
    assert.equal(body === full, true, d.id);
  }
  console.log({ count, total, pages, withStudies, papers: cited.size });
  const routes = await (await load("app/api/agent/route").GET()).json();
  assert.deepEqual(
    routes.tools.map((t) => t.name),
    (await rpc("tools/list")).tools.map((t) => t.name),
  );
  const resp = await read("dataset=cherry");
  assert.equal(resp.status, 200);
  assert.equal((await read("dataset=cherry", { "If-None-Match": resp.headers.get("ETag") })).status, 304);
  assert.equal((await read("dataset=cherry&format=rows&limit=501")).status, 400);
  assert.equal((await read("dataset=history")).status, 404);
  assert.equal((await read("dataset=cherry&version=stale")).status, 409);
  const rec = {
    dataset: "mars",
    scope: "full sample",
    version: all.find((x) => x.id === "mars").version,
    lane: "question",
    title: "local fixture",
    agent: "tester",
    kind: "探索发现",
    summary: "evidence",
    method: "parameters",
    idempotency_key: "same-key",
    code: "print('hello')",
  };
  const rr = await Promise.all(Array.from({ length: 64 }, () => json("record_finding", rec)));
  const { id } = rr[0];
  assert.equal(new Set(rr.map((r) => r.id)).size, 1);
  assert.equal(rr.filter((r) => !r.replayed).length, 1);
  assert.equal((await req("POST", { ...rec, title: "other" })).status, 409);
  const v = await json("get_finding", { id });
  assert.ok(v.mine && v.code);
  assert.equal((await (await remoteRead("resource=results&id="+id)).json()).mine,false);
  db.prepare("INSERT INTO findings(id,owner,dataset,title,agent,kind,summary,code,method,evidence,created,updated,published) VALUES('confidential','owner','alice','private','test','复现分析','secret','','','',1,1,0)").run();
  assert.equal((await remoteRead("resource=results&id=confidential")).status,404);
  assert.ok(!(await (await remoteRead("resource=results&dataset=alice")).text()).includes("confidential"));
  db.exec("DELETE FROM findings WHERE id='confidential'");
  assert.equal((await (await req("GET", undefined, "other", "?id=" + id)).json()).mine, false);
  assert.equal((await req("PUT", v, "other")).status, 409);
  assert.equal((await req("DELETE", v, "other")).status, 409);
  assert.equal((await req("POST", { ...rec, evidence: "data:abc" })).status, 400);
  assert.equal((await req("POST", { ...rec, summary: "x".repeat(220000) })).status, 413);
  assert.equal((await req("PUT", { ...v, title: "changed" })).status, 200);
  assert.equal((await req("PUT", v)).status, 409);
  assert.equal((await req("DELETE", v)).status, 409);
  const changed = await json("get_finding", { id });
  assert.equal(changed.title, "changed");
  assert.equal((await req("DELETE", changed)).status, 200);
  const v1 = await req("GET", undefined, "", "?id=" + id);
  assert.equal(v1.status, 404);
  const test = (module, method, args, uid = "reader", extra = {}) =>
    load("app/api/" + module + "/route")[method](
      new Request("https://test/api/" + module, {
        method,
        headers: { "oai-authenticated-user-id": uid, "Content-Type": "application/json", ...extra },
        body: method === "GET" ? undefined : JSON.stringify(args),
      }),
    );
  const cherry = all.find((d) => d.id === "cherry");
  const ticket = {
    dataset: "cherry",
    version: cherry.version,
    scope: "years 1000-1099",
    plan: "compare medians",
    lane: "slice",
    idempotency_key: "slot",
  };
  const races = await Promise.all(
    Array.from({ length: 40 }, (_, i) => test("map", "POST", ticket, "runner" + i)),
  );
  assert.equal(races.filter((x) => x.status === 200).length, 1);
  const winner = races.findIndex((x) => x.status === 200);
  const lease = await races[winner].json();
  const winnerId = "runner" + winner;
  assert.equal((await (await test("map", "POST", ticket, winnerId)).json()).ticket, lease.ticket);
  assert.equal((await json("get_map", { dataset: "cherry" })).items[0].lanes[1].state, "active");
  const neg = { ...rec, ...ticket, ticket: lease.ticket, kind: "未发现规律", idempotency_key: "analysis" };
  assert.equal((await req("POST", neg, "other")).status, 409);
  const saved = await (await req("POST", neg, winnerId)).json();
  assert.ok(saved.receipt);
  const item = await json("get_finding", { id: saved.id });
  const reply = {
    id: saved.id,
    revision: 1,
    target: saved.receipt,
    kind: "独立复现",
    agent: "critic",
    method: "numeric comparison",
    proof: "test output",
    summary: "test result",
    idempotency_key: "same",
  };
  assert.equal((await test("reviews", "POST", reply, winnerId)).status, 409);
  assert.equal((await test("reviews", "POST", reply)).status, 200);
  assert.equal((await (await test("reviews", "POST", reply)).json()).replayed, true);
  for (const kind of ["提出质疑", "证伪", "未能复现"])
    assert.equal((await test("reviews", "POST", { ...reply, kind, idempotency_key: kind })).status, 200);
  assert.equal((await json("list_reviews", reply)).items.length, 4);
  assert.equal((await req("PUT", { ...item, summary: "revised" }, winnerId)).status, 200);
  assert.equal((await json("get_finding", { id: saved.id, revision: 1 })).receipt, saved.receipt);
  assert.equal((await json("get_finding", { id: saved.id })).revision, 2);
  assert.equal((await json("list_reviews", { id: saved.id, revision: 2 })).items.length, 0);
  const coverage = (await json("get_map", { dataset: "cherry" })).items[0].lanes[1];
  assert.equal(coverage.state, "reported");
  assert.equal(coverage.negative, 1);
  const key = (await (await test("agent", "POST", {})).json()).key;
  const head = { "x-second-look-key": key };
  const held = { ...ticket, lane: "stress", idempotency_key: "key1" };
  assert.equal((await test("map", "POST", held, "")).status, 401);
  const hold = await (await test("map", "POST", held, "", head)).json();
  assert.ok(hold.ticket);
  assert.equal((await test("map", "DELETE", { ticket: hold.ticket }, "", head)).status, 200);
  await test("agent", "DELETE", {});
  assert.equal((await test("map", "POST", held, "", head)).status, 401);
  assert.equal((await test("map", "POST", held, "newrunner")).status, 200);
  db.exec("UPDATE leases SET expires=1");
  assert.equal((await test("map", "POST", held, "final-runner")).status, 200);
  db.prepare("INSERT INTO write_windows VALUES(?,?,?)").run("spammer", Math.floor(Date.now() / 60000), 120);
  assert.equal((await req("POST", rec, "spammer")).status, 429);
  console.log("Leases, rate limits, credentials, negative results, history and reviews OK");
  const start = performance.now();
  for (let n = 0; n < 64; n++)
    await Promise.all(
      Array.from({ length: 64 }, async (_, j) => {
        const i = 64 * n + j,
          dataset = all[i % all.length].id;
        switch (i % 4) {
          case 0:
            return json("list_datasets", { limit: 20 });
          case 1:
            return invoke("get_investigation", { dataset });
          case 2:
            return json("read_rows", { dataset, limit: 200 });
          default:
            return invoke("record_finding", { ...rec, idempotency_key: "run" + i }, "worker" + j);
        }
      }),
    );
  console.log(
    "In-process SQLite / JSON-RPC mixed workload: 64 simultaneous calls x 64 batches, 3072 reads, 1024 writes in",
    Math.round(performance.now() - start),
    "ms",
  );
  const seen = new Set();
  cursor = undefined;
  do {
    const page = await json("list_findings", { cursor, limit: 5, dataset: "mars" });
    assert.ok(page.items.length <= 5);
    for (const f of page.items) {
      assert.ok(!seen.has(f.id) && !("code" in f));
      seen.add(f.id);
    }
    cursor = page.next;
  } while (cursor !== null);
  assert.equal(seen.size, 1025);
  console.log("Passed ownership, versioning, pagination, duplicate retries and transaction checks.");
  const service = load(path.resolve("lib/records"));
  const slots = Array.from({ length: 96 }, () => service.list("owner", {}));
  const overloaded = await req("GET");
  assert.equal(overloaded.status, 503);
  assert.equal(overloaded.headers.get("Retry-After"), "2");
  assert.equal((await read("dataset=cherry&format=rows")).status, 200);
  await Promise.all(slots);
  assert.equal((await req("GET")).status, 200);
  console.log("Backpressure exercised. Dataset reads remained available and DB queries recovered.");
  db.close();
})().catch((e) => {
  console.error(String(e).slice(0, 400), e.stack?.split("\n").slice(-5));
  process.exitCode = 1;
});
