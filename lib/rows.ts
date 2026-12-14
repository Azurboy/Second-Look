import { gunzipSync } from "node:zlib";
import { Buffer } from "node:buffer";
import blocks from "./block-data.json";
import { integer, resolveDataset, type Args } from "./protocol";
// Blocks are aligned on row boundaries. A cold request inflates at most two.
const size = 512;
const cache = new Map<string, string[]>();
function chunk(id: string, i: number) {
  const key = id + ":" + i;
  let page = cache.get(key);
  if (!page) {
    const compressed = (blocks as Record<string, string[]>)[id][i];
    page = gunzipSync(Buffer.from(compressed, "base64")).toString("utf8").trimEnd().split("\n");
    if (cache.size >= 48) cache.delete(cache.keys().next().value!);
    cache.set(key, page);
  }
  return page;
}
export function readRows(a: Args) {
  const d = resolveDataset(a),
    offset = integer(a.cursor, 0, 0, d.rows),
    limit = integer(a.limit, 200, 1, 500),
    end = Math.min(offset + limit, d.rows);
  const lines: string[] = [];
  for (let pos = offset; pos < end; ) {
    const index = Math.floor(pos / size),
      base = index * size;
    lines.push(...chunk(d.id, index).slice(pos - base, end - base));
    pos = base + size;
  }
  return {
    dataset: d.id,
    version: d.version,
    sha256: d.sha256,
    total: d.rows,
    cursor: offset,
    next: end < d.rows ? end : null,
    fields: d.fields,
    units: d.units,
    count: lines.length,
    csv: [d.fields.join(","), ...lines, ""].join("\n"),
  };
}
