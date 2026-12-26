import { billFieldsSchema, savingsInputSchema } from "../contracts";
import type { BillFields, ChangeKind, CompareResult, SavingsInput, SavingsResult } from "../contracts";

function usageCost(bill: BillFields) {
  if (bill.energyPaise === null || bill.fuelPaise === null || bill.dutyPaise === null) return null;
  return bill.energyPaise + bill.fuelPaise + bill.dutyPaise;
}

function period(bill: BillFields) {
  const usage = usageCost(bill);
  if (!billFieldsSchema.safeParse(bill).success || usage === null || !bill.periodStart || !bill.periodEnd ||
      bill.periodStart > bill.periodEnd || bill.units === null || bill.billingDays === null ||
      bill.fixedPaise === null || bill.otherPaise === null) return null;
  return { start: bill.periodStart, end: bill.periodEnd, units: bill.units, days: bill.billingDays,
    usage, fixed: bill.fixedPaise, other: bill.otherPaise, total: usage + bill.fixedPaise + bill.otherPaise };
}

/** Earlier bill first. Keeps the given order when a start date is missing. */
export function orderBills(first: BillFields, second: BillFields): [BillFields, BillFields] {
  return first.periodStart && second.periodStart && first.periodStart > second.periodStart
    ? [second, first] : [first, second];
}

/** Always compares the earlier bill with the later one, whichever order they are given in. */
export function compareBills(firstBill: BillFields, secondBill: BillFields): CompareResult {
  const [oldBill, newBill] = orderBills(firstBill, secondBill);
  const old = period(oldBill);
  const next = period(newBill);
  if (!old || !next || newBill.arrearsPaise === null || newBill.creditsPaise === null)
    return { ok: false, reason: "missing_values" };
  if (!old.units || !old.days || !next.units || !next.days)
    return { ok: false, reason: "zero_units_or_days" };
  // Consecutive bills often share one meter-reading date, so touching periods are fine.
  if (old.start === next.start || next.start < old.end)
    return { ok: false, reason: "overlapping_periods" };
  if (oldBill.connectionKey && newBill.connectionKey && oldBill.connectionKey !== newBill.connectionKey)
    return { ok: false, reason: "different_connection" };

  const oldRate = old.usage / old.units;
  const newRate = next.usage / next.units;
  const changePaise = next.total - old.total;
  const parts: { kind: ChangeKind; amountPaise: number }[] = [
    { kind: "longer_period", amountPaise: Math.round((next.days - old.days) * old.usage / old.days) },
    { kind: "daily_use", amountPaise: Math.round((next.units - next.days * old.units / old.days) * oldRate) },
    { kind: "average_rate", amountPaise: Math.round(next.usage - next.units * oldRate) },
    { kind: "fixed", amountPaise: next.fixed - old.fixed },
    { kind: "other", amountPaise: next.other - old.other },
  ];
  const residual = changePaise - parts.reduce((sum, part) => sum + part.amountPaise, 0);
  if (residual) parts.push({ kind: "rounding", amountPaise: residual });
  parts.sort((a, b) => Math.abs(b.amountPaise) - Math.abs(a.amountPaise));
  return { ok: true, oldCurrentPaise: old.total, newCurrentPaise: next.total, changePaise, parts,
    oldRatePaisePerUnit: oldRate, newRatePaisePerUnit: newRate,
    separate: { arrearsPaise: newBill.arrearsPaise, creditsPaise: newBill.creditsPaise } };
}

/** Returns null when the saving would exceed the bill's own average daily use. */
export function estimateSavings(input: SavingsInput, newBill: BillFields): SavingsResult | null {
  const bill = period(newBill);
  if (!bill?.units || !bill.days || !savingsInputSchema.safeParse(input).success) return null;
  const units = input.watts * input.quantity * input.fewerHoursPerDay * input.days / 1000;
  if (units / input.days > bill.units / bill.days) return null;
  const ratePaisePerUnit = bill.usage / bill.units;
  const paise = Math.round(units * ratePaisePerUnit);
  return Number.isSafeInteger(paise) ? { units, paise, ratePaisePerUnit } : null;
}
