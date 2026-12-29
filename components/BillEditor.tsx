"use client";

import type { BillFields, Evidence } from "@/lib/contracts";
import type { MessageKey, TFunction } from "@/lib/i18n";
import {
  DRAFT_KEYS,
  DRAFT_TO_FIELD,
  isLowConfidence,
  type BillDraft,
  type DraftErrors,
  type DraftKey,
} from "@/lib/client/bills";
import { cn } from "@/lib/utils";
import { Alert } from "./ui";

export const FIELD_LABEL_KEYS: Record<DraftKey, MessageKey> = {
  periodStart: "fieldPeriodStart",
  periodEnd: "fieldPeriodEnd",
  billingDays: "fieldBillingDays",
  units: "fieldUnits",
  energy: "fieldEnergy",
  fuel: "fieldFuel",
  duty: "fieldDuty",
  fixed: "fieldFixed",
  other: "fieldOther",
  arrears: "fieldArrears",
  credits: "fieldCredits",
  total: "fieldTotal",
};

const ERROR_KEYS: Record<Exclude<import("@/lib/client/bills").ValidationCode, "missing">, MessageKey> = {
  invalidMoney: "invalidMoney",
  invalidNumber: "invalidNumber",
  invalidDays: "invalidDays",
  invalidDate: "invalidDate",
  invalidPeriod: "invalidPeriod",
};

const MONEY_KEYS: DraftKey[] = ["energy", "fuel", "duty", "fixed", "other", "arrears", "credits", "total"];
const ZEROABLE_KEYS: DraftKey[] = ["fuel", "duty", "other", "arrears", "credits"];
const PERIOD_KEYS: DraftKey[] = ["periodStart", "periodEnd", "billingDays", "units"];
const CHARGE_KEYS: DraftKey[] = DRAFT_KEYS.filter((key) => !PERIOD_KEYS.includes(key));

export function errorMessageKey(code: DraftErrors[DraftKey]): MessageKey | null {
  if (!code) return null;
  if (code === "missing") return "missingField";
  return ERROR_KEYS[code];
}

export function BillEditor({
  kind,
  title,
  draft,
  errors,
  showErrors,
  touched,
  evidence,
  totalWarning,
  t,
  onChange,
  onTouch,
}: {
  kind: "old" | "new";
  title: string;
  draft: BillDraft;
  errors: DraftErrors;
  showErrors: boolean;
  touched: Set<DraftKey>;
  evidence?: Partial<Record<keyof BillFields, Evidence>>;
  totalWarning?: string | null;
  t: TFunction;
  onChange: (key: DraftKey, value: string) => void;
  onTouch: (key: DraftKey) => void;
}) {
  return (
    <fieldset className="card p-4 sm:p-5">
      <legend className="px-1.5 display-title text-[1.38rem] font-bold leading-none">{title}</legend>
      <h3 className="mt-3 text-sm font-bold leading-snug">{t("confirmGroupPeriod")}</h3>
      <div className="mt-1.5 grid gap-x-3 gap-y-3.5 sm:grid-cols-2">
        {PERIOD_KEYS.map((key) => {
          const field = DRAFT_TO_FIELD[key];
          const inputId = `${kind}-${key}`;
          const hintId = `${inputId}-hint`;
          const badgeId = `${inputId}-badge`;
          const errorId = `${inputId}-error`;
          const value = draft[key];
          const required = key !== "total";
          const blank = !value.trim();
          const missing = required && blank;
          const showFieldError = showErrors || touched.has(key);
          const code = showFieldError ? errors[key] : undefined;
          const invalid = Boolean(code) || missing;
          const confidence = evidence?.[field]?.confidence;
          const low = !touched.has(key) && !missing && isLowConfidence(confidence);
          const money = MONEY_KEYS.includes(key);
          const errorText = code && code !== "missing" ? t(errorMessageKey(code) ?? "missingField") : null;
          const describedBy = [hintId, missing || low || errorText ? badgeId : null, errorText ? errorId : null]
            .filter(Boolean)
            .join(" ");

          let hint: string | null = null;
          if (key === "total") hint = t("hintTotal");
          else if (money && ZEROABLE_KEYS.includes(key)) hint = `${t("hintMoney")} ${t("hintOptionalZero")}`;
          else if (money) hint = t("hintMoney");

          const inputType = key === "periodStart" || key === "periodEnd" ? "date" : "text";
          const inputMode =
            key === "billingDays" ? "numeric" : key === "units" || money ? "decimal" : undefined;

          return (
            <div key={key} className={cn("min-w-0")}>
              <label htmlFor={inputId} className="field-label">
                <span>{t(FIELD_LABEL_KEYS[key])}</span>
                {!required ? (
                  <span className="ml-1.5 text-xs font-normal text-[color:var(--muted)]">({t("hintTotal")})</span>
                ) : null}
              </label>
              <input
                id={inputId}
                name={`${kind}-${key}`}
                type={inputType}
                inputMode={inputMode}
                autoComplete="off"
                spellCheck={false}
                className={cn(
                  "field-input",
                  missing && "field-input-missing",
                  !missing && low && "field-input-low",
                )}
                value={value}
                onChange={(event) => {
                  onChange(key, event.target.value);
                  onTouch(key);
                }}
                onBlur={() => onTouch(key)}
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy || undefined}
                placeholder={money ? "0.00" : undefined}
              />
              {hint ? (
                <p id={hintId} className="mt-1 text-[0.7rem] leading-snug text-[color:var(--muted)]">
                  {hint}
                </p>
              ) : (
                <span id={hintId} className="hidden" />
              )}
              {missing ? (
                <p id={badgeId} className="mt-1.5">
                  <span className="badge badge-missing">{t("missingBadge")}</span>
                </p>
              ) : low ? (
                <p id={badgeId} className="mt-1.5">
                  <span className="badge badge-low">
                    {t("lowConfidenceBadge", { percent: Math.round((confidence ?? 0) * 100) })}
                  </span>
                </p>
              ) : null}
              {errorText ? (
                <p id={errorId} className="mt-1 text-xs font-semibold text-[color:var(--danger-strong)]">
                  {errorText}
                </p>
              ) : null}
              {missing && ZEROABLE_KEYS.includes(key) ? (
                <button
                  type="button"
                  className="link-btn mt-1 text-xs"
                  onClick={() => {
                    onChange(key, "0");
                    onTouch(key);
                  }}
                >
                  {t("enterZero")}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <h3 className="mt-4 text-sm font-bold leading-snug">{t("confirmGroupCharges")}</h3>
      <div className="mt-1.5 grid gap-x-3 gap-y-3.5 sm:grid-cols-2">
        {CHARGE_KEYS.map((key) => {
          const field = DRAFT_TO_FIELD[key];
          const inputId = `${kind}-${key}`;
          const hintId = `${inputId}-hint`;
          const badgeId = `${inputId}-badge`;
          const errorId = `${inputId}-error`;
          const value = draft[key];
          const required = key !== "total";
          const blank = !value.trim();
          const missing = required && blank;
          const showFieldError = showErrors || touched.has(key);
          const code = showFieldError ? errors[key] : undefined;
          const invalid = Boolean(code) || missing;
          const confidence = evidence?.[field]?.confidence;
          const low = !touched.has(key) && !missing && isLowConfidence(confidence);
          const money = MONEY_KEYS.includes(key);
          const errorText = code && code !== "missing" ? t(errorMessageKey(code) ?? "missingField") : null;
          const describedBy = [hintId, missing || low || errorText ? badgeId : null, errorText ? errorId : null]
            .filter(Boolean)
            .join(" ");

          let hint: string | null = null;
          if (key === "total") hint = t("hintTotal");
          else if (money && ZEROABLE_KEYS.includes(key)) hint = `${t("hintMoney")} ${t("hintOptionalZero")}`;
          else if (money) hint = t("hintMoney");

          const inputType = key === "periodStart" || key === "periodEnd" ? "date" : "text";
          const inputMode =
            key === "billingDays" ? "numeric" : key === "units" || money ? "decimal" : undefined;

          return (
            <div key={key} className={cn("min-w-0")}>
              <label htmlFor={inputId} className="field-label">
                <span>{t(FIELD_LABEL_KEYS[key])}</span>
                {!required ? (
                  <span className="ml-1.5 text-xs font-normal text-[color:var(--muted)]">({t("hintTotal")})</span>
                ) : null}
              </label>
              <input
                id={inputId}
                name={`${kind}-${key}`}
                type={inputType}
                inputMode={inputMode}
                autoComplete="off"
                spellCheck={false}
                className={cn(
                  "field-input",
                  missing && "field-input-missing",
                  !missing && low && "field-input-low",
                )}
                value={value}
                onChange={(event) => {
                  onChange(key, event.target.value);
                  onTouch(key);
                }}
                onBlur={() => onTouch(key)}
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy || undefined}
                placeholder={money ? "0.00" : undefined}
              />
              {hint ? (
                <p id={hintId} className="mt-1 text-[0.7rem] leading-snug text-[color:var(--muted)]">
                  {hint}
                </p>
              ) : (
                <span id={hintId} className="hidden" />
              )}
              {missing ? (
                <p id={badgeId} className="mt-1.5">
                  <span className="badge badge-missing">{t("missingBadge")}</span>
                </p>
              ) : low ? (
                <p id={badgeId} className="mt-1.5">
                  <span className="badge badge-low">
                    {t("lowConfidenceBadge", { percent: Math.round((confidence ?? 0) * 100) })}
                  </span>
                </p>
              ) : null}
              {errorText ? (
                <p id={errorId} className="mt-1 text-xs font-semibold text-[color:var(--danger-strong)]">
                  {errorText}
                </p>
              ) : null}
              {missing && ZEROABLE_KEYS.includes(key) ? (
                <button
                  type="button"
                  className="link-btn mt-1 text-xs"
                  onClick={() => {
                    onChange(key, "0");
                    onTouch(key);
                  }}
                >
                  {t("enterZero")}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      {totalWarning ? (
        <Alert tone="warning" className="mt-3">
          {totalWarning}
        </Alert>
      ) : null}
    </fieldset>
  );
}
