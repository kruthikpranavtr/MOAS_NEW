import type { Call, Reply } from "./shims/express";
export type ToWorker = { type: "call"; id: string; call: Call } | { type: "key"; key: string };
export type FromWorker = { type: "reply"; id: string; reply: Reply } | { type: "ready" } | { type: "failed"; message: string };
export const DATABASE = "moas-demo";
