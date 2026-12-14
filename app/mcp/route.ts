import { tools } from "../../lib/tools";
import { action } from "../../lib/actions";
import { investigation } from "../../lib/serve";
import { readRows } from "../../lib/rows";
import { Problem, body, directory, type Args } from "../../lib/protocol";

export const dynamic = "force-dynamic";

const SUPPORTED_MCP_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;

function negotiateProtocolVersion(requested: unknown): string {
  if (typeof requested === "string" && (SUPPORTED_MCP_VERSIONS as readonly string[]).includes(requested)) {
    return requested;
  }
  return "2025-06-18";
}

export function GET() {
  return Response.json(
    {
      name: "second-look",
      version: "3.1.0",
      protocolVersions: SUPPORTED_MCP_VERSIONS,
      transport: "streamable-http-jsonrpc",
      toolCount: tools.length,
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}

export async function POST(req: Request) {
  let id: unknown = null;
  const answer = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string) =>
    Response.json({ jsonrpc: "2.0", id, error: { code, message } });
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site")
      throw new Problem("Cross-site request denied", 403);
    const msg = (await body(req)) as {
      id?: unknown;
      method: string;
      params?: { name?: string; arguments?: Args; protocolVersion?: string };
    };
    id = msg.id ?? null;
    if (msg.method === "server/discover")
      return answer({
        supportedVersions: ["2026-07-28", ...SUPPORTED_MCP_VERSIONS],
        capabilities: { tools: {} },
      });
    if (msg.method === "initialize")
      return answer({
        protocolVersion: negotiateProtocolVersion(msg.params?.protocolVersion),
        capabilities: { tools: {} },
        serverInfo: { name: "second-look", version: "3.1.0" },
      });
    if (msg.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (msg.method === "tools/list") return answer({ tools });
    if (msg.method === "ping") return answer({});
    if (msg.method !== "tools/call") return fail(-32601, "Unknown method");
    const args = msg.params?.arguments || {};
    const respond = (x: unknown) =>
      answer({ content: [{ type: "text", text: typeof x === "string" ? x : JSON.stringify(x) }] });
    switch (msg.params?.name) {
      case "list_datasets":
        return respond(directory(args));
      case "get_investigation":
        return respond(await investigation(args));
      case "read_rows":
        return respond(await readRows(args));
      default:
        return respond(await action(msg.params?.name || "", args, req));
    }
  } catch (e) {
    const p =
      e instanceof Problem
        ? e
        : new Problem("Service unavailable. Retry after 2 seconds using the same idempotency_key.", 503);
    if (!(e instanceof Problem)) console.error("mcp", e);
    return answer({
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify({
            error: p.message,
            status: p.status,
            retryable: p.status === 503 || p.status === 429,
            retryAfterSeconds: p.status === 503 ? 2 : p.status === 429 ? 60 : undefined,
          }),
        },
      ],
    });
  }
}
