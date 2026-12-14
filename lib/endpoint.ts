import { body, Problem, failure } from "./protocol";
import { action } from "./actions";
export function endpoint(name: string) {
  return async (req: Request) => {
    try {
      const read = req.method === "GET";
      if (!read && !req.headers.get("content-type")?.startsWith("application/json"))
        throw new Problem("JSON required", 415);
      const a = read ? Object.fromEntries(new URL(req.url).searchParams) : await body(req);
      const obj = await action(name, a, req);
      return Response.json(obj, {
        headers: { "Cache-Control": read ? "public, max-age=5, stale-while-revalidate=10" : "no-store" },
      });
    } catch (e) {
      return failure(e);
    }
  };
}
