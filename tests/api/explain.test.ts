import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/explain/route";

const sample = { periodStart: "2026-01-01", periodEnd: "2026-02-01", billingDays: 60, units: 200,
  energyPaise: 120000, fixedPaise: 0, fuelPaise: 0, dutyPaise: 0, otherPaise: 0, arrearsPaise: 0, creditsPaise: 0,
  totalPaise: 99999999, connectionKey: "sample-private-identifier" };
const fetcher = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetcher); vi.stubEnv("SARVAM_API_KEY", "mock"); vi.stubEnv("REDIS_URL", "");
});
afterEach(() => { fetcher.mockReset(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
// Match the request language to the script so the language check cannot mask the number checks.
const languageOf = (text: string) => /[\u0A80-\u0AFF]/.test(text) ? "gu-IN" : /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
async function reply(language: string, text: string, change = 61350, withSavings = true) {
  fetcher.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ text }) } }] }));
  const response = await POST(new Request("http://local", { method: "POST", body: JSON.stringify({ oldBill: sample,
    newBill: { ...sample, periodStart: "2026-02-01", periodEnd: "2026-03-01", units: 279, billingDays: 62,
      energyPaise: sample.energyPaise + change }, language,
    ...(withSavings ? { savings: { watts: 1500, quantity: 1, fewerHoursPerDay: 1, days: 30 } } : {}) }) }));
  expect(response.status).toBe(200);
  return response.json();
}
it.each([
  ["gu-IN", "આ વખતે તમારું બિલ ₹૬૧૩.૫૦ વધ્યું. તમે ૬૨ દિવસમાં ૨૭૯ યુનિટ વાપર્યા."],
  ["hi-IN", "इस बार आपका बिल ₹६१३.५ बढ़ा। आपने ६२ दिनों में २७९ यूनिट इस्तेमाल कीं।"],
  ["en-IN", "Your bill rose by ₹613.5. Running your 1,500 watt appliance less could save about 45 units."],
])("accepts grounded natural wording in %s", async (language, text) => {
  expect(await reply(language, text)).toMatchObject({ text, source: "model", speechToken: expect.any(String) });
  const sent = JSON.parse(fetcher.mock.calls[0][1].body);
  expect(sent.response_format).toMatchObject({ type: "json_schema", json_schema: { strict: true, schema: {
    required: ["text"], properties: { text: { type: "string" } }, additionalProperties: false } } });
  const facts = JSON.parse(sent.messages[1].content);
  expect(facts).toMatchObject({ oldUnits: 200, newUnits: 279, oldBillingDays: 60, newBillingDays: 62,
    savings: { unitsSaved: 45, watts: 1500, fewerHoursPerDay: 1, days: 30 } });
  for (const raw of [sample.connectionKey, sample.periodStart, String(sample.totalPaise)]) expect(JSON.stringify(sent)).not.toContain(raw);
});
it.each([
  "Your bill rose by 613.5 and you used 999 units.", "બિલ ૬૧૩.૫ વધ્યું અને વપરાશ ૯૯૯ યુનિટ હતો.",
  "बिल ६१३.५ बढ़ा और खपत ९९९ यूनिट रही।", "Your bill fell by 613.50.", "बिल ६१३.५ घटा।", "બિલ ૬૧૩.૫ ઘટ્યું.",
  "Your bill rose by ₹-613.50.", "Your bill rose by 613.50%.", "Your bill rose by a hundred and 613.50.",
  "बिल 613.50 प्रतिशत बढ़ा।", "બિલ 613.50 લાખ વધ્યું.", "Your bill rose by 613.50 because the tariff was raised.",
  "बिल 613.50 बढ़ा क्योंकि बिजली की दर बढ़ी।", "બિલ 613.50 વધ્યું કારણ કે વીજદર વધ્યો.", "You used 279 units.",
])("falls back for %s", async text => {
  expect((await reply(languageOf(text), text)).source).toBe("template");
});
it.each([["en-IN", "fell"], ["gu-IN", "ઘટ"], ["hi-IN", "घट"]])("localizes falling and unchanged templates in %s", async (language, word) => {
  const falling = await reply(language, "?", -61350);
  expect(falling.text).toContain(word);
  expect(falling.text).toContain("₹613.50");
  const flat = await reply(language, "?", 0);
  expect(flat.source).toBe("template");
  expect(flat.text).toContain("₹0.00");
});
it("accepts a fall expressed as a magnitude, rejects an explicit plus", async () => {
  expect((await reply("en-IN", "Your bill fell by ₹613.50.", -61350)).source).toBe("model");
  expect((await reply("en-IN", "Your bill fell by +₹613.50.", -61350)).source).toBe("template");
});
it.each([
  ["gu-IN", "તમારું બિલ ₹૬૧૩.૫૦ વધ્યું કારણ કે તમે દરરોજ વધુ વીજળી વાપરી."],
  ["en-IN", "Your bill rose by ₹613.5. Your average cost per unit changed."],
])("accepts natural cause wording in %s", async (language, text) => {
  expect((await reply(language, text)).source).toBe("model");
});
it.each([
  "Your bill was 613.50 less this time.", "Your bill rose by ₹613.5 and you saved .45 units.",
  "Your bill rose by ₹613.5 because rates went up.", "Your bill did not rise by ₹613.50.",
  "Your bill was 613.50 cheaper.", "आपका बिल 613.50 कम हुआ।", "તમારું બિલ 613.50 ઓછું થયું.",
  "Your bill rose by ₹613.5 and usage was 1e1 units.", "Your bill rose by 6,13.5.",
])("rejects a contradictory or ungrounded amount in %s", async text => {
  expect((await reply(languageOf(text), text)).source).toBe("template");
});
// Wording seen in live replies on synthetic bills.
it.each([
  ["hi-IN", "Your current electricity charges changed by ₹613.50 to a higher amount."],
  ["gu-IN", "आपका बिल ₹613.50 बढ़ा।"],
  ["en-IN", "તમારું બિલ ₹613.50 વધ્યું."],
])("rejects a reply in the wrong language for %s", async (language, text) => {
  expect((await reply(language, text)).source).toBe("template");
});
it.each([
  "आपका बिजली बिल ₹613.50 बढ़कर ₹279 यूनिट और 62 दिनों के हिसाब से बना है।",
  "Your bill rose by ₹613.50 for Rs 279 units.", "તમારું બિલ ₹613.50 વધ્યું, 279 રૂપિયા.",
  "જો તમે 1500 વોટનો પંખો બંધ કરો તો બચત થાય. તમારું બિલ ₹613.50 વધ્યું.",
])("rejects units written as money and invented appliances in %s", async text => {
  expect((await reply(languageOf(text), text)).source).toBe("template");
});
it.each([
  "Your bill rose by ₹613.50. Estimated savings are ₹0.00.", "તમારું બિલ ₹613.50 વધ્યું. અંદાજિત બચત થશે.",
  "आपका बिल ₹613.50 बढ़ा। अनुमानित बचत होगी।",
])("rejects a savings claim when none was requested in %s", async text => {
  expect((await reply(languageOf(text), text, 61350, false)).source).toBe("template");
  const facts = JSON.parse(JSON.parse(fetcher.mock.calls[0][1].body).messages[1].content);
  for (const key of ["savings", "arrears", "credits"]) expect(facts).not.toHaveProperty(key);
});
async function gasReply(language: string, text: string, extra = {}) {
  fetcher.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ text }) } }] }));
  return POST(new Request("http://local", { method: "POST", body: JSON.stringify({ oldBill: sample, language, utility: "gas",
    newBill: { ...sample, periodStart: "2026-02-01", periodEnd: "2026-03-01", units: 279, energyPaise: 181350 }, ...extra }) }));
}
it.each([
  ["en-IN", "Your gas bill rose by ₹613.50. You used 279 SCM."],
  ["gu-IN", "તમારું ગેસ બિલ ₹613.50 વધ્યું. તમે 279 SCM ગેસ વાપર્યો."],
  ["hi-IN", "आपका गैस बिल ₹613.50 बढ़ा। आपने 279 SCM गैस इस्तेमाल की।"],
])("accepts gas wording and tells the model it is gas in %s", async (language, text) => {
  expect(await (await gasReply(language, text)).json()).toMatchObject({ source: "model", text });
  const [system, user] = JSON.parse(fetcher.mock.calls[0][1].body).messages;
  expect(system.content).toContain("piped gas");
  expect(JSON.parse(user.content)).toMatchObject({ utility: "piped gas", unitName: "SCM" });
  expect(user.content).not.toMatch(/electric|बिजली|વીજ/i);
});
it.each([
  ["en-IN", "Your electricity bill rose by ₹613.50."], ["en-IN", "Your bill rose by ₹613.50 for 279 kWh."],
  ["gu-IN", "તમારું વીજળી બિલ ₹613.50 વધ્યું."], ["hi-IN", "आपका बिजली बिल ₹613.50 बढ़ा।"],
])("replaces electricity wording on a gas bill in %s: %s", async (language, text) => {
  const body = await (await gasReply(language, text)).json();
  expect(body.source).toBe("template");
  expect(body.text).not.toMatch(/electric|kwh|बिजली|વીજ/i);
});
it("replaces gas wording on an electricity bill, and refuses gas savings", async () => {
  expect((await reply("en-IN", "Your gas bill rose by ₹613.50.")).source).toBe("template");
  fetcher.mockReset();
  const refused = await gasReply("en-IN", "", { savings: { watts: 1500, quantity: 1, fewerHoursPerDay: 1, days: 30 } });
  expect(refused.status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});

it.each([
  ["hi-IN", "आपका गैस बिल ₹613.50 बढ़ा। 60 दिनों के लिए भुगतान करें।"],
  ["gu-IN", "તમારું ગેસ બિલ ₹613.50 વધ્યું. 60 દિવસ માટે બિલ ભરો."],
  ["en-IN", "Your gas bill rose by ₹613.50. Pay your bill for 60 days."],
])("uses the fallback for payment instructions even with valid numbers in %s", async (language, text) => {
  const response = await gasReply(language, text);
  expect(await response.json()).toMatchObject({ source: "template" });
});
