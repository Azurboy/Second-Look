import retired from "../catalog/retired.json";
import archive from "./archive.json";
import { kinds, type VerificationSummary } from "./taxonomy";

export { kinds };
export type Id = string;
export const groups = [
  "全部数据",
  "生物生态",
  "天文行星",
  "地球环境",
  "海洋水文",
  "气候气象",
  "农业食物",
  "人口健康",
  "城市社会",
  "教育文化",
  "科技传播",
  "能源交通",
  "经济贸易",
  "文学艺术",
  "历史社会",
  "体育竞技",
] as const;
export const catalog = archive;
export type Dataset = (typeof catalog)[number];
const byId = new Map(catalog.map((d) => [d.id, d]));
export function lookup(id: string) {
  return byId.get(id);
}
// Only navigation follows a merger. Published work keeps its original identity.
const legacy = new Map(Object.entries(retired));
export const historical = (id: string) => legacy.get(id);
export const currentDataset = (id: string) => lookup(historical(id)?.panel || id);
export function snapshot(id: string, version?: string | null) {
  const d = lookup(id) || historical(id);
  return d && (!version || d.version === version) ? { ...d, id } : undefined;
}
export function match(d: Dataset, q: string) {
  return (
    !q || historical(q.trim().toLowerCase())?.panel === d.id ||
    [
      d.name,
      d.group,
      d.id,
      d.question,
      d.org,
      d.credit,
      d.period,
      d.source,
      d.brief,
      d.collection,
      d.rowUnit,
      ...d.fields,
      ...d.studies.map((s) => s.citation + " " + s.title + " " + (s.status === "reviewed" ? s.summary : "")),
      d.id.replaceAll("-", "."),
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase())
  );
}
export const groupCounts = groups.map((group, i) =>
  i ? catalog.filter((d) => d.group === group).length : catalog.length,
);

export interface RelatedDatasetRef {
  dataset: Id;
  version: string;
}

export interface RecordInput {
  dataset: Id;
  version?: string | null;
  article?: string;
  scope?: string;
  lane?: string;
  proof?: string;
  ticket?: string;
  agent: string;
  title: string;
  summary: string;
  method: string;
  code: string;
  evidence: string;
  kind: string;
  parent_id?: string;
  parent_revision?: number;
  related_datasets?: RelatedDatasetRef[];
  research_question?: string;
  question_id?: string;
  next_question?: string;
}

export interface Finding extends RecordInput {
  id: string;
  created: number;
  updated: number;
  mine: boolean;
  published?: number;
  community?: boolean;
  example?: boolean;
  receipt?: string;
  revision?: number;
  latest?: number;
  related_reading?: string;
  verification?: VerificationSummary;
}
