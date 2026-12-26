export function formatPaise(paise: number): string {
  const rounded = Math.round(paise);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const rupees = Math.floor(abs / 100);
  const fraction = String(abs % 100).padStart(2, "0");
  return `${sign}₹${indianGroup(rupees)}.${fraction}`;
}

function indianGroup(value: number): string {
  const text = String(value);
  if (text.length <= 3) return text;
  const lastThree = text.slice(-3);
  const rest = text.slice(0, -3);
  const groups: string[] = [];
  let index = rest.length;
  while (index > 2) {
    groups.unshift(rest.slice(index - 2, index));
    index -= 2;
  }
  if (index > 0) groups.unshift(rest.slice(0, index));
  return `${groups.join(",")},${lastThree}`;
}

export function formatSignedPaise(paise: number): string {
  if (paise > 0) return `+${formatPaise(paise)}`;
  if (paise < 0) return `-${formatPaise(Math.abs(paise))}`;
  return formatPaise(0);
}

export function formatRate(ratePaisePerUnit: number): string {
  return formatPaise(Math.round(ratePaisePerUnit));
}

export function formatUnits(units: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(units);
}

export type ParsedMoney =
  | { state: "empty" }
  | { state: "invalid" }
  | { state: "ok"; paise: number };

export function parseMoneyInput(raw: string, allowNegative = false): ParsedMoney {
  const text = raw.trim().replace(/[₹,\s]/g, "");
  if (!text) return { state: "empty" };
  const pattern = allowNegative ? /^-?\d{1,9}(\.\d{1,2})?$/ : /^\d{1,9}(\.\d{1,2})?$/;
  if (!pattern.test(text)) return { state: "invalid" };
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole, fraction = ""] = unsigned.split(".");
  const magnitude = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  const paise = negative ? -magnitude : magnitude;
  if (!Number.isSafeInteger(paise)) return { state: "invalid" };
  return { state: "ok", paise };
}

export function paiseToInput(paise: number | null): string {
  if (paise === null) return "";
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function parseUnsignedDecimal(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  return date.toISOString().slice(0, 10) === value;
}
