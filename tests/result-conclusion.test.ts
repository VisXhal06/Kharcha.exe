import { expect, it } from "vitest";
import { compareBills } from "../lib/calc";
import { conclusionText } from "../lib/client/conclusion";
import { makeT } from "../lib/i18n";
import { SAMPLE_NEW, SAMPLE_OLD } from "../lib/client/sample";

it("names the sample rise and the biggest cause", () => {
  const result = compareBills(SAMPLE_OLD, SAMPLE_NEW);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const t = makeT("en-IN");
  expect(conclusionText(t, result, (kind) => t(
    kind === "daily_use" ? "causeDailyUse"
      : kind === "average_rate" ? "causeAverageRate"
      : kind === "longer_period" ? "causeLongerPeriod"
      : kind === "fixed" ? "causeFixed"
      : kind === "other" ? "causeOther"
      : "causeRounding",
  ))).toBe("Conclusion: current charges went up by ₹613.50. The biggest cause was Higher daily use.");
});

it("names a falling bill with the absolute change and biggest cause", () => {
  const newerLower = {
    ...SAMPLE_NEW,
    units: 180,
    energyPaise: 90000,
    fuelPaise: 8000,
    dutyPaise: 8000,
    totalPaise: 116000,
  };
  const result = compareBills(SAMPLE_OLD, newerLower);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const t = makeT("en-IN");
  expect(conclusionText(t, result, (kind) => t(
    kind === "daily_use" ? "causeDailyUse"
      : kind === "average_rate" ? "causeAverageRate"
      : kind === "longer_period" ? "causeLongerPeriod"
      : kind === "fixed" ? "causeFixed"
      : kind === "other" ? "causeOther"
      : "causeRounding",
  ))).toBe("Conclusion: current charges went down by ₹140.00. The biggest cause was Higher daily use.");
});
