import type { Language, Utility } from "../contracts";
import { bn } from "./bn";
import { en } from "./en";
import { gas } from "./gas";
import { gasDrafted } from "./gas-drafted";
import { gu } from "./gu";
import { hi } from "./hi";
import { kn } from "./kn";
import { ml } from "./ml";
import { mr } from "./mr";
import { od } from "./od";
import { pa } from "./pa";
import { ta } from "./ta";
import { te } from "./te";

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

// Every non-English dictionary must be reviewed by a speaker before release.
export const TRANSLATION_REVIEW: Record<Language, "reviewed" | "needs-review-by-speaker"> = {
  "en-IN": "reviewed",
  "bn-IN": "needs-review-by-speaker",
  "gu-IN": "needs-review-by-speaker",
  "hi-IN": "needs-review-by-speaker",
  "kn-IN": "needs-review-by-speaker",
  "ml-IN": "needs-review-by-speaker",
  "mr-IN": "needs-review-by-speaker",
  "od-IN": "needs-review-by-speaker",
  "pa-IN": "needs-review-by-speaker",
  "ta-IN": "needs-review-by-speaker",
  "te-IN": "needs-review-by-speaker",
};

export const dictionaries: Record<Language, Messages> = {
  "en-IN": en,
  "bn-IN": bn,
  "gu-IN": gu,
  "hi-IN": hi,
  "kn-IN": kn,
  "ml-IN": ml,
  "mr-IN": mr,
  "od-IN": od,
  "pa-IN": pa,
  "ta-IN": ta,
  "te-IN": te,
};

const NATIVE_KEYS: Record<Language, MessageKey> = {
  "en-IN": "languageEnNative",
  "bn-IN": "languageBnNative",
  "gu-IN": "languageGuNative",
  "hi-IN": "languageHiNative",
  "kn-IN": "languageKnNative",
  "ml-IN": "languageMlNative",
  "mr-IN": "languageMrNative",
  "od-IN": "languageOdNative",
  "pa-IN": "languagePaNative",
  "ta-IN": "languageTaNative",
  "te-IN": "languageTeNative",
};

export const LANGUAGES: { code: Language; nativeName: MessageKey; label: MessageKey; needsReview: boolean }[] = [
  { code: "gu-IN", nativeName: "languageGuNative", label: "languageGu", needsReview: true },
  { code: "hi-IN", nativeName: "languageHiNative", label: "languageHi", needsReview: true },
  { code: "en-IN", nativeName: "languageEnNative", label: "languageEn", needsReview: false },
  { code: "bn-IN", nativeName: "languageBnNative", label: "languageBn", needsReview: true },
  { code: "kn-IN", nativeName: "languageKnNative", label: "languageKn", needsReview: true },
  { code: "ml-IN", nativeName: "languageMlNative", label: "languageMl", needsReview: true },
  { code: "mr-IN", nativeName: "languageMrNative", label: "languageMr", needsReview: true },
  { code: "od-IN", nativeName: "languageOdNative", label: "languageOd", needsReview: true },
  { code: "pa-IN", nativeName: "languagePaNative", label: "languagePa", needsReview: true },
  { code: "ta-IN", nativeName: "languageTaNative", label: "languageTa", needsReview: true },
  { code: "te-IN", nativeName: "languageTeNative", label: "languageTe", needsReview: true },
];

function gasMessages(language: Language): Partial<Record<MessageKey, string>> {
  const drafted = language in gasDrafted
    ? gasDrafted[language as keyof typeof gasDrafted]
    : undefined;
  return { ...(gas[language] ?? {}), ...(drafted ?? {}) };
}

export function translate(language: Language, key: MessageKey, vars?: Record<string, string | number>,
  utility: Utility = "electricity"): string {
  const template = (utility === "gas" && gasMessages(language)[key]) || dictionaries[language][key];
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
  return dictionaries[code][NATIVE_KEYS[code]];
}
