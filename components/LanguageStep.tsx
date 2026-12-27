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
    <div className="app-shell py-7 sm:py-12">
      <header className="mb-7 sm:mb-10">
        <div className="masthead flex items-center gap-3 !pb-4">
          <p className="brand-mark">
            <span className="brand-dot" aria-hidden="true" />
            {t("appName")}
          </p>
        </div>
        <h1 className="display-title page-title mt-7 max-w-[15ch]">{t("languageTitle")}</h1>
        <p className="mt-3.5 max-w-[44ch] text-base leading-relaxed text-[color:var(--muted)]">
          {t("languageSubtitle")}
        </p>
      </header>

      <div role="group" aria-labelledby="language-heading">
        <h2 id="language-heading" className="sr-only">
          {t("languageTitle")}
        </h2>
        <ul className="language-list">
          {LANGUAGES.map((item, index) => (
            <li key={item.code}>
              <button type="button" onClick={() => onSelect(item.code)} className="language-row" lang={item.code}>
                <span className="language-index num" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="language-native">{t(item.nativeName)}</span>
                  <span className="mt-1 block text-sm font-medium text-[color:var(--muted)]" lang="en">
                    {t(item.label)}
                  </span>
                  {item.needsReview ? (
                    <span className="badge badge-review mt-2.5 whitespace-normal text-left" lang="en">
                      {t("languageNeedsReview")}
                    </span>
                  ) : null}
                </span>
                <span className="language-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-[48ch] text-xs leading-relaxed text-[color:var(--muted)]">
          {t("translationReview")}
        </p>
      </div>
    </div>
  );
}
