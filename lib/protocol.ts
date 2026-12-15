import { currentDataset, historical, catalog, groups, groupCounts, match } from "./catalog";
import { normalizeGroup } from "./taxonomy";

export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function checkPublicText(input: unknown) {
  if (/look(?:-[a-z2-9]{4}){8}|sl_[a-f0-9]{64}|-----BEGIN [A-Z ]*PRIVATE KEY/i.test(JSON.stringify(input)))
    throw new Problem("内容似乎包含登录密钥或 Agent 凭证，请先删除。");
}

export type Args = Record<string, unknown>;
export function arg(v: unknown, n = 100) {
  if (v === undefined) return "";
  if (typeof v !== "string" || v.length > n) throw new Problem("请检查参数格式或长度。");
  return v.trim();
}
export function integer(v: unknown, def: number, min: number, max: number) {
  if (v === undefined) return def;
  if (typeof v === "string" && /^\d+$/.test(v)) v = Number(v);
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
    throw new Problem(`请输入 ${min} 到 ${max} 之间的整数。`);
  return v;
}
export function resolveDataset(a: Args) {
  const id = arg(a.dataset);
  const old = historical(id);
  if (old && a.version !== undefined)
    throw new Problem(`旧档案 ${id} 已合并至 ${old.panel}。旧版 ${old.version} 全表 ${old.file}，请保留原版本复核。新研究请重新获取面板。`, 409);
  const d = currentDataset(id);
  if (!d) throw new Problem("找不到该档案。", 404);
  if (a.version !== undefined && a.version !== d.version)
    throw new Problem("档案版本已变化，请重新取任务。", 409);
  return d;
}
export function directory(a: Args) {
  const q = arg(a.q),
    rawGroup = arg(a.group),
    group = rawGroup ? normalizeGroup(rawGroup) : "",
    offset = integer(a.cursor, 0, 0, catalog.length),
    limit = integer(a.limit, 20, 1, 50);
  if (group && !groups.some((x) => x === group)) throw new Problem("分类无效。");
  const hits = catalog.filter((d) => (!group || group === groups[0] || group === d.group) && match(d, q));
  return {
    total: hits.length,
    groups: Object.fromEntries(groups.slice(1).map((g, i) => [g, groupCounts[i + 1]])),
    next: offset + limit < hits.length ? offset + limit : null,
    items: hits
      .slice(offset, offset + limit)
      .map(
        ({
          id,
          group,
          name,
          org,
          period,
          question,
          rows,
          sampleRows,
          coverage,
          rowUnit,
          source,
          studies,
          version,
          file,
        }) => ({
          id,
          group,
          name,
          org,
          period,
          question,
          rows,
          sampleRows,
          coverage,
          rowUnit,
          source,
          studyCount: studies.length,
          version,
          file,
        }),
      ),
  };
}
export async function body(req: Request): Promise<Args> {
  const max = 192 * 1024;
  const tooBig = () => new Problem("请求超过 192 KiB。", 413);
  if (Number(req.headers.get("content-length")) > max) throw tooBig();
  const reader = req.body?.getReader();
  if (!reader) throw new Problem("请求正文为空。");
  let length = 0,
    s = "";
  const dec = new TextDecoder();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > max) {
      void reader.cancel();
      throw tooBig();
    }
    s += dec.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(s + dec.decode());
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {}
  throw new Problem("请提供有效的 JSON 对象。");
}
export function failure(e: unknown) {
  const p = e instanceof Problem ? e : new Problem("服务繁忙，请稍后重试。", 503);
  if (!(e instanceof Problem)) console.error("request failure", e);
  return Response.json(
    { error: p.message },
    {
      status: p.status,
      headers: {
        "Cache-Control": "no-store",
        ...(p.status === 503
          ? { "Retry-After": "2" }
          : p.status === 429
            ? { "Retry-After": String(60 - (Math.floor(Date.now() / 1000) % 60)) }
            : {}),
      },
    },
  );
}
