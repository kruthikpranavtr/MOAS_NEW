// Sends the page's /api requests to the MOAS server that runs in a worker of this browser.
import type { FromWorker } from "./protocol";
import { DATABASE } from "./protocol";

export type State = "starting" | "ready" | "failed";
export const server = { state: "starting" as State, onChange: () => {} };
const KEY = "moas_gemini_key", COOKIES = "moas_demo_cookies";
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const open = new Map<string, (r: Response) => void>();
const realFetch = window.fetch.bind(window);

const cookies = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(COOKIES) || "{}"); } catch { return {}; } };
const problem = () => new Response(JSON.stringify({ success: false, error: "MOAS could not start in this browser. Update the browser, or leave private mode, and reload." }), { status: 503, headers: { "content-type": "application/json" } });
const to = (s: State) => { server.state = s; server.onChange(); };

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const m = e.data;
  if (m.type === "ready") return to("ready");
  if (m.type === "failed") { to("failed"); open.forEach((done) => done(problem())); open.clear(); return; }
  const done = open.get(m.id);
  if (!done) return;
  open.delete(m.id);
  const jar = cookies();
  for (const c of m.reply.cookies) { const at = c.indexOf("="); if (c.length > at + 1) jar[c.slice(0, at)] = c.slice(at + 1); else delete jar[c.slice(0, at)]; }
  if (m.reply.cookies.length) localStorage.setItem(COOKIES, JSON.stringify(jar));
  const { status, headers, body } = m.reply;
  if (headers.location) { realFetch(headers.location).then(done, () => done(problem())); return; }
  done(new Response([204, 304].includes(status) ? null : (body as BodyInit), { status, headers }));
};
worker.onerror = () => { to("failed"); open.forEach((done) => done(problem())); open.clear(); };

async function ask(request: Request, path: string): Promise<Response> {
  if (server.state === "failed") return problem();
  const headers: Record<string, string> = { host: location.host, origin: location.origin };
  request.headers.forEach((v, k) => { headers[k] = v; });
  headers.cookie = Object.entries(cookies()).map(([k, v]) => `${k}=${v}`).join("; ");
  const body = ["GET", "HEAD"].includes(request.method) ? null : await request.arrayBuffer();
  const id = crypto.randomUUID();
  return new Promise((done) => { open.set(id, done); worker.postMessage({ type: "call", id, call: { method: request.method, url: path, headers, body } }); });
}
window.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return realFetch(input, init);
  return ask(new Request(input instanceof Request ? input : url, init), url.pathname + url.search);
};

// Pictures that the server stores (/api/.../photo) cannot be loaded by <img> itself, so give it a copy.
const show = async (img: HTMLImageElement) => {
  const src = img.getAttribute("src") || "";
  if (!src.startsWith("/api/")) return;
  const res = await fetch(src);
  if (res.ok && img.getAttribute("src") === src) img.src = URL.createObjectURL(await res.blob());
};
new MutationObserver((list) => {
  for (const m of list) {
    if (m.type === "attributes") void show(m.target as HTMLImageElement);
    else m.addedNodes.forEach((n) => { if (n instanceof HTMLImageElement) void show(n); else if (n instanceof Element) n.querySelectorAll("img").forEach((i) => void show(i)); });
  }
}).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });

// Links to stored files (/api/.../resume) have no address on this site, so download the file from the worker.
document.addEventListener("click", async (e) => {
  const a = (e.target as Element | null)?.closest?.("a[href^='/api/']");
  if (!a) return;
  e.preventDefault();
  const res = await fetch(a.getAttribute("href")!);
  if (!res.ok) { alert((await res.json().catch(() => null))?.error || "The file could not be opened."); return; }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = decodeURIComponent(/filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || "file");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
});

export const hasKey = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
export function setKey(key: string) {
  if (key) localStorage.setItem(KEY, key); else localStorage.removeItem(KEY);
  worker.postMessage({ type: "key", key });
}
if (hasKey()) worker.postMessage({ type: "key", key: localStorage.getItem(KEY) });

/** Deletes the demo's database, uploads and login, then starts over. */
export async function startAgain() {
  worker.terminate();
  for (const k of Object.keys(localStorage)) if (k.startsWith("moas_") && k !== KEY) localStorage.removeItem(k);
  const gone = (name: string) => new Promise((ok) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = ok; });
  await Promise.all([gone(`/pglite/${DATABASE}`), gone("moas-files")]);
  location.reload();
}
