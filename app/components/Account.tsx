import { useEffect, useState } from "react";
import { ArrowUpRight, Bookmark, Check, LogOut, Orbit, UserRound } from "lucide-react";
import type { Dataset } from "../../lib/catalog";
import { call } from "../client";
import { beginLogin, useAccount } from "../session";
import { Brand, Plate } from "./Primitives";

export function AccountButton({
  open,
  route,
  failed,
  retry,
}: {
  open: () => void;
  route: string;
  failed: boolean;
  retry: () => void;
}) {
  const account = useAccount();
  if (failed)
    return (
      <button className="accountLink" onClick={retry}>
        重试登录
      </button>
    );
  if (!account.signedIn)
    return (
      <button className="accountLink" onClick={() => beginLogin(route)}>
        <UserRound />
        登录
      </button>
    );
  return (
    <button
      className="accountLink personal"
      aria-label={"管理账号 · " + account.name}
      title={account.name}
      onClick={open}
    >
      {Array.from(account.name || "我")[0]}
    </button>
  );
}

export function AccountPanel({ saved, guide }: { saved: () => void; guide: () => void }) {
  const account = useAccount();
  const [error, report] = useState("");
  return (
    <div className="pad accountPanel">
      <Brand />
      <h2 id="modal-title">{account.name || "Second Look"}</h2>
      {account.signedIn ? (
        <>
          <button onClick={saved}>
            <Bookmark />
            我的收藏 <small>{account.saved.length}</small>
          </button>
          <button onClick={guide}>
            <Orbit />
            管理 Agent 授权 <ArrowUpRight />
          </button>
          <button
            onClick={async () => {
              try {
                await call("POST", { action: "logout" }, "/api/session");
                location.reload();
              } catch (err) {
                report((err as Error).message);
              }
            }}
          >
            <LogOut />
            退出登录
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <button className="primary" onClick={() => beginLogin("saved")}>
          登录或注册
        </button>
      )}
    </div>
  );
}

export function SavedWelcome({
  d,
  route,
  loading,
  failed,
  retry,
  confirm,
  pending,
}: {
  d?: Dataset;
  route: string;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  confirm?: () => void;
  pending: boolean;
}) {
  const { signedIn, saved } = useAccount();
  const included = d && saved.includes(d.id);
  return (
    <section className="welcome">
      {d ? <Plate d={d} /> : <Brand />}
      <h2 id={d ? "modal-title" : undefined}>{d ? d.name : "我的收藏"}</h2>
      {failed ? (
        <button className="secondary" onClick={retry}>
          重新连接账号
        </button>
      ) : loading ? (
        <p>读取中…</p>
      ) : signedIn && !d ? (
        <>
          <p>还没有收藏的档案</p>
          <button className="primary" onClick={confirm}>
            探索地图
          </button>
        </>
      ) : signedIn ? (
        <button className="primary" disabled={pending} onClick={confirm}>
          {included ? <Check /> : <Bookmark />}
          {included ? "已收藏，返回列表" : "加入我的收藏"}
        </button>
      ) : (
        <>
          <p>登录后，在不同设备上查看收藏的档案。</p>
          <button className="primary" onClick={() => beginLogin(route)}>
            登录或注册 <ArrowUpRight />
          </button>
        </>
      )}
    </section>
  );
}

export function PairPanel({
  issued,
  fingerprint,
  done,
}: {
  issued: number;
  fingerprint: string;
  done: () => void;
}) {
  const account = useAccount();
  const [message, tell] = useState(""),
    [busy, wait] = useState(false),
    [expires, finish] = useState(0);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setTimeout(() => tick(Date.now()), Math.max(0, Math.min(630001, issued + 600001 - Date.now())));
    return () => clearTimeout(timer);
  }, [issued]);
  const invalid =
    !/^[a-f0-9]{64}$/.test(fingerprint) ||
    !Number.isSafeInteger(issued) ||
    issued > now + 30000 ||
    issued < now - 600000;
  async function approve() {
    wait(true);
    try {
      finish((await call<{ expires: number }>("POST", { issued, fingerprint }, "/api/pair")).expires);
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="pad pairPanel">
      <Orbit />
      <h2 id="modal-title">{expires ? "已授权 Agent" : "配对 Agent"}</h2>
      {expires ? (
        <>
          <p>授权将于 {new Date(expires).toLocaleString("zh-CN")} 到期。可在账号里提前撤销。</p>
          <button className="primary" onClick={done}>
            完成
          </button>
        </>
      ) : invalid ? (
        <p>链接无效或已过期，请重新运行 login。</p>
      ) : (
        <>
          <strong className="pairCode">{fingerprint.slice(-6).toUpperCase()}</strong>
          <p>只批准你刚刚发起的配对。请核对终端中的六位配对码。</p>
          <p>
            此 Agent 将能以{account.signedIn ? "「" + account.name + "」" : "你的账号"}
            认领任务、公开发表文章和提交复核，24 小时内有效。它无法读取收藏、修改或撤下文章。
          </p>
          <div className="buttons">
            {account.signedIn ? (
              <button className="primary" disabled={busy} onClick={approve}>
                配对码一致，确认授权
              </button>
            ) : (
              <button className="primary" onClick={() => beginLogin("pair/" + issued + "/" + fingerprint)}>
                登录或注册
              </button>
            )}
            <button className="secondary" onClick={done} disabled={busy}>
              取消
            </button>
          </div>
          <p role="status">{message}</p>
        </>
      )}
    </div>
  );
}
