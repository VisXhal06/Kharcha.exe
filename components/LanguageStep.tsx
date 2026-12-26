"use client";

import type { Language } from "@/lib/contracts";
import { LANGUAGES, type TFunction } from "@/lib/i18n";

export function LanguageStep({
  t,
  onSelect,
}: {
  t: TFunction;
  onSelect: (language: Language) => void;
}) {
  return (
    <div className="app-shell py-6 sm:py-10">
      <header className="mb-6 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#b45309]">{t("appName")}</p>
        <h1 className="display-title mt-2 text-3xl font-bold sm:text-4xl">{t("languageTitle")}</h1>
        <p className="mx-auto mt-3 max-w-md text-base text-[#57534e]">{t("languageSubtitle")}</p>
      </header>
      <div className="card p-4 sm:p-6" role="group" aria-labelledby="language-heading">
        <h2 id="language-heading" className="sr-only">
          {t("languageTitle")}
        </h2>
        <ul className="space-y-3">
          {LANGUAGES.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                onClick={() => onSelect(item.code)}
                className="btn btn-secondary btn-block !min-h-[4.25rem] !justify-between !px-4 !text-left"
                lang={item.code}
              >
                <span className="flex flex-col">
                  <span className="text-lg font-bold">{t(item.nativeName)}</span>
                  <span className="text-xs font-medium text-[#57534e]" lang="en">
                    {t(item.label)}
                  </span>
                </span>
                {item.needsReview ? (
                  <span className="badge badge-review max-w-[9rem] whitespace-normal text-left" lang="en">
                    {t("languageNeedsReview")}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-relaxed text-[#57534e]">{t("translationReview")}</p>
      </div>
    </div>
  );
}
