import { setTimeout as delay } from "node:timers/promises";
import { Failure } from "../server/http";
import { reserveCall } from "../server/limits";

export async function sarvam(path: string, options: {
  body?: FormData | string; paid?: Request; retry?: boolean;
} = {}): Promise<unknown> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Failure("provider_error");
  const deadline = Date.now() + 30_000;
  for (let attempt = 0; ; attempt++) {
    if (options.paid) await reserveCall(options.paid);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Failure("provider_error");
    const headers = new Headers({ "api-subscription-key": key });
    if (typeof options.body === "string") headers.set("content-type", "application/json");
    const response = await fetch("https://api.sarvam.ai" + path, {
      method: options.body ? "POST" : "GET", body: options.body, headers, redirect: "error",
      cache: "no-store", signal: AbortSignal.timeout(remaining),
    });
    if (response.ok) return response.json();
    await response.body?.cancel();
    const limited = response.status === 429 || response.status === 402;
    const error = new Failure(limited ? "limit_reached" : "provider_error");
    if (options.retry === false || attempt === 2 || !(response.status === 429 || response.status >= 500)) throw error;
    const after = response.headers.get("retry-after");
    const wait = after && /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after ?? "") - Date.now();
    const ms = Number.isNaN(wait) ? 250 * 2 ** attempt : Math.max(0, wait);
    if (ms >= deadline - Date.now()) throw error;
    await delay(ms);
  }
}
