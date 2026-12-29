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
    <div className="app-shell py-5 sm:py-8">
      <header className="mb-5 sm:mb-6">
        <div className="masthead flex items-center gap-3 !pb-3">
          <p className="brand-mark">
            <span className="brand-dot" aria-hidden="true" />
            {t("appName")}
          </p>
        </div>
        <h1 className="display-title page-title mt-5 max-w-[16ch]">{t("languageTitle")}</h1>
        <p className="mt-2.5 max-w-[44ch] text-sm leading-relaxed text-[color:var(--muted)] sm:text-base">
          {t("languageSubtitle")}
        </p>
      </header>

      <div role="group" aria-labelledby="language-heading">
        <h2 id="language-heading" className="sr-only">
          {t("languageTitle")}
        </h2>
        <ul className="language-list">
          {LANGUAGES.map((item) => (
            <li key={item.code}>
              <button type="button" onClick={() => onSelect(item.code)} className="language-row" lang={item.code}>
                <span className="min-w-0 flex-1">
                  <span className="language-native">{t(item.nativeName)}</span>
                  <span className="mt-0.5 block text-xs font-medium text-[color:var(--muted)] sm:text-sm" lang="en">
                    {t(item.label)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 max-w-[48ch] text-xs leading-relaxed text-[color:var(--muted)]">
          {t("translationReview")}
        </p>
      </div>
    </div>
  );
}
