import { Buffer } from "buffer";
import { sha256 } from "@noble/hashes/sha2.js";
import { hmac } from "@noble/hashes/hmac.js";
import { scrypt } from "@noble/hashes/scrypt.js";

const bytes = (x: any): Uint8Array => (typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x));
const only256 = (name: string) => { if (name.toLowerCase() !== "sha256") throw new Error(`Unsupported hash: ${name}`); };
const running = (h: any) => { const o = { update(x: any) { h.update(bytes(x)); return o; }, digest(enc?: any) { const b = Buffer.from(h.digest()); return enc ? b.toString(enc) : b; } }; return o; };

export const randomBytes = (n: number) => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(n)));
export const randomUUID = () => globalThis.crypto.randomUUID();
export function randomInt(min: number, max?: number) {
  if (max === undefined) { max = min; min = 0; }
  const range = max - min, limit = Math.floor(2 ** 32 / range) * range;
  let x: number;
  do { x = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]; } while (x >= limit);
  return min + (x % range);
}
export const createHash = (name: string) => { only256(name); return running(sha256.create()); };
export const createHmac = (name: string, key: any) => { only256(name); return running(hmac.create(sha256, bytes(key))); };
/** Same settings as Node's default, so a hash made here is also valid on the server. */
export const scryptSync = (password: any, salt: any, length: number) => Buffer.from(scrypt(bytes(password), bytes(salt), { N: 16384, r: 8, p: 1, dkLen: length }));
export function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) throw new RangeError("Input buffers must have the same length");
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
export default { randomBytes, randomUUID, randomInt, createHash, createHmac, scryptSync, timingSafeEqual };
