import notes from "../catalog/reading.json";
import type { Dataset } from "./catalog";
import { parseCSV } from "./csv";

export type Note = {
  title?: string;
  lead: string;
  kind: string;
  x: string;
  y?: string;
  horizontal: string;
  vertical: string;
  log?: boolean;
  minX?: number;
  maxX?: number;
  caption?: string;
};
export type Observation = { x: number; y: number; label: string; n?: number; gap?: boolean };
export type Plot = { points: Observation[]; bars: boolean; valid: number };
export const reading: Record<string, Note> = notes;
const labels: Record<string, string> = {
  Low: "低",
  Medium: "中",
  High: "高",
  None: "无",
  Some: "部分",
  Marked: "显著",
  GBR_1949: "英国 1949",
  USA_1973: "美国 1973",
};
const number = new Intl.NumberFormat("zh-CN", { maximumSignificantDigits: 6, useGrouping: false });
export const precision = (n: number) => number.format(n);
export function tableFor(d: Dataset, csv: string) {
  const [header, ...rows] = parseCSV(csv);
  if (
    rows.length !== d.rows ||
    header.length !== d.fields.length ||
    header.some((v, i) => v !== d.fields[i]) ||
    rows.some((r) => r.length !== d.fields.length)
  )
    throw Error("全表与当前档案版本不符");
  return rows;
}

function histogram(values: number[]): Observation[] {
  const low = Math.min(...values),
    high = Math.max(...values);
  const discrete = values.every(Number.isInteger) && high - low < 24;
  const bins = discrete ? high - low + 1 : Math.min(22, Math.ceil(Math.sqrt(values.length)));
  const width = discrete ? 1 : (high - low) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.floor((v - low) / width))]++;
  return counts.map((y, i) => ({
    x: i,
    y,
    label: discrete ? String(low + i) : precision(low + i * width) + " – " + precision(low + (i + 1) * width),
  }));
}

function grouped(spec: Note, rows: string[][], x: number, y: number): Plot {
  const groups = new Map<string, number[]>();
  const { kind } = spec;
  let valid = 0;
  for (const row of rows) {
    const key = row[x],
      v = kind === "count" ? 1 : asNumber(row[y]);
    if (!key || !Number.isFinite(v)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(v);
    valid++;
  }
  const entries = Array.from(groups);
  if (entries.every(([k]) => Number.isFinite(Number(k)))) entries.sort(([a], [b]) => Number(a) - Number(b));
  const points = entries.map(([key, vals], i) => {
    if (kind === "annual") {
      vals.sort((a, b) => a - b);
      const n = vals.length;
      return { x: Number(key), y: (vals[(n - 1) >> 1] + vals[n >> 1]) / 2, n, label: key };
    }
    return { x: i, y: vals.reduce((a, b) => a + b, 0), label: labels[key] || key };
  });
  return { points, valid, bars: kind !== "annual" };
}

const asNumber = (s: string) => (s?.trim() ? Number(s) : NaN);

// Preserve real coordinates, including months and quarters. Never join missing observations.
export function makePlot(d: Dataset, rows: string[][]): Plot {
  const spec = reading[d.id];
  const x = d.fields.indexOf(spec.x),
    y = d.fields.indexOf(spec.y || "");
  if (spec.kind === "hist") {
    const values = rows.map((r) => asNumber(r[x])).filter(Number.isFinite);
    return { points: histogram(values), valid: values.length, bars: true };
  }
  if (["count", "sum", "annual"].includes(spec.kind)) return grouped(spec, rows, x, y);
  const month = spec.x === "year" ? d.fields.indexOf("month") : -1;
  const points: Observation[] = [];
  let gap = false;
  for (const row of rows) {
    const raw = row[x],
      v = asNumber(row[y]);
    let t = asNumber(raw),
      label = raw;
    if (month !== -1) {
      t += (asNumber(row[month]) - 1) / 12;
      label = raw + "." + row[month].padStart(2, "0");
    } else if (/^\d{4}-Q[1-4]$/.test(raw)) {
      t = Number(raw.slice(0, 4)) + (Number(raw.at(-1)) - 1) / 4;
    } else if (/^\d{4}-\d\d-\d\d$/.test(raw)) {
      t = Date.parse(raw) / 86400000;
    } else if (Number.isFinite(t)) label = precision(t);
    if (
      !Number.isFinite(t) ||
      !Number.isFinite(v) ||
      t < (spec.minX ?? -Infinity) ||
      t > (spec.maxX ?? Infinity)
    ) {
      gap = true;
      continue;
    }
    points.push({ x: t, y: v, label, gap });
    gap = false;
  }
  points.sort((a, b) => a.x - b.x);
  return { points, valid: points.length, bars: false };
}
