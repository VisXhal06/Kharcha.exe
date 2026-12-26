import { expect, it } from "vitest";
import { dictionaries, makeT, type MessageKey } from "../lib/i18n";
import { gas } from "../lib/i18n/gas";

const languages = ["en-IN", "gu-IN", "hi-IN"] as const;
// Every message a gas user sees on the confirm and result screens.
const shown = (Object.keys(dictionaries["en-IN"]) as MessageKey[]).filter(key =>
  /^(tagline|privacyNote|confirm|field|hint|missing|invalid|fail|fix|totalMismatch|result|totalChange|oldCurrent|newCurrent|cause|ratesLine|separate|arrears|credits|footer|explain(?!Saved|Fallback)|listen|gasLimit)/.test(key));

it.each(languages)("gas screens never mention electricity or kWh in %s", language => {
  const t = makeT(language, "gas");
  const wrong = shown.filter(key => /electric|kwh|વીજ|बिजली/i.test(t(key)));
  expect(wrong).toEqual([]);
});

it.each(languages)("gas wording covers the same keys and variables in %s", language => {
  expect(Object.keys(gas[language]).sort()).toEqual(Object.keys(gas["en-IN"]).sort());
  expect(makeT(language, "gas")("ratesLine", { oldRate: "A", newRate: "B" })).toMatch(/SCM.*A.*B/);
  expect(makeT(language)("fieldUnits")).toContain("kWh");
});
