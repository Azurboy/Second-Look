const path = require("node:path");
const { readFileSync, existsSync } = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(":memory:");
for (const file of require("node:fs")
  .readdirSync("drizzle")
  .filter((f) => f.endsWith(".sql"))
  .sort())
  db.exec(readFileSync("drizzle/" + file, "utf8"));
const DB = {
  prepare(q) {
    const sql = db.prepare(q);
    return {
      bind(...args) {
        return {
          first: async () => sql.get(...args),
          run: async () => ({ meta: sql.run(...args) }),
          all: async () => ({ results: sql.all(...args) }),
        };
      },
    };
  },
};
const loaded = {};
function load(file) {
  if (file.startsWith("node:")) return require(file);
  if (file === "cloudflare:workers") return { env: { DB } };
  if (file.endsWith(".json")) return JSON.parse(readFileSync(file, "utf8"));
  file = path.resolve(file);
  if (loaded[file]) return loaded[file];
  const { outputText } = ts.transpileModule(readFileSync(file + ".ts", "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  });
  const imp = (s) => (s.startsWith(".") ? load(path.resolve(path.dirname(file), s)) : load(s));
  const exports = {};
  new Function("exports", "require", outputText)(exports, imp);
  return (loaded[file] = exports);
}
function asMember(user, url, options) {
  return load("lib/auth").identify(new Request(url, options), user || "");
}
module.exports = { load, db, asMember };
