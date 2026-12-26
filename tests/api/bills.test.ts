import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/bills/route";
import { GET } from "../../app/api/bills/[token]/route";

const provider = vi.fn();
beforeEach(() => { vi.stubGlobal("fetch", provider); vi.stubEnv("SARVAM_API_KEY", "mock"); vi.stubEnv("REDIS_URL", ""); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); provider.mockReset(); vi.useRealTimers(); });
function upload(content: BlobPart = "%PDF-1.7 sample") {
  const form = new FormData();
  form.set("file", new Blob([content], { type: "image/png" }), "sample-secret.png");
  return POST(new Request("http://local/api/bills", { method: "POST", body: form }));
}
function poll(token: string, cookie: string) {
  return GET(new Request("http://local", { headers: { cookie } }), { params: Promise.resolve({ token }) });
}
it("submits basic Extract, binds polling to the browser and redacts identifiers", async () => {
  provider.mockResolvedValueOnce(Response.json({ job_id: "sample-job" }));
  const res = await upload();
  expect(res.status).toBe(202);
  const form = provider.mock.calls[0][1].body as FormData;
  expect(form.get("mode")).toBe("basic");
  expect((form.get("file") as File).name).toBe("bill.pdf");
  const { token } = await res.json();
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  expect((await poll(token, "")).status).toBe(404);
  expect((await poll(token + "a", cookie)).status).toBe(404);
  provider.mockResolvedValueOnce(Response.json({ status: "running" }));
  expect(await (await poll(token, cookie)).json()).toEqual({ status: "processing", pollAfterMs: 5000 });
  provider.mockResolvedValueOnce(Response.json({ status: "partially_completed" }))
    .mockResolvedValueOnce(Response.json({ result: { consumerNumber: "000sample", energy: "₹1,23,456.78", total: "1.001" },
      annotations: { energy: { confidence: 0.93, sources: [{ page_num: 1, bbox_norm: [0,0,1,1] }] } } }));
  const ready = await (await poll(token, cookie)).json();
  expect(ready.fields).toMatchObject({ energyPaise: 12345678, totalPaise: null, connectionKey: expect.stringMatching(/^[\w-]{43}$/) });
  expect(JSON.stringify(ready)).not.toContain("000sample");
  expect(ready.evidence.energyPaise).toEqual({ confidence: 0.93, page: 1, box: [0,0,1,1] });
  vi.useFakeTimers(); vi.setSystemTime(Date.now() + 1800001);
  expect((await poll(token, cookie)).status).toBe(404);
});
it("rejects disguised, encrypted and oversized input before calling Sarvam", async () => {
  expect((await upload("not a PNG")).status).toBe(415);
  expect((await (await upload("%PDF-1.7 /Encrypt 1 0 R")).json()).code).toBe("password_protected");
  expect((await upload(new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413);
  expect(provider).not.toHaveBeenCalled();
});
it("never retries job creation", async () => {
  provider.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect((await upload()).status).toBe(502);
  expect(provider).toHaveBeenCalledTimes(1);
});
