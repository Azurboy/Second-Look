// The development server only listens on loopback. One local author, in-memory database.
import react from "@vitejs/plugin-react"
import {createRequire} from "node:module"
const bridge=createRequire(process.cwd()+"/package.json")("./scripts/local.cjs")
export default {
  plugins: [react(), {
    name: "local-science-api",
    configureServer(server) {server.middlewares.use(bridge)}
  }],
  server:{host:"127.0.0.1",cors:false},
  build:{outDir:"dist"}
}
