import type { BillFields, SavingsInput } from "../contracts";
import { isIsoDate, paiseToInput, parseMoneyInput, parseUnsignedDecimal } from "./format";

export type DraftKey =
  | "periodStart" | "periodEnd" | "billingDays" | "units"
  | "energy" | "fuel" | "duty" | "fixed" | "other" | "arrears" | "credits" | "total";

export type BillDraft = Record<DraftKey, string>;

export type ValidationCode =
  | "missing" | "invalidMoney" | "invalidNumber" | "invalidDays" | "invalidDate" | "invalidPeriod";

export type DraftErrors = Partial<Record<DraftKey, ValidationCode>>;

export const DRAFT_KEYS: DraftKey[] = [
  "periodStart", "periodEnd", "billingDays", "units",
  "energy", "fuel", "duty", "fixed", "other", "arrears", "credits", "total",
];

export const DRAFT_TO_FIELD: Record<DraftKey, keyof BillFields> = {
  periodStart: "periodStart",
  periodEnd: "periodEnd",
  billingDays: "billingDays",
  units: "units",
  energy: "energyPaise",
  fuel: "fuelPaise",
  duty: "dutyPaise",
  fixed: "fixedPaise",
  other: "otherPaise",
  arrears: "arrearsPaise",
  credits: "creditsPaise",
  total: "totalPaise",
};

const REQUIRED_KEYS: DraftKey[] = [
  "periodStart", "periodEnd", "billingDays", "units",
  "energy", "fuel", "duty", "fixed", "other", "arrears", "credits",
];

const MONEY_KEYS: DraftKey[] = ["energy", "fuel", "duty", "fixed", "other", "arrears", "credits", "total"];
const NEGATIVE_ALLOWED_KEYS: DraftKey[] = ["energy", "fuel", "duty", "fixed", "other"];

export function emptyDraft(): BillDraft {
  return Object.fromEntries(DRAFT_KEYS.map((key) => [key, ""])) as BillDraft;
}

export function draftFromBill(bill: BillFields): BillDraft {
  const draft = emptyDraft();
  draft.periodStart = bill.periodStart ?? "";
  draft.periodEnd = bill.periodEnd ?? "";
  draft.billingDays = bill.billingDays === null ? "" : String(bill.billingDays);
  draft.units = bill.units === null ? "" : String(bill.units);
  for (const key of MONEY_KEYS) {
    draft[key] = paiseToInput(bill[DRAFT_TO_FIELD[key]] as number | null);
  }
  return draft;
}

export function parseDraft(
  draft: BillDraft,
  connectionKey: string | null = null,
): { bill: BillFields; errors: DraftErrors } {
  const errors: DraftErrors = {};
  for (const key of REQUIRED_KEYS) {
    if (!draft[key].trim()) errors[key] = "missing";
  }

  const dates: Partial<Record<"periodStart" | "periodEnd", string>> = {};
  for (const key of ["periodStart", "periodEnd"] as const) {
    const value = draft[key].trim();
    if (!value) continue;
    if (!isIsoDate(value)) errors[key] = "invalidDate";
    else dates[key] = value;
  }
  if (dates.periodStart && dates.periodEnd && dates.periodStart > dates.periodEnd) {
    errors.periodEnd = "invalidPeriod";
  }

  let billingDays: number | null = null;
  if (draft.billingDays.trim()) {
    const value = draft.billingDays.trim();
    if (!/^\d+$/.test(value)) errors.billingDays = "invalidDays";
    else billingDays = Number(value);
  }

  let units: number | null = null;
  if (draft.units.trim()) {
    const parsed = parseUnsignedDecimal(draft.units);
    if (parsed === null) errors.units = "invalidNumber";
    else units = parsed;
  }

  const money: Partial<Record<DraftKey, number | null>> = {};
  for (const key of MONEY_KEYS) {
    const parsed = parseMoneyInput(draft[key], NEGATIVE_ALLOWED_KEYS.includes(key));
    if (parsed.state === "empty") {
      money[key] = null;
      continue;
    }
    if (parsed.state === "invalid") {
      errors[key] = "invalidMoney";
      money[key] = null;
      continue;
    }
    money[key] = parsed.paise;
  }

  const bill: BillFields = {
    periodStart: draft.periodStart.trim() || null,
    periodEnd: draft.periodEnd.trim() || null,
    billingDays,
    units,
    energyPaise: money.energy ?? null,
    fuelPaise: money.fuel ?? null,
    dutyPaise: money.duty ?? null,
    fixedPaise: money.fixed ?? null,
    otherPaise: money.other ?? null,
    arrearsPaise: money.arrears ?? null,
    creditsPaise: money.credits ?? null,
    totalPaise: money.total ?? null,
    connectionKey,
  };

  return { bill, errors };
}

/**
 * Returns printed total minus (current charges + arrears - credits) in integer paise.
 * Null when the printed total or any needed charge is missing. Only returns a value
 * when the difference is more than ₹1.
 */
export function printedTotalMismatchPaise(bill: BillFields): number | null {
  const {
    energyPaise, fuelPaise, dutyPaise, fixedPaise, otherPaise,
    arrearsPaise, creditsPaise, totalPaise,
  } = bill;
  if (
    energyPaise === null || fuelPaise === null || dutyPaise === null ||
    fixedPaise === null || otherPaise === null || arrearsPaise === null ||
    creditsPaise === null || totalPaise === null
  ) {
    return null;
  }
  const expectedPaise =
    energyPaise + fuelPaise + dutyPaise + fixedPaise + otherPaise + arrearsPaise - creditsPaise;
  const differencePaise = totalPaise - expectedPaise;
  return Math.abs(differencePaise) > 100 ? differencePaise : null;
}

export const LOW_CONFIDENCE = 0.8;

export function isLowConfidence(confidence: number | undefined): boolean {
  return typeof confidence === "number" && confidence < LOW_CONFIDENCE;
}

export function parseSavingsDraft(values: {
  watts: string; quantity: string; fewerHoursPerDay: string; days: string;
}): { input: SavingsInput | null; errorKey: "invalid" | "zero" | null } {
  const watts = parseUnsignedDecimal(values.watts);
  const quantityText = values.quantity.trim();
  const hours = parseUnsignedDecimal(values.fewerHoursPerDay);
  const daysText = values.days.trim();
  const quantityValid = /^\d+$/.test(quantityText) && Number(quantityText) > 0;
  const daysValid = /^\d+$/.test(daysText) && Number(daysText) > 0;
  if (watts === null || hours === null || !quantityValid || !daysValid || hours > 24) {
    return { input: null, errorKey: "invalid" };
  }
  if (watts <= 0 || hours <= 0) return { input: null, errorKey: "zero" };
  return {
    input: { watts, quantity: Number(quantityText), fewerHoursPerDay: hours, days: Number(daysText) },
    errorKey: null,
  };
}
