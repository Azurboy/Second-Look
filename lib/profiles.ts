import type { Dataset } from "./catalog";

export function studyRelation(value: string) {
  if (value === "direct") return "原始数据研究";
  if (value === "indicator") return "相关指标";
  return "相关研究";
}

// Give readers a route to continue searching, including for unverified datasets.
export function literatureSearch(d: Dataset) {
  const term = d.id.startsWith("wdi-") ? d.fields.slice(2, 4).join(" ").replaceAll("_", " ") + ' "World Bank"'
    : d.page.includes("/Rdatasets/") ? d.name + " " + d.page.split("/").pop()!.replace(".html", "")
    : d.name + " " + d.org;
  return "https://scholar.google.com/scholar?q=" + encodeURIComponent(term);
}
