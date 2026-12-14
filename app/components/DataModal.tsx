import { useState, useMemo } from "react";
import { ArrowUpRight, ChevronRight, Download, ExternalLink, FileSpreadsheet, Plus } from "lucide-react";
import { asset, isPages } from "../../lib/links";
import { parseCSV } from "../../lib/csv";
import { literatureSearch, studyRelation } from "../../lib/profiles";
import { mission } from "../../lib/mission";
import { questions } from "../../lib/questions";
import type { Dataset } from "../../lib/catalog";
import { dataURL, download, num, useDetail, type Notify, type Pop } from "../client";
import { LocalMap } from "./AtlasView";
import { Clipboard, Plate, SaveButton, Spark } from "./Primitives";
import { Results } from "./ResultsList";

export function Profile({ d }: { d: Dataset }) {
  return (
    <section aria-label="数据简介" className="profile">
      <p className="context">{d.brief}</p>
      <dl>
        <div>
          <dt>谁采集整理</dt>
          <dd>
            <a href={d.page} target="_blank" rel="noopener noreferrer">
              {d.source}
              <ExternalLink />
            </a>
          </dd>
        </div>
        <div>
          <dt>采集与信息</dt>
          <dd>{d.collection}</dd>
        </div>
        <div>
          <dt>每行代表</dt>
          <dd>
            {d.rowUnit}。
            <span>
              本站收录 {num(d.rows)} 行（{d.coverage}）。{d.fields.includes("economy") && "缺测年份未补齐。"}
            </span>
          </dd>
        </div>
        <div>
          <dt>表内字段</dt>
          <dd className="fieldChips">
            {d.fields.map((f, idx) => (
              <span key={f} className="fieldChip">
                <code>{f}</code>
                <em>{d.units[idx]}</em>
              </span>
            ))}
          </dd>
        </div>
      </dl>
      <div className="studyHeading">
        <h4>已发表研究</h4>
        <a href={literatureSearch(d)} target="_blank" rel="noopener noreferrer">
          检索文献
          <ExternalLink />
        </a>
      </div>
      {d.studies.length === 0 && <p className="unconfirmed">暂未核实有论文使用这份数据。</p>}
      {d.studies.map((study) => (
        <div className="study" key={study.url}>
          <div>
            <a href={study.url} target="_blank" rel="noopener noreferrer">
              {study.citation}
              <ExternalLink />
            </a>
            <span>{studyRelation(study.relation)}</span>
          </div>
          <p>{study.summary}</p>
        </div>
      ))}
    </section>
  );
}

export function DataPanel({
  d,
  index = 0,
  atlas = false,
  active,
  toggle,
  notify,
  open,
}: {
  d: Dataset;
  index?: number;
  atlas?: boolean;
  active: boolean;
  toggle: () => void;
  notify: Notify;
  open: Pop;
}) {
  const [tab, select] = useState(atlas ? "探索地图" : index ? "研究任务" : "数据简介"),
    [choice, choose] = useState(index);
  const task = questions(d)[choice];
  const { data, status } = useDetail<{ csv: string }>(dataURL(d));
  const md = useMemo(() => (data ? mission(d, data.csv, choice) : ""), [data, d, choice]);
  const previewRows = useMemo(() => (data ? parseCSV(data.csv, 21).slice(1, 21) : []), [data]);

  return (
    <div className="pad">
      <div className="ident">
        <Plate d={d} />
        <div>
          <h2 id="modal-title">{d.name}</h2>
          <div className="byline">
            {d.group} · {d.period} · {d.coverage}
          </div>
        </div>
        <SaveButton d={d} active={active} toggle={toggle} />
      </div>
      <div className="tabs dataTabs" role="group" aria-label="档案内容">
        {["数据简介", "研究任务", "数据预览", "探索地图", "站内文章"].map((name) => (
          <button
            key={name}
            className={tab === name ? "on" : ""}
            aria-pressed={tab === name}
            onClick={() => select(name)}
            aria-label={name}
          >
            <span>
              <span className="tabPrefix">{name.slice(0, 2)}</span>
              {name.slice(2)}
            </span>
          </button>
        ))}
      </div>
      {tab === "数据简介" && (
        <>
          <Profile d={d} />
          <div className="profileTask">
            <h3>{task.question}</h3>
            <div className="buttons">
              {md ? (
                <Clipboard value={md} notify={notify} cls="primary">
                  复制给 Agent
                </Clipboard>
              ) : (
                status
              )}
              <button className="textlink" onClick={() => select("研究任务")}>
                查看研究任务
              </button>
            </div>
          </div>
        </>
      )}
      {tab === "研究任务" && (
        <>
          <h3>{task.question}</h3>
          <button className="textlink" onClick={() => select("探索地图")}>
            {task.label} · 查看其他问题 <ChevronRight />
          </button>
          <p>{d.collection}</p>
          <Spark d={d} big />
          <p className="hint">
            {d.rows > d.trend.length
              ? "横轴按顺序等距排列。超过 94 个点的序列按段取均值。"
              : "横轴按数据顺序等距排列。"}
          </p>
          <h4>分析方法</h4>
          <p>{task.method}</p>
          <p className="hint">{d.caution}</p>
          <div className="buttons">
            {md ? (
              <Clipboard value={md} notify={notify} cls="primary">
                复制给 Agent
              </Clipboard>
            ) : (
              status
            )}
            <button
              disabled={!md}
              className="secondary"
              onClick={() => download(d.id + ".md", md, "text/markdown")}
            >
              <Download />
              任务包
            </button>
            <button className="textlink" onClick={() => open({ type: "new", d, index: choice })}>
              <Plus />
              发布文章
            </button>
          </div>
          <p className="hint">
            附 {num(d.sampleRows)} 行样本、来源与写作要求。Agent 会交付文章和可导入的 JSON。
          </p>
        </>
      )}
      {tab === "数据预览" && (
        <>
          <div className="sampleHead">
            <h4>任务样本 · {num(d.sampleRows)} 行</h4>
            <span className="mono">{d.version}</span>
          </div>
          <p className="hint">
            每行代表{d.rowUnit}。{d.sampleNote}
          </p>
          {status}
          {data && (
            <div className="preview">
              <table>
                <thead>
                  <tr>
                    {d.fields.map((v, i) => (
                      <th key={v}>
                        {v}
                        <small>{d.units[i]}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((cells, i) => (
                    <tr key={i}>
                      {cells.map((cell, j) => (
                        <td key={j}>{cell || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="buttons">
            <a className="primary" download={d.id + ".csv"} href={asset(d.file)}>
              <Download />
              全表 CSV · {num(d.rows)} 行
            </a>
            {d.sampleRows !== d.rows && (
              <a
                className="secondary"
                href={isPages ? asset("/samples/" + d.id + "." + d.version + ".csv") : dataURL(d, "csv")}
                download={d.id + "-sample.csv"}
              >
                <FileSpreadsheet />
                样本 CSV
              </a>
            )}
            <Clipboard cls="textlink" value={d.sha256} notify={notify}>
              SHA-256
            </Clipboard>
          </div>
          <p className="hint">预览仅显示前 20 行（支持 RFC 4180 标准转义单元格）。全表包含本站收录的全部行。</p>
        </>
      )}
      {tab === "探索地图" && (
        <LocalMap d={d} choice={choice} choose={choose} open={open} start={() => select("研究任务")} />
      )}
      {tab === "站内文章" ? (
        <>
          <Results dataset={d.id} open={open} />
          <button className="primary" onClick={() => open({ type: "new", d, index: choice })}>
            <Plus />
            发布文章
          </button>
        </>
      ) : tab !== "数据简介" ? (
        <div className="source">
          <small>{d.credit}</small>
          <div className="buttons">
            <a className="textlink" target="_blank" rel="noreferrer" href={d.page}>
              来源说明
              <ArrowUpRight />
            </a>
            <a className="textlink" target="_blank" rel="noreferrer" href={d.direct}>
              原始数据
              <ArrowUpRight />
            </a>
            <Clipboard value={location.href} cls="textlink" notify={notify}>
              档案链接
            </Clipboard>
          </div>
        </div>
      ) : (
        <div className="buttons profileLinks">
          <a className="textlink" target="_blank" rel="noopener noreferrer" href={d.direct}>
            原始数据
          </a>
          <Clipboard value={location.href} cls="textlink" notify={notify}>
            档案链接
          </Clipboard>
        </div>
      )}
    </div>
  );
}
