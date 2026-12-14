import { serve } from "../../../lib/serve";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return serve(req, false);
}
