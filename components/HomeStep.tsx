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
    <div className="space-y-4 sm:space-y-5">
      <header className="pt-0.5">
        <h1 className="display-title hero-title max-w-[16ch]">{t("homeTitle")}</h1>
        <p className="mt-2.5 max-w-[46ch] text-sm font-semibold leading-relaxed text-[color:var(--ink)] sm:text-base">
          {t("homeLead")}
        </p>
      </header>

      <section className="card overflow-hidden" aria-labelledby="sample-heading">
        <div className="sample-sheet-head">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 id="sample-heading" className="display-title text-[1.35rem] font-bold leading-none sm:text-[1.5rem]">
              {t("trySample")}
            </h2>
            <span className="badge badge-sample">{t("sampleBadge")}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--muted)]">{t("trySampleNote")}</p>
          <Button variant="accent" block className="mt-3.5 !min-h-[3.15rem] text-base" onClick={onTrySample}>
            {t("trySample")}
            <span aria-hidden="true">→</span>
          </Button>
        </div>
        <div className="p-3.5 sm:p-4">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <figure className="sample-figure min-w-0">
              <Image
                src="/samples/sample-bill-old.svg"
                alt={t("samplePreviewAltOld")}
                className="sample-paper"
                width={420}
                height={560}
                unoptimized
              />
              <figcaption className="mt-1.5 flex items-start gap-1.5 text-[0.7rem] font-semibold leading-snug text-[color:var(--muted)]">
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
              <figcaption className="mt-1.5 flex items-start gap-1.5 text-[0.7rem] font-semibold leading-snug text-[color:var(--muted)]">
                <span className="mt-[0.34rem] block h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--accent)]" aria-hidden="true" />
                {t("samplePreviewNew")}
              </figcaption>
            </figure>
          </div>
          <p className="mt-3 text-center text-xs leading-relaxed text-[color:var(--muted)]">{t("privacyNote")}</p>
        </div>
      </section>

      <section className="card ledger-panel">
        <div className="ledger-item" role="group" aria-labelledby="upload-heading">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 id="upload-heading" className="display-title text-[1.25rem] font-bold leading-tight sm:text-[1.35rem]">
                {t("addBills")}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[color:var(--muted)]">{t("addBillsNote")}</p>
              <Button variant="primary" block className="mt-3 !min-h-[2.9rem]" onClick={onAddBills}>
                {t("addBills")}
              </Button>
              <p className="mt-2 text-xs leading-relaxed text-[color:var(--muted)]">{t("typedEntryNote")}</p>
            </div>
          </div>
        </div>

        <div className="ledger-item" role="group" aria-labelledby="gas-heading">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 id="gas-heading" className="display-title text-[1.25rem] font-bold leading-tight sm:text-[1.35rem]">
                {t("gasBills")}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[color:var(--muted)]">{t("gasBillsNote")}</p>
              <Button variant="secondary" block className="mt-3 !min-h-[2.9rem]" onClick={onGasUpload}>
                {t("gasUpload")}
              </Button>
              <Button variant="ghost" block className="mt-1.5 !min-h-[2.6rem]" onClick={onGasBills}>
                {t("gasBills")}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
