// Release only after a project owner has linked the production database and set the canonical URL.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const config = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
const { service } = require("./sqlite.cjs").load("lib/links");
const binding = config.d1_databases.find((d) => d.binding === "DB");
if (!binding?.database_id || !service.startsWith("https://"))
  throw Error("Configure a D1 database ID and production origin before releasing.");
function run(bin, ...args) {
  execFileSync(bin, args, { stdio: "inherit" });
}
run("npm", "run", "typecheck");
run("npm", "test");
run("python3", "scripts/verify-skill.py");
run("npm", "run", "worker");
run("wrangler", "deploy", "--dry-run");
run("wrangler", "d1", "migrations", "apply", binding.database_name, "--remote", "--force");
run("wrangler", "deploy");
run("node", "scripts/check-live.cjs", "--service");
