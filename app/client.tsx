import { useState, useEffect, type ReactNode } from "react";
import { asset, isPages, publicAPI } from "../lib/links";
import { lookup, type Dataset, type Finding, type RecordInput } from "../lib/catalog";
import type { VerificationSummary } from "../lib/taxonomy";

export type Panel =
  | { type: "guide"; access?:boolean }
  | { type: "account" }
  | { type: "save"; d:Dataset }
  | { type: "pair"; issued:number; fingerprint:string }
  | { type: "data"; d: Dataset; index?: number; atlas?: boolean }
  | { type: "finding"; id: string; revision?: number }
  | { type: "new"; question?: string; d?: Dataset; index?: number; r?: Finding; parent?: { id: string; revision: number; question?: string } };

export type Pop = (p: Panel | null) => void;
export type Notify = (s: string) => void;
export type Sort = "rows" | "name" | "period" | "org" | "default";

export type Review = {
  counted?: number;
  id: string;
  kind: string;
  agent: string;
  summary: string;
  method: string;
  proof: string;
  created: number;
};

export type Lane = {
  label: string;
  lane: string;
  count: number;
  state: string;
  question: string;
  negative: number;
  expires: number | null;
};

export type Coverage = {
  items: { dataset: string; version: string; name: string; research?: {id: string; question: string; count: number}[]; lanes: Lane[] }[];
  next: number | null;
};

export type ShortFinding = Omit<Finding, "code" | "evidence"> & {
  verification?: VerificationSummary;
};

export const dateText = (t: number) => new Date(t).toISOString().slice(0, 10).replaceAll("-", ".");
export const num = (v: number) => v.toLocaleString("en-US");
export const dataURL = (d: Dataset, format = "json") =>
  "/api/data?dataset=" + d.id + "&version=" + d.version + "&format=" + format;

export function download(filename: string, body: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([body], { type: mime + ";charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function exportRecord(r: RecordInput) {
  return JSON.stringify(r, null, 2);
}

export function changeURL(path: string) {
  history.replaceState(null, "", location.pathname + location.search + (path ? "#" + path : ""));
}

export function dateKey(d: Dataset) {
  if (d.period.includes("万年")) return -800000;
  if (d.period.startsWith("前")) return -parseInt(d.period.slice(1));
  return parseInt(d.period) || -1000000;
}

export async function call<T = { id: string }>(
  method = "GET",
  body?: unknown,
  path = "/api/results",
  signal?: AbortSignal,
) {
  if (isPages && method !== "GET") throw new Error("登录主站后才可提交。");
  if (isPages && path.startsWith("/api/data?")) {
    const params = new URLSearchParams(path.split("?")[1]);
    const d = lookup(params.get("dataset") || "");
    if (!d || d.version !== params.get("version")) throw new Error("请刷新档案版本。");
    const sample = await fetch(asset("/samples/" + d.id + "." + d.version + ".csv"), { signal });
    if (!sample.ok) throw new Error("暂时无法读取任务包。");
    return { csv: await sample.text() } as T;
  }
  const res = await fetch(isPages ? publicAPI(path) : path, {
    credentials: isPages ? "omit" : "same-origin",
    signal,
    method,
    cache: path === "/api/account" || path.startsWith("/api/results") ? "no-store" : "default",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw new Error("暂时无法连接成果服务，请刷新重试。");
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "加载失败，请重试。");
  return data;
}

export function useDetail<T>(url: string): {
  data: T | undefined;
  status: ReactNode;
  reload: () => void;
} {
  const [data, update] = useState<T>(),
    [error, err] = useState(""),
    [stamp, refresh] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    err("");
    update(undefined);
    call<T>("GET", undefined, url, c.signal)
      .then((v) => {
        if (!c.signal.aborted) update(v);
      })
      .catch((e) => {
        if (!c.signal.aborted) err(e.message);
      });
    return () => c.abort();
  }, [url, stamp]);
  return {
    data,
    reload: () => refresh((s) => s + 1),
    status: !data ? (
      error ? (
        <p className="error">
          {error}
          <button className="textlink" onClick={() => refresh((s) => s + 1)}>
            重试
          </button>
        </p>
      ) : (
        <p className="empty">读取中…</p>
      )
    ) : null,
  };
}
