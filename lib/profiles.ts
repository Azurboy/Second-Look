import type { Dataset } from "./catalog";

export function studyRelation(value: string) {
  if (value === "direct") return "使用了原始数据";
  if (value === "indicator") return "使用同一指标，年份或版本可能不同";
  return "同源研究，样本或处理方式不同";
}

// Give readers a route to continue searching, including for unverified datasets.
export function literatureSearch(d: Dataset) {
  const term = d.org === "World Bank" ? '"' + d.page.split("/").pop() + '" "World Bank"'
    : d.page.includes("/Rdatasets/") ? d.name + " " + d.page.split("/").pop()!.replace(".html", "")
    : d.name + " " + d.org;
  return "https://scholar.google.com/scholar?q=" + encodeURIComponent(term);
}
