import { useState, useRef, useMemo, useEffect } from "react";
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Download, PenLine, Plus } from "lucide-react";
import { asset, isPages } from "../../lib/links";
import { literatureSearch, studyRelation } from "../../lib/profiles";
import { mission } from "../../lib/mission";
import { questions } from "../../lib/questions";
import { catalog, type Dataset } from "../../lib/catalog";
import { reading, tableFor } from "../../lib/plots";
import { placeOf, regionOf } from "../../lib/geography";
import { dataURL, download, num, useDetail, type Notify, type Pop } from "../client";
import { LocalMap } from "./AtlasView";
import { Clipboard, Plate, SaveButton } from "./Primitives";
import { Results } from "./ResultsList";
import { ArchiveChart } from "./ArchiveChart";

function Sources({ d }: { d: Dataset }) {
  return (
    <details className="folioFold">
      <summary>
        采集与来源 <ChevronDown />
      </summary>
      <div className="sourceText">
        <h4>{d.name}</h4>
        <p>{d.collection}</p>
        <p>{d.source}</p>
        <details className="backgroundText">
          <summary>
            背景资料 <ChevronDown />
          </summary>
          <p>{d.brief}</p>
          {reading[d.id]?.caption && <p>{d.caution}</p>}
        </details>
        <small>{d.credit}</small>
        <div className="buttons">
          <a className="textlink" target="_blank" rel="noreferrer" href={d.page}>
            来源说明 <ArrowUpRight />
          </a>
          <a className="textlink" target="_blank" rel="noreferrer" href={d.direct}>
            原始数据 <ArrowUpRight />
          </a>
        </div>
      </div>
    </details>
  );
}

function Papers({ d }: { d: Dataset }) {
  return (
    <section className="paperList">
      {d.studies.length === 0 && <p>暂未核实有论文使用这份数据。</p>}
      {d.studies.map((study) => (
        <article key={study.url}>
          <div className="paperCredit">
            <a href={study.url} target="_blank" rel="noopener noreferrer">
              {study.citation} <ArrowUpRight />
            </a>
            <span>{studyRelation(study.relation)}</span>
          </div>
          {study.status === "reviewed" ? (
            <>
              <p>{study.summary}</p>
              <p className="boundary">
                <strong>这份档案能验证什么</strong>
                {study.boundary}
              </p>
              {study.title && (
                <a className="citationTitle" href={study.url} target="_blank" rel="noreferrer">
                  {study.title}
                </a>
              )}
            </>
          ) : (
            <details className="pendingStudy">
              <summary>
                {study.status === "metadata" ? "已匹配题录，结论与数据关联待核对" : "文献与结论待核对"} · 查看草稿
              </summary>
              {study.title && <p>{study.title}</p>}
              <p>{study.summary}</p>
            </details>
          )}
        </article>
      ))}
      <a className="textlink" target="_blank" rel="noreferrer" href={literatureSearch(d)}>
        检索更多文献 <ArrowUpRight />
      </a>
    </section>
  );
}

function Records({ rows, d, notify }: { rows: string[][]; d: Dataset; notify: Notify }) {
  const [start, turn] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const end = Math.min(rows.length, start + 20);
  function jump(page: number) {
    if (body.current) body.current.scrollTop = 0;
    turn(page);
  }
  return (
    <section>
      <div className="tableInfo">
        <span>每行代表{d.rowUnit}</span>
        <code>{d.version}</code>
      </div>
      <div className="preview" ref={body} tabIndex={0} aria-label="档案数据表">
        <table>
          <thead>
            <tr>
              {d.fields.map((f, i) => (
                <th scope="col" key={f}>
                  {f}
                  <small>{d.units[i]}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, end).map((row, i) => (
              <tr key={start + i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pageStepper">
        <span aria-live="polite">
          {num(start + 1)} – {num(end)} / {num(rows.length)} 行
        </span>
        <button disabled={!start} aria-label="上一页" onClick={() => jump(start - 20)}>
          <ChevronLeft />
        </button>
        <button disabled={end >= rows.length} aria-label="下一页" onClick={() => jump(end)}>
          <ChevronRight />
        </button>
      </div>
      <div className="buttons">
        <a className="primary" download={d.id + ".csv"} href={asset(d.file)}>
          <Download />
          全表 CSV
        </a>
        {d.sampleRows < d.rows && (
          <a
            className="secondary"
            download={d.id + "-sample.csv"}
            href={isPages ? asset("/samples/" + d.id + "." + d.version + ".csv") : dataURL(d, "csv")}
          >
            样本 CSV · {num(d.sampleRows)} 行
          </a>
        )}
        <Clipboard cls="textlink" value={d.sha256} notify={notify}>
          SHA-256
        </Clipboard>
      </div>
      {d.sampleNote && <p className="hint">{d.sampleNote}</p>}
    </section>
  );
}

const tabs = ["概览", "数据表", "文献", "研究进度", "站内文章"] as const;
type Tab = (typeof tabs)[number];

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
  const note = reading[d.id];
  const [tab, setTab] = useState<Tab>(atlas ? "研究进度" : "概览");
  const [choice, choose] = useState(index);
  const [custom, write] = useState(false);
  const [question, edit] = useState("");
  const [rows, setRows] = useState<string[][]>();
  const [failed, fail] = useState(false),
    [retry, refresh] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const tasks = questions(d),
    task = tasks[choice];
  const { data, status } = useDetail<{ csv: string }>(dataURL(d));
  const md = useMemo(
    () => (data ? mission(d, data.csv, choice, custom ? question.trim() || null : undefined) : ""),
    [data, d, choice, question, custom],
  );
  useEffect(() => {
    const request = new AbortController();
    fail(false);
    // Draw and paginate the same pinned full table, never the Agent's downsampled CSV.
    fetch(asset(d.file), { signal: request.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const csv = await r.text();
        if (!request.signal.aborted) setRows(tableFor(d, csv));
      })
      .catch(() => {
        if (!request.signal.aborted) fail(true);
      });
    return () => request.abort();
  }, [d, retry]);
  function select(name: Tab) {
    setTab(name);
    root.current?.closest("dialog")?.scrollTo(0, 0);
  }
  const waiting = failed ? (
    <p className="tableWait">
      全表暂时无法读取。
      <button className="textlink" onClick={() => refresh(retry + 1)}>
        重试
      </button>
    </p>
  ) : (
    <div role="status" className="tableWait">
      读取数据中…
    </div>
  );
  const overview = tab === "概览";
  return (
    <div className="folio" ref={root}>
      <div className="folioBar">
        <div role="group" className="folioTabs" aria-label="档案内容">
          {tabs.map((name, i) => (
            <button key={name} aria-pressed={tab === name} aria-label={name} onClick={() => select(name)}>
              {i === 3 ? (
                <>
                  <span>研究</span>进度
                </>
              ) : i === 4 ? (
                <>
                  <span>站内</span>文章
                </>
              ) : (
                name
              )}
              {name === "文献" && d.studies.length > 0 && <sup>{d.studies.length}</sup>}
            </button>
          ))}
        </div>
        <SaveButton d={d} active={active} toggle={toggle} />
      </div>
      <div className={"folioTitle" + (overview ? "" : " shortTitle")}>
        <div className="folioKicker">
          <span>№ {String(catalog.indexOf(d) + 1).padStart(3, "0")}</span>
          <i />
          {d.group}
          {regionOf(d.id) !== "other" && (
            <>
              <em> / </em>
              {placeOf(d.id)}
            </>
          )}
        </div>
        <h2 id="modal-title" title={d.name}>
          {note?.title || d.name}
        </h2>
        <div className="folioFacts">
          <span>{d.period}</span>
          <span>{d.id === "moma" ? num(d.rows) + " 份入藏汇总" : d.coverage}</span>
        </div>
        {overview && (
          <>
            <div className="folioArt">
              <Plate d={d} />
            </div>
            <p className="folioLead">{note?.lead || d.brief}</p>
          </>
        )}
      </div>
      <div className="folioPage" key={tab}>
        {overview && (
          <div className="folioSpread">
            <div className="chartColumn">
              {rows && note ? <ArchiveChart rows={rows} d={d} /> : !rows ? waiting : <p>{d.collection}</p>}
              <p className="readingNote">{note?.caption || d.caution}</p>
            </div>
            <section className="askSection">
              <div className="askHeading">
                <span>{custom ? "我的问题" : task.label}</span>
                {!custom && (
                  <div className="pageStepper">
                    <button
                      aria-label="上一个问题"
                      onClick={() => choose((choice + tasks.length - 1) % tasks.length)}
                    >
                      <ChevronLeft />
                    </button>
                    <small>
                      {choice + 1} / {tasks.length}
                    </small>
                    <button aria-label="下一个问题" onClick={() => choose((choice + 1) % tasks.length)}>
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </div>
              {custom ? (
                <textarea
                  autoFocus
                  rows={3}
                  maxLength={500}
                  aria-label="自定义研究问题"
                  value={question}
                  onChange={(e) => edit(e.target.value)}
                  placeholder="写下你的问题，或留空让 Agent 自由探索"
                />
              ) : (
                <h3 aria-live="polite">
                  {task.question}
                </h3>
              )}
              <div className="askSwitch">
                <button onClick={() => write(!custom)}>
                  {custom ? <ChevronLeft /> : <PenLine />}
                  {custom ? "参考问题" : question ? "继续编辑" : "自己提问"}
                </button>
              </div>
              <div className="askActions">
                {md ? (
                  <Clipboard cls="primary" value={md} notify={notify}>
                    复制给 Agent
                  </Clipboard>
                ) : (
                  status
                )}
                <button
                  className="round"
                  title="下载任务包"
                  aria-label="下载任务包"
                  disabled={!md}
                  onClick={() => download(d.id + ".md", md, "text/markdown")}
                >
                  <Download />
                </button>
              </div>
              <details className="method" key={custom ? "custom" : choice}>
                <summary>
                  研究方法与任务包 <ChevronDown />
                </summary>
                <p>{custom ? "先确定比较范围和基准，再换一种口径复查结果。" : task.method}</p>
                <p>
                  {d.rows === d.sampleRows ? "含完整数据" : "含 " + num(d.sampleRows) + " 行样本及全表链接"}
                  、字段说明和写作要求。
                </p>
              </details>
              <button
                className="publishQuestion"
                onClick={() =>
                  open({ type: "new", d, ...(custom ? { question: question.trim() } : { index: choice }) })
                }
              >
                导入或撰写文章 <ArrowUpRight />
              </button>
            </section>
          </div>
        )}
        {tab === "数据表" && (rows ? <Records rows={rows} d={d} notify={notify} /> : waiting)}
        {tab === "文献" && <Papers d={d} />}
        {tab === "研究进度" && (
          <LocalMap
            ask={(q) => {
              edit(q);
              write(true);
              select("概览");
            }}
            d={d}
            choice={choice}
            choose={choose}
            open={open}
            start={() => {
              write(false);
              select("概览");
            }}
          />
        )}
        {tab === "站内文章" && (
          <>
            <Results dataset={d.id} open={open} />
            <button className="primary" onClick={() => open({ type: "new", d, index: choice })}>
              <Plus />
              发布文章
            </button>
          </>
        )}
      </div>
      <div className="folioEnd">
        <Sources d={d} />
        <div className="endActions">
          <Clipboard value={location.href} cls="textlink" notify={notify}>
            档案链接
          </Clipboard>
          {tab !== "数据表" && (
            <a className="textlink" download={d.id + ".csv"} href={asset(d.file)}>
              <Download />
              CSV
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
