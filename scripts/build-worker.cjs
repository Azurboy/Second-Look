const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
if (!fs.existsSync("dist/index.html")) throw Error("Missing production assets");
require("./retired.cjs")("dist");
// The source download contains tracked files only. Never include local D1 or Wrangler state.
if (fs.existsSync(".git")) execFileSync("python3", ["scripts/package-source.py"]);
