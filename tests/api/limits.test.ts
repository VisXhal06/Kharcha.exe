import { afterEach, expect, it, vi } from "vitest";
import { sarvam } from "../../lib/sarvam/client";

const evaluate = vi.hoisted(() => vi.fn());
vi.mock("redis", () => ({ createClient: () => ({
  on: vi.fn(), connect: async () => ({ isOpen: true, eval: evaluate }),
}) }));
afterEach(() => { evaluate.mockReset(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it("reserves both counters on each paid attempt and stops before a capped retry", async () => {
  vi.stubEnv("REDIS_URL", "redis://sample.invalid"); vi.stubEnv("SARVAM_API_KEY", "sample");
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("SIGNING_SECRET", "sample"); vi.stubEnv("VERCEL", "1"); vi.stubEnv("MAX_CALLS_PER_VISITOR", "2"); vi.stubEnv("MAX_CALLS_PER_DAY", "7");
  evaluate.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 503, headers: { "Retry-After": "0" } }));
  vi.stubGlobal("fetch", fetcher);
  const request = new Request("http://local", { headers: { "x-vercel-forwarded-for": "192.0.2.17" } });
  await expect(sarvam("/sample", { paid: request })).rejects.toMatchObject({ code: "limit_reached" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(evaluate).toHaveBeenCalledTimes(2);
  const options = evaluate.mock.calls[0][1];
  expect(options.arguments).toEqual(["2","7"]);
  expect(options.keys).toHaveLength(2);
  expect(options.keys.join(" ")).not.toContain("192.0.2.17");
  expect(evaluate.mock.calls[1][1]).toEqual(options);
});
it("fails closed when Redis rejects a reservation", async () => {
  vi.stubEnv("REDIS_URL", "redis://sample.invalid"); vi.stubEnv("SARVAM_API_KEY", "sample");
  evaluate.mockRejectedValueOnce(new Error("sample disconnect"));
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(sarvam("/sample", { paid: new Request("http://local") })).rejects.toMatchObject({ code: "provider_error" });
  expect(fetcher).not.toHaveBeenCalled();
});
it("uses default caps for empty settings", async () => {
  vi.stubEnv("MAX_CALLS_PER_VISITOR", ""); vi.stubEnv("MAX_CALLS_PER_DAY", "");
  vi.stubEnv("REDIS_URL", "redis://sample.invalid"); vi.stubEnv("SARVAM_API_KEY", "sample");
  evaluate.mockResolvedValueOnce(1);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({})));
  await sarvam("/sample", { paid: new Request("http://local") });
  expect(evaluate.mock.calls[0][1].arguments).toEqual(["12", "100"]);
});
