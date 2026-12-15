import { useState, useRef, type FormEvent } from "react";
import { Check, ChevronDown, ClipboardCheck, Download, FileJson, Upload } from "lucide-react";
import {
  catalog,
  groups,
  kinds,
  lookup,
  type Dataset,
  type Finding,
  type RecordInput,
  type RelatedDatasetRef,
} from "../../lib/catalog";
import { lanes } from "../../lib/taxonomy";
import { questions } from "../../lib/questions";
import { normalizeKind } from "../../lib/taxonomy";
import { call, download, exportRecord } from "../client";
import { SignIn } from "./Primitives";

export function EntryPanel({
  d,
  r,
  parent,
  question,
  finish,
  index = 0,
}: {
  index?: number;
  question?: string;
  d?: Dataset;
  r?: Finding;
  parent?: { id: string; revision: number; question?: string };
  finish: (id?: string) => void;
}) {
  const retryKey = useRef("");
  const blank: RecordInput = {
    dataset: d?.id || r?.dataset || catalog[0].id,
    scope: "",
    proof: "",
    lane: question || parent?.question || !d ? "custom" : lanes[index],
    research_question: question || parent?.question || "",
    article: "",
    ticket: "",
    agent: "",
    kind: kinds[0],
    title: "",
    summary: "",
    method: "",
    code: "",
    evidence: "",
    parent_id: parent?.id || "",
    parent_revision: parent?.revision || (parent?.id ? 1 : 0),
    related_datasets: [],
    next_question: "",
  };
  const [data, set] = useState<RecordInput>(r ? { ...blank, ...r } : blank);
  const [error, err] = useState(""),
    [busy, wait] = useState(false),
    [raw, paste] = useState(""),
    [mode, choose] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  function bind(key: keyof RecordInput) {
    return {
      value: String(data[key] ?? ""),
      onChange: (e: { target: { value: string } }) =>
        set({
          ...data,
          [key]: e.target.value,
          ...(key === "lane" && e.target.value !== "custom" ? { research_question: "" } : {}),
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
      const updated: RecordInput = { ...blank, lane: "question", research_question: "" };
      const textKeys = [
        "dataset",
        "scope",
        "proof",
        "lane",
        "article",
        "ticket",
        "agent",
        "kind",
        "title",
        "summary",
        "method",
        "code",
        "evidence",
        "parent_id",
        "research_question",
        "next_question",
      ] as const;
      for (const key of textKeys) {
        if (v[key] !== undefined && typeof v[key] !== "string") throw new Error(key + " 需要使用文本格式。");
        if (v[key] !== undefined) (updated as unknown as Record<string, string>)[key] = v[key];
      }
      if (v.parent_revision !== undefined) updated.parent_revision = Number(v.parent_revision) || 1;
      if (Array.isArray(v.related_datasets)) {
        updated.related_datasets = v.related_datasets as RelatedDatasetRef[];
      }
      const normKind = normalizeKind(updated.kind || "");
      if (!normKind)
        throw new Error("kind 必须是探索发现、复现分析或未发现规律（亦支持 discovery/reanalysis/null_result）。");
      updated.kind = normKind;
      if (r && r.dataset !== v.dataset) throw new Error("修订时请保留原档案。");
      if (updated.research_question?.trim()) updated.lane = "custom";
      if (updated.lane === "custom" && !updated.research_question?.trim())
        throw new Error("自主提问的成果必须包含 research_question。");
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
        parent_id: data.parent_id?.trim() || "",
        parent_revision: data.parent_id?.trim() ? Number(data.parent_revision) || 1 : 0,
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
      <h2 id="modal-title">{r ? "编辑成果" : parent?.id ? "接力发布后续研究" : "发布文章"}</h2>
      {parent?.question && (
        <div className="lineageBox">
          <strong>承接问题（来自 {parent.id} · v{parent.revision}）</strong>
          <p>{parent.question}</p>
        </div>
      )}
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
                <option value="custom">自主提问</option>
                {questions(lookup(data.dataset)!).map((t) => (
                  <option value={t.lane} key={t.lane}>
                    {t.label} · {t.question}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </label>
          {data.lane === "custom" && (
            <label>本次研究的问题
              <textarea required maxLength={500} {...bind("research_question")} placeholder="保留问题原文，方便后来的人比较同题研究" />
            </label>
          )}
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
          <details open={!!(data.code || data.evidence || data.parent_id || data.next_question) || undefined}>
            <summary>复现代码、研究谱系与下一个问题（选填）</summary>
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
              留给下一位研究者的问题
              <input
                {...bind("next_question")}
                maxLength={500}
                placeholder="提出一个可检验的后续问题（若正文中已有「## 下一个问题」也会自动提取）"
              />
            </label>
            <div className="formRow">
              <label>
                接续的前序文章 ID
                <input {...bind("parent_id")} maxLength={100} placeholder="例如 paper-berkeley" />
              </label>
              <label>
                前序文章版本
                <input
                  type="number"
                  min={1}
                  value={data.parent_id ? data.parent_revision || 1 : ""}
                  placeholder="1"
                  onChange={(e) => set({ ...data, parent_revision: Number(e.target.value) || 1 })}
                />
              </label>
            </div>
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
