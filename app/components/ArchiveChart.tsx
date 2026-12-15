import { useEffect, useMemo, useRef, useState } from "react";
import type { Dataset } from "../../lib/catalog";
import { makePlot, precision, reading, type Observation, type Plot } from "../../lib/plots";
import { num } from "../client";

// Rounded grid labels are independent of the data extrema and never replace point values.
function verticalAxis(values: number[], log: boolean, bars: boolean) {
  const transform = log ? Math.log10 : (v: number) => v;
  const low = bars ? 0 : transform(Math.min(...values));
  const high = transform(Math.max(...values));
  const desired = (high - low) / 3 || 1;
  const base = 10 ** Math.floor(Math.log10(desired));
  const spacing = log ? Math.ceil(desired) : base * ([1, 2, 2.5, 5, 10].find((v) => v >= desired / base) ?? 10);
  const step = bars ? Math.max(1, spacing) : spacing;
  const a = log ? Math.floor(low) : Math.floor(low / step) * step;
  const b = log ? Math.ceil(high) : Math.ceil(high / step) * step;
  const ticks = [];
  for (let i = 0; i <= Math.round((b - a) / step); i++) {
    const raw = a + i * step;
    const value = log ? 10 ** raw : Math.abs(raw) < step * 1e-8 ? 0 : raw;
    if (raw <= b + step * 0.001)
      ticks.push({ label: precision(+value.toPrecision(6)), top: 1 - (raw - a) / (b - a || 1) });
  }
  return { ticks, scale: (v: number) => 1 - (transform(v) - a) / (b - a || 1) };
}

function layout(d: Dataset, plot: Plot) {
  const spec = reading[d.id],
    { points, bars } = plot;
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const log = !!spec.log;
  const tx = log ? Math.log10 : (v: number) => v;
  const lo = tx(Math.min(...xs)),
    hi = tx(Math.max(...xs));
  const { scale, ticks } = verticalAxis(ys, log, bars);
  const marks = points.map((p, i) => ({
    ...p,
    left: bars ? (i + 0.5) / points.length : (tx(p.x) - lo) / (hi - lo || 1),
    top: scale(p.y),
  }));
  const mid = marks.reduce((best, m) => (Math.abs(m.left - 0.5) < Math.abs(best.left - 0.5) ? m : best));
  const axis = bars && marks.length <= 6 ? marks : [marks[0], mid, marks.at(-1)!];
  const picks = axis.filter(
    (m, i) => i === 0 || i === axis.length - 1 || (m.left > 0.28 && m.left < 0.72) || (bars && marks.length <= 6),
  );
  const horizontal = picks.map((p, i) => {
    const range = p.label.split(" – ");
    return {
      left: p.left,
      label: range.length === 1 ? p.label : i === 0 ? range[0] : i === picks.length - 1 ? range[1] : p.label,
    };
  });
  return { marks, ticks, horizontal };
}

function draw(canvas: HTMLCanvasElement, graph: ReturnType<typeof layout>, d: Dataset, plot: Plot) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.clientWidth - 8,
    height = canvas.clientHeight - 8;
  if (width <= 0 || height <= 0) return;
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round((width + 8) * ratio);
  canvas.height = Math.round((height + 8) * ratio);
  ctx.scale(ratio, ratio);
  ctx.translate(4, 4);
  const { marks } = graph;
  const kind = reading[d.id].kind;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.fillStyle = ctx.strokeStyle = "#26635f";
  if (plot.bars) {
    const step = width / marks.length,
      barWidth = Math.min(42, step * 0.78);
    for (const p of marks) {
      ctx.fillRect(p.left * width - barWidth / 2, p.top * height, barWidth, (1 - p.top) * height);
    }
    return;
  } else if (kind === "line") {
    ctx.beginPath();
    for (const [i, p] of marks.entries()) {
      if (!i || p.gap) ctx.moveTo(p.left * width, p.top * height);
      else ctx.lineTo(p.left * width, p.top * height);
    }
    ctx.lineWidth = marks.length > 500 ? 0.95 : 1.6;
    ctx.stroke();
    if (marks.length > 60) return;
  }
  const r = marks.length > 500 ? 1.7 : marks.length > 120 ? 2.3 : 3;
  ctx.globalAlpha = marks.length > 500 ? 0.5 : 0.8;
  for (const p of marks) {
    ctx.beginPath();
    ctx.arc(p.left * width, p.top * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function readingText(p: Observation) {
  return p.label + "  ·  " + precision(p.y) + (p.n ? "  ·  " + p.n + " 个经济体" : "");
}
export function ArchiveChart({ d, rows }: { d: Dataset; rows: string[][] }) {
  const spec = reading[d.id];
  const plot = useMemo(() => makePlot(d, rows), [d, rows]);
  const graph = useMemo(() => layout(d, plot), [d, plot]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [focus, highlight] = useState<number | null>(null);
  const { marks, ticks, horizontal } = graph;
  const active = focus === null ? null : marks[focus];
  useEffect(() => {
    const el = canvas.current!;
    const render = () => draw(el, graph, d, plot);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(el);
    return () => observer.disconnect();
  }, [d, plot, graph]);
  function locate(e: React.PointerEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    let best = Infinity,
      at = 0;
    marks.forEach((p, i) => {
      const distance =
        (x - p.left * rect.width) ** 2 + (spec.kind === "dots" ? (y - p.top * rect.height) ** 2 : 0);
      if (distance < best) {
        best = distance;
        at = i;
      }
    });
    highlight(at);
  }
  const description =
    spec.kind === "annual"
      ? "各年有记录经济体的中位数"
      : spec.log
        ? "双对数坐标"
        : plot.valid < d.rows
          ? num(plot.valid) + " 行有效记录"
          : "";
  return (
    <figure className="archiveChart">
      <figcaption>
        <b>{spec.vertical}</b>
        <span>{description}</span>
      </figcaption>
      <div
        className="chartInk"
        role="slider"
        tabIndex={0}
        aria-label={spec.horizontal + " 与 " + spec.vertical}
        aria-valuemin={1}
        aria-valuemax={marks.length}
        aria-valuenow={(focus ?? 0) + 1}
        aria-valuetext={readingText(active || marks[0])}
        onPointerMove={locate}
        onPointerDown={locate}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") highlight(null);
        }}
        onBlur={() => highlight(null)}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) highlight(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Home") highlight(0);
          else if (e.key === "End") highlight(marks.length - 1);
          else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
            highlight(
              Math.max(
                0,
                Math.min(marks.length - 1, (focus ?? 0) + (["ArrowUp", "ArrowRight"].includes(e.key) ? 1 : -1)),
              ),
            );
          else return;
          e.preventDefault();
        }}
      >
        {ticks.map((t) => (
          <span key={t.label} className="chartRule" style={{ top: 100 * t.top + "%" }}>
            <i>{t.label}</i>
          </span>
        ))}
        <canvas aria-hidden="true" ref={canvas} />
        {horizontal.map((t) => (
          <span className="chartTick" key={t.left} style={{ left: 100 * t.left + "%" }}>
            {t.label}
          </span>
        ))}
        {active && (
          <span className="chartProbe" style={{ left: 100 * active.left + "%", top: 100 * active.top + "%" }} />
        )}
      </div>
      <div className="chartReadout">{active ? <strong>{readingText(active)}</strong> : spec.horizontal}</div>
    </figure>
  );
}
