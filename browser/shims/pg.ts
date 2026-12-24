// The "pg" client on top of PGlite, which is PostgreSQL itself compiled to run without a server.
import { PGlite, types } from "@electric-sql/pglite";

// Written by browser/build.ts: the three PGlite files, compressed, because GitHub Pages sends them uncompressed.
import engineUrl from "../engine/pglite.wasm.gz?url";
import initUrl from "../engine/initdb.wasm.gz?url";
import dataUrl from "../engine/pglite.data.gz?url";

async function unpack(url: string, type: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  // Some servers unpack .gz files on their own, so look at the first bytes
  const bytes = new Uint8Array(await res.arrayBuffer());
  const packed = bytes[0] === 0x1f && bytes[1] === 0x8b;
  return new Response(packed ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")) : bytes, { headers: { "content-type": type } });
}
async function engine() {
  const wasm = "application/wasm";
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    unpack(engineUrl, wasm).then((r) => WebAssembly.compileStreaming(r)), unpack(initUrl, wasm).then((r) => WebAssembly.compileStreaming(r)), unpack(dataUrl, "application/octet-stream").then((r) => r.blob()),
  ]);
  return { pgliteWasmModule, initdbWasmModule, fsBundle };
}

let db: Promise<PGlite> | null = null;
let where: string | undefined;
export const useDataDir = (dir: string) => { where = dir; };
let writeFiles = async () => {};
const open = () => (db ??= engine().then((files) => PGlite.create({ ...files, dataDir: where, parsers: { [types.INT8]: (v: string) => v } })).then((d) => {
  // PGlite copies its files to IndexedDB after every query. Once after every request is enough, and much faster.
  writeFiles = d.syncToFs.bind(d);
  d.syncToFs = async () => {};
  return d;
}));
/** Copies the database to IndexedDB. PostgreSQL may drop a temporary file during the copy, so try again then. */
export async function persist() {
  for (let i = 0; ; i++) try { return await writeFiles(); } catch (err) { if (i === 4) throw err; await new Promise((ok) => setTimeout(ok, 50)); }
}

// node-pg accepts loose values and lets PostgreSQL convert them; PGlite is stricter for text parameters.
const tidy = (v: any) => (v === undefined ? null : v);
async function query(text: string, params?: any[]) {
  const d = await open();
  if (!params?.length) {
    const all = await d.exec(text);
    const last: any = all[all.length - 1] || { rows: [], fields: [] };
    return { ...last, rowCount: last.affectedRows || last.rows.length };
  }
  const r: any = await d.query(text, params.map(tidy), { serializers: { [types.TEXT]: String, [types.VARCHAR]: String, [types.BPCHAR]: String } });
  return { ...r, rowCount: r.affectedRows || r.rows.length };
}
export class Pool {
  totalCount = 1; idleCount = 1; waitingCount = 0;
  on() { return this; }
  query = query;
  async connect() { await open(); return { query, release() {} }; }
  async end() { const d = await db; db = null; await d?.close(); }
}
export default { Pool };
