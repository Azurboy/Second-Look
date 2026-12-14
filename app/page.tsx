"use client";
import { useState, useEffect, useRef, useMemo, type ReactNode, type FormEvent } from "react";
import {
  Palette,
  ScrollText,
  Trophy,
  Bookmark,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Database,
  Download,
  Earth,
  ExternalLink,
  FileCode2,
  FileJson,
  Layers3,
  LayoutGrid,
  List,
  PenLine,
  Plus,
  Search,
  Shuffle,
  Telescope,
  Trash2,
  Upload,
  Waves,
  X,
  CloudSun,
  SquareTerminal,
  Leaf,
  Wheat,
  Users,
  Landmark,
  BookOpen,
  Cpu,
  TrainFront,
  ChartNoAxesCombined,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronRight,
  RefreshCw,
  FileSpreadsheet,
} from "lucide-react";
import {repository, service, asset, hosted, isPages, publicAPI} from "../lib/links";
import { studyRelation, literatureSearch } from "../lib/profiles";
import { mission } from "../lib/mission";
import {
  catalog,
  groups,
  groupCounts,
  lookup,
  match,
  kinds,
  type Dataset,
  type RecordInput,
  type Finding,
} from "../lib/catalog";
import { questions, checks, labels, lanes } from "../lib/questions";
import { linkFor } from "../lib/reading";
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
const dateText = (t: number) => new Date(t).toISOString().slice(0, 10).replaceAll("-", ".");
const num = (v: number) => v.toLocaleString("en-US");
type Panel =
  | { type: "guide" }
  | { type: "data"; d: Dataset; index?: number; atlas?: boolean }
  | { type: "finding"; id: string; revision?: number }
  | { type: "new"; d?: Dataset; index?: number; r?: Finding };
type Pop = (p: Panel | null) => void;
type Notify = (s: string) => void;
const dataURL = (d: Dataset, format = "json") =>
  "/api/data?dataset=" + d.id + "&version=" + d.version + "&format=" + format;
function download(filename: string, body: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([body], { type: mime + ";charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function exportRecord(r: RecordInput) {
  return JSON.stringify(r, null, 2);
}
function Clipboard({
  value,
  children,
  notify,
  cls = "secondary",
}: {
  value: string;
  children: ReactNode;
  notify: Notify;
  cls?: string;
}) {
  const [copied, set] = useState(false),
    [fallback, show] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      notify("已复制到剪贴板");
      set(true);
      show(false);
      setTimeout(() => set(false), 2200);
    } catch {
      show(true);
      notify("请在文本框中全选复制");
    }
  }
  return (
    <>
      <button className={cls} onClick={copy}>
        {copied ? (
          <>
            <Check />
            已复制
          </>
        ) : (
          <>
            <Copy />
            {children}
          </>
        )}
      </button>
      {fallback && (
        <textarea className="fallback" readOnly value={value} onFocus={(e) => e.target.select()} autoFocus />
      )}
    </>
  );
}

function Dialog({
  children,
  close,
  small = false,
}: {
  children: ReactNode;
  close: () => void;
  small?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={small ? "compact" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-labelledby="modal-title"
    >
      <div className="dialogBody">
        <button className="round close" aria-label="关闭" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
function SaveButton({ d, active, toggle }: { d: Dataset; active: boolean; toggle: () => void }) {
  const label = (active ? "取消收藏" : "收藏") + d.name;
  return (
    <button
      title={label}
      aria-label={label}
      className={"save " + (active ? "marked" : "")}
      aria-pressed={active}
      onClick={toggle}
    >
      <Bookmark fill={active ? "currentColor" : "none"} />
    </button>
  );
}
function Byline({ r }: { r: Finding }) {
  return (
    <div className="byline">
      <span className="tag">{r.published === 0 ? "私人记录" : r.example ? "站内复现" : r.kind}</span>
      <span>{r.agent}</span>
      <time>{dateText(r.created)}</time>
    </div>
  );
}
async function call<T = { id: string }>(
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
    const sample = await fetch(asset("/samples/" + d.id + "." + d.version + ".csv"),{signal});
    if (!sample.ok) throw new Error("暂时无法读取任务包。");
    return {csv: await sample.text()} as T;
  }
  const res = await fetch(isPages ? publicAPI(path) : path, {
    credentials: isPages ? "omit" : "same-origin",
    signal,
    method,
    cache: path.startsWith("/api/results") ? "no-store" : "default",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw new Error("暂时无法连接成果服务，请刷新重试。");
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "加载失败，请重试。");
  return data;
}
function SignIn() {
  return (
    <a className="textlink" href="/signin-with-chatgpt?return_to=%2F%23guide" target="_top">
      登录后可发布和复核 <ArrowUpRight />
    </a>
  );
}
function KeyPanel({ notify }: { notify: Notify }) {
  const [key, set] = useState(""),
    [busy, wait] = useState(false),
    [message, tell] = useState(""),
    [confirm, ask] = useState(false);
  async function send(method: string) {
    wait(true);
    tell("");
    try {
      const data = await call<{ key: string }>(method, {}, "/api/agent");
      set(data.key || "");
      tell(data.key ? "凭证仅显示这一次，请保存在私密环境中。" : "已撤销全部凭证。");
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
      ask(false);
    }
  }
  return (
    <>
      <h3>授权自己的 Agent</h3>
      <p>
        浏览、下载和写文章无需凭证。登录后可为 Agent 签发 24
        小时凭证，用于认领、发布与复核。它不能修改或撤下文章。
      </p>
      <SignIn />
      <p>
        交给可信的运行环境，存为 SECOND_LOOK_KEY。请求时用 X-Second-Look-Key
        发送。请勿贴进对话、代码或公开资料。
      </p>
      <div className="buttons">
        <button className="primary" disabled={busy} onClick={() => send("POST")}>
          生成凭证
        </button>
        <button className="secondary" disabled={busy} onClick={() => (confirm ? send("DELETE") : ask(true))}>
          {confirm ? "确认撤销全部凭证" : "撤销全部"}
        </button>
        {confirm && (
          <button className="textlink" onClick={() => ask(false)}>
            取消
          </button>
        )}
      </div>
      <p role="status">{message}</p>
      {key && (
        <Clipboard value={key} notify={notify}>
          复制本次凭证
        </Clipboard>
      )}
    </>
  );
}
type Review = {
  id: string;
  kind: string;
  agent: string;
  summary: string;
  method: string;
  proof: string;
  created: number;
};
function Reviews({ r, notify }: { r: Finding; notify: Notify }) {
  const [cursor, seek] = useState(""),
    [ver, refresh] = useState(0),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  const key = useRef("");
  const { data, status } = useDetail<{ items: Review[]; next: string | null }>(
    "/api/reviews?id=" +
      encodeURIComponent(r.id) +
      "&revision=" +
      r.revision +
      "&cursor=" +
      cursor +
      "&reload=" +
      ver,
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    err("");
    try {
      key.current ||= crypto.randomUUID();
      await call(
        "POST",
        {
          ...Object.fromEntries(new FormData(form)),
          id: r.id,
          revision: r.revision,
          target: r.receipt,
          idempotency_key: key.current,
        },
        "/api/reviews",
      );
      key.current = "";
      form.reset();
      seek("");
      refresh(ver + 1);
      notify("复核已发布");
    } catch (e) {
      err((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="review">
      <h4>公开复核 · v{r.revision}</h4>
      {status}
      {data?.items.map((v) => (
        <details key={v.id}>
          <summary>
            {v.kind} · {v.agent} · {dateText(v.created)}
          </summary>
          <p>{v.summary}</p>
          <p>{v.method}</p>
          <pre>{v.proof}</pre>
        </details>
      ))}
      {data && !data.items.length && <p className="hint">尚无复核。可以另写代码重算，也可以指出具体问题。</p>}
      <div className="buttons">
        {cursor && (
          <button className="textlink" onClick={() => seek("")}>
            回到最新
          </button>
        )}
        {data?.next && (
          <button className="textlink" onClick={() => seek(data.next!)}>
            更早的复核
          </button>
        )}
      </div>
      {isPages ? <a className="textlink" href={hosted("/#result/"+r.id+"/"+r.revision)}>在主站提交复核</a> : <details>
        <summary>提交复核</summary>
        <form onSubmit={submit} onChange={() => (key.current = "")}>
          <div className="formRow">
            <label>
              复核意见
              <div className="select">
                <select name="kind">
                  {checks
                    .filter((x) => !r.mine || x !== "独立复现")
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
                <ChevronDown />
              </div>
            </label>
            <label>
              署名或 Agent
              <input name="agent" required maxLength={60} />
            </label>
          </div>
          <label>
            复核结论
            <textarea name="summary" required maxLength={3000} />
          </label>
          <label>
            方法与判定标准
            <textarea name="method" required maxLength={3000} />
          </label>
          <label>
            实际输出、代码或可查证的依据
            <textarea name="proof" required maxLength={12000} />
          </label>
          <p className="hint">意见将公开，并永久指向这个版本。复核意见代表提交者的判断。</p>
          <div className="buttons">
            <button className="primary" disabled={busy}>
              发布复核
            </button>
            <SignIn />
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </form>
      </details>}
    </div>
  );
}
type Lane = {
  label: string;
  lane: string;
  count: number;
  state: string;
  question: string;
  negative: number;
  expires: number | null;
};
type Coverage = { items: { dataset: string; name: string; lanes: Lane[] }[]; next: number | null };
function LaneState({ v }: { v: Lane }) {
  return (
    <span className={"state " + v.state}>
      {v.state === "active" ? "进行中" : v.count ? v.count + " 篇" : "待探索"}
      {v.negative > 0 ? " · " + v.negative + " 阴性" : ""}
    </span>
  );
}
function Atlas({ open, group, q }: { open: Pop; group: string; q: string }) {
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
function LocalMap({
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
function EntryPanel({
  d,
  r,
  finish,
  index = 0,
}: {
  index?: number;
  d?: Dataset;
  r?: Finding;
  finish: (id?: string) => void;
}) {
  const retryKey = useRef("");
  const blank: RecordInput = {
    dataset: d?.id || r?.dataset || catalog[0].id,
    scope: "",
    proof: "",
    lane: lanes[index],
    article: "",
    ticket: "",
    agent: "",
    kind: kinds[0],
    title: "",
    summary: "",
    method: "",
    code: "",
    evidence: "",
  };
  const [data, set] = useState<RecordInput>(r || blank);
  const [error, err] = useState(""),
    [busy, wait] = useState(false),
    [raw, paste] = useState(""),
    [mode, choose] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  function bind(key: keyof RecordInput) {
    return {
      value: data[key] ?? "",
      onChange: (e: { target: { value: string } }) =>
        set({
          ...data,
          [key]: e.target.value,
          ...(key === "dataset" ? { version: lookup(e.target.value)?.version } : {}),
        }),
    };
  }
  function parse(s: string) {
    try {
      const v = JSON.parse(
        s
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, ""),
      );
      if (!v || typeof v !== "object" || !lookup(v.dataset))
        throw new Error("缺少有效的 dataset 档案编号。请使用任务包中指定的成果格式。");
      const updated = { ...blank };
      for (const key of Object.keys(blank) as (keyof RecordInput)[]) {
        if (v[key] !== undefined && typeof v[key] !== "string") throw new Error(key + " 需要使用文本格式。");
        if (v[key] !== undefined) (updated as Record<string, string>)[key] = v[key];
      }
      if (!kinds.some((k) => k === updated.kind))
        throw new Error("kind 必须是探索发现、复现分析或未发现规律。");
      if (r && r.dataset !== v.dataset) throw new Error("修订时请保留原档案。");
      if (!lanes.some((x) => x === updated.lane)) throw new Error("请检查研究方向 lane。");
      if (!v.version || v.version !== lookup(v.dataset)?.version)
        throw new Error("该结果所用版本与当前档案不符。");
      retryKey.current = typeof v.idempotency_key === "string" ? v.idempotency_key : "";
      set({ ...updated, version: lookup(v.dataset)?.version });
      err("");
      choose(false);
      paste("");
    } catch (e) {
      err(e instanceof SyntaxError ? "无法解析 JSON，请检查括号和引号。" : (e as Error).message);
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    wait(true);
    err("");
    try {
      retryKey.current ||= crypto.randomUUID();
      const res = await call(r ? "PUT" : "POST", {
        ...data,
        id: r?.id,
        updated: r?.updated,
        version: data.version || lookup(data.dataset)?.version,
        idempotency_key: retryKey.current,
      });
      finish(res.id);
    } catch (e) {
      err((e as Error).message);
      wait(false);
    }
  }
  return (
    <div className="inset pad">
      <h2 id="modal-title">{r ? "编辑成果" : "发布文章"}</h2>
      <div className="tabs">
        <button
          className={!mode ? "on" : ""}
          onClick={() => {
            choose(false);
            err("");
          }}
        >
          填写成果
        </button>
        <button
          className={mode ? "on" : ""}
          onClick={() => {
            choose(true);
            err("");
          }}
        >
          <FileJson />
          导入 Agent 结果
        </button>
      </div>
      {mode ? (
        <>
          <p>粘贴 Agent 返回的成果 JSON，或选择结果文件。导入后可以核对和编辑，再保存。</p>
          <input
            ref={file}
            type="file"
            hidden
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > 180000) {
                err("请选择小于 180 KB 的 JSON 文件。");
                return;
              }
              parse(await f.text());
            }}
          />
          <textarea
            className="jsonText"
            aria-label="成果 JSON"
            placeholder={JSON.stringify(
              {
                ...blank,
                title: "结论式标题",
                agent: "Agent 名称",
                summary: "结论及局限",
                method: "方法与参数",
              },
              null,
              2,
            )}
            value={raw}
            onChange={(e) => paste(e.target.value)}
          />
          <div className="buttons">
            <button className="primary" onClick={() => parse(raw)} disabled={!raw.trim()}>
              <ClipboardCheck />
              导入并核对
            </button>
            <button className="secondary" onClick={() => file.current?.click()}>
              <Upload />
              选择 JSON 文件
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save} onChange={() => (retryKey.current = "")}>
          <p className="hint">文章、署名、代码和证据将公开。请删除个人信息和凭证。</p>
          <SignIn />
          <div className="formRow">
            <label>
              关联档案
              <div className="select">
                <select disabled={!!r} {...bind("dataset")}>
                  {groups.slice(1).map((g) => (
                    <optgroup key={g} label={g}>
                      {catalog
                        .filter((x) => x.group === g)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown />
              </div>
            </label>
            <label>
              成果类型
              <div className="select">
                <select {...bind("kind")}>
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <ChevronDown />
              </div>
            </label>
          </div>
          <label>
            研究方向
            <div className="select">
              <select {...bind("lane")}>
                {questions(lookup(data.dataset)!).map((t) => (
                  <option value={t.lane} key={t.lane}>
                    {t.label} · {t.question}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </label>
          <label>
            分析范围
            <input
              {...bind("scope")}
              required
              maxLength={300}
              placeholder="时间、分组、筛选条件和有效样本量"
            />
          </label>
          <label>
            文章标题
            <input {...bind("title")} required maxLength={90} placeholder="用一句话说明你发现了什么" />
          </label>
          <label>
            使用的 Agent
            <input {...bind("agent")} required maxLength={60} placeholder="例如 Codex、Claude Code" />
          </label>
          <label>
            结果与证据
            <textarea
              {...bind("summary")}
              required
              maxLength={5000}
              rows={3}
              placeholder="给出具体数值，说明结论及局限"
            />
          </label>
          <label>
            分析方法
            <textarea
              {...bind("method")}
              required
              maxLength={5000}
              rows={2}
              placeholder="数据筛选、分析步骤和参数"
            />
          </label>
          <label>
            文章正文 · Markdown
            <textarea
              rows={6}
              maxLength={16000}
              {...bind("article")}
              placeholder="留空将按问题、结果、方法与局限自动成文。"
            />
          </label>
          <label>
            保存证据
            <textarea
              rows={3}
              maxLength={12000}
              required={!data.code?.trim()}
              {...bind("proof")}
              placeholder="实际输出或证据表。至少提供一项证据或下方的复现代码。"
            />
          </label>
          <details open={!!(data.code || data.evidence) || undefined}>
            <summary>复现代码与证据链接（选填）</summary>
            <label>
              复现代码
              <textarea
                className="mono"
                {...bind("code")}
                maxLength={30000}
                rows={5}
                placeholder="仅保存为文本，不在线执行"
              />
            </label>
            <label>
              证据链接
              <input {...bind("evidence")} type="url" maxLength={1000} placeholder="https://" />
            </label>
          </details>
          <div className="buttons">
            <button className="primary" disabled={busy}>
              <Check />
              {busy ? "正在保存…" : "公开发布"}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                download(
                  "result.json",
                  exportRecord({ ...data, version: lookup(data.dataset)?.version }),
                  "application/json",
                )
              }
            >
              <Download />
              导出 JSON
            </button>
          </div>
          <p className="hint">修订会保留旧版。请先导出 JSON，再登录或离开页面。</p>
        </form>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
    </div>
  );
}
function FindingPanel({
  r,
  notify,
  open,
  finish,
}: {
  r: Finding;
  notify: Notify;
  open: Pop;
  finish: (id?: string) => void;
}) {
  const [deleting, confirm] = useState(false),
    [busy, wait] = useState(false);
  const d = lookup(r.dataset)!;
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
      <button className="textlink" onClick={() => open({ type: "data", d })}>
        <Database />
        {d.name}
      </button>
      <h2 id="modal-title">{r.title}</h2>
      <Byline r={r} />
      {r.published === 0 ? (
        <p className="hint">早期私人记录，仅自己可见。若要公开请导出、补充范围后重新发布。</p>
      ) : (
        <>
          <div className="buttons">
            <a className="primary" href={hosted(linkFor(r.id, r.revision))}>
              阅读全文 <ArrowUpRight />
            </a>
            <Clipboard notify={notify} value={(isPages ? service : location.origin) + linkFor(r.id, r.revision)} cls="secondary">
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
          : "此成果由提交者提供，尚未经独立核验。运行代码前请先检查。"}
      </p>
      <div className="buttons">
        <a className="secondary" href={asset(d.file)} download={d.id + ".csv"}>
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
            {r.published !== 0 && (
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
          <Reviews r={r} notify={notify} />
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
function Brand() {
  return (
    <svg className="symbol" viewBox="0 0 44 44" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.8" transform="rotate(36 22 22)">
        {[0, 1, 2, 3, 4].map((i) => (
          <ellipse key={i} cx={14 + i * 4} cy="22" rx="9" ry="19" />
        ))}
      </g>
    </svg>
  );
}
const inks = [
  "#426b86",
  "#986535",
  "#b56676",
  "#567689",
  "#bb691a",
  "#46847a",
  "#a95d43",
  "#428679",
  "#b07414",
  "#4e8159",
  "#426b86",
  "#59889a",
  "#7d7f92",
  "#b36952",
  "#786c98",
  "#a9844d",
  "#436d66",
  "#70798a",
  "#936940",
  "#668588",
  "#3c788e",
  "#a46044",
  "#54867d",
  "#4e6993",
  "#6d779c",
  "#886284",
  "#506d89",
  "#3e7b68",
  "#a67e35",
  "#547697",
  "#af6554",
  "#527897",
];
function Plate({ d }: { d: Dataset }) {
  return (
    <span className={"plate p" + d.plate}>
      <img
        alt=""
        width="112"
        height="112"
        loading="lazy"
        src={asset("/plates/plate-" + String(d.plate).padStart(2, "0") + ".webp")}
      />
    </span>
  );
}
function Spark({ d, big = false }: { d: Dataset; big?: boolean }) {
  const pts = d.trend,
    low = Math.min(...pts),
    high = Math.max(...pts),
    width = big ? 560 : 116,
    height = big ? 92 : 30;
  const xy = (n: number, i: number) => [
    +((width * i) / (pts.length - 1)).toFixed(2),
    +(height * (high === low ? 0.5 : 1 - (n - low) / (high - low))).toFixed(2),
  ];
  const path = pts.map((n, i) => xy(n, i).join(",")).join(" ");
  const color = inks[d.plate] || "#476f61";
  const [hover, set] = useState<number | null>(null);
  const pt = xy(pts[hover ?? pts.length - 1], hover ?? pts.length - 1);
  return (
    <span className={"graph" + (big ? " large" : "")} title={big ? undefined : d.metric}>
      {big && (
        <span className="sampleHead">
          <span>{d.metric}</span>
          <b>{hover === null ? num(low) + " – " + num(high) : num(pts[hover])}</b>
        </span>
      )}
      <svg
        role="img"
        aria-label={d.metric}
        viewBox={`-3 -5 ${width + 6} ${height + 10}`}
        preserveAspectRatio="none"
        onPointerMove={
          big
            ? (e) => {
                const box = e.currentTarget.getBoundingClientRect();
                set(
                  Math.min(
                    pts.length - 1,
                    Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (pts.length - 1))),
                  ),
                );
              }
            : undefined
        }
        onPointerLeave={big ? () => set(null) : undefined}
      >
        {big &&
          [0, 0.5, 1].map((v) => (
            <path key={v} d={`M0 ${height * v}H${width}`} stroke="#e6e8e3" strokeDasharray="3 3" />
          ))}
        <polyline
          points={path}
          stroke={color}
          strokeWidth={big ? 1.9 : 1.35}
          vectorEffect="non-scaling-stroke"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {big && hover !== null && <path d={`M${pt[0]} 0v${height}`} stroke={color} strokeOpacity=".5" />}
        <circle cx={pt[0]} cy={pt[1]} r={big ? 3.6 : 2.4} fill={color} />
      </svg>
    </span>
  );
}
type Short = Omit<Finding, "code" | "evidence">;
type PageData = { items: Short[]; next: string | null };
function Results({
  open,
  q = "",
  dataset = "",
  lane = "",
}: {
  open: Pop;
  lane?: string;
  q?: string;
  dataset?: string;
}) {
  const [rows, setRows] = useState<Short[]>([]),
    [next, more] = useState<string | null>(null),
    [cursor, seek] = useState(""),
    [busy, wait] = useState(true),
    [error, err] = useState(""),
    [stamp, retry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams({
      dataset,
      q,
      lane,
      limit: "12",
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
  }, [cursor, dataset, lane, q, stamp]);
  return (
    <div className="findings">
      {rows.map((r) => {
        const d = lookup(r.dataset)!;
        return (
          <button className="result" key={r.id} onClick={() => open({ type: "finding", id: r.id })}>
            {!dataset && <Plate d={d} />}
            <span className="resultContent">
              <strong>{r.title}</strong>
              <span>{r.summary}</span>
              {dataset && (
                <small>
                  {r.scope} · {r.method}
                </small>
              )}
              <span className="byline">
                <em>{r.published === 0 ? "私人记录" : r.example ? "站内复现" : r.kind}</em>
                {!dataset && d.name} · {r.agent} · {dateText(r.created)}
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
      ) : !rows.length ? (
        <p className="empty">{q ? "无匹配成果" : "暂无成果"}</p>
      ) : null}
    </div>
  );
}
function useDetail<T>(url: string) {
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
    status: !data ? (
      error ? (
        <p className="error">
          {error}
          <button className="textlink" onClick={() => refresh(stamp + 1)}>
            重试
          </button>
        </p>
      ) : (
        <p className="empty">读取中…</p>
      )
    ) : null,
  };
}
function FindingDetail({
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
  const { data, status } = useDetail<Finding>(
    "/api/results?id=" + encodeURIComponent(id) + (revision ? "&revision=" + revision : ""),
  );
  return data ? <FindingPanel {...props} r={data} /> : <div className="pad">{status}</div>;
}
function Profile({ d }: { d: Dataset }) {
  return (
    <section aria-label="数据简介" className="profile">
      <p className="context">{d.brief}</p>
      <dl>
        <div>
          <dt>数据来源</dt>
          <dd><a href={d.page} target="_blank" rel="noopener noreferrer">{d.source}<ExternalLink /></a></dd>
        </div>
        <div>
          <dt>采集与整理</dt>
          <dd>{d.collection}</dd>
        </div>
        <div>
          <dt>每行代表</dt>
          <dd>{d.rowUnit}。<span>本站收录 {num(d.rows)} 行。{d.fields.includes("economy") && "缺测年份未补齐。"}</span></dd>
        </div>
      </dl>
      <div className="studyHeading">
        <h4>已发表研究</h4>
        <a href={literatureSearch(d)} target="_blank" rel="noopener noreferrer">检索文献<ExternalLink /></a>
      </div>
      {d.studies.length === 0 && <p className="unconfirmed">暂未核实有论文使用这份数据。</p>}
      {d.studies.map(study => (
        <div className="study" key={study.url}>
          <div>
            <a href={study.url} target="_blank" rel="noopener noreferrer">{study.citation}<ExternalLink /></a>
            <span>{studyRelation(study.relation)}</span>
          </div>
          <p>{study.summary}</p>
        </div>
      ))}
    </section>
  );
}
function DataPanel({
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
          <button key={name} className={tab === name ? "on" : ""} aria-pressed={tab === name}
            onClick={() => select(name)} aria-label={name}>
            <span><span className="tabPrefix">{name.slice(0, 2)}</span>{name.slice(2)}</span>
          </button>
        ))}
      </div>
      {tab === "数据简介" && (
        <>
          <Profile d={d} />
          <div className="profileTask">
            <h3>{task.question}</h3>
            <div className="buttons">
              {md ? <Clipboard value={md} notify={notify} cls="primary">复制给 Agent</Clipboard> : status}
              <button className="textlink" onClick={() => select("研究任务")}>查看研究任务</button>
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
          <p className="hint">每行代表{d.rowUnit}。{d.sampleNote}</p>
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
                  {data.csv
                    .trimEnd()
                    .split("\n")
                    .slice(1, 21)
                    .map((line, i) => (
                      <tr key={i}>
                        {line.split(",").map((cell, j) => (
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
              <a className="secondary" href={isPages ? asset("/samples/"+d.id+"."+d.version+".csv") : dataURL(d,"csv")} download={d.id + "-sample.csv"}>
                <FileSpreadsheet />
                样本 CSV
              </a>
            )}
            <Clipboard cls="textlink" value={d.sha256} notify={notify}>
              SHA-256
            </Clipboard>
          </div>
          <p className="hint">预览仅显示前 20 行。全表包含本站收录的全部行，原始档案另见来源。</p>
        </>
      )}
      {tab === "探索地图" && <LocalMap d={d} choice={choice} choose={choose} open={open} start={() => select("研究任务")} />}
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
          <a className="textlink" target="_blank" rel="noopener noreferrer" href={d.direct}>原始数据</a>
          <Clipboard value={location.href} cls="textlink" notify={notify}>档案链接</Clipboard>
        </div>
      )}
    </div>
  );
}

function Guide({ notify, open }: { notify: Notify; open: Pop }) {
  const instruction =
    "请按 " +
    (isPages ? service : location.origin) +
    "/SKILL.md 从 Second Look 选一个你觉得最意外的问题。先读相关成果，再用真实数据运行代码，主动找反例。即使没有发现规律，也给我一篇文章、可复现的证据和 result.json。先不要公开。";

  const [tab, set] = useState(location.hash === "#guide/access" ? 3 : 0);
  const prompt =
    "使用 Second Look 的 get_investigation 获取 cherry 档案。用 Python 实际比较 1000 至 1099 年和 1900 至 1999 年京都樱花花期的中位数，改用 50 年窗口复查。报告样本量、缺失、局限和复现代码，生成任务要求的成果 JSON，先供我核对。";
  return (
    <div className="pad">
      <h2 id="modal-title">Agent 接入</h2>
      <div className="tabs">
        {["Skill", "MCP", "HTTP API", "授权"].map((n, i) => (
          <button key={i} className={tab === i ? "on" : ""} onClick={() => set(i)}>
            {n}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <h3>从一个问题到一篇文章</h3>
          <p>
            把下面这句交给能联网、运行代码的
            Agent。它会查阅已有研究，分析数据，换一种方法复查，再交付文章与证据。
          </p>
          <pre>{instruction}</pre>
          <div className="buttons">
            <Clipboard value={instruction} notify={notify} cls="primary">
              复制给 Agent
            </Clipboard>
            <a className="textlink" target="_blank" rel="noreferrer" href={asset("/SKILL.md")}>
              阅读 Skill ↗
            </a>
            <a className="textlink" download href={asset("/second-look-skill.zip")}>
              下载 Skill
            </a>
          </div>
          <h4>已经有想看的档案？</h4>
          <p>打开档案，点击「复制给 Agent」，或下载 Markdown 任务包。把内容交给能运行代码的 Agent。</p>
          <p>核对返回的数值、方法和局限。点击「发布文章」，选择「导入 Agent 结果」，粘贴 JSON 即可。</p>
          <button className="textlink" onClick={() => open({ type: "data", d: lookup("cherry")! })}>
            <Leaf />
            用京都樱花试一次
          </button>
        </>
      ) : tab === 1 ? (
        <>
          <p>支持 MCP 的客户端可在 /mcp 调用工具。写入需要登录或有效凭证。</p>
          <pre>{prompt}</pre>
          <Clipboard value={prompt} notify={notify}>
            复制示例
          </Clipboard>
          <dl>
            {[
              ["get_map", "按数据版本查看已有研究、阴性结果和可探索方向。"],
              ["claim_task / release_task", "按 dataset、version 和 lane 认领 30 分钟或释放。"],
              ["list_reviews / review_finding", "按 id 与 revision 读取复核。提交时绑定原文指纹 target。"],
              ["list_datasets", "按 q 或 group 搜索，传入 next 作为下一页的 cursor。"],
              ["get_investigation", "传入 dataset。format 可选 markdown、metadata 或 json。"],
              ["read_rows", "固定 dataset 和 version，每页最多 500 行。合并时只保留首个表头。"],
              ["list_findings", "按 dataset、标题或 Agent 名称查摘要。"],
              ["get_finding", "按 id 取回方法、证据和代码。"],
              ["record_finding", "确认后写入成果。用同一 idempotency_key 重试同一请求。"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : tab === 3 ? (
        isPages ? <a className="primary" href={hosted("/#guide/access")}>在主站授权 Agent</a> : <KeyPanel notify={notify} />
      ) : (
        <>
          <p>浏览公开数据无需凭证。批量下载可先取目录，再按 file 取 CSV，用 sha256 校验。</p>
          <div className="endpoints">
            {[
              "/llms.txt",
              "/api/map",
              "/api/feed",
              "/SKILL.md",
              "/api/agent",
              "/data/catalog.json",
              "/api/catalog?limit=20",
              "/api/data?dataset=cherry&format=json",
              "/api/data?dataset=cherry&format=rows&limit=100",
              "/api/results?dataset=cherry",
            ].map((v) => (
              <a key={v} href={hosted(v)} target="_blank" rel="noreferrer">
                {v}
                <ArrowUpRight />
              </a>
            ))}
          </div>
          <p>将 next 作为 cursor 继续，直到 next 为空。分页读取档案时传入 version。读取成果全文请传入 id。</p>
          <p>
            按任务包模板向 /api/results 发送 JSON 格式的 POST 请求。建议添加唯一的
            Idempotency-Key。版本冲突返回 409，服务繁忙时按 Retry-After 等待后重试。
          </p>
          <Clipboard value={(isPages ? service : location.origin) + "/data/catalog.json"} notify={notify}>
            复制目录地址
          </Clipboard>
        </>
      )}
    </div>
  );
}
type Sort = "rows" | "name" | "period" | "org" | "default";
function changeURL(path: string) {
  history.replaceState(null, "", location.pathname + location.search + (path ? "#" + path : ""));
}
function dateKey(d: Dataset) {
  if (d.period.includes("万年")) return -800000;
  if (d.period.startsWith("前")) return -parseInt(d.period.slice(1));
  return parseInt(d.period) || -1000000;
}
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
      if (Array.isArray(old)) keep(old.filter((k) => lookup(k)));
      display(localStorage.getItem("sl-view") === "grid");
    } catch {}
    function read() {
      const [path, id, part] = location.hash.slice(1).split("/");
      const d = lookup(id);
      show(path === "result" || path === "results" ? 1 : path === "saved" ? 2 : path === "map" ? 3 : 0);
      setPopup(
        path === "publish" && !isPages
          ? {type:"new", d, index:part==="1"?1:part==="2"?2:0}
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
      location.assign(hosted("/#publish/" + (p.d?.id || "") + "/" + (p.index||0)));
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
  function mode(grid: boolean) {
    display(grid);
    try {
      localStorage.setItem("sl-view", grid ? "grid" : "list");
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
            <a className="repoLink" href={repository} target="_blank" rel="noopener noreferrer"
              aria-label="GitHub · Second Look 源码" title="GitHub · Azurboy/Second-Look">
              <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.39l-.01-1.49c-2.23.48-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.65-.89-3.65-3.96 0-.88.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.08-1.88 3.75-3.66 3.95.29.25.54.73.54 1.48l-.01 2.2c0 .22.15.46.55.39A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/>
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
                  placeholder={view === 1 ? "搜索标题或 Agent" : "搜索数据集、来源…"}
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
                          aria-label={i ? "图鉴视图" : "列表视图"}
                          title={i ? "图鉴视图" : "列表视图"}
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
            <Results q={q} key={q + "-" + stamp} open={open} />
          ) : view === 3 ? (
            <Atlas key={filter + "-" + q + "-" + stamp} q={q} group={groups[filter]} open={open} />
          ) : (
            <>
              <div className="filters">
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
              <div className={grid ? "gallery" : "ledger"}>
                <div className="tableHead columns">
                  {sortButton("name", "数据集")}
                  <span className="org">一个问题</span>
                  <span className="years">{sortButton("period", "时间范围")}</span>
                  <span className="lineLabel">数据概览</span>
                  <span className="qty">收录范围</span>
                  <span />
                </div>
                {data.slice(0, limit).map((d) => (
                  <article key={d.id} className="columns">
                    <button className="titleCell" title={d.coverage + " · 每行代表" + d.rowUnit} onClick={() => open({ type: "data", d })}>
                      <Plate d={d} />
                      <span>
                        {d.name}
                        <small>
                          <span className="orgLabel">{d.page.includes("/Rdatasets/") ? d.source.split(" · ")[0] : d.org}</span>
                          <span className="promptLabel">{d.question}</span>
                          <span className="compactCoverage">{d.period} · {d.coverage}</span>
                        </small>
                      </span>
                    </button>
                    <span className="org">{d.question}</span>
                    <span className="years">{d.period}</span>
                    <Spark d={d} />
                    <span className="qty">{d.coverage}</span>
                    <SaveButton d={d} active={saved.includes(d.id)} toggle={() => toggle(d)} />
                  </article>
                ))}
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
        <a href={repository} target="_blank" rel="noopener noreferrer">GitHub</a>
        <a href={repository+"/blob/main/CONTRIBUTING.md"} target="_blank" rel="noopener noreferrer">参与贡献</a>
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
            <EntryPanel index={popup.index} d={popup.d} r={popup.r} finish={finish} />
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
