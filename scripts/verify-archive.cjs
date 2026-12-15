// Run with node scripts/verify-archive.cjs. No network or production DB is used.
const assert = require("node:assert/strict");
const path = require("node:path");
const { readFileSync, existsSync } = require("node:fs");
const { load, db, asMember } = require("./sqlite.cjs");
const { parseCSV, splitCSVRecords, formatCSV } = load("lib/csv");
const { makePlot, reading, tableFor } = load("lib/plots");
const { verificationMission, parseReviewImport } = load("lib/verification");
const mcp = load("app/mcp/route"),
  api = load("app/api/results/route");
const rpc = async (method, params = {}, user = "owner") =>
  (
    await (
      await mcp.POST(
        asMember(user, "https://example.test/mcp", {
          method: "POST",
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
    asMember(user, "https://example.test/api/results" + search, {
      method,
      headers: { "Content-Type": "application/json" },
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
  assert.ok(count >= 163);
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
  const firstHTML = await first.text();
  assert.ok(firstHTML.includes("41.73%"));
  assert.ok(firstHTML.includes("https://test/data/berkeley."));
  assert.ok(!firstHTML.includes("chatgpt.site"));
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
  assert.equal(listedSize("wdi-transport"), "208 个经济体");
  assert.equal(listedSize("social-mobility"), "23,412 对父子记录");
  assert.equal(listedSize("nightingale"), "24 个战地月份");
  assert.equal(listedSize("barley"), "120 组小区产量");
  assert.equal(listedSize("whale"), "159 个观测日");
  assert.equal((await json("list_datasets", { q: "Bickel" })).items[0].id, "berkeley");
  assert.equal((await json("list_datasets", { q: "南丁格尔" })).items[0].id, "nightingale");
  assert.equal((await json("list_datasets", { q: "Cleveland" })).items[0].id, "barley");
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
    assert.ok(meta.brief.length >= 80, d.id + ": brief too short");
    assert.ok(meta.collection.length >= 45, d.id + ": collection too short");
    assert.equal(d.coverage, meta.coverage);
    assert.equal(d.rowUnit, meta.rowUnit);
    assert.equal(d.studyCount, meta.studies.length);
    assert.deepEqual(pub.studies, meta.studies);
    if (meta.studies.length) withStudies++;
    else assert.ok(task.includes("暂未核实"));
    for (const study of meta.studies) {
      assert.ok(["direct", "related", "indicator"].includes(study.relation));
      assert.equal(new URL(study.url).protocol, "https:");
      assert.ok(study.summary.length >= 45, d.id + ": study conclusion too brief");
      for (const k of ["url","citation"]) assert.ok(task.includes(study[k]));
      if (study.status === "reviewed") {
        assert.ok(study.boundary && task.includes(study.boundary) && task.includes(study.summary));
      } else {
        assert.ok(!task.includes(study.summary), "Unverified draft in prompt: " + d.id);
      }
      cited.add(study.url);
    }
    assert.equal(csv, meta.csv);
    assert.equal(parseCSV(csv).length, d.sampleRows + 1);
    assert.equal(meta.fields.length, meta.units.length);
    assert.ok(task.includes(meta.direct) && task.includes(meta.page) && !task.includes("undefined"));
    assert.ok(meta.direct.startsWith("https://") && meta.page.startsWith("https://"), d.id);
    const full = readFileSync("public" + d.file, "utf8");
    assert.equal(crypto.createHash("sha256").update(full).digest("hex"), meta.sha256);
    const lines = splitCSVRecords(full);
    if (d.id === "enso-pacific") {
      assert.equal(lines.length, 948);
      assert.ok(lines.some((row) => row.startsWith("2025,8,") && row.endsWith(",-2.71")));
      assert.ok(
        lines
          .slice(1)
          .every((row) => row.split(",").slice(2).every((v) => !v || (Number(v) !== -9.9 && Number(v) !== -99.99))),
      );
    }
    const lineset = new Set(lines);
    for (const row of splitCSVRecords(csv)) assert.ok(lineset.has(row));
    const note = reading[d.id];
    assert.ok(note?.lead.trim() && note.horizontal && note.vertical, d.id + ": missing introduction or axis");
    assert.ok(["dots", "line", "annual", "sum", "count", "hist"].includes(note.kind), d.id);
    assert.ok(meta.fields.includes(note.x), d.id + ": unknown horizontal variable");
    if (!["hist", "count"].includes(note.kind)) assert.ok(meta.fields.includes(note.y), d.id);
    const rowsForPlot = tableFor(meta, full);
    const { points, valid } = makePlot(meta, rowsForPlot);
    assert.ok(points.length > 1 && valid <= d.rows, d.id);
    for (const point of points) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y) && point.label, d.id);
      if (note.log) assert.ok(point.x > 0 && point.y > 0, d.id);
    }
    if (["count", "hist"].includes(note.kind))
      assert.equal(
        points.reduce((sum, p) => sum + p.y, 0),
        valid,
        d.id,
      );
    if (note.kind === "annual")
      assert.equal(
        points.reduce((sum, p) => sum + p.n, 0),
        valid,
        d.id,
      );
    if (d.id === "cherry") {
      assert.equal(points.length, 827);
      assert.deepEqual(
        points.slice(0, 2).map((p) => [p.x, p.y]),
        [
          [812, 92],
          [815, 105],
        ],
      );
    }
    if (d.id === "classic-rock") {
      assert.equal(points.length, 1650);
      assert.ok(points.every((p) => p.x >= 1955 && p.x <= 2014));
      assert.ok(rowsForPlot.some((row) => row[2] === "1071"));
    }
    if (d.id === "berkeley")
      assert.equal(
        points.reduce((total, p) => total + p.y, 0),
        4526,
      );
    if (d.id === "whale") assert.equal(points.at(-1).label, "2021-05-07");
    if (d.id === "wdi-demographics") {
      const year = points.find((p) => p.x === 2024);
      assert.equal(year.n, 217);
      assert.equal(
        year.y,
        rowsForPlot
          .filter((r) => r[1] === "2024")
          .map((r) => +r[3])
          .sort((a, b) => a - b)[108],
      );
    }
    const parsedFull = parseCSV(full);
    assert.equal(parsedFull.length, d.rows + 1, d.id);
    for (const row of parsedFull) assert.equal(row.length, meta.fields.length);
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
      asMember(uid, "https://test/api/" + module, {
        method,
        headers: { "Content-Type": "application/json", ...extra },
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

  // 1. RFC 4180 CSV parser & record splitter checks (commas, escaped quotes, embedded newlines, empty trailing cells)
  const trickyRows = [
    ["1", 'Berkeley, "Dept A"', "line 1\nline 2", ""],
    ["2", "plain", 'quote ""inside"" end', "42"],
  ];
  const encodedCSV = formatCSV(["id", "label", "notes", "val"], trickyRows);
  const splitRecs = splitCSVRecords(encodedCSV);
  assert.equal(splitRecs.length, 3);
  const decodedRows = parseCSV(encodedCSV);
  assert.deepEqual(decodedRows.slice(1), trickyRows);
  assert.throws(() => parseCSV('a,b\n"unclosed,1'));

  // 2. MCP protocol version negotiation + bilingual taxonomy + research lineage + multi-dataset checks
  const initRes = await rpc("initialize", { protocolVersion: "2025-11-25" });
  assert.equal(initRes.protocolVersion, "2025-11-25");
  assert.equal((await json("list_datasets", { group: "ecology", q: "樱花" })).items[0].id, "cherry");

  const aliceVer = all.find((x) => x.id === "alice").version;
  const marsVer = all.find((x) => x.id === "mars").version;
  const lineageFinding = await json(
    "record_finding",
    {
      dataset: "mars",
      version: marsVer,
      lane: "slice",
      scope: "cross-check subset",
      title: "Lineage & cross-dataset check",
      agent: "verifier-agent",
      kind: "discovery",
      summary: "Cross-checked mars with alice metadata.",
      method: "Deterministic join check.",
      proof: "delta = 0.0",
      parent_id: "paper-berkeley",
      parent_revision: 1,
      related_datasets: [{ dataset: "alice", version: aliceVer }],
      next_question: "Does sol 1300 show a secondary dust peak?",
      idempotency_key: "lineage-check-1",
    },
    "lineage-author",
  );
  const hydrated = await json("get_finding", { id: lineageFinding.id });
  assert.equal(hydrated.kind, "探索发现");
  assert.equal(hydrated.parent_id, "paper-berkeley");
  assert.equal(hydrated.parent_revision, 1);
  assert.equal(hydrated.related_datasets.length, 1);
  assert.equal(hydrated.related_datasets[0].dataset, "alice");
  assert.equal(hydrated.next_question, "Does sol 1300 show a secondary dust peak?");
  assert.equal(hydrated.verification.state, "unverified");
  assert.equal((await json("list_findings", { parent_id: "paper-berkeley" })).items[0].id, lineageFinding.id);

  // 3. 96-concurrent review_finding regression test (verifies no bounded() re-entrancy 503 deadlock)
  const concurrentReviews = await Promise.all(
    Array.from({ length: 96 }, (_, idx) =>
      test(
        "reviews",
        "POST",
        {
          id: lineageFinding.id,
          revision: 1,
          target: hydrated.receipt,
          kind: "replicated",
          agent: "peer-" + idx,
          method: "Independent Python recalculation",
          summary: "Confirmed exact numbers",
          proof: "delta = 0.0",
          idempotency_key: "peer-review-" + idx,
        },
        "reviewer-" + idx,
      ),
    ),
  );
  assert.equal(concurrentReviews.filter((r) => r.status === 200).length, 96);

  const verifiedFinding = await json("get_finding", { id: lineageFinding.id });
  assert.equal(verifiedFinding.verification.state, "verified");
  assert.equal(verifiedFinding.verification.replicated, 96);
  assert.equal(verifiedFinding.verification.label, "96 个账号报告复现");

  // 4. Verification prompt generation, JSON import validation, and SSR badge rendering
  const brief = verificationMission(verifiedFinding, all.find((x) => x.id === "mars"));
  assert.ok(brief.includes(verifiedFinding.receipt) && brief.includes("review.json"));
  const parsedImport = parseReviewImport(
    JSON.stringify({
      id: lineageFinding.id,
      revision: 1,
      target: hydrated.receipt,
      kind: "challenged",
      agent: "AuditAgent",
      summary: "Sensitivity window changes magnitude",
      method: "50-sol baseline",
      proof: "ratio=4.1",
    }),
    { id: lineageFinding.id, revision: 1, receipt: hydrated.receipt, mine: false },
  );
  assert.equal(parsedImport.kind, "提出质疑");
  assert.throws(() =>
    parseReviewImport(
      JSON.stringify({
        id: lineageFinding.id,
        revision: 1,
        target: "wrong",
        kind: "replicated",
        agent: "a",
        summary: "s",
        method: "m",
        proof: "p",
      }),
      { id: lineageFinding.id, revision: 1, receipt: hydrated.receipt, mine: false },
    ),
  );
  const ssrHtml = await (await articleAPI.GET(new Request("https://test/articles/" + lineageFinding.id + "?v=1"))).text();
  assert.ok(ssrHtml.includes("96 个账号报告复现") && ssrHtml.includes("paper-berkeley"));
  console.log("RFC 4180 CSV, 96-way concurrent review_finding, lineage, bilingual enums and verification badges OK.");

  db.close();
})().catch((e) => {
  console.error(String(e).slice(0, 400), e.stack?.split("\n").slice(-5));
  process.exitCode = 1;
});
