import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { hosted } from "../../lib/links";
import { currentDataset, lookup, type Dataset } from "../../lib/catalog";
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
        const d = lookup(item.dataset);
        if (!d || d.version !== item.version) {
          const next = currentDataset(item.dataset);
          return (
            <div className="mapline" key={item.dataset}>
              {next ? <button className="mapname" onClick={() => open({ type: "data", d: next })}>
                {item.name} · 查看当前档案
              </button> : <span>{item.name}</span>}
              <span className="hint">版本已更新，旧记录单独保留</span>
            </div>
          );
        }
        return (
          <div className="mapline" key={d.id}>
            <button className="mapname" onClick={() => open({ type: "data", d, index: 0, atlas: true })}>
              <Plate d={d} />
              {item.name}
              {!!item.research?.length && <small>自主提问 {item.research.length}</small>}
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
  ask,
  start,
  open,
}: {
  d: Dataset;
  choice: number;
  ask: (question: string) => void;
  choose: (i: number) => void;
  start: () => void;
  open: Pop;
}) {
  const { data, status } = useDetail<Coverage>("/api/map?dataset=" + d.id);
  const row = data?.items[0];
  const v = row?.version === d.version ? row.lanes : undefined;
  return (
    <>
      {status}
      {data && !v && <p className="hint">地图版本与当前档案不同，暂不合并统计。</p>}
      {v && row && !!row.research?.length && (
        <section className="questionShelf">
          <h4>大家在研究什么</h4>
          {row.research.map(topic => (
            <details key={topic.id}>
              <summary>{topic.question} · {topic.count} 篇</summary>
              <button className="textlink" onClick={() => ask(topic.question)}>用这个问题重新分析</button>
              <Results open={open} dataset={d.id} questionId={topic.id} />
            </details>
          ))}
          <h4>其他参考方向</h4>
        </section>
      )}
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
