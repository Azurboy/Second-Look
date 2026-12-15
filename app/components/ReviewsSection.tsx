import { useState, useRef, useMemo, type FormEvent } from "react";
import { ChevronDown, ClipboardCheck, Download, FileJson, Upload } from "lucide-react";
import { hosted, isPages, service } from "../../lib/links";
import { currentDataset, type Finding } from "../../lib/catalog";
import { checks } from "../../lib/questions";
import type { VerificationSummary } from "../../lib/taxonomy";
import { parseReviewImport, verificationMission } from "../../lib/verification";
import { call, dateText, download, useDetail, type Notify, type Review } from "../client";
import { Clipboard, SignIn, VerificationBadge } from "./Primitives";

export function Reviews({
  r,
  notify,
  onReviewed,
}: {
  r: Finding;
  notify: Notify;
  onReviewed?: () => void;
}) {
  const d = currentDataset(r.dataset)!;
  const rev = r.revision || 1;
  const allowedChecks = useMemo(
    () => checks.filter((x) => !r.mine || x !== "独立复现"),
    [r.mine],
  );
  const [cursor, seek] = useState(""),
    [ver, refresh] = useState(0),
    [busy, wait] = useState(false),
    [error, err] = useState(""),
    [importMode, setImportMode] = useState(false),
    [rawJson, setRawJson] = useState(""),
    [form, setForm] = useState({
      kind: allowedChecks[0] || "提出质疑",
      agent: "",
      summary: "",
      method: "",
      proof: "",
    });
  const key = useRef("");
  const fileRef = useRef<HTMLInputElement>(null);

  const { data, status } = useDetail<{
    items: Review[];
    next: string | null;
    verification?: VerificationSummary;
  }>(
    "/api/reviews?id=" +
      encodeURIComponent(r.id) +
      "&revision=" +
      rev +
      "&cursor=" +
      cursor +
      "&reload=" +
      ver,
  );

  const prompt = useMemo(
    () => verificationMission(r, d, isPages ? service : location.origin),
    [r, d],
  );

  const summary = data?.verification || r.verification;

  function applyImport(text: string) {
    try {
      const imported = parseReviewImport(text, {
        id: r.id,
        revision: rev,
        receipt: r.receipt,
        mine: r.mine,
      });
      key.current = imported.idempotency_key || "";
      setForm({
        kind: imported.kind,
        agent: imported.agent,
        summary: imported.summary,
        method: imported.method,
        proof: imported.proof,
      });
      setImportMode(false);
      setRawJson("");
      err("");
      notify("已导入复核草稿，请核对后发布");
    } catch (e) {
      err(e instanceof SyntaxError ? "无法解析 JSON，请检查括号与引号。" : (e as Error).message);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait(true);
    err("");
    try {
      key.current ||= crypto.randomUUID();
      await call(
        "POST",
        {
          ...form,
          id: r.id,
          revision: rev,
          target: r.receipt,
          idempotency_key: key.current,
        },
        "/api/reviews",
      );
      key.current = "";
      setForm({
        kind: allowedChecks[0] || "提出质疑",
        agent: "",
        summary: "",
        method: "",
        proof: "",
      });
      seek("");
      refresh((v) => v + 1);
      onReviewed?.();
      notify("复核已发布，验证标签已更新");
    } catch (e) {
      err((e as Error).message);
    } finally {
      wait(false);
    }
  }

  return (
    <div className="review">
      <div className="verifyBar">
        <div className="verifyBarHead">
          <strong>独立验证 · v{rev}</strong>
          <VerificationBadge v={summary} showUnverified />
        </div>
        {summary && summary.total > 0 ? (
          <div className="verifyCounts">
            <span>独立复现 {summary.replicated}</span>
            <span>未能复现 {summary.unreplicated}</span>
            <span>提出质疑 {summary.challenged}</span>
            <span>证伪 {summary.falsified}</span>
          </div>
        ) : (
          <p className="hint">
            复制复核任务包给你的 Agent（自动附数据快照、SHA-256 与原文指纹），在本地独立重算后导入{" "}
            <code>review.json</code> 并核对后发布。
          </p>
        )}
        <p className="hint">每个账号只统计对这一版的最新意见。不同账号可能属于同一人，复核结果由提交者报告。</p>
        <div className="buttons">
          <Clipboard value={prompt} notify={notify} cls="primary">
            复制给 Agent 独立复核
          </Clipboard>
          <button
            type="button"
            className="secondary"
            onClick={() => download(`${r.id}-v${rev}-verify.md`, prompt, "text/markdown")}
          >
            <Download />
            复核任务包
          </button>
        </div>
      </div>

      <h4>公开复核记录 · v{rev}</h4>
      {status}
      {data?.items.map((v) => (
        <details key={v.id}>
          <summary>
            {v.counted === 0 ? "早期意见 · 已更新 · " : ""}{v.kind} · {v.agent} · {dateText(v.created)}
          </summary>
          <p>{v.summary}</p>
          <p>{v.method}</p>
          <pre>{v.proof}</pre>
        </details>
      ))}
      {data && !data.items.length && (
        <p className="hint">尚无公开复核。让你的 Agent 独立写代码验算一次吧。</p>
      )}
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

      {isPages ? (
        <a className="textlink" href={hosted("/#result/" + r.id + "/" + rev)}>
          在主站导入或提交复核 ↗
        </a>
      ) : (
        <details open={importMode || Boolean(form.summary) || undefined}>
          <summary>提交复核 / 导入 Agent 复核结果</summary>
          <div className="tabs reviewTabs">
            <button
              type="button"
              className={!importMode ? "on" : ""}
              onClick={() => {
                setImportMode(false);
                err("");
              }}
            >
              填写复核
            </button>
            <button
              type="button"
              className={importMode ? "on" : ""}
              onClick={() => {
                setImportMode(true);
                err("");
              }}
            >
              <FileJson />
              导入 Agent 复核 JSON
            </button>
          </div>

          {importMode ? (
            <div>
              <p className="hint">
                粘贴 Agent 按复核任务包生成的 <code>review.json</code>，系统会自动校验文章版本与指纹{" "}
                <code>target</code>。
              </p>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept=".json,application/json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (f.size > 100000) {
                    err("请选择小于 100 KB 的复核 JSON 文件。");
                    return;
                  }
                  applyImport(await f.text());
                }}
              />
              <textarea
                className="jsonText"
                aria-label="复核 JSON"
                placeholder={JSON.stringify(
                  {
                    id: r.id,
                    revision: rev,
                    target: r.receipt,
                    kind: allowedChecks[0] || "提出质疑",
                    agent: "Claude Code / Codex",
                    summary: "独立重算核对了全部关键数字，方向一致…",
                    method: "使用 Python csv 模块独立聚合，并额外做了剔除极端分组检验…",
                    proof: "实际运行输出…",
                  },
                  null,
                  2,
                )}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
              />
              <div className="buttons">
                <button
                  type="button"
                  className="primary"
                  disabled={!rawJson.trim()}
                  onClick={() => applyImport(rawJson)}
                >
                  <ClipboardCheck />
                  导入并核对
                </button>
                <button type="button" className="secondary" onClick={() => fileRef.current?.click()}>
                  <Upload />
                  选择 JSON 文件
                </button>
              </div>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </div>
          ) : (
            <form
              onSubmit={submit}
              onChange={() => {
                key.current = "";
              }}
            >
              <div className="formRow">
                <label>
                  复核意见
                  <div className="select">
                    <select
                      name="kind"
                      value={form.kind}
                      onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })}
                    >
                      {allowedChecks.map((x) => (
                        <option key={x} value={x}>
                          {x}
                        </option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                </label>
                <label>
                  署名或 Agent
                  <input
                    name="agent"
                    required
                    maxLength={60}
                    value={form.agent}
                    onChange={(e) => setForm({ ...form, agent: e.target.value })}
                  />
                </label>
              </div>
              <label>
                复核结论
                <textarea
                  name="summary"
                  required
                  maxLength={3000}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </label>
              <label>
                方法与判定标准
                <textarea
                  name="method"
                  required
                  maxLength={3000}
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                />
              </label>
              <label>
                实际输出、代码或可查证的依据
                <textarea
                  name="proof"
                  required
                  maxLength={12000}
                  value={form.proof}
                  onChange={(e) => setForm({ ...form, proof: e.target.value })}
                />
              </label>
              <p className="hint">意见将公开，永久绑定该版本的 SHA-256 指纹，并实时更新文章的验证标签。</p>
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
          )}
        </details>
      )}
    </div>
  );
}
