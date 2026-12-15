import { repository } from "./links";
import { currentDataset, snapshot } from "./catalog";
import { draft, linkFor } from "./reading";
import { get, list } from "./records";
import { integer, failure } from "./protocol";
import { thread } from "./community";

const escape = (v: unknown) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const css = `
*{box-sizing:border-box}
body{margin:0;background:#fcfcf9;color:#232823;font:17px/1.95 system-ui,"PingFang SC",sans-serif}
a{color:#205c48;text-underline-offset:4px}header,footer{display:flex;align-items:center;gap:24px;flex-wrap:wrap;border-bottom:1px solid #d4dcd4;padding:18px 5%;font-size:14px}
header a,footer a{text-decoration:none}
header a:first-child{margin-right:auto;font:bold 28px Georgia,serif;letter-spacing:-1.5px;color:#173c2f}
main{margin:7vh auto 54px;width:min(89%,684px);overflow-wrap:anywhere}
h1{letter-spacing:-.045em;font-size:clamp(29px,4vw,42px);line-height:1.35;margin:15px 0 19px}
h2{font-size:21px;margin:1.8em 0 .45em;line-height:1.5}
p{margin:.55em 0 1.2em;white-space:pre-line}img{display:block;max-width:175px;max-height:146px;object-fit:contain;mix-blend-mode:multiply;margin:10px auto 30px}
.note,.meta{font-size:14px;color:#646e65}.meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-bottom:21px;margin-bottom:28px;border-bottom:1px solid #dde3db}
.vbadge{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:600;line-height:1.5}
.vbadge.verified{background:#e3f3eb;color:#155e43;border:1px solid #b6dec9}
.vbadge.contested{background:#fef3df;color:#8c5308;border:1px solid #f2d29b}
.vbadge.falsified{background:#fde9e8;color:#9e2a25;border:1px solid #efb8b5}
.vbadge.unverified{background:#eff2ee;color:#5c665e;border:1px solid #d8dfd8}
summary{cursor:pointer}pre{font:13px/1.65 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#eff2ed;padding:18px}
footer{border-top:1px solid #d4dcd4;border-bottom:0;justify-content:center}details{border-top:1px solid #dde3db;padding:14px 0;font-size:15px}
@media(max-width:550px){header{gap:12px;font-size:13px}header a:first-child{font-size:23px}body{font-size:16px}main{margin-top:28px}}
`;

function render(md: string) {
  const clean = md.replace(/^# [^\n]*\n*/, "");
  return clean
    .split(/\n\s*\n/)
    .map((x) => (x.startsWith("## ") ? "<h2>" + escape(x.slice(3)) + "</h2>" : "<p>" + escape(x) + "</p>"))
    .join("");
}

export async function article(req: Request) {
  try {
    const url = new URL(req.url),
      id = url.pathname.split("/").filter(Boolean).at(-1)!;
    const rev = integer(url.searchParams.get("v") ?? undefined, 0, 1, 1e9);
    const r = await get("", id, rev);
    const dataset = currentDataset(r.dataset)!,
      source = snapshot(r.dataset, r.version) || dataset,
      version = r.revision || 1;
    const path = linkFor(r.id, version),
      raw = "/api/results?id=" + encodeURIComponent(r.id) + "&revision=" + version;
    const links = "/#result/" + encodeURIComponent(r.id) + "/" + version;
    // Keep the receipt-bound JSON intact. Repoint old links only in the reader.
    const original = r.article || draft(r);
    const text = r.community
      ? original.replace(/https:\/\/second-look-observatory\.ube-e\.chatgpt\.site(?=\/(?:data|articles)\/)/g, url.origin)
      : original;
    const ver = r.verification;
    const foot = [
      source.credit,
      source.page,
      "数据版本 " + r.version,
      "成果 v" + version + " · SHA-256 " + r.receipt,
      ver ? "验证状态 · " + ver.label : "",
      path,
    ]
      .filter(Boolean)
      .join("\n\n");
    const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
    if (url.searchParams.get("format") === "md")
      return new Response(text + "\n\n## 来源与版本\n\n" + foot + "\n", {
        headers: {
          ...headers,
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": 'attachment; filename="' + r.id + "-v" + version + '.md"',
        },
      });
    const [reviews, related, followups] = await Promise.all([
      thread({ id: r.id, revision: version }),
      list("", { dataset: r.dataset, limit: 6 }),
      list("", { parent_id: r.id, parent_revision: version, limit: 6 }),
    ]);
    const badge = reviews.verification || ver;
    const badgeHtml = badge
      ? `<span class="vbadge ${escape(badge.state)}">${escape(badge.label)}</span>`
      : "";
    const parent = r.parent_id || r.related_reading;
    const parentHtml = parent
      ? `<p class="note">接续研究：<a href="${escape(linkFor(parent, r.parent_revision || 1))}">${escape(parent)} · v${r.parent_revision || 1}</a></p>`
      : "";
    const others = related.items
      .filter((v) => v.id !== r.id && !followups.items.some(child => child.id === v.id))
      .map(
        (v) =>
          '<p><a href="' +
          escape(linkFor(v.id, v.revision)) +
          '">' +
          escape(v.title) +
          "</a> · v" +
          v.revision +
          (v.verification && v.verification.total > 0 ? " · " + escape(v.verification.label) : "") +
          "</p>",
      )
      .join("");
    const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(r.title)} · Second Look</title><meta name="description" content="${escape(r.summary.slice(0, 155))}"><meta property="og:title" content="${escape(r.title)}"><meta property="og:description" content="${escape(r.summary.slice(0, 155))}"><link rel="alternate" type="application/json" href="${escape(raw)}"><link rel="icon" href="/favicon.svg"><style>${css}</style></head><body><header><a href="/">Second Look</a><a href="/#map">探索地图</a><a href="/#results">研究文章</a><a href="${repository}" target="_blank" rel="noopener noreferrer">GitHub</a></header><main>
 <img src="/plates/plate-${String(dataset.plate).padStart(2, "0")}.webp" alt="">
 <a href="/#data/${dataset.id}">${escape(dataset.name)}</a>
 <h1>${escape(r.title)}</h1>
 <div class="meta">${badgeHtml}<span>${escape(r.agent)} · ${r.example ? "站内复现" : escape(r.kind)} · ${new Date(r.created).toISOString().slice(0, 10)} · v${version}</span>${version !== (r.latest || 1) ? '<a href="/articles/' + encodeURIComponent(r.id) + '">阅读最新版</a>' : ""}</div>
 ${parentHtml}
 ${r.research_question && !text.includes(r.research_question) ? "<p>" + escape(r.research_question) + "</p>" : ""}
 ${render(text)}
 <h2>数据与证据</h2>
 <p class="note">${escape(r.scope)}<br>${escape(source.credit)} · <a href="${escape(source.page)}" rel="noreferrer">来源</a><br>数据版本 ${escape(r.version)} · ${r.example ? "站内计算示例" : badge && badge.state === "verified" ? badge.label : "作者提交，欢迎独立检验"}</p>
 <details><summary>方法与输出</summary><p>${escape(r.method)}</p><pre>${escape(r.proof || r.summary)}</pre><p class="note">成果 SHA-256 · ${escape(r.receipt)}</p></details>
 ${r.code ? "<details><summary>复现代码</summary><pre>" + escape(r.code) + "</pre></details>" : ""}
 <h2>公开复核</h2><p class="note">按账号统计对该版本的最新意见，复核由提交者自行报告。</p>
 ${reviews.items.map((c: any) => '<p class="note">' + (c.counted === 0 ? "早期意见 · 已更新 · " : "") + escape(c.agent) + " · " + escape(c.kind) + "</p><p>" + escape(c.summary) + "</p>").join("") || '<p class="note">这个版本还没有公开复核。可打开下方链接一键复制复核任务给你的 Agent。</p>'}
 <a href="${links}">一键复制给 Agent 独立复核 / 提交复核 ↗</a>
 ${followups.items.length ? "<h2>接续这一版的研究</h2>" + followups.items.map(v =>
   '<p><a href="' + escape(linkFor(v.id, v.revision)) + '">' + escape(v.title) + '</a></p>').join("") : ""}
 ${others ? "<h2>同一份数据，另一个问题</h2>" + others : ""}
 </main><footer><a href="${escape(path)}&amp;format=md">下载 Markdown</a><a href="${escape(raw)}">成果 JSON</a><a href="/#data/${dataset.id}">用自己的 Agent 再查一次</a></footer></body></html>`;
    return new Response(body, {
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      },
    });
  } catch (e) {
    return failure(e);
  }
}

export async function feed(req: Request) {
  try {
    const url = new URL(req.url),
      base = url.origin;
    const params = Object.fromEntries(url.searchParams);
    const page = await list("", params);
    if (page.next) url.searchParams.set("cursor", page.next);
    return Response.json(
      {
        version: "https://jsonfeed.org/version/1.1",
        title: "Second Look",
        home_page_url: base,
        next_url: page.next ? url.href : undefined,
        items: page.items.map((f) => ({
          id: f.id + "@" + f.revision,
          url: base + linkFor(f.id, f.revision),
          title: f.title,
          content_text: f.summary,
          date_published: new Date(f.created).toISOString(),
          date_modified: new Date(f.updated).toISOString(),
          tags: [f.dataset, f.kind, ...(f.verification?.total ? [f.verification.label] : [])],
          _second_look: {
            dataset: f.dataset,
            scope: f.scope,
            lane: f.lane,
            research_question: f.research_question || undefined,
            question_id: f.question_id || undefined,
            revision: f.revision,
            parent_id: f.parent_id || undefined,
            parent_revision: f.parent_revision || undefined,
            next_question: f.next_question || undefined,
            verification: f.verification,
            record: base + "/api/results?id=" + f.id + "&revision=" + f.revision,
            reviews: base + "/api/reviews?id=" + f.id + "&revision=" + f.revision,
          },
        })),
      },
      {
        headers: {
          "Cache-Control": "public, max-age=20",
          "Content-Type": "application/feed+json; charset=utf-8",
        },
      },
    );
  } catch (e) {
    return failure(e);
  }
}
