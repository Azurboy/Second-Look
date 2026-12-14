import type { Dataset } from "./catalog";
export const lanes = ["question", "slice", "stress"] as const;
export const labels = ["原问题", "分组比较", "稳健性检验"];
export const checks = ["独立复现", "未能复现", "提出质疑", "证伪"] as const;
export function questions(d: Dataset) {
  const name = d.name,
    unit = d.fields.includes("economy")
      ? "经济体"
      : d.fields.includes("group")
        ? "原表分组"
        : d.fields.includes("year")
          ? "年代"
          : "样本分组";
  const special: Record<string, [string, string]> = {
    alice: [
      "如果把每个词当成一票，前后半部的问号密度差多少？",
      "每次删掉一章，后半部问号更多的判断会反转几次？",
    ],
    cherry: ["只看连续有记录的年份，花期差距还有多大？", "起止年份各移动 20 年，提前的方向会变吗？"],
    whale: ["缺测日集中在哪些月份？", "把每天的有效小时数作为权重，峰值月份会变吗？"],
    shijing: ["让每篇权重相等，《国风》和《小雅》的重句比例相差多少？", "去掉每组最长的一篇，排名会变吗？"],
    titanic: ["只看未成年人，舱位差距有多大？", "把年龄缺失的人单列，结果会变吗？"],
    saturn: ["按偏心率分组后，周期与半长轴的关系还一致吗？", "只保留内侧一半卫星，拟合指数还接近原值吗？"],
    berkeley: ["把各院系的申请人数设为相同，差距会怎样？", "每次去掉一个院系，总体结果还会反转吗？"],
  };
  const alt = special[d.id] || [
    "按" + unit + "拆开看，哪一组与整体差别最大？",
    "去掉对结果影响最大的观测后，原结论还成立吗？",
  ];
  return lanes.map((lane, i) => ({
    lane,
    label: labels[i],
    question: i === 0 ? d.question : alt[i - 1],
    method: [
      d.steps,
      "先明确" +
        name +
        "的分组依据，报告每组样本量、缺失和估计区间，再对比合并结果。不要把行序直接解释为时间。",
      "报告原始估计，按预先说明的影响度指标逐一剔除并重算，比较方向、幅度和不确定性。",
    ][i],
  }));
}
