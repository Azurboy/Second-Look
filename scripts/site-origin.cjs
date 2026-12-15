// Keep the website, Pages mirror, downloadable skill and CLI on one origin.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { load } = require("./sqlite.cjs");
const { service: current } = load("lib/links");
if (process.env.SECOND_LOOK_ORIGIN || process.env.VITE_SECOND_LOOK_ORIGIN)
  throw Error("Run without origin overrides to change the checked-in default.");
const url = new URL(process.argv[2]);
if (
  url.href !== url.origin + "/" ||
  (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))
)
  throw Error("Specify an HTTPS origin or local development URL, without a path or credentials.");
const files = [
  "lib/links.ts",
  "README.md",
  "public/README.md",
  "public/SKILL.md",
  "public/llms.txt",
  "public/second-look.py",
  "scripts/check-live.cjs",
];
const changes = files.map((file) => {
  const text = fs.readFileSync(file, "utf8");
  if (!text.includes(current)) throw Error("Inconsistent origin in " + file);
  return [file, text.replaceAll(current, url.origin)];
});
for (const [file, text] of changes) fs.writeFileSync(file, text);
execFileSync("python3", ["scripts/package-skill.py"]);
console.log("Second Look", url.origin);
