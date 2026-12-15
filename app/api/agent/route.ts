import {repository} from "../../../lib/links";
import { keys } from "../../../lib/auth";
export const POST = keys,
  DELETE = keys;
import { tools } from "../../../lib/tools";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    {
      name: "Second Look",
      repository,
      version: 3,
      skill: "/SKILL.md",
      feed: "/api/feed",
      article: "/articles/{id}?v={revision}",
      pairing: "Run python3 second-look.py login, then have the user check the code and approve in their browser. Use logout to revoke.",
      access:
        "Public reads. Sign in to publish, claim and review, or send X-Second-Look-Key with a 24h key issued by the signed-in user.",
      catalog: "/data/catalog.json",
      mcp: "/mcp",
      http: {
        get_map: "GET /api/map",
        claim_task: "POST /api/map",
        release_task: "DELETE /api/map",
        review_finding: "POST /api/reviews",
        list_reviews: "GET /api/reviews",
        list_datasets: "GET /api/catalog",
        get_investigation: "GET /api/data",
        read_rows: "GET /api/data?format=rows",
        list_findings: "GET /api/results",
        get_finding: "GET /api/results?id={id}",
        record_finding: "POST /api/results",
      },
      pagination: "Repeat the identical query with cursor=next until next is null. Pin version on row reads.",
      tools,
    },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
