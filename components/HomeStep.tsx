"use client";

import Image from "next/image";
import type { TFunction } from "@/lib/i18n";
import { Button } from "./ui";

export function HomeStep({
  t,
  onTrySample,
  onAddBills,
  onGasBills,
}: {
  t: TFunction;
  onTrySample: () => void;
  onAddBills: () => void;
  onGasBills: () => void;
}) {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="display-title text-3xl font-bold leading-tight sm:text-4xl">{t("homeTitle")}</h1>
        <p className="mt-2 text-base text-[#57534e]">{t("homeSubtitle")}</p>
      </header>

      <section className="card overflow-hidden" aria-labelledby="sample-heading">
        <div className="border-b border-[#e2d6c0] bg-[#fff8e8] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sample-heading" className="text-lg font-bold">
              {t("trySample")}
            </h2>
            <span className="badge badge-sample">{t("sampleBadge")}</span>
          </div>
          <p className="mt-1 text-sm text-[#57534e]">{t("trySampleNote")}</p>
        </div>
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3">
            <figure className="min-w-0">
              <Image
                src="/samples/sample-bill-old.svg"
                alt={t("samplePreviewAltOld")}
                className="h-auto w-full rounded-lg border border-[#e2d6c0] bg-white"
                width={420}
                height={560}
                unoptimized
              />
              <figcaption className="mt-1.5 text-xs font-medium text-[#57534e]">{t("samplePreviewOld")}</figcaption>
            </figure>
            <figure className="min-w-0">
              <Image
                src="/samples/sample-bill-new.svg"
                alt={t("samplePreviewAltNew")}
                className="h-auto w-full rounded-lg border border-[#e2d6c0] bg-white"
                width={420}
                height={560}
                unoptimized
              />
              <figcaption className="mt-1.5 text-xs font-medium text-[#57534e]">{t("samplePreviewNew")}</figcaption>
            </figure>
          </div>
          <Button variant="accent" block className="mt-4 !min-h-[3.25rem] text-base" onClick={onTrySample}>
            {t("trySample")}
          </Button>
          <p className="mt-3 text-center text-xs text-[#57534e]">{t("privacyNote")}</p>
        </div>
      </section>

      <section className="card p-4 sm:p-5" aria-labelledby="upload-heading">
        <h2 id="upload-heading" className="text-lg font-bold">
          {t("addBills")}
        </h2>
        <p className="mt-1 text-sm text-[#57534e]">{t("addBillsNote")}</p>
        <Button variant="primary" block className="mt-4 !min-h-[3rem]" onClick={onAddBills}>
          {t("addBills")}
        </Button>
        <p className="mt-3 text-xs text-[#57534e]">{t("typedEntryNote")}</p>
      </section>

      <section className="card p-4 sm:p-5" aria-labelledby="gas-heading">
        <h2 id="gas-heading" className="text-lg font-bold">
          {t("gasBills")}
        </h2>
        <p className="mt-1 text-sm text-[#57534e]">{t("gasBillsNote")}</p>
        <Button variant="secondary" block className="mt-4 !min-h-[3rem]" onClick={onGasBills}>
          {t("gasBills")}
        </Button>
      </section>
    </div>
  );
}
