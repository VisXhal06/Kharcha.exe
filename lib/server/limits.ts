import { createClient } from "redis";
import { Failure } from "./http";
import { digest } from "./tokens";

// The two counters share a Redis Cluster slot. Both checks and increments run atomically.
const reserve = `
for i = 1, 2 do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i]) then return 0 end
end
for i = 1, 2 do
  redis.call('INCR', KEYS[i])
  redis.call('EXPIRE', KEYS[i], 86400)
end
return 1`;
function connect(url: string) {
  const client = createClient({ url, disableOfflineQueue: true,
    socket: { connectTimeout: 2000, reconnectStrategy: false }, commandOptions: { timeout: 2000 } });
  client.on("error", () => { /* Never log connection credentials. */ });
  return client.connect();
}
let connection: ReturnType<typeof connect> | undefined;
function cap(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Failure("provider_error");
  return Number(value);
}
export async function reserveCall(request: Request) {
  const url = process.env.REDIS_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Failure("provider_error");
    return;
  }
  // Only trust the platform-owned forwarding header on Vercel. Other hosts share a bucket.
  const address = process.env.VERCEL === "1" && request.headers.get("x-vercel-forwarded-for") || "shared";
  const visitor = digest("quota", address.split(",")[0].trim());
  const prefix = "kharcha:{" + new Date().toISOString().slice(0, 10) + "}:";
  const limits = [cap(process.env.VISITOR_DAILY_CALL_CAP, 12), cap(process.env.DAILY_CALL_CAP, 100)];
  const pending = connection ??= connect(url);
  try {
    const client = await pending;
    if (!client.isOpen && connection === pending) connection = undefined;
    const allowed = await client.eval(reserve, { keys: [prefix + visitor, prefix + "all"], arguments: limits.map(String) });
    if (allowed !== 1) throw new Failure("limit_reached");
  } catch (error) {
    if (!(error instanceof Failure)) {
      const client = await pending.catch(() => null);
      if (!client?.isOpen && connection === pending) connection = undefined;
      throw new Failure("provider_error");
    }
    throw error;
  }
}
