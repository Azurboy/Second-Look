// Strict RFC 4180 CSV parser, record boundary splitter, and serializer.
// Supports commas, escaped double quotes (""), and embedded CRLF/LF newlines inside quoted fields.

export function parseCSV(input: string, maxRows = Infinity): string[][] {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  if (!text) return [];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let afterQuote = false;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") {
        cell += "\n";
        i++;
      } else {
        cell += ch;
      }
      continue;
    }

    if (afterQuote) {
      if (ch === ",") {
        row.push(cell);
        cell = "";
        afterQuote = false;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        if (rows.length >= maxRows) return rows;
        row = [];
        cell = "";
        afterQuote = false;
      } else {
        throw new Error(`Invalid character after closing quote at offset ${i}`);
      }
      continue;
    }

    if (ch === '"') {
      if (cell.length === 0) {
        inQuotes = true;
      } else {
        throw new Error(`Unexpected quote inside unquoted field at offset ${i}`);
      }
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      if (rows.length >= maxRows) return rows;
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (inQuotes) throw new Error("Unclosed quoted field in CSV");
  if (afterQuote || cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// Splits raw CSV text into raw record strings along true RFC 4180 record boundaries
// without stripping embedded newlines inside quoted fields or trailing empty cells.
export function splitCSVRecords(input: string): string[] {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  if (!text) return [];
  const records: string[] = [];
  let start = 0;
  let inQuotes = false;
  let atFieldStart = true;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          i++;
        } else {
          inQuotes = false;
        }
      }
      continue;
    }

    if (ch === '"' && atFieldStart) {
      inQuotes = true;
      atFieldStart = false;
    } else if (ch === ",") {
      atFieldStart = true;
    } else if (ch === "\r" || ch === "\n") {
      const end = i;
      if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") i++;
      records.push(text.slice(start, end).replace(/\r\n/g, "\n"));
      start = i + 1;
      atFieldStart = true;
    } else {
      atFieldStart = false;
    }
  }

  if (inQuotes) throw new Error("Unclosed quoted field in CSV block");
  if (start < len) {
    records.push(text.slice(start).replace(/\r\n/g, "\n"));
  }
  return records;
}

export function formatCSVCell(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/[",\n]/.test(normalized)) {
    return '"' + normalized.replaceAll('"', '""') + '"';
  }
  return normalized;
}

export function formatCSVRow(cells: readonly string[]): string {
  return cells.map(formatCSVCell).join(",");
}

export function formatCSV(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return [formatCSVRow(header), ...rows.map(formatCSVRow), ""].join("\n");
}
