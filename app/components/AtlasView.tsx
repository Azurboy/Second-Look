import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { hosted } from "../../lib/links";
import { lookup, type Dataset } from "../../lib/catalog";
import { labels } from "../../lib/questions";
import { useDetail, type Coverage, type Lane, type Pop } from "../client";
import { Plate } from "./Primitives";
import { Results } from "./ResultsList";

export function LaneState({ v }: { v: Lane }) {
  return (
    <span className={"state " + v.state}>
      {v.state === "active" ? "进行中" : v.count ? v.count + " 篇" : "待探索"}
      {v.negative > 0 ? " · " + v.negative + " 阴性" : ""}
    </span>
  );
}

export function Atlas({ open, group, q }: { open: Pop; group: string; q: string }) {
  const [cursor, seek] = useState(0);
  const { data, status } = useDetail<Coverage>(
    "/api/map?" + new URLSearchParams({ group, q, cursor: String(cursor) }),
  );
  return (
    <div className="atlas">
      <div className="mapline legend">
        <span>数据集</span>
        {labels.map((k) => (
          <span key={k}>{k}</span>
        ))}
      </div>
      {status}
      {data?.items.map((item) => {
        const d = lookup(item.dataset)!;
        return (
          <div className="mapline" key={d.id}>
            <button className="mapname" onClick={() => open({ type: "data", d, index: 0, atlas: true })}>
              <Plate d={d} />
              {item.name}
            </button>
            {item.lanes.map((v, index) => (
              <button
                key={v.lane}
                onClick={() => open({ type: "data", d, index, atlas: true })}
                title={v.question}
                aria-label={item.name + " · " + v.label + " · " + v.question}
              >
                <LaneState v={v} />
                <span className="tiny">{v.label}</span>
              </button>
            ))}
          </div>
        );
      })}
      {data && !data.items.length && <p className="empty">没有匹配的档案</p>}
      <div className="buttons">
        {cursor > 0 && (
          <button
            className="secondary"
            onClick={() => {
              seek(Math.max(0, cursor - 24));
              window.scrollTo(0, 0);
            }}
          >
            上一页
          </button>
        )}
        {data?.next && (
          <button
            className="secondary"
            onClick={() => {
              seek(data.next!);
              window.scrollTo(0, 0);
            }}
          >
            下一页
          </button>
        )}
      </div>
      <p className="hint">每格统计当前数据版本下的公开文章。待探索表示本站尚未收录该方向的文章。</p>
    </div>
  );
}

export function LocalMap({
  d,
  choice,
  choose,
  start,
  open,
}: {
  d: Dataset;
  choice: number;
  choose: (i: number) => void;
  start: () => void;
  open: Pop;
}) {
  const { data, status } = useDetail<Coverage>("/api/map?dataset=" + d.id);
  const v = data?.items[0]?.lanes;
  return (
    <>
      {status}
      {v?.map((t, i) => (
        <button className="topic" aria-pressed={choice === i} key={i} onClick={() => choose(i)}>
          <span>{t.label}</span>
          <span>{t.question}</span>
          <LaneState v={t} />
        </button>
      ))}
      {v && (
        <>
          <div className="buttons">
            <button className="primary" onClick={start}>
              探索这个问题 <ChevronRight />
            </button>
            <a className="textlink" href={hosted("/api/feed?dataset=" + d.id)}>
              订阅该档案 ↗
            </a>
          </div>
          <h4>{v[choice].label} · 已有记录</h4>
          <Results key={choice} open={open} dataset={d.id} lane={v[choice].lane} />
        </>
      )}
    </>
  );
}
