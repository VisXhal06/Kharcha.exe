import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/explain/route";

const sample = { periodStart: "2026-01-01", periodEnd: "2026-02-01", billingDays: 31, units: 100,
  energyPaise: 12000, fixedPaise: 0, fuelPaise: 0, dutyPaise: 0, otherPaise: 0, arrearsPaise: 0, creditsPaise: 0,
  totalPaise: 99999999, connectionKey: "sample-private-identifier" };
function request(language: string) {
  return new Request("http://local", { method: "POST", body: JSON.stringify({ language, oldBill: sample,
    newBill: { ...sample, periodStart: "2026-02-01", periodEnd: "2026-03-01", energyPaise: 12500 } }) });
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it.each([["en-IN", "Change"], ["gu-IN", "ફેરફાર"], ["hi-IN", "बदलाव"]])("uses a localized fallback for invented quantities in %s", async (language, word) => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: "₹5.00 ₹500.00" } }] }));
  vi.stubGlobal("fetch", fetcher);
  const response = await POST(request(language));
  expect(response.status).toBe(200);
  const reply = await response.json();
  expect(reply.source).toBe("template");
  expect(reply.text).toContain(word);
  expect(reply.text).toContain("₹5.00");
  const sent = fetcher.mock.calls[0][1].body;
  expect(JSON.parse(sent).model).toBe("sarvam-105b-conversations");
  for (const raw of [sample.connectionKey, sample.periodStart, String(sample.totalPaise)]) expect(sent).not.toContain(raw);
});
it("accepts grounded model text", async () => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const text = "Change in current charges: ₹5.00.";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: text } }] })));
  expect(await (await POST(request("en-IN"))).json()).toMatchObject({ text, source: "model", speechToken: expect.any(String) });
});
