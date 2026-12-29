"use client";

import { useEffect, useMemo, useState } from "react";
import type { BillFields, SavingsInput } from "@/lib/contracts";
import { estimateSavings } from "@/lib/calc";
import type { MessageKey, TFunction } from "@/lib/i18n";
import { parseSavingsDraft } from "@/lib/client/bills";
import { formatPaise, formatRate, formatUnits } from "@/lib/client/format";
import { Alert, Card } from "./ui";

const PRESETS: { id: string; labelKey: MessageKey; watts: number | null }[] = [
  { id: "ac", labelKey: "applianceAc", watts: 1500 },
  { id: "fan", labelKey: "applianceFan", watts: 75 },
  { id: "fridge", labelKey: "applianceFridge", watts: 200 },
  { id: "cooler", labelKey: "applianceCooler", watts: 250 },
  { id: "geyser", labelKey: "applianceGeyser", watts: 2000 },
  { id: "bulb", labelKey: "applianceBulb", watts: 9 },
  { id: "custom", labelKey: "applianceCustom", watts: null },
];

export function SavingsPlanner({
  t,
  newBill,
  onSavingsChange,
}: {
  t: TFunction;
  newBill: BillFields;
  onSavingsChange: (input: SavingsInput | null) => void;
}) {
  const [preset, setPreset] = useState("ac");
  const [watts, setWatts] = useState("1500");
  const [quantity, setQuantity] = useState("1");
  const [fewerHours, setFewerHours] = useState("1");
  const [days, setDays] = useState("30");

  const parsed = useMemo(
    () => parseSavingsDraft({ watts, quantity, fewerHoursPerDay: fewerHours, days }),
    [watts, quantity, fewerHours, days],
  );
  const result = useMemo(
    () => (parsed.input ? estimateSavings(parsed.input, newBill) : null),
    [parsed.input, newBill],
  );

  useEffect(() => {
    onSavingsChange(result && parsed.input ? parsed.input : null);
  }, [result, parsed.input, onSavingsChange]);

  const inputId = "savings";
  return (
    <Card className="savings-card">
      <div data-testid="savings-planner">
      <h2 className="display-title text-[1.55rem] font-bold leading-tight">{t("savingsTitle")}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--muted)]">{t("savingsSubtitle")}</p>

      <div className="mt-4 space-y-3">
        <div>
          <label htmlFor={`${inputId}-appliance`} className="field-label">
            {t("applianceLabel")}
          </label>
          <select
            id={`${inputId}-appliance`}
            className="field-input"
            value={preset}
            onChange={(event) => {
              const nextId = event.target.value;
              setPreset(nextId);
              const found = PRESETS.find((item) => item.id === nextId);
              if (found?.watts !== null && found?.watts !== undefined) setWatts(String(found.watts));
            }}
          >
            {PRESETS.map((item) => (
              <option key={item.id} value={item.id}>
                {t(item.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${inputId}-watts`} className="field-label">
              {t("wattsLabel")}
            </label>
            <input
              id={`${inputId}-watts`}
              className="field-input num"
              type="text"
              inputMode="decimal"
              value={watts}
              onChange={(event) => {
                setWatts(event.target.value);
                setPreset("custom");
              }}
            />
          </div>
          <div>
            <label htmlFor={`${inputId}-quantity`} className="field-label">
              {t("quantityLabel")}
            </label>
            <input
              id={`${inputId}-quantity`}
              className="field-input num"
              type="text"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${inputId}-hours`} className="field-label">
              {t("fewerHoursLabel")}
            </label>
            <input
              id={`${inputId}-hours`}
              className="field-input num"
              type="text"
              inputMode="decimal"
              value={fewerHours}
              onChange={(event) => setFewerHours(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${inputId}-days`} className="field-label">
              {t("daysLabel")}
            </label>
            <input
              id={`${inputId}-days`}
              className="field-input num"
              type="text"
              inputMode="numeric"
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="mt-4" aria-live="polite">
        {parsed.errorKey === "invalid" ? (
          <Alert tone="error">{t("savingsInvalid")}</Alert>
        ) : parsed.errorKey === "zero" ? (
          <Alert tone="warning">{t("savingsZero")}</Alert>
        ) : result ? (
          <div className="estimate-slip">
            <span className="badge badge-estimate">{t("savingsEstimateLabel")}</span>
            <p className="num mt-2.5 text-lg font-bold leading-snug text-[color:var(--teal-strong)]">
              {t("savingsEstimate", {
                units: formatUnits(result.units),
                amount: formatPaise(result.paise),
              })}
            </p>
            <p className="num mt-1.5 text-xs leading-relaxed text-[color:var(--teal-strong)]">
              {t("savingsRateLine", { rate: formatRate(result.ratePaisePerUnit) })}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[color:var(--teal-strong)]">{t("savingsDisclaimer")}</p>
          </div>
        ) : (
          <Alert tone="warning">{t("savingsTooHigh")}</Alert>
        )}
      </div>
      </div>
    </Card>
  );
}
