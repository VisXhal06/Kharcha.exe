import { expect, it } from "vitest";
import type { BillFields } from "../lib/contracts";
import { compareBills, estimateSavings, orderBills } from "../lib/calc";

const old: BillFields = {
  periodStart: "2026-01-01", periodEnd: "2026-03-01", billingDays: 60,
  units: 200, energyPaise: 120000, fuelPaise: 0, dutyPaise: 0, fixedPaise: 10000,
  otherPaise: 0, totalPaise: 130000, arrearsPaise: 0, creditsPaise: 0, connectionKey: null,
};
const current = { ...old, periodStart: "2026-03-02", periodEnd: "2026-05-02",
  billingDays: 62, units: 279, energyPaise: 181350, totalPaise: 191350 };

it("attributes the worked example in descending order", () => {
  const result = compareBills(old, current);
  if (!result.ok) throw Error(result.reason);
  expect(result.changePaise).toBe(61350);
  expect(result.parts.filter(p => p.amountPaise)).toEqual([
    { kind: "daily_use", amountPaise: 43400 }, { kind: "average_rate", amountPaise: 13950 },
    { kind: "longer_period", amountPaise: 4000 },
  ]);
});
it("separates current savings from arrears and credits", () => {
  expect(compareBills(old, { ...current, energyPaise: 100000, arrearsPaise: 25000, creditsPaise: 30 }))
    .toMatchObject({ ok: true, changePaise: -20000, separate: { arrearsPaise: 25000, creditsPaise: 30 } });
});
it.each(["units", "billingDays"] as const)("rejects zero %s", key => {
  expect(compareBills(old, { ...current, [key]: 0 })).toEqual({ ok: false, reason: "zero_units_or_days" });
});
it.each(["periodStart", "energyPaise", "fixedPaise", "units", "billingDays", "fuelPaise", "dutyPaise", "otherPaise"] as const)("requires %s", key => {
  expect(compareBills({ ...old, [key]: null }, current)).toEqual({ ok: false, reason: "missing_values" });
});
it("checks overlapping periods and connections", () => {
  const overlapping = { ok: false, reason: "overlapping_periods" };
  expect(compareBills(old, { ...current, periodStart: "2026-02-28" })).toEqual(overlapping);
  expect(compareBills(old, { ...current, periodStart: old.periodStart })).toEqual(overlapping);
  expect(compareBills(old, old)).toEqual(overlapping);
  expect(compareBills({ ...old, connectionKey: "a" }, { ...current, connectionKey: "b" })).toEqual({ ok: false, reason: "different_connection" });
});
it("accepts consecutive bills that share a meter-reading date", () => {
  expect(compareBills(old, { ...current, periodStart: old.periodEnd })).toMatchObject({ ok: true, changePaise: 61350 });
});
it("compares by date when the bills are given in reverse", () => {
  const laterBill = { ...current, arrearsPaise: 500 };
  expect(orderBills(laterBill, old)).toEqual([old, laterBill]);
  expect(compareBills(laterBill, old)).toEqual(compareBills(old, laterBill));
  expect(compareBills(laterBill, old)).toMatchObject({ changePaise: 61350, separate: { arrearsPaise: 500 } });
});
it("includes the rounding residual", () => {
  const result = compareBills({ ...old, energyPaise: 1, billingDays: 2, units: 2 },
    { ...current, energyPaise: 2, billingDays: 3, units: 4 });
  if (!result.ok) throw Error(result.reason);
  expect(result.parts).toContainEqual({ kind: "rounding", amountPaise: -1 });
  expect(result.parts.reduce((sum, p) => sum + p.amountPaise, 0)).toBe(result.changePaise);
});
it("estimates 45 units at 650 paise per unit", () => {
  const input = { watts: 1500, quantity: 1, fewerHoursPerDay: 1, days: 30 };
  expect(estimateSavings(input, current)).toEqual({ units: 45, paise: 29250, ratePaisePerUnit: 650 });
  expect(estimateSavings(input, { ...current, units: 0 })).toBeNull();
});
it("refuses savings above the bill's average daily use", () => {
  const input = { watts: 1500, quantity: 1, fewerHoursPerDay: 3, days: 30 };
  expect(estimateSavings(input, current)?.units).toBe(135); // exactly 4.5 units a day
  expect(estimateSavings({ ...input, fewerHoursPerDay: 3.1 }, current)).toBeNull();
});
