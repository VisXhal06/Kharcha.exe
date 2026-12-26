import type { Language } from "../contracts";
import { en } from "./en";
import { gas } from "./gas";
import { gu } from "./gu";
import { hi } from "./hi";

export type MessageKey = keyof typeof en;
export type Utility = "electricity" | "gas";
export type Messages = Record<MessageKey, string>;

// Gujarati and Hindi must be reviewed by a speaker before release.
export const TRANSLATION_REVIEW: Record<Language, "reviewed" | "needs-review-by-speaker"> = {
  "en-IN": "reviewed",
  "gu-IN": "needs-review-by-speaker",
  "hi-IN": "needs-review-by-speaker",
};

export const dictionaries: Record<Language, Messages> = {
  "en-IN": en,
  "hi-IN": hi,
  "gu-IN": gu,
};

export const LANGUAGES: { code: Language; nativeName: MessageKey; label: MessageKey; needsReview: boolean }[] = [
  { code: "gu-IN", nativeName: "languageGuNative", label: "languageGu", needsReview: true },
  { code: "hi-IN", nativeName: "languageHiNative", label: "languageHi", needsReview: true },
  { code: "en-IN", nativeName: "languageEnNative", label: "languageEn", needsReview: false },
];

export function translate(language: Language, key: MessageKey, vars?: Record<string, string | number>,
  utility: Utility = "electricity"): string {
  const template = (utility === "gas" && gas[language][key]) || dictionaries[language][key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

export type TFunction = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function makeT(language: Language, utility?: Utility): TFunction {
  return (key, vars) => translate(language, key, vars, utility);
}

export function languageLabel(code: Language): string {
  return dictionaries[code][code === "gu-IN" ? "languageGuNative" : code === "hi-IN" ? "languageHiNative" : "languageEnNative"];
}
