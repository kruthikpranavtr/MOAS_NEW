// Files: the database migrations are built in, and uploads (resumes, photos, logos) are kept in IndexedDB.
import { Buffer } from "buffer";
const DIR = "/server/db/migrations";
const sql = import.meta.glob("../../server/db/migrations/*.sql", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const files = new Map<string, Uint8Array>();
for (const [path, text] of Object.entries(sql)) files.set(`${DIR}/${path.split("/").pop()}`, new TextEncoder().encode(text));

const STORE = "files";
let db: Promise<IDBDatabase> | null = null;
const open = () => (db ??= new Promise((ok, no) => { const r = indexedDB.open("moas-files", 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
async function tx(mode: IDBTransactionMode, run: (s: IDBObjectStore) => void) {
  const d = await open();
  return new Promise<void>((ok, no) => { const t = d.transaction(STORE, mode); run(t.objectStore(STORE)); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
}
export async function loadUploads() {
  await tx("readonly", (s) => { s.openCursor().onsuccess = (e: any) => { const c = e.target.result; if (c) { files.set(c.key, c.value); c.continue(); } }; });
}

const missing = (p: string) => Object.assign(new Error(`ENOENT: no such file, '${p}'`), { code: "ENOENT" });
const read = (p: string, enc?: any) => { const f = files.get(p); if (!f) throw missing(p); const b = Buffer.from(f); const e = typeof enc === "string" ? enc : enc?.encoding; return e ? b.toString(e) : b; };
export const promises = {
  mkdir: async () => {},
  readFile: async (p: string, enc?: any) => read(p, enc),
  writeFile: async (p: string, data: any) => { const b = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data); await tx("readwrite", (s) => { s.put(b, p); }); files.set(p, b); },
  unlink: async (p: string) => { if (!files.delete(p)) throw missing(p); await tx("readwrite", (s) => { s.delete(p); }); },
};
export const existsSync = (p: string) => files.has(p) || [...files.keys()].some((k) => k.startsWith(p.replace(/\/$/, "") + "/"));
export const mkdirSync = () => {};
export const readdirSync = (p: string) => [...files.keys()].filter((k) => k.startsWith(p + "/")).map((k) => k.slice(p.length + 1));
export const readFileSync = read;
export default { promises, existsSync, mkdirSync, readdirSync, readFileSync };
