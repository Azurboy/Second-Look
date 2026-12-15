// Environment-configurable links and CORS origins for custom domain deployments.
// Avoids import.meta so CommonJS in-process test runner (scripts/sqlite.cjs) and Vite both load cleanly.
type RuntimeOverrides = Record<string, string | undefined>;

const envVar = (key: string): string => {
  const injected = (globalThis as unknown as { __SECOND_LOOK_ENV__?: RuntimeOverrides }).__SECOND_LOOK_ENV__;
  if (injected && injected[key]) return String(injected[key]);
  if (typeof process !== "undefined" && process.env && process.env[key]) return String(process.env[key]);
  return "";
};

export const repository =
  envVar("VITE_SECOND_LOOK_REPO") || envVar("SECOND_LOOK_REPO") || "https://github.com/Azurboy/Second-Look";

const serviceOrigin = (
  envVar("VITE_SECOND_LOOK_ORIGIN") ||
  envVar("SECOND_LOOK_ORIGIN") ||
  "https://second-look.azurboy.workers.dev"
).replace(/\/+$/, "");

export const pagesOrigin = (
  envVar("VITE_SECOND_LOOK_PAGES_ORIGIN") ||
  envVar("SECOND_LOOK_PAGES_ORIGIN") ||
  "https://azurboy.github.io"
).replace(/\/+$/, "");

export function allowedPublicOrigins(): string[] {
  const extra = (envVar("SECOND_LOOK_CORS_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return Array.from(new Set([pagesOrigin, ...extra]));
}

const isPagesMirror = () =>
  typeof document !== "undefined" && !!document.querySelector('meta[name="second-look-pages"]');
export const isPages = isPagesMirror();
export const service = !isPages && typeof window !== "undefined" ? window.location.origin : serviceOrigin;
export const fullTable = (path: string, origin = service) =>
  isPagesMirror() ? new URL("." + path, document.baseURI).href : origin.replace(/\/$/, "") + path;
export const asset = (path: string) => (isPages ? "." + path : path);
export const hosted = (path: string) => (isPages ? service + path : path);
export const publicAPI = (path: string) => {
  const [resource, query = ""] = path.replace(/^\/api\//, "").split("?");
  if (!["map", "reviews", "results"].includes(resource)) throw new Error("请在主站操作。");
  return service + "/api/public?resource=" + resource + (query ? "&" + query : "");
};
