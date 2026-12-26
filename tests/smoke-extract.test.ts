import { expect, it } from "vitest";
import { normalized } from "../scripts/smoke/extract";

it.each([
  ["energy", "1813.50", 181350], ["energy", "1,813.50", 181350], ["energy", "₹ 1,24,500", 12450000],
  ["total", "Rs. 1,913.5", 191350], ["credits", "-₹30", -3000], ["fixed", 0, 0],
  ["units", "279 kWh", 279], ["units", 279.5, 279.5], ["billingDays", "62 days", 62],
  ["periodStart", "2026-03-01", "2026-03-01"], ["periodEnd", "05/03/2026", "2026-03-05"],
] as const)("reads %s from %s", (key, input, expected) => {
  expect(normalized(key, input)).toBe(expected);
});
it.each([
  ["energy", "1813.505"], ["energy", "abc"], ["energy", ""], ["energy", null], ["units", "12-34"],
  ["periodStart", "2026-02-30"], ["periodStart", "March 2026"],
] as const)("rejects %s value %s", (key, input) => {
  expect(normalized(key, input)).toBeNull();
});
