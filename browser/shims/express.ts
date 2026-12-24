// The part of Express that the MOAS server uses, without a network: a request object goes in, a response comes out.
type Handler = (...args: any[]) => any;
interface Layer { method: string | null; match: (path: string) => { params: Record<string, string>; length: number } | null; handlers: Handler[]; prefix: boolean }

function matcher(pattern: string, prefix: boolean): Layer["match"] {
  const names: string[] = [];
  const clean = pattern.length > 1 ? pattern.replace(/\/+$/, "") : pattern;
  const source = clean === "/" && prefix ? "" : clean.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "(?:.*)").replace(/:([A-Za-z0-9_]+)/g, (_, n) => { names.push(n); return "([^/]+)"; });
  const re = new RegExp(`^${source}${prefix ? "(?=/|$)" : "/?$"}`, "i");
  return (path) => {
    const m = re.exec(path);
    if (!m) return null;
    const params: Record<string, string> = {};
    names.forEach((n, i) => { try { params[n] = decodeURIComponent(m[i + 1]); } catch { params[n] = m[i + 1]; } });
    return { params, length: m[0].length };
  };
}

export function Router(): any {
  const layers: Layer[] = [];
  const router: any = (req: any, res: any, out: (err?: any) => void) => {
    const url: string = req.url, base: string = req.baseUrl || "", outerParams = req.params;
    let i = 0;
    const next = (err?: any) => {
      req.url = url; req.baseUrl = base; req.params = outerParams;
      while (i < layers.length) {
        const layer = layers[i++];
        if (layer.method && layer.method !== req.method) continue;
        const cut = url.indexOf("?"), path = cut < 0 ? url : url.slice(0, cut);
        const hit = layer.match(path);
        if (!hit) continue;
        req.params = hit.params;
        if (layer.prefix) { req.url = url.slice(hit.length) || "/"; if (req.url[0] !== "/") req.url = "/" + req.url; req.baseUrl = base + url.slice(0, hit.length); }
        let h = 0;
        const step = (e?: any): void => {
          if (e === "route") return next();
          const handler = layer.handlers[h++];
          if (!handler) return next(e);
          const catches = handler.length === 4;
          if (e ? !catches : catches) return step(e);
          try {
            const r = e ? handler(e, req, res, step) : handler(req, res, step);
            if (r && typeof r.catch === "function") r.catch((x: any) => step(x || new Error("Request failed")));
          } catch (x: any) { step(x || new Error("Request failed")); }
        };
        return step(err);
      }
      out(err);
    };
    next();
  };
  const add = (method: string | null, prefix: boolean) => (...args: any[]) => {
    const path = typeof args[0] === "string" ? args.shift() : "/";
    layers.push({ method, prefix, match: matcher(path, prefix), handlers: args.flat() });
    return router;
  };
  router.use = add(null, true);
  router.all = add(null, false);
  for (const m of ["get", "post", "put", "patch", "delete"]) router[m] = add(m.toUpperCase(), false);
  return router;
}

const readBody = (req: any, _res: any, next: any) => {
  if (req.raw && !req.bodyRead && /json/.test(req.headers["content-type"] || "")) {
    req.bodyRead = true;
    const text = new TextDecoder().decode(req.raw);
    try { req.body = text ? JSON.parse(text) : {}; } catch { return next(Object.assign(new Error("The request is not valid JSON."), { statusCode: 400 })); }
  }
  next();
};
const pass = (_req: any, _res: any, next: any) => next();

export interface Call { method: string; url: string; headers: Record<string, string>; body?: ArrayBuffer | null }
export interface Reply { status: number; headers: Record<string, string>; cookies: string[]; body: Uint8Array }

const express: any = () => {
  const app = Router();
  app.set = app.disable = app.enable = () => app;
  /** Runs one request through the app. */
  app.run = (call: Call): Promise<Reply> => new Promise((resolve) => {
    const headers: Record<string, string> = {}, cookies: string[] = [], done: Handler[] = [];
    for (const [k, v] of Object.entries(call.headers)) headers[k.toLowerCase()] = v;
    const query = Object.fromEntries(new URLSearchParams(call.url.split("?")[1] || ""));
    const req: any = {
      method: call.method.toUpperCase(), url: call.url, originalUrl: call.url, headers, query, params: {}, body: {}, raw: call.body, cookies: {}, ip: "127.0.0.1", protocol: "https", secure: true,
      socket: { remoteAddress: "127.0.0.1" }, connection: { remoteAddress: "127.0.0.1" }, on() {}, get: (n: string) => headers[n.toLowerCase()], header: (n: string) => headers[n.toLowerCase()],
    };
    Object.defineProperty(req, "path", { get: () => req.url.split("?")[0] || "/" });
    for (const part of (headers.cookie || "").split(";")) { const at = part.indexOf("="); if (at > 0) req.cookies[part.slice(0, at).trim()] = decodeURIComponent(part.slice(at + 1).trim()); }
    const out: Record<string, string> = {};
    const res: any = {
      statusCode: 200, headersSent: false, locals: {}, req,
      status(n: number) { res.statusCode = n; return res; },
      setHeader(k: string, v: any) { out[k.toLowerCase()] = String(v); return res; }, getHeader: (k: string) => out[k.toLowerCase()], removeHeader(k: string) { delete out[k.toLowerCase()]; },
      type(t: string) { return res.setHeader("content-type", t); }, on(e: string, f: Handler) { if (e === "finish") done.push(f); return res; }, once(e: string, f: Handler) { return res.on(e, f); },
      cookie(name: string, value: string) { cookies.push(`${name}=${encodeURIComponent(value)}`); return res; }, clearCookie(name: string) { cookies.push(`${name}=`); return res; },
      json(x: any) { if (!out["content-type"]) out["content-type"] = "application/json; charset=utf-8"; return res.end(JSON.stringify(x === undefined ? null : x)); },
      send(x: any) { if (x && typeof x === "object" && !ArrayBuffer.isView(x)) return res.json(x); if (typeof x === "string" && !out["content-type"]) out["content-type"] = "text/html; charset=utf-8"; return res.end(x); },
      redirect(a: any, b?: any) { res.statusCode = b ? a : 302; out.location = b || a; return res.end(); },
      end(x?: any) {
        if (res.headersSent) return res;
        res.headersSent = true;
        const body = x === undefined || x === null ? new Uint8Array() : typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x);
        done.forEach((f) => f());
        resolve({ status: res.statusCode, headers: out, cookies, body });
        return res;
      },
    };
    res.header = res.set = res.setHeader;
    app(req, res, (err?: any) => {
      if (err) console.error(err);
      res.status(err ? 500 : 404).json({ success: false, error: err ? "The request failed." : "Not found" });
    });
  });
  return app;
};
express.Router = Router;
express.json = () => readBody;
express.urlencoded = () => pass;
express.static = () => pass;
export default express;
