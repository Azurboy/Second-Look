import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, LocateFixed, Rotate3d } from "lucide-react";
import { asset } from "../../lib/links";
import { anchors, pointFor, sky, regionOf } from "../../lib/geography";
import { type Camera, clamp, cluster, paint, wrap } from "../../lib/globe";
import type { Dataset } from "../../lib/catalog";

type PickIDs = (ids: string[]) => void;
const positions = [
  [48, 48],
  [69, 62],
  [26, 36],
  [77, 24],
  [24, 70],
  [82, 49],
  [52, 12],
  [53, 84],
];
const Stars = memo(function Stars() {
  return (
    <svg className="stardust" aria-hidden="true" viewBox="0 0 740 620" preserveAspectRatio="none">
      {Array.from({ length: 180 }, (_, i) => {
        const x = (83 + i * 569) % 740,
          y = (i * i * 173 + i * 293 + 17) % 620;
        return i % 16 ? (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={0.55 + (i % 6) * 0.13}
            fill="currentColor"
            opacity={0.18 + 0.09 * (i % 4)}
          />
        ) : (
          <path key={i} d={"M" + x + " " + (y - 6) + "l1 5 4 1-4 1-1 5-1-5-4-1 4-1Z"} />
        );
      })}
    </svg>
  );
});
function Sky({ id, ids, pick }: { id: string; ids: Set<string>; pick: PickIDs }) {
  return (
    <div className="starAtlas">
      <Stars />
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {[17, 25, 33, 43, 47].map((r, i) => (
          <ellipse
            key={r}
            cx="48"
            cy="48"
            rx={r}
            ry={r * 0.73}
            transform={"rotate(" + (-32 + i * 19) + " 48 48)"}
          />
        ))}
      </svg>
      {sky.map((a, i) => {
        const found = a.ids.filter((k) => ids.has(k));
        return (
          found.length > 0 && (
            <button
              key={a.name}
              style={{ left: positions[i][0] + "%", top: positions[i][1] + "%" }}
              className={"heaven planet" + i}
              aria-pressed={found.includes(id)}
              onClick={() => pick(found)}
            >
              {i === 1 || i === 3 ? (
                <img src={asset("/plates/plate-" + (i === 1 ? "12" : "01") + ".webp")} alt="" />
              ) : (
                <i />
              )}
              <span>
                {a.name}
                {found.length > 1 ? " · " + found.length : ""}
              </span>
            </button>
          )
        );
      })}
      <small>非实际星位</small>
    </div>
  );
}
function viewFor(id: string, zoom = 1): Camera {
  const a = pointFor(id);
  if (!a) return { lon: 108, lat: 17, zoom };
  return { lon: wrap(a.lon - 18 / zoom), lat: clamp(a.lat - 13 / zoom, -90, 90), zoom };
}
export function Globe({ data, id, pick }: { data: Dataset[]; id: string; pick: PickIDs }) {
  const [cam, set] = useState(() => viewFor(id)),
    [size, resize] = useState(580),
    [texture, ready] = useState<ImageData>(),
    [failed, fail] = useState(false);
  const [moving, move] = useState(false);
  const section = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    frame = useRef(0);
  const pointer = useRef<{
    x: number;
    y: number;
    cam: Camera;
    id: number;
    vx: number;
    vy: number;
    t: number;
    queued: boolean;
  } | null>(null);
  const ids = useMemo(() => new Set(data.map((d) => d.id)), [data]);
  const points = useMemo(
    () => anchors.map((a) => ({ ...a, ids: a.ids.filter((k) => ids.has(k)) })).filter((a) => a.ids.length),
    [ids],
  );
  const nodes = cluster(points, cam, size, id);
  const region = regionOf(id);
  const stars = region === "sky";
  const thematic = region === "world" || region === "other";
  const topics = useMemo(() => {
    const groups = new Map<string, string[]>();
    if (thematic)
      for (const d of data)
        if (regionOf(d.id) === region) {
          if (!groups.has(d.group)) groups.set(d.group, []);
          groups.get(d.group)!.push(d.id);
        }
    return Array.from(groups);
  }, [data, region, thematic]);
  useEffect(() => {
    const el = section.current!;
    const observer = new ResizeObserver(() => resize(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (!alive) return;
      const flat = document.createElement("canvas");
      flat.width = Math.min(3600, img.naturalWidth);
      flat.height = flat.width / 2;
      const ctx = flat.getContext("2d");
      if (!ctx) {
        fail(true);
        return;
      }
      try {
        ctx.drawImage(img, 0, 0, flat.width, flat.height);
        ready(ctx.getImageData(0, 0, flat.width, flat.height));
      } catch {
        fail(true);
      }
    };
    img.onerror = () => {
      if (alive) fail(true);
    };
    img.src = asset("/atlas/relief.jpg");
    return () => {
      alive = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (!canvas.current || !texture || stars) return;
    const side = Math.round(Math.min(moving ? 430 : 1350, size * Math.min(devicePixelRatio || 1, 2)));
    if (side > 0) paint(canvas.current, texture, cam, side);
  }, [texture, cam, size, moving, stars]);
  const destination = useRef<Camera | null>(null);
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function stop() {
    cancelAnimationFrame(frame.current);
    destination.current = null;
    pointer.current = null;
    move(false);
  }
  function fly(to: Camera) {
    stop();
    const lon = wrap(to.lon - cam.lon),
      lat = to.lat - cam.lat,
      zoom = to.zoom - cam.zoom;
    const angle = Math.hypot(lon, lat);
    if (reduced() || !texture || angle + Math.abs(zoom) < 0.001) {
      set(to);
      return;
    }
    const duration = zoom !== 0 && angle < 10 ? 310 : Math.min(960, 370 + 46 * Math.sqrt(angle));
    const start = performance.now();
    destination.current = to;
    move(true);
    function tick(t: number) {
      const f = clamp((t - start) / duration, 0, 1);
      if (f >= 1) {
        set(to);
        move(false);
        destination.current = null;
        return;
      }
      const v = zoom !== 0 && angle < 10 ? 1 - (1 - f) ** 3 : f * f * f * (10 + f * (6 * f - 15));
      set({ lon: wrap(cam.lon + v * lon), lat: cam.lat + v * lat, zoom: cam.zoom + v * zoom });
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }
  useEffect(() => {
    if (!stars && !thematic) fly(viewFor(id));
    else {
      stop();
      set(viewFor(id));
    }
    return () => cancelAnimationFrame(frame.current);
  }, [id, stars]);
  function turn(lon: number, lat: number) {
    const base = destination.current || cam;
    fly({ ...base, lon: wrap(base.lon + lon), lat: clamp(base.lat + lat, -90, 90) });
  }
  function zoom(change: number) {
    const base = destination.current || cam;
    const target = clamp(base.zoom + change, 1, 4);
    const focus = viewFor(id, base.zoom);
    // Keep the selected marker in view, but respect a manually rotated camera.
    fly(base.lon === focus.lon && base.lat === focus.lat ? viewFor(id, target) : { ...base, zoom: target });
  }
  function drag(e: React.PointerEvent) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (!dx && !dy) return;
    const dt = Math.max(5, e.timeStamp - p.t);
    const factor = 138 / Math.max(1, size * p.cam.zoom);
    const dxDeg = -dx * factor,
      dyDeg = dy * factor;
    const weight = 1 - Math.exp(-dt / 28);
    p.vx += (dxDeg / dt - p.vx) * weight;
    p.vy += (dyDeg / dt - p.vy) * weight;
    p.x = e.clientX;
    p.y = e.clientY;
    p.t = e.timeStamp;
    p.cam = { ...p.cam, lon: wrap(p.cam.lon + dxDeg), lat: clamp(p.cam.lat + dyDeg, -90, 90) };
    if (!p.queued) {
      p.queued = true;
      frame.current = requestAnimationFrame(() => {
        p.queued = false;
        move(true);
        set(p.cam);
      });
    }
  }
  function release(e: React.PointerEvent) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    if (e.type === "pointerup") drag(e);
    stop();
    set(p.cam);
    if (e.type !== "pointerup" || e.timeStamp - p.t > 75 || reduced()) return;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed < 0.018) return;
    const start = performance.now();
    const distance = 155 * Math.min(1, 0.34 / (p.cam.zoom * speed));
    move(true);
    const { cam: origin, vx, vy } = p;
    function coast(t: number) {
      const decay = Math.exp(-Math.max(0, t - start) / 155);
      const travel = distance * (1 - decay);
      set({ ...origin, lon: wrap(origin.lon + vx * travel), lat: clamp(origin.lat + vy * travel, -90, 90) });
      if (decay * distance * speed > 0.09) frame.current = requestAnimationFrame(coast);
      else move(false);
    }
    frame.current = requestAnimationFrame(coast);
  }
  const shown = nodes.find((n) => n.ids.includes(id));
  const saturn = ids.has("saturn") && !stars && !thematic;
  return (
    <div className="globeZone">
      <Stars />
      <div className="sphereBox" data-moving={moving} ref={section}>
        <div aria-hidden="true" className="watchface" />
        <div aria-hidden="true" className="orbitPath" />
        {stars ? (
          <Sky id={id} ids={ids} pick={pick} />
        ) : (
          <>
            <div
              className="terra"
              tabIndex={thematic ? -1 : 0}
              aria-hidden={thematic || undefined}
              role="group"
              aria-label="可旋转地球。方向键旋转，加减键缩放，Home 键复位"
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                const delta = 12 / cam.zoom;
                switch (e.key) {
                  case "ArrowLeft":
                    turn(-delta, 0);
                    break;
                  case "ArrowRight":
                    turn(delta, 0);
                    break;
                  case "ArrowDown":
                    turn(0, -delta);
                    break;
                  case "ArrowUp":
                    turn(0, delta);
                    break;
                  case "Home":
                    fly(viewFor(id));
                    break;
                  case "+":
                  case "=":
                    zoom(0.5);
                    break;
                  case "-":
                    zoom(-0.5);
                    break;
                  default:
                    return;
                }
                e.preventDefault();
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest("button")) return;
                stop();
                e.currentTarget.setPointerCapture(e.pointerId);
                pointer.current = {
                  x: e.clientX,
                  y: e.clientY,
                  cam,
                  id: e.pointerId,
                  vx: 0,
                  vy: 0,
                  t: e.timeStamp,
                  queued: false,
                };
              }}
              onPointerMove={drag}
              onPointerUp={release}
              onPointerCancel={release}
              onLostPointerCapture={release}
            >
              <canvas ref={canvas} aria-hidden="true" />
              {failed && <p className="mapError">底图加载失败，可切换到数据列表</p>}
            </div>
            {thematic ? (
              <div className="topicSphere">
                <strong>{region === "world" ? "全球与跨地区" : "无单一地点"}</strong>
                <div>
                  {topics.map(([label, list]) => (
                    <button key={label} onClick={() => pick(list)} aria-pressed={list.includes(id)}>
                      {label}
                      <small>{list.length}</small>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              nodes.map((n, i) => {
                const active = n === shown;
                const label = [...new Set(n.ids.map((k) => pointFor(k)?.name))].join("、");
                const visible =
                  !active &&
                  i < 14 &&
                  n.z > 0.28 &&
                  Math.abs(n.x) < 0.86 &&
                  nodes.every(
                    (o, j) =>
                      i === j || Math.abs(n.x - o.x) * size > 122 || o.y < n.y || Math.abs(n.y - o.y) * size > 84,
                  );
                return (
                  <button
                    key={n.name}
                    className={"mapMark" + (visible ? " labelled" : "")}
                    data-side={n.x > 0.58 ? "left" : "right"}
                    title={label + " · " + n.ids.length + " 份档案"}
                    aria-label={label + " · " + n.ids.length + " 份档案"}
                    aria-pressed={active}
                    style={{ left: (n.x + 1) * 50 + "%", top: (n.y + 1) * 50 + "%" }}
                    onClick={() => {
                      if (active) fly(viewFor(id));
                      pick(n.ids);
                    }}
                  >
                    <i>{n.ids.length > 1 ? n.ids.length : null}</i>
                    <span>{n.name}</span>
                  </button>
                );
              })
            )}
            {shown && !thematic && (
              <div
                className="leader"
                key={id}
                data-flip={shown.x > 0.64}
                data-low={shown.y < -0.74}
                style={{ left: (shown.x + 1) * 50 + "%", top: (shown.y + 1) * 50 + "%" }}
              >
                <i />
                <b>{shown.name}</b>
              </div>
            )}
            {saturn && (
              <button
                className="satellite"
                title="探索土星卫星轨道"
                aria-label="探索土星卫星轨道"
                onClick={() => pick(["saturn"])}
              >
                <img alt="" src={asset("/plates/plate-01.webp")} />
                <span>土星</span>
              </button>
            )}
          </>
        )}
      </div>
      {(stars || thematic) && points.length > 0 && (
        <button className="backEarth" onClick={() => pick([points[0].ids[0]])}>
          <Rotate3d />
          返回地球
        </button>
      )}
      {!stars && !thematic && (
        <div className="mapTools">
          <button disabled={cam.zoom <= 1} aria-label="缩小" title="缩小" onClick={() => zoom(-0.5)}>
            <Minus />
          </button>
          <button disabled={cam.zoom >= 4} aria-label="放大" title="放大" onClick={() => zoom(0.5)}>
            <Plus />
          </button>
          <button title="回到当前档案" aria-label="回到当前档案" onClick={() => fly(viewFor(id))}>
            <LocateFixed />
          </button>
        </div>
      )}
    </div>
  );
}
