import { useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, ArrowRight } from "lucide-react";
import { call } from "../client";
import { Brand, Dialog } from "./Primitives";

export function SignInPanel({ close, refresh }: { close: () => void; refresh: () => Promise<void> }) {
  const [register, choose] = useState(false);
  const [issued, show] = useState("");
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [copied, copiedKey] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    report("");
    wait(true);
    try {
      const answer = await call<{ key?: string }>(
        "POST",
        register ? { action: "create", name: data.get("name") } : { action: "login", key: data.get("key") },
        "/api/session",
      );
      if (answer.key) show(answer.key);
      await refresh();
      if (!answer.key) close();
    } catch (err) {
      report((err as Error).message);
    } finally {
      wait(false);
    }
  }

  return (
    <Dialog
      small
      titleId="signin-title"
      close={() => {
        if (!busy && !issued) close();
      }}
      locked={busy || !!issued}
    >
      <section className="pad signInPanel">
        <Brand />
        <h2 id="signin-title">{issued ? "保存你的登录密钥" : register ? "创建账号" : "登录 Second Look"}</h2>
        {issued ? (
          <>
            <p>请存到密码管理器。换设备或退出后，凭这把密钥登录。密钥只显示一次，丢失后无法找回。</p>
            <div className="keyBox">
              <code dir="ltr">{issued}</code>
              <button
                className="round"
                aria-label="复制登录密钥"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(issued);
                    copiedKey(true);
                  } catch {
                    report("请选中密钥手动复制。");
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
              </button>
            </div>
            <p className="hint">请勿分享给他人或 Agent。连接 Agent 请用单独的配对码。</p>
            <button className="primary" disabled={busy} onClick={close}>
              我已保存，继续 <ArrowRight />
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            <p>
              {register
                ? "无需邮箱。创建后会生成一把专属密钥，供你在其他设备上登录。"
                : "登录后可以同步收藏、发表研究、参与复核。"}
            </p>
            {register ? (
              <label>
                昵称（可选）
                <input key="name" name="name" autoComplete="nickname" maxLength={32} placeholder="如何称呼你？" />
              </label>
            ) : (
              <label>
                登录密钥
                <input
                  key="key"
                  type="password"
                  autoComplete="current-password"
                  name="key"
                  required
                  maxLength={80}
                  placeholder="look-…"
                />
              </label>
            )}
            <div className="buttons">
              <button className="primary" disabled={busy}>
                <KeyRound />
                {register ? "生成密钥并注册" : "登录"}
              </button>
              <button
                type="button"
                className="textlink"
                disabled={busy}
                onClick={() => {
                  choose(!register);
                  report("");
                }}
              >
                {register ? "已有账号，去登录" : "创建账号"}
              </button>
            </div>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </Dialog>
  );
}
