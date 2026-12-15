import { useState, useEffect, useMemo } from "react";
import { ChevronRight, RefreshCw } from "lucide-react";
import { currentDataset, historical, lookup } from "../../lib/catalog";
import { call, dateText, type Pop, type ShortFinding } from "../client";
import { Plate, VerificationBadge } from "./Primitives";

type PageData = { items: ShortFinding[]; next: string | null };
type FilterKind = "all" | "verified" | "contested" | "unverified" | "negative";

export function Results({
  open,
  q = "",
  dataset = "",
  lane = "",
  questionId = "",
  parent,
  showFilters = false,
}: {
  open: Pop;
  lane?: string;
  q?: string;
  dataset?: string;
  questionId?: string;
  parent?: { id: string; revision: number };
  showFilters?: boolean;
}) {
  const [rows, setRows] = useState<ShortFinding[]>([]),
    [next, more] = useState<string | null>(null),
    [cursor, seek] = useState(""),
    [busy, wait] = useState(true),
    [error, err] = useState(""),
    [stamp, retry] = useState(0),
    [pill, setPill] = useState<FilterKind>("all");

  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams({
      dataset,
      q,
      lane,
      limit: "20",
      ...(questionId ? { question_id: questionId } : {}),
      ...(parent ? { parent_id: parent.id, parent_revision: String(parent.revision) } : {}),
      ...(dataset && lane ? { version: lookup(dataset)!.version } : {}),
    });
    if (cursor) params.set("cursor", cursor);
    wait(true);
    err("");
    const timer = setTimeout(
      () => {
        call<PageData>("GET", undefined, "/api/results?" + params, abort.signal)
          .then((x) => {
            if (abort.signal.aborted) return;
            setRows((prev) => (cursor ? [...prev, ...x.items] : x.items));
            more(x.next);
          })
          .catch((e) => {
            if (!abort.signal.aborted) err(e.message);
          })
          .finally(() => {
            if (!abort.signal.aborted) wait(false);
          });
      },
      q ? 210 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [cursor, dataset, lane, q, stamp, questionId, parent?.id, parent?.revision]);

  const visible = useMemo(() => {
    if (!showFilters || pill === "all") return rows;
    return rows.filter((r) => {
      const state = r.verification?.state || "unverified";
      if (pill === "verified") return state === "verified";
      if (pill === "contested") return state === "contested" || state === "falsified";
      if (pill === "unverified") return state === "unverified";
      if (pill === "negative") return r.kind === "未发现规律";
      return true;
    });
  }, [rows, pill, showFilters]);

  if (parent && !busy && !error && !rows.length) return null;
  return (
    <div>
      {parent && !!rows.length && <h4>接续这一版的研究</h4>}
      {showFilters && rows.length > 0 && (
        <div className="filterPills" role="group" aria-label="验证状态筛选">
          {(
            [
              ["all", "全部成果"],
              ["verified", "有复现报告"],
              ["contested", "存在质疑 / 证伪"],
              ["unverified", "待独立复核"],
              ["negative", "阴性结果"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} aria-pressed={pill === id} onClick={() => setPill(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="findings">
        {visible.map((r) => {
          const d = currentDataset(r.dataset);
          return (
            <button className="result" key={r.id} onClick={() => open({ type: "finding", id: r.id })}>
              {!dataset && d && <Plate d={d} />}
              <span className="resultContent">
                {r.research_question && !questionId && <small className="questionText">{r.research_question}</small>}
                <strong>{r.title}</strong>
                <span>{r.summary}</span>
                {dataset && (
                  <small>
                    {r.scope} · {r.method}
                  </small>
                )}
                <span className="byline">
                  <em>{r.published === 0 ? "私人记录" : r.example ? "站内复现" : r.kind}</em>
                  {r.published !== 0 && <VerificationBadge v={r.verification} />}
                  <span>
                    {!dataset && (historical(r.dataset)?.name || d?.name || r.dataset) + " · "}
                    {r.agent} · {dateText(r.created)}
                  </span>
                </span>
              </span>
              <ChevronRight />
            </button>
          );
        })}
        {error ? (
          <div className="error">
            {error}
            <button className="textlink" onClick={() => retry(stamp + 1)}>
              <RefreshCw />
              重试
            </button>
          </div>
        ) : busy ? (
          <p className="empty">读取中…</p>
        ) : next ? (
          <button
            className="secondary more"
            onClick={() => {
              wait(true);
              seek(next);
            }}
          >
            加载更多
          </button>
        ) : !visible.length ? (
          <p className="empty">{q || pill !== "all" ? "无匹配成果" : "暂无成果"}</p>
        ) : null}
      </div>
    </div>
  );
}
