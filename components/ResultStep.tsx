"use client";

import { useState } from "react";
import type { BillFields, ChangeKind, Language, SavingsInput, Utility } from "@/lib/contracts";
import type { CompareResult } from "@/lib/contracts";
import type { MessageKey, TFunction } from "@/lib/i18n";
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
  if (paise > 0) return "text-[#b91c1c]";
  if (paise < 0) return "text-[#047857]";
  return "text-[#57534e]";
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

  return (
    <div className="space-y-4">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="display-title text-3xl font-bold leading-tight sm:text-4xl">{t("resultTitle")}</h1>
          {isSample ? <SampleBadge label={t("sampleResultBanner")} /> : null}
        </div>
        <p className="mt-2 text-base text-[#57534e]">{t("resultSubtitle")}</p>
      </header>

      <Card>
        <p className="text-sm font-semibold text-[#57534e]">{t("totalChangeLabel")}</p>
        <p
          className={`display-title num mt-1 text-4xl font-bold sm:text-5xl ${amountColor(result.changePaise)}`}
          data-testid="total-change"
        >
          {formatSignedPaise(result.changePaise)}
        </p>
        <p className="mt-1 text-base font-semibold">{headline}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-[#e2d6c0] bg-[#fffdf7] p-3">
            <p className="text-xs text-[#57534e]">{t("oldCurrent")}</p>
            <p className="num mt-1 text-lg font-bold">{formatPaise(result.oldCurrentPaise)}</p>
          </div>
          <div className="rounded-lg border border-[#e2d6c0] bg-[#fffdf7] p-3">
            <p className="text-xs text-[#57534e]">{t("newCurrent")}</p>
            <p className="num mt-1 text-lg font-bold">{formatPaise(result.newCurrentPaise)}</p>
          </div>
        </div>
        <p className="num mt-3 text-xs text-[#57534e]">
          {t("ratesLine", {
            oldRate: formatRate(result.oldRatePaisePerUnit),
            newRate: formatRate(result.newRatePaisePerUnit),
          })}
        </p>
      </Card>

      <Card>
        <h2 className="display-title text-2xl font-bold">{t("causesTitle")}</h2>
        <p className="mt-1 text-sm text-[#57534e]">{t("causesSubtitle")}</p>
        {parts.length === 0 ? (
          <p className="mt-4 rounded-xl border border-[#e2d6c0] bg-[#fffdf7] p-3 text-sm font-semibold">
            {t("causeNoChange")}
          </p>
        ) : (
          <ol className="mt-4 space-y-3" data-testid="causes">
            {parts.map((part) => (
              <li
                key={part.kind}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#e2d6c0] bg-[#fffdf7] p-3"
                data-kind={part.kind}
              >
                <div className="min-w-0">
                  <p className="font-bold">{t(CAUSE_LABEL_KEYS[part.kind])}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#57534e]">{t(CAUSE_DESC_KEYS[part.kind])}</p>
                </div>
                <p className={`num shrink-0 text-base font-bold ${amountColor(part.amountPaise)}`}>
                  {formatSignedPaise(part.amountPaise)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-bold">{t("separateTitle")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-[#e2d6c0] bg-[#fffdf7] p-3">
            <p className="text-xs text-[#57534e]">{t("arrearsLabel")}</p>
            <p className="num mt-1 text-lg font-bold">{formatPaise(result.separate.arrearsPaise)}</p>
          </div>
          <div className="rounded-lg border border-[#e2d6c0] bg-[#fffdf7] p-3">
            <p className="text-xs text-[#57534e]">{t("creditsLabel")}</p>
            <p className="num mt-1 text-lg font-bold">{formatPaise(result.separate.creditsPaise)}</p>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#57534e]">{t("separateNote")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" small onClick={onEdit}>
            {t("editNumbers")}
          </Button>
          <Button variant="ghost" small onClick={onStartOver}>
            {t("startOver")}
          </Button>
        </div>
      </Card>

      {utility === "gas" ? (
        <Alert tone="info">{t("gasLimitNote")}</Alert>
      ) : (
        <SavingsPlanner t={t} newBill={newBill} onSavingsChange={setSavingsInput} />
      )}

      <ListenPanel
        t={t}
        language={language}
        utility={utility}
        isSample={isSample}
        oldBill={oldBill}
        newBill={newBill}
        savings={savingsInput}
      />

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
