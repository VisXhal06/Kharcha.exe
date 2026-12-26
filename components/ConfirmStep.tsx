"use client";

import { useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { BillFields, CompareFailure, CompareResult, Evidence } from "@/lib/contracts";
import { compareBills, orderBills } from "@/lib/calc";
import type { MessageKey, TFunction } from "@/lib/i18n";
import {
  draftFromBill,
  emptyDraft,
  parseDraft,
  printedTotalMismatchPaise,
  type BillDraft,
  type DraftKey,
} from "@/lib/client/bills";
import { formatPaise, formatSignedPaise, formatUnits } from "@/lib/client/format";
import { Alert, Button, SampleBadge } from "./ui";
import { BillEditor } from "./BillEditor";

const FAILURE_KEYS: Record<CompareFailure, MessageKey> = {
  missing_values: "failMissing",
  zero_units_or_days: "failZero",
  overlapping_periods: "failOverlap",
  different_connection: "failConnection",
};

function BillSummary({
  title,
  bill,
  t,
}: {
  title: string;
  bill: BillFields;
  t: TFunction;
}) {
  const rows: { label: string; value: string }[] = [
    { label: t("fieldPeriodStart"), value: bill.periodStart ?? "-" },
    { label: t("fieldPeriodEnd"), value: bill.periodEnd ?? "-" },
    { label: t("fieldUnits"), value: bill.units !== null ? formatUnits(bill.units) : "-" },
    { label: t("fieldBillingDays"), value: bill.billingDays !== null ? String(bill.billingDays) : "-" },
    { label: t("fieldTotal"), value: bill.totalPaise !== null ? formatPaise(bill.totalPaise) : "-" },
  ];
  return (
    <fieldset className="card p-4 sm:p-5">
      <legend className="px-1 text-lg font-bold">{title}</legend>
      <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className={row.label === t("fieldTotal") ? "col-span-2" : "min-w-0"}>
            <dt className="text-xs leading-snug text-[#57534e]">{row.label}</dt>
            <dd className="num mt-0.5 break-words font-semibold">{row.value}</dd>
          </div>
        ))}
      </dl>
    </fieldset>
  );
}

export function ConfirmStep({
  t,
  isSample,
  oldBill,
  newBill,
  oldEvidence,
  newEvidence,
  onCompare,
}: {
  t: TFunction;
  isSample: boolean;
  oldBill: BillFields | null;
  newBill: BillFields | null;
  oldEvidence: Partial<Record<keyof BillFields, Evidence>>;
  newEvidence: Partial<Record<keyof BillFields, Evidence>>;
  onCompare: (oldBill: BillFields, newBill: BillFields, result: Extract<CompareResult, { ok: true }>) => void;
}) {
  const [oldDraft, setOldDraft] = useState<BillDraft>(() => (oldBill ? draftFromBill(oldBill) : emptyDraft()));
  const [newDraft, setNewDraft] = useState<BillDraft>(() => (newBill ? draftFromBill(newBill) : emptyDraft()));
  const [touchedOld, setTouchedOld] = useState<Set<DraftKey>>(new Set());
  const [touchedNew, setTouchedNew] = useState<Set<DraftKey>>(new Set());
  const [showErrors, setShowErrors] = useState(false);
  const [failure, setFailure] = useState<CompareFailure | null>(null);
  const [showFullForm, setShowFullForm] = useState(() => !isSample);
  const oldConnectionKey = oldBill?.connectionKey ?? null;
  const newConnectionKey = newBill?.connectionKey ?? null;

  const oldParsed = useMemo(() => parseDraft(oldDraft, oldConnectionKey), [oldDraft, oldConnectionKey]);
  const newParsed = useMemo(() => parseDraft(newDraft, newConnectionKey), [newDraft, newConnectionKey]);
  const hasErrors =
    Object.keys(oldParsed.errors).length > 0 || Object.keys(newParsed.errors).length > 0;
  const oldMismatch = printedTotalMismatchPaise(oldParsed.bill);
  const newMismatch = printedTotalMismatchPaise(newParsed.bill);

  function touch(
    setter: Dispatch<SetStateAction<Set<DraftKey>>>,
    key: DraftKey,
  ) {
    setter((previous) => {
      if (previous.has(key)) return previous;
      const next = new Set(previous);
      next.add(key);
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowErrors(true);
    setFailure(null);
    const nextOld = parseDraft(oldDraft, oldConnectionKey);
    const nextNew = parseDraft(newDraft, newConnectionKey);
    const nextHasErrors =
      Object.keys(nextOld.errors).length > 0 || Object.keys(nextNew.errors).length > 0;
    if (nextHasErrors) {
      window.setTimeout(() => {
        const firstInvalid = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        firstInvalid?.focus();
      }, 0);
      return;
    }
    const [olderBill, newerBill] = orderBills(nextOld.bill, nextNew.bill);
    const result = compareBills(olderBill, newerBill);
    if (!result.ok) {
      setFailure(result.reason);
      return;
    }
    onCompare(olderBill, newerBill, result);
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="display-title text-3xl font-bold leading-tight sm:text-4xl">{t("confirmTitle")}</h1>
          {isSample ? <SampleBadge label={t("sampleBadge")} /> : null}
        </div>
        <p className="mt-2 text-base text-[#57534e]">{t("confirmSubtitle")}</p>
      </header>

      {isSample ? <Alert tone="info">{t("sampleConfirmBanner")}</Alert> : null}

      {showErrors && hasErrors ? (
        <Alert tone="error">
          <p className="font-bold">{t("fixErrors")}</p>
          <p className="mt-0.5">{t("failMissing")}</p>
        </Alert>
      ) : null}
      {failure ? (
        <Alert tone="error">
          <p className="font-bold">{t("failGeneric")}</p>
          <p className="mt-0.5">{t(FAILURE_KEYS[failure])}</p>
        </Alert>
      ) : null}

      {!showFullForm ? (
        <>
          <div className="card space-y-3 p-4 sm:p-5">
            <Button type="submit" variant="primary" block className="!min-h-[3.25rem] text-base">
              {t("confirmButton")}
            </Button>
            <Button variant="secondary" block onClick={() => setShowFullForm(true)}>
              {t("editNumbers")}
            </Button>
          </div>
          <BillSummary title={t("oldBillCard")} bill={oldParsed.bill} t={t} />
          <BillSummary title={t("newBillCard")} bill={newParsed.bill} t={t} />
          <p className="text-center text-xs text-[#57534e]">{t("privacyNote")}</p>
        </>
      ) : (
        <>
          <BillEditor
            kind="old"
            title={t("oldBillCard")}
            draft={oldDraft}
            errors={oldParsed.errors}
            showErrors={showErrors}
            touched={touchedOld}
            evidence={oldEvidence}
            totalWarning={
              oldMismatch !== null
                ? t("totalMismatch", { difference: formatSignedPaise(oldMismatch) })
                : null
            }
            t={t}
            onChange={(key, value) => setOldDraft((draft) => ({ ...draft, [key]: value }))}
            onTouch={(key) => touch(setTouchedOld, key)}
          />
          <BillEditor
            kind="new"
            title={t("newBillCard")}
            draft={newDraft}
            errors={newParsed.errors}
            showErrors={showErrors}
            touched={touchedNew}
            evidence={newEvidence}
            totalWarning={
              newMismatch !== null
                ? t("totalMismatch", { difference: formatSignedPaise(newMismatch) })
                : null
            }
            t={t}
            onChange={(key, value) => setNewDraft((draft) => ({ ...draft, [key]: value }))}
            onTouch={(key) => touch(setTouchedNew, key)}
          />

          <div className="card p-4 sm:p-5">
            <Button type="submit" variant="primary" block className="!min-h-[3.25rem] text-base">
              {t("confirmButton")}
            </Button>
            <p className="mt-3 text-center text-xs text-[#57534e]">{t("privacyNote")}</p>
          </div>
        </>
      )}
    </form>
  );
}
