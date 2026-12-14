// The development server only listens on loopback. One local author, in-memory database.
import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";

const bridge = createRequire(process.cwd() + "/package.json")("./scripts/local.cjs");
const runtimeEnv = Object.fromEntries(
  ["VITE_SECOND_LOOK_REPO", "VITE_SECOND_LOOK_ORIGIN", "VITE_SECOND_LOOK_PAGES_ORIGIN"].flatMap((k) =>
    process.env[k] ? [[k, process.env[k]]] : [],
  ),
);

export default {
  define: {
    "globalThis.__SECOND_LOOK_ENV__": JSON.stringify(runtimeEnv),
  },
  plugins: [
    react(),
    {
      name: "local-science-api",
      configureServer(server) {
        server.middlewares.use(bridge);
      },
    },
  ],
  server: { host: "127.0.0.1", cors: false },
  build: { outDir: "dist" },
};
