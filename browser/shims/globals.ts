// Must be the first import of the worker: the server code reads these while it loads.
import { Buffer } from "buffer";
const g = globalThis as any;
g.Buffer = Buffer;
g.global = g;
g.process = {
  env: { NODE_ENV: "production", MOAS_BROWSER: "true", SESSION_SECRET: crypto.randomUUID() + crypto.randomUUID(), APP_URL: self.location?.origin },
  cwd: () => "/",
  nextTick: (f: any, ...a: any[]) => queueMicrotask(() => f(...a)),
  on() {}, version: "v22.0.0", versions: {}, platform: "browser", uptime: () => performance.now() / 1000, memoryUsage: () => ({ rss: 0, heapUsed: 0 }),
};
