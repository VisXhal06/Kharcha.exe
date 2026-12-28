import type { ChangeKind, CompareResult } from "../contracts";
import type { TFunction } from "../i18n";
import { formatPaise } from "./format";

export function conclusionText(
  t: TFunction,
  result: Extract<CompareResult, { ok: true }>,
  causeLabel: (kind: ChangeKind) => string,
): string {
  if (result.changePaise === 0) return t("conclusionSame");
  const biggest = result.parts.find((part) => part.amountPaise !== 0);
  const amount = formatPaise(Math.abs(result.changePaise));
  const cause = biggest ? causeLabel(biggest.kind) : causeLabel("rounding");
  return t(result.changePaise > 0 ? "conclusionRise" : "conclusionFall", { amount, cause });
}
