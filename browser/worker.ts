import "./shims/globals";
import { createApp } from "../server/app";
import { initDatabase, query } from "../server/db/postgresClient";
import { migrator } from "../server/db/migrator";
import { runSeeds } from "../server/db/seeds";
import { config } from "../server/config/index";
import { resetAIClient } from "../server/integrations/gemini";
import { loadUploads } from "./shims/fs";
import { persist, useDataDir } from "./shims/pg";
import { DATABASE, type FromWorker, type ToWorker } from "./protocol";
import type { Call, Reply } from "./shims/express";

/* One database cannot be opened twice, so with several tabs one tab runs the server and the others pass their
   requests to it. When that tab closes, the lock moves on and the next tab takes over. */
const app: any = createApp();
const channel = new BroadcastChannel("moas-demo");
const say = (m: FromWorker) => (self as any).postMessage(m);
const waiting = new Map<string, Call>();
let leading = false;
let line: Promise<unknown> = Promise.resolve();

// Requests share one connection, so they run one after another. Gemini calls are slow and use no transaction.
const run = (call: Call): Promise<Reply> => {
  if (/\/(ai|rag|agent|translate)[-/]?/.test(call.url.split("?")[0])) return app.run(call);
  // Answer only once the change is stored, so closing the tab right after "saved" loses nothing
  const next: Promise<Reply> = line.then(async () => {
    const reply = await app.run(call);
    if (call.method !== "GET") await persist().catch((err) => console.error("[Demo] Not saved:", err));
    return reply;
  });
  line = next.catch(() => {});
  return next;
};
async function answer(id: string, call: Call) {
  const reply = await run(call);
  waiting.delete(id);
  say({ type: "reply", id, reply });
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === "key") {
    Object.assign(config.integrations.gemini, { apiKey: m.key || undefined, isConfigured: !!m.key });
    resetAIClient();
    return;
  }
  waiting.set(m.id, m.call);
  if (leading) void answer(m.id, m.call);
  else channel.postMessage({ type: "call", id: m.id, call: m.call });
};
channel.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "call" && leading) channel.postMessage({ type: "reply", id: m.id, reply: await run(m.call) });
  else if (m.type === "reply" && waiting.delete(m.id)) say(m);
  else if (m.type === "leader" && !leading) { say({ type: "ready" }); for (const [id, call] of waiting) channel.postMessage({ type: "call", id, call }); }
  else if (m.type === "who" && leading) channel.postMessage({ type: "leader" });
};
channel.postMessage({ type: "who" });

void navigator.locks.request("moas-demo", async () => {
  try {
    useDataDir(`idb://${DATABASE}`);
    await loadUploads();
    await initDatabase();
    await migrator.runMigrations();
    if (!(await query("SELECT 1 FROM moas.users LIMIT 1;")).rows.length) await runSeeds();
    await persist();
  } catch (err: any) {
    console.error(err);
    say({ type: "failed", message: String(err?.message || err) });
    return;
  }
  leading = true;
  channel.postMessage({ type: "leader" });
  say({ type: "ready" });
  for (const [id, call] of [...waiting]) void answer(id, call);
  await new Promise(() => {}); // keep the lock until this tab closes
});
