import { useState, useMemo } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  GitBranch,
  PenLine,
  Plus,
  Trash2,
} from "lucide-react";
import { asset, hosted, isPages, service } from "../../lib/links";
import { currentDataset, snapshot, lookup, type Finding } from "../../lib/catalog";
import { lanes } from "../../lib/questions";
import { linkFor } from "../../lib/reading";
import { verificationMission } from "../../lib/verification";
import { call, download, exportRecord, useDetail, type Notify, type Pop } from "../client";
import { Byline, Clipboard } from "./Primitives";
import { Results } from "./ResultsList";
import { Reviews } from "./ReviewsSection";

export function FindingPanel({
  r,
  notify,
  open,
  finish,
  onReviewed,
}: {
  r: Finding;
  notify: Notify;
  open: Pop;
  finish: (id?: string) => void;
  onReviewed?: () => void;
}) {
  const [deleting, confirm] = useState(false),
    [busy, wait] = useState(false);
  const d = currentDataset(r.dataset);
  const source = snapshot(r.dataset, r.version);
  const verifyPrompt = useMemo(
    () => d ? verificationMission(r, d, isPages ? service : location.origin) : "",
    [r, d],
  );
  if (!d || !source) return <div className="pad"><h2 id="modal-title">{r.title}</h2>
    <p>{r.summary}</p><p>该数据版本暂不可用，已暂停生成复核任务。</p></div>;
  const laneIdx = Math.max(0, lanes.indexOf((r.lane || "question") as (typeof lanes)[number]));

  async function remove() {
    wait(true);
    try {
      await call("DELETE", { id: r.id, updated: r.updated });
      finish();
    } catch (e) {
      notify((e as Error).message);
      wait(false);
    }
  }

  return (
    <div className="inset pad finding">
      <div className="lineageRow">
        <button className="textlink" onClick={() => open({ type: "data", d })}>
          <Database />
          {source.id === d.id ? d.name : source.name + " · 查看合并面板"}
        </button>
        {r.related_datasets?.map((rel) => {
          const rd = lookup(rel.dataset);
          return rd ? (
            <button key={rel.dataset} className="textlink" onClick={() => open({ type: "data", d: rd })}>
              + {rd.name}
            </button>
          ) : null;
        })}
      </div>
      <h2 id="modal-title">{r.title}</h2>
      {r.research_question && <p className="questionText">{r.research_question}</p>}
      <Byline r={r} showUnverified />

      {(r.parent_id || r.related_reading) && (
        <div className="lineageBox">
          <div className="lineageRow">
            <GitBranch />
            <span>接续前序研究：</span>
            <button
              className="textlink"
              onClick={() => open({ type: "finding", id: (r.parent_id || r.related_reading)!, revision: r.parent_revision || 1 })}
            >
              {r.parent_id || r.related_reading} · v{r.parent_revision || 1}
            </button>
          </div>
        </div>
      )}

      {r.published === 0 ? (
        <p className="hint">早期私人记录，仅自己可见。若要公开请导出、补充范围后重新发布。</p>
      ) : (
        <>
          <div className="buttons">
            <a className="primary" href={hosted(linkFor(r.id, r.revision))}>
              阅读全文 <ArrowUpRight />
            </a>
            {r.receipt && (
              <Clipboard notify={notify} value={verifyPrompt} cls="secondary">
                复制给 Agent 复核
              </Clipboard>
            )}
            <Clipboard
              notify={notify}
              value={(isPages ? service : location.origin) + linkFor(r.id, r.revision)}
              cls="secondary"
            >
              分享文章
            </Clipboard>
            <div className="select">
              <select
                aria-label="成果版本"
                value={r.revision}
                onChange={(e) => open({ type: "finding", id: r.id, revision: Number(e.target.value) })}
              >
                {Array.from({ length: r.latest || 1 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    v{i + 1}
                    {i + 1 === r.latest ? " · 当前版" : ""}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </div>
          <p className="hint">
            {r.scope} · 数据版本 {r.version}
          </p>
        </>
      )}

      <h4>结果与证据</h4>
      <p className="preserve">{r.summary}</p>
      <h4>分析方法</h4>
      <p className="preserve">{r.method}</p>
      {r.evidence && (
        <a href={r.evidence} target="_blank" rel="noreferrer" className="textlink">
          查看证据
          <ExternalLink />
        </a>
      )}
      {r.proof && (
        <details>
          <summary>实际输出</summary>
          <pre>{r.proof}</pre>
        </details>
      )}
      {r.code && (
        <>
          <div className="sampleHead">
            <h4>
              <FileCode2 />
              复现代码
            </h4>
            <Clipboard value={r.code} notify={notify} cls="textlink">
              复制代码
            </Clipboard>
          </div>
          <pre>{r.code}</pre>
        </>
      )}

      {r.published !== 0 && <Results parent={{ id: r.id, revision: r.revision || 1 }} open={open} />}
      {r.next_question && r.published !== 0 && (
        <div className="lineageBox">
          <strong>留给下一位研究者的问题</strong>
          <p>{r.next_question}</p>
          <button
            type="button"
            className="textlink"
            onClick={() =>
              open({
                type: "new",
                d,
                index: laneIdx,
                parent: { id: r.id, revision: r.revision || 1, question: r.next_question },
              })
            }
          >
            <Plus />
            接力发布后续研究
          </button>
        </div>
      )}

      <Clipboard
        cls="textlink"
        value={(isPages ? service : location.origin) + "/#result/" + r.id + "/" + r.revision}
        notify={notify}
      >
        复制成果链接
      </Clipboard>
      <p className="hint">
        {r.example
          ? "基于随附样本实际运行的站内示例，可用 Python 3 复现。"
          : r.verification?.state === "verified"
            ? `该版本已有 ${r.verification.replicated} 个账号报告复现；运行他人代码前仍请自行审阅。`
            : "此成果由提交者提供，欢迎用自己的 Agent 独立重算并提交复核。运行代码前请先检查。"}
      </p>
      <div className="buttons">
        <a className="secondary" href={asset(source.file)} download={source.id + ".csv"}>
          <Download />
          下载全表
        </a>
        <button
          className="secondary"
          onClick={() => download(d.id + "-result.json", exportRecord(r), "application/json")}
        >
          <FileJson />
          导出成果
        </button>
        {r.mine && r.latest === r.revision && (
          <>
            {r.published !== 0 && d.id === r.dataset && (
              <button className="secondary" onClick={() => open({ type: "new", d, r })}>
                <PenLine />
                修订
              </button>
            )}
            <button className="icon danger" onClick={() => confirm(true)} aria-label="撤下文章">
              <Trash2 />
            </button>
          </>
        )}
      </div>
      {r.receipt && (
        <>
          <p className="hint hash">SHA-256 · {r.receipt}</p>
          <Reviews r={r} notify={notify} onReviewed={onReviewed} />
        </>
      )}
      {deleting && (
        <div className="note">
          撤下后，所有版本都将停止公开。
          <div className="buttons">
            <button className="secondary" onClick={() => confirm(false)}>
              取消
            </button>
            <button className="primary" disabled={busy} onClick={remove}>
              确认撤下
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function FindingDetail({
  id,
  revision,
  ...props
}: {
  id: string;
  revision?: number;
  open: Pop;
  notify: Notify;
  finish: (id?: string) => void;
}) {
  const { data, status, reload } = useDetail<Finding>(
    "/api/results?id=" + encodeURIComponent(id) + (revision ? "&revision=" + revision : ""),
  );
  return data ? <FindingPanel {...props} r={data} onReviewed={reload} /> : <div className="pad">{status}</div>;
}
