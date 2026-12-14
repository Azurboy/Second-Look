import { formatCSVRow } from "./csv";
import { BLOCK_ROWS, loadRowBlock } from "./storage";
import { integer, resolveDataset, type Args } from "./protocol";

// Blocks are aligned on RFC 4180 row boundaries. A cold request inflates at most two blocks.
export async function readRows(a: Args) {
  const d = resolveDataset(a),
    offset = integer(a.cursor, 0, 0, d.rows),
    limit = integer(a.limit, 200, 1, 500),
    end = Math.min(offset + limit, d.rows);
  const lines: string[] = [];
  for (let pos = offset; pos < end; ) {
    const index = Math.floor(pos / BLOCK_ROWS),
      base = index * BLOCK_ROWS;
    const block = await loadRowBlock(d.id, d.version, index);
    lines.push(...block.slice(pos - base, end - base));
    pos = base + BLOCK_ROWS;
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
    csv: [formatCSVRow(d.fields), ...lines, ""].join("\n"),
  };
}
