import { expect, it } from "vitest";
import { dictionaries, makeT, type MessageKey } from "../lib/i18n";
import { gas } from "../lib/i18n/gas";
import { gasDrafted } from "../lib/i18n/gas-drafted";

const languages = [
  "bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN",
  "od-IN", "pa-IN", "ta-IN", "te-IN",
] as const;

// Every message a gas user sees on the confirm and result screens.
const shown = (Object.keys(dictionaries["en-IN"]) as MessageKey[]).filter(key =>
  /^(tagline|privacyNote|confirm|field|hint|missing|invalid|fail|fix|totalMismatch|result|conclusion|totalChange|oldCurrent|newCurrent|cause|ratesLine|separate|arrears|credits|footer|explain(?!Saved|Fallback)|listen|gasLimit)/.test(key)
);

it.each(languages)("gas screens never mention electricity or kWh in %s", language => {
  const t = makeT(language, "gas");
  const wrong = shown.filter(key => /electric|kwh|વીજ|बिजली|विद्युत|విద్యుత്|மின்சாரம்|বৈদ্যুতিক|வৈದ্যুதி|వైദ്യుతి|ବିଦ୍ୟୁତ|ਬਿਜਲੀ/i.test(t(key)));
  expect(wrong).toEqual([]);
});

it.each(languages)("gas wording covers the same keys and variables in %s", language => {
  const expectedKeys = Object.keys(gas["en-IN"] ?? {}).sort();
  const actual = { ...(gas[language] ?? {}), ...(gasDrafted[language as keyof typeof gasDrafted] ?? {}) };
  expect(Object.keys(actual).sort()).toEqual(expectedKeys);
  // "A" and "B" are sample rate values used only to verify variable interpolation;
  // they are not real tariffs and carry no accuracy claim.
  const ratesLine = makeT(language, "gas")("ratesLine", { oldRate: "A", newRate: "B" });
  expect(ratesLine).toMatch(/SCM|এসসিএম/);
  expect(ratesLine).toContain("A");
  expect(ratesLine).toContain("B");
  expect(ratesLine).not.toMatch(/kwh|units/i);
  const fieldUnits = makeT(language, "gas")("fieldUnits");
  expect(fieldUnits).toMatch(/SCM|এসসিএম/);
  expect(fieldUnits).not.toContain("kWh");
});

it("gas messages exist for all 11 languages", () => {
  for (const language of languages) {
    const messages = { ...(gas[language] ?? {}), ...(gasDrafted[language as keyof typeof gasDrafted] ?? {}) };
    expect(Object.keys(messages).length).toBeGreaterThan(0);
    expect(messages["fieldUnits"]).toMatch(/SCM|এসসিএম/);
    expect(messages["ratesLine"]).toContain("{oldRate}");
    expect(messages["ratesLine"]).toContain("{newRate}");
  }
});
