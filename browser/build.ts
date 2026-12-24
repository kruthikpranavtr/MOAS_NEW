// Builds the public demo into site/: the app together with its server and database engine.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { build } from "vite";

const from = "node_modules/@electric-sql/pglite/dist", to = "browser/engine", out = "site";
fs.mkdirSync(to, { recursive: true });
for (const f of ["pglite.wasm", "initdb.wasm", "pglite.data"]) fs.writeFileSync(path.join(to, `${f}.gz`), zlib.gzipSync(fs.readFileSync(path.join(from, f)), { level: 9 }));
process.env.VITE_BROWSER_MODE = "true";
await build({ build: { outDir: out, emptyOutDir: true } });
// PGlite's own uncompressed copies are never requested
for (const f of fs.readdirSync(path.join(out, "assets"))) if (/^(pglite|initdb)-.*\.(wasm|data)$/.test(f)) fs.rmSync(path.join(out, "assets", f));
fs.writeFileSync(path.join(out, ".nojekyll"), "");
