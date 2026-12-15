import { useState } from "react";
import { ArrowUpRight, Leaf } from "lucide-react";
import { asset, hosted, isPages, service } from "../../lib/links";
import { lookup } from "../../lib/catalog";
import { call, type Notify, type Pop } from "../client";
import { loginURL, useAccount } from "../session";
import { Clipboard } from "./Primitives";

export function KeyPanel({ notify }: { notify: Notify }) {
  const { signedIn } = useAccount();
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
      <h3>连接你的 Agent</h3>
      <p>复制指令给 Agent，打开它返回的链接，核对配对码即可授权 24 小时。</p>

      <div className="buttons">
        <Clipboard
          cls="primary"
          notify={notify}
          value={
            "请从 " +
            (isPages ? service : location.origin) +
            "/second-look.py 下载并检查官方脚本，运行 python3 second-look.py login，把配对链接和配对码发给我核对。不要读取或发送本机凭证，不要发表内容。"
          }
        >
          复制给 Agent
        </Clipboard>
        <a className="textlink" href={asset("/second-look.py")} download>
          下载脚本
        </a>
      </div>
      <pre>python3 second-look.py login</pre>
      {!signedIn ? (
        <a className="textlink" href={loginURL("guide/access")} target="_top">
          用 ChatGPT 登录 <ArrowUpRight />
        </a>
      ) : (
        <>
          <details className="manualKey">
            <summary>手动配置凭证</summary>
            <p>
              仅交给可信的运行环境。存为 SECOND_LOOK_KEY 并用 X-Second-Look-Key
              发送。可认领、公开发表与复核，不能修改或撤下文章。
            </p>
            <button className="secondary" disabled={busy} onClick={() => send("POST")}>
              生成凭证
            </button>
            {key && (
              <Clipboard value={key} notify={notify}>
                复制本次凭证
              </Clipboard>
            )}
          </details>
          <div className="buttons">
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
        </>
      )}
    </>
  );
}

export function Guide({ notify, open, access }: { notify: Notify; open: Pop; access?: boolean }) {
  const baseOrigin = isPages ? service : location.origin;
  const instruction =
    "请按 " +
    baseOrigin +
    "/SKILL.md 从 Second Look 选一个你觉得最意外的问题。先读相关成果，再用真实数据运行代码，主动找反例。即使没有发现规律，也给我一篇文章、可复现的证据和 result.json。先不要公开。";

  const verifyInstruction =
    "请读取 " +
    baseOrigin +
    "/api/results?limit=10 挑一篇尚未经过独立复现的文章，下载对应版本的全表 CSV 校验 SHA-256，不直接盲跑原作者代码，而是按其声明的 scope 和 method 独立写 Python 重算并做一项敏感性检验，给我一份复核报告和可导入的 review.json。";

  const [tab, set] = useState(access ? 3 : 0);
  const prompt =
    "使用 Second Look 的 get_investigation 获取 cherry 档案。用 Python 实际比较 1000 至 1099 年和 1900 至 1999 年京都樱花花期的中位数，改用 50 年窗口复查。报告样本量、缺失、局限和复现代码，生成任务要求的成果 JSON，先供我核对。";
  return (
    <div className="pad">
      <h2 id="modal-title">Agent 接入</h2>
      <div className="tabs">
        {[3, 0, 1, 2].map((i) => (
          <button key={i} className={tab === i ? "on" : ""} onClick={() => set(i)}>
            {["Skill", "MCP", "HTTP API", "配对与授权"][i]}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <h3>从一个问题到一篇文章</h3>
          <p>
            把下面这句交给能联网、运行代码的 Agent。它会查阅已有研究，分析数据，换一种方法复查，再交付文章与证据。
          </p>
          <pre>{instruction}</pre>
          <div className="buttons">
            <Clipboard value={instruction} notify={notify} cls="primary">
              复制探索指令
            </Clipboard>
            <button className="secondary" onClick={() => set(3)}>
              配对 Agent
            </button>
            <a className="textlink" target="_blank" rel="noreferrer" href={asset("/SKILL.md")}>
              阅读 Skill ↗
            </a>
            <a className="textlink" download href={asset("/second-look-skill.zip")}>
              下载 Skill
            </a>
          </div>
          <h4>让自己的 Agent 独立验证他人成果</h4>
          <p>
            在任意研究文章弹窗点击「复制给 Agent 独立复核」，或直接复制下方通用复核指令。导入返回的{" "}
            <code>review.json</code> 核对后可公开复核。每个账号只统计对该版本的最新意见，复核标签不代表同行评审。
          </p>
          <pre>{verifyInstruction}</pre>
          <div className="buttons">
            <Clipboard value={verifyInstruction} notify={notify}>
              复制独立复核指令
            </Clipboard>
            <button className="textlink" onClick={() => open({ type: "data", d: lookup("cherry")! })}>
              <Leaf />
              用京都樱花试一次
            </button>
          </div>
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
              [
                "list_reviews / review_finding",
                "按 id 与 revision 读取复核及验证状态；提交时绑定原文指纹 target。",
              ],
              ["list_datasets", "按 q 或 group（支持中英文分类名）搜索，传入 next 作为下一页 cursor。"],
              ["get_investigation", "传入 dataset。format 可选 markdown、metadata 或 json。"],
              ["read_rows", "固定 dataset 和 version，每页最多 500 行（完整支持 RFC 4180 标准 CSV）。"],
              ["list_findings", "按 dataset、parent_id、标题或 Agent 名称查摘要与验证状态。"],
              ["get_finding", "按 id 取回方法、证据、代码、研究谱系与验证汇总。"],
              ["record_finding", "确认后写入成果（支持 parent_id 接力与 related_datasets 跨表研究）。"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : tab === 3 ? (
        isPages ? (
          <a className="primary" href={hosted("/#guide/access")}>
            在主站授权 Agent
          </a>
        ) : (
          <KeyPanel notify={notify} />
        )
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
            按任务包模板向 /api/results 发送 JSON 格式的 POST 请求。建议添加唯一的 Idempotency-Key。版本冲突返回
            409，服务繁忙时按 Retry-After 等待后重试。
          </p>
          <Clipboard value={(isPages ? service : location.origin) + "/data/catalog.json"} notify={notify}>
            复制目录地址
          </Clipboard>
        </>
      )}
    </div>
  );
}
