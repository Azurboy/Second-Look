import { endpoint } from "../../../lib/endpoint";
export const dynamic = "force-dynamic";
export const GET = endpoint("get_map"),
  POST = endpoint("claim_task"),
  DELETE = endpoint("release_task");
