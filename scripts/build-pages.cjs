// Finish the Pages build in isolation. No live database, account token or secret is needed.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { load } = require("./sqlite.cjs");
const { parseCSV } = load("lib/csv");

if(process.env.GITHUB_WORKFLOW === "Deploy Pages" && !load("lib/links").service.startsWith("https://"))
  throw new Error("Set the independent HTTPS origin before updating the public mirror.");
const out = "dist-pages";
require("./retired.cjs")(out);
const index = out + "/index.html";
const home = fs.readFileSync(index, "utf8");
assert.ok(home.includes("/Second-Look/assets/"), "Use npm run pages for the GitHub project URL");
fs.writeFileSync(index, home.replace("<head>", '<head><meta name="second-look-pages" content="1">'));
fs.writeFileSync(out + "/.nojekyll", "");
fs.mkdirSync(out + "/samples", { recursive: true });
const samples = require("../lib/task-samples.json");
const catalog = require("../lib/archive.json");
for (const d of catalog) {
  assert.match(d.id, /^[a-z0-9_-]+$/);
  assert.match(d.version, /^[0-9a-f]{12}$/);
  assert.ok(fs.existsSync(out + d.file));
  assert.equal(parseCSV(samples[d.id]).length, d.sampleRows + 1);
  fs.writeFileSync(out + "/samples/" + d.id + "." + d.version + ".csv", samples[d.id]);
}
for (const file of ["SKILL.md", "second-look-skill.zip", "favicon.svg", "data/catalog.json", "atlas/relief.jpg"]) {
  assert.ok(fs.existsSync(out + "/" + file));
}
console.log("Pages ready:", catalog.length, "datasets and task samples.");
