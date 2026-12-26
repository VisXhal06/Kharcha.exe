import { afterEach, expect, it, vi } from "vitest";
import { sarvam } from "../../lib/sarvam/client";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("blocks paid calls when production Redis is missing", async () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("REDIS_URL", ""); vi.stubEnv("SARVAM_API_KEY", "sample");
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(sarvam("/sample", { paid: new Request("http://local") })).rejects.toMatchObject({ code: "provider_error" });
  expect(fetcher).not.toHaveBeenCalled();
});
it.each([[429, "0", 3], [503, "0", 3], [503, "120", 1], [400, "0", 1]])(
  "limits retries for %i with Retry-After %s", async (status, after, count) => {
    vi.stubEnv("SARVAM_API_KEY", "sample");
    const fetcher = vi.fn().mockImplementation(() => new Response(null, { status: Number(status), headers: { "Retry-After": String(after) } }));
    vi.stubGlobal("fetch", fetcher);
    await expect(sarvam("/sample")).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(count);
    expect(fetcher.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
});
