"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CloudSun,
  Cpu,
  Download,
  Earth,
  Landmark,
  Layers3,
  LayoutGrid,
  Leaf,
  List,
  Palette,
  Plus,
  ScrollText,
  Search,
  Shuffle,
  SquareTerminal,
  Telescope,
  TrainFront,
  Trophy,
  Users,
  Waves,
  Wheat,
  X,
} from "lucide-react";
import { asset, hosted, isPages, repository } from "../lib/links";
import { catalog, currentDataset, groupCounts, groups, historical, lookup, match, type Dataset } from "../lib/catalog";
import { changeURL, dateKey, num, type Notify, type Panel, type Sort } from "./client";
import { studyRelation } from "../lib/profiles";
import { Atlas } from "./components/AtlasView";
import { DataPanel } from "./components/DataModal";
import { EntryPanel } from "./components/EntryModal";
import { FindingDetail } from "./components/FindingModal";
import { Guide } from "./components/GuideModal";
import { Brand, Dialog, Plate, SaveButton, Spark } from "./components/Primitives";
import { Results } from "./components/ResultsList";

const views = ["数据目录", "研究文章", "我的收藏", "探索地图"];
const icons = [
  Layers3,
  Leaf,
  Telescope,
  Earth,
  Waves,
  CloudSun,
  Wheat,
  Users,
  Landmark,
  BookOpen,
  Cpu,
  TrainFront,
  ChartNoAxesCombined,
  Palette,
  ScrollText,
  Trophy,
];

export default function Page() {
  const [view, show] = useState(0),
    [popup, setPopup] = useState<Panel | null>(null),
    [filter, select] = useState(0),
    [saved, keep] = useState<string[]>([]),
    [q, search] = useState(""),
    [grid, display] = useState(false),
    [limit, extend] = useState(30),
    [sort, order] = useState<Sort>("default"),
    [desc, down] = useState(false),
    [note, announce] = useState(""),
    [stamp, refresh] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    input = useRef<HTMLInputElement>(null);

  const notify: Notify = (s) => {
    if (timer.current) clearTimeout(timer.current);
    announce(s);
    timer.current = setTimeout(() => announce(""), 2400);
  };

  useEffect(() => {
    try {
      const old = JSON.parse(localStorage.getItem("sl-collection") || "[]");
      if (Array.isArray(old)) keep([...new Set(old.flatMap((k) => currentDataset(k)?.id || []))]);
      display(localStorage.getItem("sl-view") === "grid");
    } catch {}
    function read() {
      const [route, query] = location.hash.slice(1).split("?");
      const [path, id, part] = route.split("/");
      const params = new URLSearchParams(query);
      const parentId = params.get("parent");
      const question = params.get("question")?.slice(0, 500);
      const d = currentDataset(id);
      if (path === "data" && d && historical(id)) {
        notify("这份档案已合并到「" + d.name + "」");
        changeURL("data/" + d.id);
      }
      show(path === "result" || path === "results" ? 1 : path === "saved" ? 2 : path === "map" ? 3 : 0);
      setPopup(
        path === "publish" && !isPages
          ? { type: "new", d, question,
              parent: parentId && /^[a-zA-Z0-9_-]{1,100}$/.test(parentId)
                ? { id: parentId, revision: Number(params.get("revision")) || 1, question } : undefined,
              index: part === "1" ? 1 : part === "2" ? 2 : 0 }
          : path === "data" && d
            ? { type: "data", d, index: part === "1" ? 1 : part === "2" ? 2 : 0 }
            : path === "result" && id
              ? { type: "finding", id, revision: Number(part) || undefined }
              : path === "guide"
                ? { type: "guide" }
                : null,
      );
    }
    function keys(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !document.querySelector("dialog[open]") &&
        document.activeElement !== input.current
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    read();
    window.addEventListener("hashchange", read);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("hashchange", read);
      window.removeEventListener("keydown", keys);
    };
  }, []);

  function open(p: Panel | null) {
    if (isPages && p?.type === "new") {
      const params = new URLSearchParams();
      const question = p.question || p.parent?.question;
      if (question) params.set("question", question);
      if (p.parent) {
        params.set("parent", p.parent.id);
        params.set("revision", String(p.parent.revision));
      }
      location.assign(hosted("/#publish/" + (p.d?.id || "") + "/" + (p.index || 0) + (params.size ? "?" + params : "")));
      return;
    }
    setPopup(p);
    changeURL(
      p?.type === "data"
        ? "data/" + p.d.id + (p.index ? "/" + p.index : "")
        : p?.type === "guide"
          ? "guide"
          : p?.type === "finding"
            ? "result/" + p.id + (p.revision ? "/" + p.revision : "")
            : ["", "results", "saved", "map"][view],
    );
  }

  function go(i: number) {
    show(i);
    select(0);
    search("");
    extend(30);
    setPopup(null);
    changeURL(["", "results", "saved", "map"][i]);
    window.scrollTo(0, 0);
  }

  function finish(id?: string) {
    go(1);
    refresh(stamp + 1);
    if (id) open({ type: "finding", id });
    notify(id ? "已公开发布" : "已撤下文章");
  }

  function toggle(d: Dataset) {
    const ids = saved.includes(d.id) ? saved.filter((k) => k !== d.id) : [...saved, d.id];
    keep(ids);
    try {
      localStorage.setItem("sl-collection", JSON.stringify(ids));
    } catch {
      notify("收藏只在本次浏览时有效");
    }
  }

  function mode(isGrid: boolean) {
    display(isGrid);
    try {
      localStorage.setItem("sl-view", isGrid ? "grid" : "list");
    } catch {}
  }

  function choose(i: number) {
    select(i);
    extend(30);
    window.scrollTo(0, 0);
  }

  function sortBy(k: Sort) {
    if (sort === k && desc === (k !== "rows")) {
      order("default");
      down(false);
    } else {
      down(sort === k ? !desc : k === "rows");
      order(k);
    }
    extend(30);
  }

  const data = useMemo(() => {
    const items = catalog.filter(
      (d) => (view !== 2 || saved.includes(d.id)) && (!filter || d.group === groups[filter]) && match(d, q),
    );
    if (sort !== "default")
      items.sort(
        (a, b) =>
          (desc ? -1 : 1) *
          (sort === "period"
            ? dateKey(a) - dateKey(b)
            : sort === "rows"
              ? a.rows - b.rows
              : a[sort].localeCompare(b[sort], "zh-CN")),
      );
    return items;
  }, [view, filter, saved, q, sort, desc]);

  const counts =
    view === 2
      ? groups.map((group, i) => (i ? saved.filter((k) => lookup(k)?.group === group).length : saved.length))
      : groupCounts;

  function random() {
    if (data.length) open({ type: "data", d: data[Math.floor(Math.random() * data.length)] });
  }

  function sortButton(k: Sort, title: string) {
    return (
      <button onClick={() => sortBy(k)} title={"按" + title + "排序"} className={sort === k ? "sorted" : ""}>
        {title}
        {sort === k ? desc ? <ArrowDown /> : <ArrowUp /> : k === "rows" ? <ArrowUpDown /> : null}
      </button>
    );
  }

  const toast = note ? (
    <div className="toast" role="status">
      {note}
    </div>
  ) : null;

  return (
    <>
      <header>
        <div className="top wrap">
          <button aria-label="Second Look 首页" className="brand" onClick={() => go(0)}>
            <Brand />
            Second Look
          </button>
          <nav>
            {[0, 3, 1, 2].map((i) => (
              <button key={i} onClick={() => go(i)} aria-current={i === view ? "page" : undefined}>
                {views[i]}
              </button>
            ))}
          </nav>
          <div className="topActions">
            <a
              className="repoLink"
              href={repository}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub · Second Look 源码"
              title="GitHub · Azurboy/Second-Look"
            >
              <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.39l-.01-1.49c-2.23.48-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.65-.89-3.65-3.96 0-.88.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.08-1.88 3.75-3.66 3.95.29.25.54.73.54 1.48l-.01 2.2c0 .22.15.46.55.39A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
              </svg>
              <span>GitHub</span>
            </a>
            <button className="guide" onClick={() => open({ type: "guide" })}>
              <SquareTerminal />
              Agent<span>接入</span>
            </button>
            <button className="primary" onClick={() => open({ type: "new" })}>
              <Plus />
              发布文章
            </button>
          </div>
        </div>
      </header>
      <main className={"wrap " + (view === 1 ? "resultsView" : "")}>
        {view !== 1 && (
          <aside>
            <div className="sectionHead">分类</div>
            <div className="categories">
              {groups.map((g, i) => {
                const Icon = icons[i];
                return (
                  <button aria-pressed={filter === i} onClick={() => choose(i)} key={g}>
                    <Icon />
                    {g}
                    <span>{counts[i]}</span>
                  </button>
                );
              })}
            </div>
            <button className="random" onClick={random} disabled={!data.length}>
              <Shuffle />
              随机探索
            </button>
          </aside>
        )}
        <section className="content">
          <div className="toolbar">
            <h1>
              {view === 1 ? (
                "研究文章"
              ) : view === 2 && !filter ? (
                "我的收藏"
              ) : view === 3 && !filter ? (
                "探索地图"
              ) : filter ? (
                groups[filter]
              ) : (
                <span className="motto">What have we missed?</span>
              )}
              {view !== 1 && (
                <>
                  <sup>{data.length}</sup>
                  <span className="categoryPicker">
                    <ChevronDown />
                    <select aria-label="分类" value={filter} onChange={(e) => choose(+e.target.value)}>
                      {groups.map((g, i) => (
                        <option value={i} key={g}>
                          {g}　{counts[i]}
                        </option>
                      ))}
                    </select>
                  </span>
                </>
              )}
            </h1>
            <div className="tools">
              <label className="search">
                <Search />
                <input
                  aria-label="搜索"
                  placeholder={view === 1 ? "搜索标题或 Agent" : "搜索数据集、描述、字段、论文…"}
                  ref={input}
                  value={q}
                  maxLength={100}
                  onChange={(e) => {
                    search(e.target.value);
                    extend(30);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") search("");
                  }}
                />
                {q ? (
                  <button onClick={() => search("")} aria-label="清除搜索">
                    <X />
                  </button>
                ) : (
                  <kbd>/</kbd>
                )}
              </label>
              {view !== 1 && (
                <>
                  <button
                    className="mobileRandom icon"
                    title="随机探索"
                    disabled={!data.length}
                    onClick={random}
                  >
                    <Shuffle />
                  </button>
                  {view !== 3 && (
                    <div className="switch">
                      {[List, LayoutGrid].map((Icon, i) => (
                        <button
                          key={i}
                          aria-label={i ? "双列卡片" : "单列卡片"}
                          title={i ? "双列卡片" : "单列卡片"}
                          onClick={() => mode(!!i)}
                          aria-pressed={grid === !!i}
                        >
                          <Icon />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
          {view === 1 ? (
            <Results q={q} key={q + "-" + stamp} open={open} showFilters />
          ) : view === 3 ? (
            <Atlas key={filter + "-" + q + "-" + stamp} q={q} group={groups[filter]} open={open} />
          ) : (
            <>
              <div className="catalogBar">
                <span className="catalogLegend">数据集描述与原始字段 · 浏览数据背景，由你自己提出问题</span>
                <div className="sortGroup" role="group" aria-label="排序方式">
                  {sort !== "default" && (
                    <button
                      className="resetSort"
                      onClick={() => {
                        order("default");
                        down(false);
                        extend(30);
                      }}
                    >
                      默认
                    </button>
                  )}
                  {sortButton("name", "名称")}
                  {sortButton("org", "来源")}
                  {sortButton("period", "时间范围")}
                  {sortButton("rows", "规模")}
                </div>
                <div className="mobileSort">
                  <div className="select">
                    <select aria-label="排序" value={sort} onChange={(e) => sortBy(e.target.value as Sort)}>
                      {["默认排序", "按名称", "按来源", "按起始年份", "按表格行数"].map((v, i) => (
                        <option key={v} value={["default", "name", "org", "period", "rows"][i]}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                </div>
              </div>
              <div className={grid ? "cardGrid" : "cardStack"}>
                {data.slice(0, limit).map((d) => {
                  const cleanBrief = d.brief.replace(/\s*任务包沿记录顺序等距抽样。$/, "");
                  const shortSource = d.source.split(" · ")[0];
                  const maxChips = grid ? 5 : 7;
                  const shownFields = d.fields.slice(0, maxChips);
                  const extraCols = d.fields.length - shownFields.length;
                  const leadStudy = d.studies.find(s => s.status === "reviewed") || d.studies[0];
                  return (
                    <article key={d.id} className="dataCard">
                      <div className="cardTop">
                        <button
                          className="cardTrigger"
                          title={d.coverage + " · 每行代表" + d.rowUnit}
                          onClick={() => open({ type: "data", d })}
                        >
                          <Plate d={d} />
                          <span className="cardHeading">
                            <span className="cardTitle">{d.name}</span>
                            <span className="cardMeta">
                              <em className="groupBadge">{d.group}</em>
                              <span>{shortSource}</span>
                              <span className="tabular">{d.period}</span>
                              <span className="tabular">
                                {d.coverage} · {num(d.rows)} 行 × {d.fields.length} 列
                              </span>
                            </span>
                          </span>
                        </button>
                        <div className="cardAside">
                          <Spark d={d} />
                          <SaveButton d={d} active={saved.includes(d.id)} toggle={() => toggle(d)} />
                        </div>
                      </div>
                      <div className="cardBody">
                        <p className="cardDesc">{cleanBrief}</p>
                      </div>
                      <div className="cardFoot">
                        <div className="cardFields">
                          <span className="footLabel">字段</span>
                          {shownFields.map((f, idx) => (
                            <span key={f} className="miniField" title={f + " · " + d.units[idx]}>
                              <code>{f}</code>
                            </span>
                          ))}
                          {extraCols > 0 && <span className="moreFields">+{extraCols} 列</span>}
                        </div>
                        {leadStudy && (
                          <div className="cardStudy">
                            <span className="studyBadge">
                              {studyRelation(leadStudy.relation)}{d.studies.length > 1 ? " · " + d.studies.length + " 篇" : ""}
                            </span>
                            <p className="studyLine">
                              <strong>{leadStudy.citation} </strong>
                              {leadStudy.status === "reviewed" ? leadStudy.summary :
                                <><span className="pendingStudy">结论待核对</span> {leadStudy.title || "打开档案查看文献线索"}</>}
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              {data.length > limit && (
                <button className="secondary more" onClick={() => extend(limit + 30)}>
                  加载更多
                  <ChevronDown />
                </button>
              )}
              {!data.length && (
                <div className="empty">
                  <p>{view === 2 && !saved.length ? "还没有收藏的数据集" : "没有匹配的数据集"}</p>
                  <button
                    className="secondary"
                    onClick={() => {
                      choose(0);
                      search("");
                      if (view === 2 && !saved.length) go(0);
                    }}
                  >
                    {view === 2 && !saved.length ? "浏览目录" : "清除筛选"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
      <footer className="wrap">
        <a href={repository} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
        <a href={repository + "/blob/main/CONTRIBUTING.md"} target="_blank" rel="noopener noreferrer">
          参与贡献
        </a>
        <a href={asset("/README.md")} target="_blank" rel="noreferrer">
          项目说明
        </a>
        <a href={asset("/SKILL.md")} target="_blank" rel="noreferrer">
          Agent Skill
        </a>
        <a href={hosted("/api/feed")} target="_blank" rel="noreferrer">
          文章订阅
        </a>
        <a href={hosted("/second-look-source.zip")} download>
          下载源码 <Download />
        </a>
      </footer>
      {popup ? (
        <Dialog
          key={
            popup.type +
            (popup.type === "data"
              ? popup.d.id
              : popup.type === "finding"
                ? popup.id + "-" + popup.revision
                : "")
          }
          close={() => open(null)}
          small={popup.type === "guide"}
        >
          {popup.type === "data" ? (
            <DataPanel
              d={popup.d}
              index={popup.index}
              atlas={popup.atlas}
              toggle={() => toggle(popup.d)}
              active={saved.includes(popup.d.id)}
              open={open}
              notify={notify}
            />
          ) : popup.type === "guide" ? (
            <Guide notify={notify} open={open} />
          ) : popup.type === "new" ? (
            <EntryPanel question={popup.question} index={popup.index} d={popup.d} r={popup.r} parent={popup.parent} finish={finish} />
          ) : (
            <FindingDetail
              revision={popup.revision}
              id={popup.id}
              notify={notify}
              open={open}
              finish={finish}
            />
          )}
          {toast}
        </Dialog>
      ) : (
        toast
      )}
    </>
  );
}
