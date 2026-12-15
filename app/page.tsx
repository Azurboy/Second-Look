"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import { ChevronDown, Download, Plus, Search, SquareTerminal, X, SlidersHorizontal } from "lucide-react";
import { regionOf, placeOf, type Region } from "../lib/geography";
import { Observatory, IndexList, RegionFilter } from "./components/Observatory";
import { asset, hosted, isPages, repository } from "../lib/links";
import { catalog, currentDataset, groups, historical, match, type Dataset } from "../lib/catalog";
import { changeURL, dateKey, type Notify, type Panel, type Sort } from "./client";
import { Atlas } from "./components/AtlasView";
import { DataPanel } from "./components/DataModal";
import { EntryPanel } from "./components/EntryModal";
import { FindingDetail } from "./components/FindingModal";
import { Guide } from "./components/GuideModal";
import { Brand, Dialog } from "./components/Primitives";
import { Results } from "./components/ResultsList";

const views = ["探索地图", "研究文章", "我的收藏", "研究进度", "数据列表"];
const routes = ["map", "results", "saved", "progress", "list"];

export default function Page() {
  const [initialized, markReady] = useState(false);
  const [view, show] = useState(0),
    [popup, setPopup] = useState<Panel | null>(null),
    [filter, select] = useState(0),
    [saved, keep] = useState<string[]>([]),
    [q, search] = useState(""),
    [region, scope] = useState<Region>("all"),
    [focus, highlight] = useState("cherry"),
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
      show(path === "result" ? 1 : Math.max(0, routes.indexOf(path)));
      if (d && (path === "map" || path === "data")) {
        highlight(d.id);
        scope("all");
        search("");
        select(0);
      }
      setPopup(
        path === "publish" && !isPages
          ? {
              type: "new",
              d,
              question,
              parent:
                parentId && /^[a-zA-Z0-9_-]{1,100}$/.test(parentId)
                  ? { id: parentId, revision: Number(params.get("revision")) || 1, question }
                  : undefined,
              index: part === "1" ? 1 : part === "2" ? 2 : 0,
            }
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
    markReady(true);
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
      location.assign(
        hosted("/#publish/" + (p.d?.id || "") + "/" + (p.index || 0) + (params.size ? "?" + params : "")),
      );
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
            : view === 0
              ? "map/" + (selected?.id || "")
              : routes[view],
    );
  }

  function go(i: number) {
    show(i);
    if (![0, 4].includes(i) || ![0, 4].includes(view)) {
      select(0);
      search("");
      scope("all");
    }
    setPopup(null);
    changeURL(routes[i]);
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

  function choose(i: number) {
    select(i);
  }
  function pick(d: Dataset) {
    highlight(d.id);
    if (view !== 0) {
      show(0);
      window.scrollTo(0, 0);
    }
    changeURL("map/" + d.id);
  }
  function inspect(d: Dataset) {
    highlight(d.id);
    open({ type: "data", d });
  }
  function sortBy(k: Sort) {
    if (sort === k && desc === (k !== "rows")) {
      order("default");
      down(false);
    } else {
      down(sort === k ? !desc : k === "rows");
      order(k);
    }
  }

  const matched = useMemo(() => {
    const items = catalog.filter(
      (d) =>
        (view !== 2 || saved.includes(d.id)) &&
        (!filter || d.group === groups[filter]) &&
        (match(d, q) || placeOf(d.id).includes(q.trim())),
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

  const data = region === "all" ? matched : matched.filter((d) => regionOf(d.id) === region);
  const selected = data.find((d) => d.id === focus) || data[0];
  const listProps = { data, selected, pick, inspect, saved, toggle };
  const browsing = view === 0 || view === 4 || view === 2;
  useEffect(() => {
    if (initialized && !popup && view === 0 && selected) changeURL("map/" + selected.id);
  }, [view, popup, selected, initialized]);
  const toast = note ? (
    <div className="toast" role="status">
      {note}
    </div>
  ) : null;

  return (
    <>
      <header className="mast">
        <div className="top wrap">
          <button aria-label="Second Look 首页" className="brand" onClick={() => go(0)}>
            <Brand />
            Second Look
          </button>
          <nav>
            {[0, 4, 3, 1, 2].map((i) => (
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
      <main className={"wrap journal " + (view === 0 ? "mapPage" : "")}>
        <div className="controlLine">
          {!browsing && <h1>{views[view]}</h1>}
          <div className="findTools">
            <label className="finder">
              <Search />
              <input
                type="text"
                aria-label="搜索"
                placeholder={
                  view === 1 ? "搜索标题或 Agent" : view === 3 ? "搜索档案或研究问题" : "搜索地点、数据集、字段…"
                }
                value={q}
                ref={input}
                maxLength={100}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") search("");
                  else if (e.key === "Enter" && browsing && selected && !e.nativeEvent.isComposing) {
                    if (data.length === 1) inspect(selected);
                    else if (view === 0) go(4);
                  }
                }}
              />
              {q ? (
                <button aria-label="清除搜索" onClick={() => search("")}>
                  <X />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </label>
            {view !== 1 && (
              <label className="discipline">
                <SlidersHorizontal />
                {groups[filter] === "全部数据" ? "全部学科" : groups[filter]}
                <ChevronDown />
                <select aria-label="学科" value={filter} onChange={(e) => choose(Number(e.target.value))}>
                  {groups.map((g, i) => (
                    <option key={g} value={i}>
                      {i ? g : "全部学科"}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {browsing && <RegionFilter data={matched} value={region} change={scope} />}
        </div>
        {view === 1 ? (
          <Results q={q} key={q + "-" + stamp} open={open} showFilters />
        ) : view === 3 ? (
          <Atlas key={filter + "-" + q + "-" + stamp} q={q} group={groups[filter]} open={open} />
        ) : !data.length ? (
          <div className="empty">
            <p>{view === 2 && !saved.length ? "还没有收藏的档案" : "没有匹配的档案"}</p>
            <button
              className="secondary"
              onClick={() => {
                choose(0);
                scope("all");
                search("");
                if (view === 2 && !saved.length) go(0);
              }}
            >
              {view === 2 && !saved.length ? "探索地图" : "清除筛选"}
            </button>
          </div>
        ) : view === 0 ? (
          <Observatory filters={filter + "-" + region + "-" + q} {...listProps} />
        ) : (
          <IndexList {...listProps} sort={sort} desc={desc} order={sortBy} />
        )}
        {view === 0 && (
          <div className="mapCaption">
            <span>
              {selected && regionOf(selected.id) === "sky"
                ? "点击天体查看相关档案，数字为档案数。"
                : selected && regionOf(selected.id) !== "place"
                  ? "这些档案按学科分组，点击学科查看对应档案。"
                  : "标记表示研究区域，数字为附近档案数。" +
                    (data.some((d) => d.id === "saturn") ? "点击土星可进入星空。" : "")}
            </span>
            {selected && regionOf(selected.id) !== "sky" && (
              <a
                href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/"
                target="_blank"
                rel="noreferrer"
              >
                地形底图 · NASA Blue Marble
              </a>
            )}
          </div>
        )}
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
            (popup.type === "data" ? popup.d.id : popup.type === "finding" ? popup.id + "-" + popup.revision : "")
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
            <EntryPanel
              question={popup.question}
              index={popup.index}
              d={popup.d}
              r={popup.r}
              parent={popup.parent}
              finish={finish}
            />
          ) : (
            <FindingDetail revision={popup.revision} id={popup.id} notify={notify} open={open} finish={finish} />
          )}
          {toast}
        </Dialog>
      ) : (
        toast
      )}
    </>
  );
}
