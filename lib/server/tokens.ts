import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Failure } from "./http";

const runtime = globalThis as typeof globalThis & { kharchaDevelopmentSigningKey?: Buffer };
export function digest(purpose: string, ...values: string[]) {
  const secret = process.env.API_SIGNING_SECRET;
  if (!secret && process.env.NODE_ENV === "production") throw new Failure("provider_error");
  const key = secret || (runtime.kharchaDevelopmentSigningKey ??= randomBytes(32));
  return createHmac("sha256", key).update(JSON.stringify([purpose, ...values])).digest("base64url");
}
export function sign(purpose: string, value: string, binding: string) {
  const payload = Buffer.from(JSON.stringify([Date.now() + 30 * 60_000, value])).toString("base64url");
  return payload + "." + digest(purpose, payload, binding);
}
export function verify(purpose: string, token: string, binding: string): string | null {
  if (token.length > 1024) return null;
  const [payload, mac, extra] = token.split(".");
  if (extra !== undefined || !payload || !mac) return null;
  const expected = Buffer.from(digest(purpose, payload, binding));
  const received = Buffer.from(mac);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  const [expires, value] = JSON.parse(Buffer.from(payload, "base64url").toString());
  return Date.now() < expires ? value : null;
}
export function jobCookie(token: string) {
  return "kh_job_" + token.slice(-22);
}
