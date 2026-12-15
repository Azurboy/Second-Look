// Read-only deployment check. Compare the exact published metadata, not just counts.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const archive = require("../public/data/catalog.json");
const service = process.env.SECOND_LOOK_ORIGIN || "https://second-look-observatory.ube-e.chatgpt.site";
const pages = process.env.SECOND_LOOK_PAGES_URL || "https://azurboy.github.io/Second-Look";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const read = url => execFileSync("curl", ["--fail", "--silent", "--show-error", "--max-time", "35",
  "--retry", "2", "-H", "Origin: " + new URL(pages).origin, url], {maxBuffer: 5000000});
for (const base of process.argv.includes("--service") ? [service] : [service,pages]) {
  for (const path of ["/data/catalog.json","/favicon.svg","/atlas/relief.jpg","/SKILL.md","/second-look.py","/second-look-skill.zip"]) {
    assert.equal(sha(read(base + path)), sha(readFileSync("public"+path)), base + path);
  }
  for (const id of ["wdi-demographics","barley","berkeley"]) {
    const d = archive.find(r => r.id === id);
    assert.equal(sha(read(base+d.file)), d.sha256, base + d.file);
  }
  console.log(base, archive.length, "catalogue, tools and CSV digests OK");
}
assert.deepEqual(JSON.parse(read(service + "/api/account")), {signedIn:false,saved:[]});
const items = [];
let cursor = 0;
do {
  const page = JSON.parse(read(service + "/api/public?resource=map&cursor=" + cursor + "&limit=50"));
  items.push(...page.items);
  assert.ok(page.next === null || page.next > cursor);
  cursor = page.next;
} while (cursor !== null);
assert.deepEqual(items.map(r => [r.dataset, r.version]), archive.map(d => [d.id, d.version]));
assert.ok(items.every(r => Array.isArray(r.research)));
const reply = JSON.parse(read(service + "/api/public?resource=reviews&id=paper-berkeley&revision=1"));
assert.ok(reply.verification);
console.log(items.length, "map identities and review API OK");
