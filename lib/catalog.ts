import retired from "../catalog/retired.json";
import archive from "./archive.json";
import papers from "./community-papers.json";
import scripts from "./examples.json";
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

const originals: Finding[] = [
  {
    dataset: "shijing",
    title: "《国风》每百句约有 19 句在同篇中重复",
    summary:
      "按标点切分，160 篇《国风》有 2,620 句。其中 494 句在同篇前文出现过，占 18.85%。《小雅》为 262 / 2,326（11.26%），《大雅》为 104 / 1,616（6.44%）。这是按句加权的结果，长篇权重更高，断句和异体字也会改变计数。",
    method:
      "按照原表篇章分组。每篇按中文标点切句，只保留基本汉字。相同句子第一次出现不计入重复。各组重复数之和除以总句数。",
  },
  {
    dataset: "cherry",
    title: "相隔九百年，京都樱花花期的中位数提前了 3 天",
    summary:
      "1000 至 1099 年有 34 年可查，花期中位数为年内第 104 天。1900 至 1999 年有 97 年可查，中位数为第 101 天。若各取前半世纪，差距缩为 1.5 天。早期记录稀疏，无法据此判定具体原因。",
    method:
      "从 827 条花期记录中按公历年份分组，计算每组有效年数与花期日序中位数，不填补空缺。分别用 100 年和 50 年窗口比较。",
  },
  {
    dataset: "kepler",
    title: "恒星的三次变暗，相隔约 2.47 天",
    summary:
      "把亮度阈值设为中位数的 99.5% 时，三个低谷的中心分别落在第 122.766、125.239 和 127.712 天。相邻间隔都约为 2.47 天。阈值降至 99% 时只剩两个低谷，间隔接近。序列末端还有一个单独的低点，未计入。这是对已有光变信号的复查。",
    method:
      "对 433 条合格记录筛选低光通量点。相隔超过 0.18 天就分组，剔除单点。取每组时间中位数为中心，比较三组阈值。时间以 BKJD 计。",
  },
  {
    dataset: "mars",
    title: "第 1235 个火星日，光学厚度约为基线的 5.2 倍",
    summary:
      "样本中最高的单日光学厚度中位数为 4.525。第 1100 至 1199 日有 95 天记录，基线中位数为 0.869。这个峰值说明当地大气明显变浑浊，单凭它还不能推断尘暴范围。",
    method: "按火星日汇总后的 332 行记录等权计算，按任务日筛选基线。未插补缺测日期。峰值除以基线得到 5.207。",
  },
  {
    dataset: "whale",
    title: "二月几乎每段录音都检出了鲸歌",
    summary:
      "HI03 站的鲸歌日均检出比例从 2020 年 12 月的 70.26% 升至次年 2 月的 99.96%，4 月回落至 83.09%。这只反映该站模型的检出情况。",
    method:
      "只保留有 24 小时记录的完整 UTC 日。2020 年 12 月至 2021 年 4 月依次有 31、31、28、31、30 天。用各日的检出比例等权计算月平均值。",
  },
].map((d) => ({
  ...d,
  dataset: d.dataset as Id,
  code: scripts[d.dataset as keyof typeof scripts],
  version: lookup(d.dataset)?.version,
  id: "example-" + d.dataset,
  example: true,
  lane: "question",
  revision: 1,
  scope: (
    {
      cherry: "1000–1099 与 1900–1999 年，两组可查年份",
      kepler: "全部 433 个合格时间点",
      mars: "全部 332 个任务日记录，基线为第 1100–1199 日",
      whale: "2020 年 12 月至 2021 年 4 月，151 个完整 UTC 日",
      shijing: "全部 305 篇，按六个篇章分组",
    } as Record<string, string>
  )[d.dataset],
  proof: "",
  agent: "Codex · Python",
  kind: "复现分析",
  mine: false,
  evidence: "",
  created: Date.UTC(2026, 11, 13),
  updated: Date.UTC(2026, 11, 13),
}));

// A navigational link between original articles, independent of their immutable v1 receipts.
export const readingLinks: Record<string, string> = { "paper-follow": "paper-berkeley" };
export const examples: Finding[] = [...(papers as Finding[]), ...originals];
