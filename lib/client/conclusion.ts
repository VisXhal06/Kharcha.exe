import type { ChangeKind, CompareResult } from "../contracts";
import type { TFunction } from "../i18n";
import { formatPaise } from "./format";

export function conclusionCauseLabel(t: TFunction, kind: ChangeKind, amountPaise: number): string {
  if (kind === "daily_use") return t(amountPaise < 0 ? "causeDailyUseLower" : "causeDailyUse");
  if (kind === "longer_period") return t(amountPaise < 0 ? "causeShorterPeriod" : "causeLongerPeriod");
  if (kind === "average_rate") return t("causeAverageRate");
  if (kind === "fixed") return t("causeFixed");
  if (kind === "other") return t("causeOther");
  return t("causeRounding");
}

export function conclusionText(
  t: TFunction,
  result: Extract<CompareResult, { ok: true }>,
  causeLabel: (kind: ChangeKind, amountPaise: number) => string,
): string {
  if (result.changePaise === 0) return t("conclusionSame");
  const biggest = result.parts.find((part) => part.amountPaise !== 0);
  const amount = formatPaise(Math.abs(result.changePaise));
  const cause = biggest ? causeLabel(biggest.kind, biggest.amountPaise) : causeLabel("rounding", 0);
  return t(result.changePaise > 0 ? "conclusionRise" : "conclusionFall", { amount, cause });
}
