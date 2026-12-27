"use client";

import Image from "next/image";
import type { TFunction } from "@/lib/i18n";
import { Button } from "./ui";

export function HomeStep({
  t,
  onTrySample,
  onAddBills,
  onGasBills,
  onGasUpload,
}: {
  t: TFunction;
  onTrySample: () => void;
  onAddBills: () => void;
  onGasBills: () => void;
  onGasUpload: () => void;
}) {
  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="pt-1">
        <h1 className="display-title hero-title max-w-[15ch]">{t("homeTitle")}</h1>
        <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-[color:var(--muted)]">{t("homeSubtitle")}</p>
      </header>

      <section className="card overflow-hidden" aria-labelledby="sample-heading">
        <div className="sample-sheet-head">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="index-tab" aria-hidden="true">
                01
              </span>
              <h2 id="sample-heading" className="display-title text-[1.55rem] font-bold leading-none">
                {t("trySample")}
              </h2>
            </div>
            <span className="badge badge-sample">{t("sampleBadge")}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--muted)]">{t("trySampleNote")}</p>
        </div>
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <figure className="sample-figure min-w-0">
              <Image
                src="/samples/sample-bill-old.svg"
                alt={t("samplePreviewAltOld")}
                className="sample-paper"
                width={420}
                height={560}
                unoptimized
              />
              <figcaption className="mt-2 flex items-start gap-1.5 text-[0.72rem] font-semibold leading-snug text-[color:var(--muted)]">
                <span className="mt-[0.34rem] block h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--teal)]" aria-hidden="true" />
                {t("samplePreviewOld")}
              </figcaption>
            </figure>
            <figure className="sample-figure min-w-0">
              <Image
                src="/samples/sample-bill-new.svg"
                alt={t("samplePreviewAltNew")}
                className="sample-paper"
                width={420}
                height={560}
                unoptimized
              />
              <figcaption className="mt-2 flex items-start gap-1.5 text-[0.72rem] font-semibold leading-snug text-[color:var(--muted)]">
                <span className="mt-[0.34rem] block h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--accent)]" aria-hidden="true" />
                {t("samplePreviewNew")}
              </figcaption>
            </figure>
          </div>
          <Button variant="accent" block className="mt-5 !min-h-[3.25rem] text-base" onClick={onTrySample}>
            {t("trySample")}
            <span aria-hidden="true">→</span>
          </Button>
          <p className="mt-3 text-center text-xs leading-relaxed text-[color:var(--muted)]">{t("privacyNote")}</p>
        </div>
      </section>

      <section className="card ledger-panel">
        <div className="ledger-item" role="group" aria-labelledby="upload-heading">
          <div className="flex items-start gap-3">
            <span className="index-tab index-tab-teal mt-0.5" aria-hidden="true">
              02
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="upload-heading" className="display-title text-[1.4rem] font-bold leading-tight">
                {t("addBills")}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[color:var(--muted)]">{t("addBillsNote")}</p>
              <Button variant="primary" block className="mt-4 !min-h-[3rem]" onClick={onAddBills}>
                {t("addBills")}
              </Button>
              <p className="mt-2.5 text-xs leading-relaxed text-[color:var(--muted)]">{t("typedEntryNote")}</p>
            </div>
          </div>
        </div>

        <div className="ledger-item" role="group" aria-labelledby="gas-heading">
          <div className="flex items-start gap-3">
            <span className="index-tab index-tab-teal mt-0.5" aria-hidden="true">
              03
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="gas-heading" className="display-title text-[1.4rem] font-bold leading-tight">
                {t("gasBills")}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[color:var(--muted)]">{t("gasBillsNote")}</p>
              <Button variant="secondary" block className="mt-4 !min-h-[3rem]" onClick={onGasUpload}>
                {t("gasUpload")}
              </Button>
              <Button variant="ghost" block className="mt-2 !min-h-[2.75rem]" onClick={onGasBills}>
                {t("gasBills")}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
