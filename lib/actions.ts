import { viewer, writer } from "./auth";
import { Problem, integer, arg, type Args } from "./protocol";
import { get, list, save, bounded } from "./records";
import { explore, claim, release, review, thread } from "./community";
const readMap = bounded(explore),
  readThread = bounded(thread),
  claimTask = bounded(claim),
  releaseTask = bounded(release),
  submitReview = bounded(review);
export async function action(name: string, a: Args, req: Request) {
  switch (name) {
    case "get_map":
      return readMap(a);
    case "list_reviews":
      return readThread(a);
    case "list_findings":
      return list(viewer(req), a);
    case "get_finding":
      return get(viewer(req), arg(a.id), integer(a.revision, 0, 1, 1e9));
    case "claim_task":
      return claimTask(await writer(req), a);
    case "release_task":
      return releaseTask(await writer(req), a);
    case "review_finding":
      return submitReview(await writer(req), a);
    case "record_finding":
      return { ...(await save(await writer(req), a)), saved: true };
    default:
      throw new Problem("Unknown tool");
  }
}
