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
it("rejects disguised and oversized input before calling Sarvam", async () => {
  expect((await upload("not a PNG")).status).toBe(415);
  expect((await upload(new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413);
  expect(provider).not.toHaveBeenCalled();
});
it("never retries job creation", async () => {
  provider.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect((await upload()).status).toBe(502);
  expect(provider).toHaveBeenCalledTimes(1);
});
it.each([true,false])("classifies terminal statuses after upload (encrypted=%s)", async encrypted => {
  provider.mockResolvedValueOnce(Response.json({ job_id: "sample-job" }));
  const response = await upload("%PDF-1.7" + (encrypted ? " /Encrypt 1 0 R" : ""));
  expect(response.status).toBe(202);
  const { token } = await response.json();
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  for (const status of ["queued_for_ocr", "failed", "rejected", "completed"]) {
    provider.mockResolvedValueOnce(Response.json({ status }));
    if (status === "completed") provider.mockResolvedValueOnce(Response.json({ result: {
      units: "1,279 units", billingDays: "62 days", energy: 1813.50, fixed: 0, total: "Rs. 1,913.5",
      periodStart: "29-02-2024", periodEnd: "31/04/2024" } }));
    const result = await (await poll(token, cookie)).json();
    if (status === "completed") expect(result).toMatchObject({ status: "ready", fields: {
      units: 1279, billingDays: 62, energyPaise: 181350, fixedPaise: 0, totalPaise: 191350,
      periodStart: "2024-02-29", periodEnd: null } });
    else if (status === "queued_for_ocr") expect(result.status).toBe("processing");
    else expect(result).toMatchObject({ status: "failed", error: { code: encrypted ? "password_protected" : "unreadable" } });
  }
});
it.each([[413, "file_too_large"], [400, "unreadable"], [422, "unreadable"], [403, "provider_error"]] as const)(
  "maps creation HTTP %s without echoing provider text", async (status, code) => {
    provider.mockResolvedValueOnce(new Response("provider-private-detail", { status }));
    const response = await upload();
    expect(await response.json()).toMatchObject({ code, message: expect.not.stringContaining("provider-private-detail") });
});
it.each([
  ["energy", "1813.50", 181350], ["energy", "1,813.50", 181350], ["energy", "₹ 1,24,500", 12450000],
  ["total", "Rs. 1,913.5", 191350], ["energy", "-₹30", -3000], ["fixed", 0, 0], ["credits", "-₹30", null],
  ["units", "279 kWh", 279], ["units", 279.5, 279.5], ["billingDays", "62 days", 62],
  ["periodStart", "2026-03-01", "2026-03-01"], ["periodEnd", "05/03/2026", "2026-03-05"],
  ["energy", "1813.505", null], ["energy", "abc", null], ["energy", "", null], ["energy", null, null],
  ["units", "12-34", null], ["periodStart", "2026-02-30", null], ["periodStart", "March 2026", null],
] as const)("normalizes Extract field %s from %s", async (field, input, expected) => {
  provider.mockResolvedValueOnce(Response.json({ job_id: "sample-job" }));
  const res = await upload();
  const { token } = await res.json();
  provider.mockResolvedValueOnce(Response.json({ status: "completed" }))
    .mockResolvedValueOnce(Response.json({ result: { [field]: input } }));
  const { fields } = await (await poll(token, res.headers.get("set-cookie")!.split(";")[0])).json();
  expect(fields[field + "Paise" in fields ? field + "Paise" : field]).toBe(expected);
});

function billForm(utility?: string) {
  const form = new FormData();
  form.set("file", new Blob(["%PDF-1.7 sample"], { type: "image/png" }), "sample-secret.png");
  if (utility !== undefined) form.set("utility", utility);
  return POST(new Request("http://local/api/bills", { method: "POST", body: form }));
}

function sarvamSchema() {
  return JSON.parse((provider.mock.calls[0][1].body as FormData).get("schema") as string);
}

it("treats a missing utility as electricity and calls Sarvam with the electricity schema", async () => {
  provider.mockResolvedValueOnce(Response.json({ job_id: "sample-job" }));
  const res = await billForm();
  expect(res.status).toBe(202);
  expect(provider).toHaveBeenCalledTimes(1);
  const schema = sarvamSchema();
  expect(schema.properties.units.description).toBe("Billed electricity in kWh");
  expect(schema.properties.energy.description).toBe("Energy charge alone");
});

it("accepts utility=electricity and calls Sarvam with the electricity schema", async () => {
  provider.mockResolvedValueOnce(Response.json({ job_id: "sample-job" }));
  const res = await billForm("electricity");
  expect(res.status).toBe(202);
  expect(provider).toHaveBeenCalledTimes(1);
  expect(sarvamSchema().properties.units.description).toBe("Billed electricity in kWh");
});

it("accepts utility=gas and calls Sarvam with the gas schema", async () => {
  provider.mockResolvedValueOnce(Response.json({ job_id: "sample-job" }));
  const res = await billForm("gas");
  expect(res.status).toBe(202);
  expect(provider).toHaveBeenCalledTimes(1);
  const schema = sarvamSchema();
  expect(schema.properties.units.description).toBe("Billed piped gas in SCM");
  expect(schema.properties.energy.description).toBe("Gas charge alone");
});

it.each(["water", "GAS", ""])("rejects utility %s with 400 and does not call Sarvam", async (utility) => {
  const res = await billForm(utility);
  expect(res.status).toBe(400);
  expect((await res.json()).code).toBe("invalid_input");
  expect(provider).not.toHaveBeenCalled();
});

it("rejects duplicate utility fields with 400 and does not call Sarvam", async () => {
  const form = new FormData();
  form.set("file", new Blob(["%PDF-1.7 sample"], { type: "image/png" }), "sample-secret.png");
  form.append("utility", "electricity");
  form.append("utility", "gas");
  const res = await POST(new Request("http://local/api/bills", { method: "POST", body: form }));
  expect(res.status).toBe(400);
  expect((await res.json()).code).toBe("invalid_input");
  expect(provider).not.toHaveBeenCalled();
});

it("rejects a missing file with 400 and does not call Sarvam", async () => {
  const res = await POST(new Request("http://local/api/bills", { method: "POST", body: new FormData() }));
  expect(res.status).toBe(400);
  expect((await res.json()).code).toBe("invalid_input");
  expect(provider).not.toHaveBeenCalled();
});

it("rejects more than one file with 400 and does not call Sarvam", async () => {
  const form = new FormData();
  form.set("file", new Blob(["one"], { type: "image/png" }), "one.png");
  form.append("file", new Blob(["two"], { type: "image/png" }), "two.png");
  const res = await POST(new Request("http://local/api/bills", { method: "POST", body: form }));
  expect(res.status).toBe(400);
  expect((await res.json()).code).toBe("invalid_input");
  expect(provider).not.toHaveBeenCalled();
});
