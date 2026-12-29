"use client";

import { useState } from "react";
import type { BillFields, ChangeKind, Language, SavingsInput, Utility } from "@/lib/contracts";
import type { CompareResult } from "@/lib/contracts";
import type { MessageKey, TFunction } from "@/lib/i18n";
import { conclusionCauseLabel, conclusionText } from "@/lib/client/conclusion";
import { formatPaise, formatRate, formatSignedPaise } from "@/lib/client/format";
import { Alert, Button, Card, SampleBadge } from "./ui";
import { SavingsPlanner } from "./SavingsPlanner";
import { ListenPanel } from "./ListenPanel";
import { VoiceQuestion } from "./VoiceQuestion";

const CAUSE_LABEL_KEYS: Record<ChangeKind, MessageKey> = {
  longer_period: "causeLongerPeriod",
  daily_use: "causeDailyUse",
  average_rate: "causeAverageRate",
  fixed: "causeFixed",
  other: "causeOther",
  rounding: "causeRounding",
};

const CAUSE_DESC_KEYS: Record<ChangeKind, MessageKey> = {
  longer_period: "causeLongerPeriodDesc",
  daily_use: "causeDailyUseDesc",
  average_rate: "causeAverageRateDesc",
  fixed: "causeFixedDesc",
  other: "causeOtherDesc",
  rounding: "causeRoundingDesc",
};

function amountColor(paise: number): string {
  if (paise > 0) return "amount-rise";
  if (paise < 0) return "amount-fall";
  return "amount-flat";
}

export function ResultStep({
  t,
  language,
  utility,
  isSample,
  oldBill,
  newBill,
  result,
  onEdit,
  onStartOver,
}: {
  t: TFunction;
  language: Language;
  utility: Utility;
  isSample: boolean;
  oldBill: BillFields;
  newBill: BillFields;
  result: Extract<CompareResult, { ok: true }>;
  onEdit: () => void;
  onStartOver: () => void;
}) {
  const [savingsInput, setSavingsInput] = useState<SavingsInput | null>(null);
  const parts = [...result.parts]
    .filter((part) => part.amountPaise !== 0)
    .sort((a, b) => Math.abs(b.amountPaise) - Math.abs(a.amountPaise));
  const headline =
    result.changePaise > 0
      ? t("totalChangeRise", { amount: formatPaise(result.changePaise) })
      : result.changePaise < 0
        ? t("totalChangeFall", { amount: formatPaise(Math.abs(result.changePaise)) })
        : t("totalChangeSame");
  const directionClass =
    result.changePaise > 0 ? "result-rise" : result.changePaise < 0 ? "result-fall" : "result-flat";

  return (
    <div className="space-y-4 sm:space-y-5">
      <header className="pt-0.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="display-title page-title max-w-[16ch]">{t("resultTitle")}</h1>
          {isSample ? <SampleBadge label={t("sampleResultBanner")} /> : null}
        </div>
        <p className="mt-2.5 max-w-[46ch] text-sm leading-relaxed text-[color:var(--muted)] sm:text-base">
          {t("resultSubtitle")}
        </p>
      </header>

      <Card className={`result-statement p-0 ${directionClass}`}>
        <div className="px-4 pb-4 pt-5 sm:px-5 sm:pb-5 sm:pt-6">
          <p className="text-sm font-semibold leading-snug text-[color:var(--muted)]">{t("totalChangeLabel")}</p>
          <p className={`total-figure mt-1.5 ${amountColor(result.changePaise)}`} data-testid="total-change">
            {formatSignedPaise(result.changePaise)}
          </p>
          <p className="mt-2 text-base font-semibold leading-snug">{headline}</p>
          <p className="mt-2 text-sm leading-relaxed" data-testid="result-conclusion">
            {conclusionText(t, result, (kind, amountPaise) => conclusionCauseLabel(t, kind, amountPaise))}
          </p>

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
            <div className="old-new-tile">
              <p className="text-[0.72rem] leading-snug text-[color:var(--muted)]">{t("oldCurrent")}</p>
              <p className="num mt-1.5 text-base font-bold leading-tight sm:text-lg">
                {formatPaise(result.oldCurrentPaise)}
              </p>
            </div>
            <span className="font-display text-base text-[color:var(--muted-2)]" aria-hidden="true">
              →
            </span>
            <div className="old-new-tile">
              <p className="text-[0.72rem] leading-snug text-[color:var(--muted)]">{t("newCurrent")}</p>
              <p className="num mt-1.5 text-base font-bold leading-tight sm:text-lg">
                {formatPaise(result.newCurrentPaise)}
              </p>
            </div>
          </div>
          <p className="num mt-3.5 text-xs leading-relaxed text-[color:var(--muted)]">
            {t("ratesLine", {
              oldRate: formatRate(result.oldRatePaisePerUnit),
              newRate: formatRate(result.newRatePaisePerUnit),
            })}
          </p>
        </div>
      </Card>

      <Card>
        <h2 className="display-title text-[1.65rem] font-bold leading-tight">{t("causesTitle")}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--muted)]">{t("causesSubtitle")}</p>
        {parts.length === 0 ? (
          <p className="mt-4 border-t border-dashed border-[color:var(--line-strong)] pt-3 text-sm font-semibold">
            {t("causeNoChange")}
          </p>
        ) : (
          <ol className="mt-3" data-testid="causes">
            {parts.map((part, index) => (
              <li
                key={part.kind}
                className={`cause-row ${index === 0 ? "cause-row-first" : ""}`}
                data-kind={part.kind}
              >
                <span className="cause-rank num" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{t(CAUSE_LABEL_KEYS[part.kind])}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[color:var(--muted)]">
                    {t(CAUSE_DESC_KEYS[part.kind])}
                  </p>
                </div>
                <p className={`num shrink-0 text-right text-base font-bold ${amountColor(part.amountPaise)}`}>
                  {formatSignedPaise(part.amountPaise)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <h2 className="display-title text-[1.55rem] font-bold leading-tight">{t("separateTitle")}</h2>
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <div className="memo-tile">
            <p className="text-xs leading-snug text-[color:var(--muted)]">{t("arrearsLabel")}</p>
            <p className="num mt-2 text-base font-bold leading-tight sm:text-lg">
              {formatPaise(result.separate.arrearsPaise)}
            </p>
          </div>
          <div className="memo-tile">
            <p className="text-xs leading-snug text-[color:var(--muted)]">{t("creditsLabel")}</p>
            <p className="num mt-2 text-base font-bold leading-tight sm:text-lg">
              {formatPaise(result.separate.creditsPaise)}
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[color:var(--muted)]">{t("separateNote")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[color:var(--line-strong)] pt-3.5">
          <Button variant="secondary" small onClick={onEdit}>
            {t("editNumbers")}
          </Button>
          <Button variant="ghost" small onClick={onStartOver}>
            {t("startOver")}
          </Button>
        </div>
      </Card>

      <ListenPanel
        t={t}
        language={language}
        utility={utility}
        isSample={isSample}
        oldBill={oldBill}
        newBill={newBill}
        savings={savingsInput}
      />

      {utility === "gas" ? (
        <Alert tone="info">{t("gasLimitNote")}</Alert>
      ) : (
        <SavingsPlanner t={t} newBill={newBill} onSavingsChange={setSavingsInput} />
      )}

      <VoiceQuestion
        t={t}
        language={language}
        utility={utility}
        oldBill={oldBill}
        newBill={newBill}
        savings={savingsInput}
      />
    </div>
  );
}
