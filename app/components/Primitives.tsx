import { useState, useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, ArrowUpRight, Check, Clock, Copy, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { loginURL, useAccount } from "../session";
import { asset } from "../../lib/links";
import type { Dataset, Finding } from "../../lib/catalog";
import type { VerificationSummary } from "../../lib/taxonomy";
import { dateText, num, type Notify } from "../client";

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
    <a className="textlink" href={loginURL(location.hash.slice(1))} target="_top">
      用 ChatGPT 登录 <ArrowUpRight />
    </a>
  );
}

export function Brand() {
  return (
    <svg className="symbol" viewBox="0 0 48 48" aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M2.5 24Q24 -2 45.5 24Q24 50 2.5 24Z" />
        <circle cx="24" cy="24" r="12.8" />
      </g>
      <path d="M24 14Q25 23 33.5 24Q25 25 24 34Q23 25 14.5 24Q23 23 24 14Z" fill="var(--red)" />
      <circle cx="38" cy="9.2" r="3.4" fill="var(--red)" stroke="var(--paper)" strokeWidth="1.4" />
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

export function Spark({ d, big = false }: { d: Dataset; big?: boolean }) {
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
