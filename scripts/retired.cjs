// Restore immutable pre-merger downloads without storing a second copy of 88 WDI columns.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { load } = require("./sqlite.cjs");
const { parseCSV, formatCSV } = load("lib/csv");
const archive = require("../lib/archive.json");
const retired = require("../catalog/retired.json");

function restore(folder, only) {
  for (const d of archive) {
    const refs = Object.values(retired).filter(r => r.panel === d.id && (!only || r.file === only));
    if (!refs.length) continue;
    const [header, ...rows] = parseCSV(fs.readFileSync("public" + d.file, "utf8"));
    for (const r of refs) {
      const idx = header.indexOf(r.field);
      const body = r.field ? formatCSV(r.fields, rows.filter(row => row[idx]).map(row => [row[0], row[1], row[idx]]))
        : fs.readFileSync("public" + r.file, "utf8");
      if (createHash("sha256").update(body).digest("hex") !== r.sha256) throw Error("Historical CSV mismatch " + r.file);
      if (only) return body;
      if (folder) fs.writeFileSync(folder + r.file, body);
    }
  }
}
if (require.main === module) restore(process.argv[2]);
module.exports = restore;
