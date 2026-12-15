import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  MapPin,
  Orbit,
  Dices,
  X,
} from "lucide-react";
import { asset } from "../../lib/links";
import { placeOf, regionOf, regions, type Region } from "../../lib/geography";
import { type Dataset } from "../../lib/catalog";
import { num, type Sort } from "../client";
import { Plate, SaveButton } from "./Primitives";
import { Globe } from "./Globe";

type Props = {
  data: Dataset[];
  selected: Dataset;
  pick: (d: Dataset) => void;
  inspect: (d: Dataset) => void;
  saved: string[];
  toggle: (d: Dataset) => void;
};
export function RegionFilter({ data, value, change }: { data: Dataset[]; value: Region; change: (r: Region) => void }) {
  return (
    <div className="regions" role="group" aria-label="按空间范围筛选">
      {(Object.keys(regions) as Region[]).map((r) => {
        const count = r === "all" ? data.length : data.filter((d) => regionOf(d.id) === r).length;
        return (
          <button
            key={r}
            aria-pressed={r === value}
            disabled={!count && r !== "all" && r !== value}
            onClick={() => change(r)}
          >
            {regions[r]}
            <small>{count}</small>
          </button>
        );
      })}
    </div>
  );
}
export function Observatory({ data, selected: d, pick, inspect, saved, toggle, filters }: Props & { filters: string }) {
  const [cluster, group] = useState<string[]>([]);
  const [drawer, show] = useState(false);
  useEffect(() => {
    show(false);
    group([]);
  }, [filters]);
  const at = data.indexOf(d),
    region = regionOf(d.id);
  const byId = new Map(data.map((v) => [v.id, v]));
  const subset = cluster.length ? cluster.flatMap((id) => byId.get(id) || []) : data;
  function openMarker(ids: string[]) {
    if (ids.length === 1 && ids[0] === d.id) {
      inspect(d);
      return;
    }
    if (!ids.includes(d.id)) pick(byId.get(ids[0])!);
    group(ids);
    show(ids.length > 1);
  }
  function jump(to: number) {
    pick(data[(to + data.length) % data.length]);
    show(false);
  }
  const reset = () => show(false);
  return (
    <div className="observatory">
      <Globe data={data} id={d.id} pick={openMarker} />
      <section className="specimen">
        {drawer && subset.length > 1 && subset.includes(d) ? (
          <div className="localIndex">
            <div>
              <strong>
                {!cluster.length
                  ? "匹配的档案"
                  : region === "place"
                    ? "附近的档案"
                    : region === "sky"
                      ? "相关天文档案"
                      : d.group}{" "}
                · {subset.length}
              </strong>
              <button aria-label="收起附近档案" onClick={reset}>
                <X />
              </button>
            </div>
            <section>
              {subset.map((v) => (
                <button
                  className="localItem"
                  key={v.id}
                  onClick={() => {
                    pick(v);
                    reset();
                  }}
                >
                  <Plate d={v} />
                  <span>
                    <small>{placeOf(v.id)}</small>
                    {v.name}
                  </span>
                </button>
              ))}
            </section>
          </div>
        ) : (
          <div key={d.id} className="specimenBody" aria-live="polite">
            <div className="specimenArt">
              <Plate d={d} />
            </div>
            <div className="geoCaption">
              {region === "place" ? <MapPin /> : <Orbit />}
              <span>{placeOf(d.id)}</span>
              <i />
              <span>{d.group}</span>
            </div>
            <h1 className={d.name.length > 23 ? "long" : d.name.length > 10 ? "middle" : ""}>{d.name}</h1>
            <p>{d.question}</p>
            <div className="geoDetails">
              <span>{d.period}</span>
              <span>{d.coverage}</span>
            </div>
            <div className="specimenActions">
              <button className="primary" onClick={() => inspect(d)}>
                查看档案 <ArrowUpRight />
              </button>
              <SaveButton d={d} active={saved.includes(d.id)} toggle={() => toggle(d)} />
            </div>
          </div>
        )}
        <div className="carousel">
          <button title="上一份" aria-label="上一份" disabled={data.length === 1} onClick={() => jump(at - 1)}>
            <ChevronLeft />
          </button>
          <button
            onClick={() => {
              group([]);
              show(!drawer);
            }}
            disabled={data.length < 2}
            title="选择档案"
            aria-label="选择档案"
          >
            <b>{String(at + 1).padStart(2, "0")}</b> / {data.length}
          </button>
          <button title="下一份" aria-label="下一份" disabled={data.length === 1} onClick={() => jump(at + 1)}>
            <ChevronRight />
          </button>
          <button
            className="shuffle"
            disabled={data.length === 1}
            onClick={() => jump(at + 1 + Math.floor(Math.random() * (data.length - 1)))}
          >
            <Dices />
            随机探索
          </button>
        </div>
      </section>
    </div>
  );
}
export function IndexList({
  data,
  selected,
  inspect,
  pick,
  saved,
  toggle,
  sort,
  desc,
  order,
}: Props & { sort: Sort; desc: boolean; order: (s: Sort) => void }) {
  const label = (code: Sort, title: string) => (
    <button className={sort === code ? "isSorted" : ""} onClick={() => order(code)}>
      {title}
      {sort === code ? desc ? <ArrowDown /> : <ArrowUp /> : <ArrowUpDown />}
    </button>
  );
  return (
    <div className="indexList">
      <div className="miniOrder">
        {label("name", "名称")}
        {label("period", "时间")}
        {label("rows", "行数")}
        {label("org", "来源")}
        <small>{data.length} 份</small>
      </div>
      <div className="indexHead indexGrid">
        <div>
          {label("name", "档案名称")}
          <small>{data.length}</small>
        </div>
        <div>地区或范围</div>
        <div>学科</div>
        <div>{label("period", "时间")}</div>
        <div>{label("rows", "行数")}</div>
        <div>{label("org", "来源")}</div>
        <div>操作</div>
      </div>
      {data.map((d) => (
        <article className={"indexRow indexGrid" + (selected === d ? " chosenRow" : "")} key={d.id}>
          <button className="indexName" title={d.name} onClick={() => inspect(d)}>
            <Plate d={d} />
            <span>{d.name}</span>
          </button>
          <button className="indexPlace" title={"在地图中探索 · " + placeOf(d.id)} onClick={() => pick(d)}>
            {placeOf(d.id)}
          </button>
          <span>{d.group}</span>
          <span>{d.period}</span>
          <span>{num(d.rows)}</span>
          <span title={d.org}>{d.org}</span>
          <div className="indexTools">
            <button title="在地图中查看" aria-label={"地图 · " + d.name} onClick={() => pick(d)}>
              <Orbit />
            </button>
            <a download href={asset(d.file)} title="下载 CSV" aria-label={"下载 · " + d.name}>
              <Download />
            </a>
            <SaveButton d={d} active={saved.includes(d.id)} toggle={() => toggle(d)} />
          </div>
        </article>
      ))}
    </div>
  );
}
