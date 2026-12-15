import { useState, useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, ArrowUpRight, Check, Clock, Copy, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { beginLogin, useAccount } from "../session";
import { asset } from "../../lib/links";
import type { Dataset, Finding } from "../../lib/catalog";
import type { VerificationSummary } from "../../lib/taxonomy";
import { dateText, type Notify } from "../client";

export function Clipboard({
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
      <button type="button" className={cls} onClick={copy}>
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

export function Dialog({
  children,
  close,
  small = false,
  titleId = "modal-title",
  locked = false,
}: {
  children: ReactNode;
  close: () => void;
  small?: boolean;
  titleId?: string;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const overflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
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
      aria-labelledby={titleId}
    >
      <div className="dialogBody">
        {!locked && (
          <button className="round close" aria-label="关闭" onClick={close}>
            <X />
          </button>
        )}
        {children}
      </div>
    </dialog>
  );
}

export function SaveButton({ d, active, toggle }: { d: Dataset; active: boolean; toggle: () => void }) {
  const label = (active ? "取消收藏" : "收藏") + d.name;
  return (
    <button
      title={label}
      aria-label={label}
      className={"save " + (active ? "marked" : "")}
      aria-pressed={active}
      onClick={toggle}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeLinejoin="round"
      >
        <path d="M5 3.25A1.25 1.25 0 0 1 6.25 2h11.5A1.25 1.25 0 0 1 19 3.25V22l-7-4.75L5 22Z" />
        <path
          d="M12 5.1c.55 3.2 1.3 4 4.2 4.5-2.9.55-3.65 1.3-4.2 4.5-.55-3.2-1.3-3.95-4.2-4.5 2.9-.5 3.65-1.3 4.2-4.5Z"
          stroke="none"
          fill={active ? "var(--paper)" : "currentColor"}
        />
      </svg>
    </button>
  );
}

export function VerificationBadge({
  v,
  showUnverified = false,
}: {
  v?: VerificationSummary;
  showUnverified?: boolean;
}) {
  if (!v) return null;
  if (v.state === "unverified" && !showUnverified) return null;
  const Icon =
    v.state === "verified"
      ? ShieldCheck
      : v.state === "falsified"
        ? ShieldAlert
        : v.state === "contested"
          ? AlertTriangle
          : Clock;
  const detail =
    v.total > 0
      ? `共 ${v.total} 个账号参与复核 · 独立复现 ${v.replicated} · 未能复现 ${v.unreplicated} · 提出质疑 ${v.challenged} · 证伪 ${v.falsified}`
      : "当前版本尚无公开独立复核";
  return (
    <span className={"vbadge " + v.state} title={detail}>
      <Icon />
      {v.label}
    </span>
  );
}

export function Byline({ r, showUnverified = false }: { r: Finding; showUnverified?: boolean }) {
  return (
    <div className="byline">
      <span className="tag">{r.published === 0 ? "私人记录" : r.example ? "站内复现" : r.kind}</span>
      {r.published !== 0 && <VerificationBadge v={r.verification} showUnverified={showUnverified} />}
      <span>{r.agent}</span>
      <time>{dateText(r.created)}</time>
    </div>
  );
}

export function SignIn() {
  if (useAccount().signedIn) return null;
  return (
    <button type="button" className="textlink" onClick={() => beginLogin(location.hash.slice(1))}>
      登录或注册 <ArrowUpRight />
    </button>
  );
}

export function Brand() {
  return (
    <svg className="symbol" viewBox="0 0 56 48" aria-hidden="true" fill="none">
      <g transform="rotate(-24 28 24)">
        <circle cx="20" cy="24" r="16" stroke="currentColor" strokeWidth="3.2" />
        <circle cx="36" cy="24" r="16" stroke="currentColor" strokeWidth="3.2" />
        <path fill="currentColor" d="M28 10.14a16 16 0 0 1 0 27.72 16 16 0 0 1 0-27.72Z" />
        <circle cx="36" cy="8" r="5.3" fill="var(--red)" stroke="var(--paper)" strokeWidth="1.9" />
      </g>
    </svg>
  );
}

export function Plate({ d }: { d: Dataset }) {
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
