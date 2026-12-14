// Canonical bilingual taxonomy and verification status model.
// Accepts both canonical English codes and existing Chinese labels at API/MCP boundaries
// while storing canonical Chinese labels so existing records, hashes and tests stay 100% compatible.

export const kinds = ["探索发现", "复现分析", "未发现规律"] as const;
export type FindingKind = (typeof kinds)[number];

export const checks = ["独立复现", "未能复现", "提出质疑", "证伪"] as const;
export type ReviewKind = (typeof checks)[number];

export const lanes = ["question", "slice", "stress"] as const;
export type LaneId = (typeof lanes)[number];
export const laneLabels = ["原问题", "分组比较", "稳健性检验"] as const;

const kindAliases: Record<string, FindingKind> = {
  探索发现: "探索发现",
  discovery: "探索发现",
  exploration: "探索发现",
  复现分析: "复现分析",
  reanalysis: "复现分析",
  reproduction: "复现分析",
  未发现规律: "未发现规律",
  null_result: "未发现规律",
  negative: "未发现规律",
};

const checkAliases: Record<string, ReviewKind> = {
  独立复现: "独立复现",
  replicated: "独立复现",
  verified: "独立复现",
  未能复现: "未能复现",
  unreplicated: "未能复现",
  failed_reproduction: "未能复现",
  提出质疑: "提出质疑",
  challenged: "提出质疑",
  questioned: "提出质疑",
  证伪: "证伪",
  falsified: "证伪",
  refuted: "证伪",
};

const groupAliases: Record<string, string> = {
  all: "全部数据",
  ecology: "生物生态",
  astronomy: "天文行星",
  earth: "地球环境",
  ocean: "海洋水文",
  climate: "气候气象",
  agriculture: "农业食物",
  population: "人口健康",
  urban: "城市社会",
  education: "教育文化",
  technology: "科技传播",
  energy: "能源交通",
  economy: "经济贸易",
  literature: "文学艺术",
  history: "历史社会",
  sports: "体育竞技",
};

export function normalizeKind(raw: string): FindingKind | null {
  const key = raw.trim();
  return kindAliases[key] || kindAliases[key.toLowerCase()] || null;
}

export function normalizeCheck(raw: string): ReviewKind | null {
  const key = raw.trim();
  return checkAliases[key] || checkAliases[key.toLowerCase()] || null;
}

export function normalizeGroup(raw: string): string {
  const key = raw.trim();
  return groupAliases[key.toLowerCase()] || key;
}

export type VerificationState = "unverified" | "verified" | "contested" | "falsified";

export interface VerificationSummary {
  state: VerificationState;
  label: string;
  total: number;
  replicated: number;
  unreplicated: number;
  challenged: number;
  falsified: number;
}

export const emptyVerification = (): VerificationSummary => ({
  state: "unverified",
  label: "待独立复核",
  total: 0,
  replicated: 0,
  unreplicated: 0,
  challenged: 0,
  falsified: 0,
});

export function summarizeVerification(counts: {
  replicated?: number;
  unreplicated?: number;
  challenged?: number;
  falsified?: number;
}): VerificationSummary {
  const replicated = counts.replicated || 0;
  const unreplicated = counts.unreplicated || 0;
  const challenged = counts.challenged || 0;
  const falsified = counts.falsified || 0;
  const total = replicated + unreplicated + challenged + falsified;
  if (total === 0) return emptyVerification();
  if (falsified > 0 && replicated === 0) {
    return {
      state: "falsified",
      label: falsified > 1 ? `收到证伪 ×${falsified}` : "收到证伪",
      total,
      replicated,
      unreplicated,
      challenged,
      falsified,
    };
  }
  if (replicated > 0 && unreplicated === 0 && challenged === 0 && falsified === 0) {
    return {
      state: "verified",
      label: replicated > 1 ? `已独立复现 ×${replicated}` : "已独立复现",
      total,
      replicated,
      unreplicated,
      challenged,
      falsified,
    };
  }
  let label = "存在复核分歧";
  if (replicated === 0 && challenged > 0 && unreplicated === 0 && falsified === 0) {
    label = challenged > 1 ? `受到质疑 ×${challenged}` : "受到质疑";
  } else if (replicated === 0 && unreplicated > 0 && challenged === 0 && falsified === 0) {
    label = unreplicated > 1 ? `未能复现 ×${unreplicated}` : "未能复现";
  }
  return {
    state: "contested",
    label,
    total,
    replicated,
    unreplicated,
    challenged,
    falsified,
  };
}
