import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

// Dev-time draft generator. Calls Sarvam Translate in batches for the eight
// new languages, then writes their dictionaries, gas overrides and the
// server-side explanation copy. Output stays unreviewed until a speaker checks it.

export const NEW_LANGUAGES = [
  { code: "bn-IN", file: "bn", name: "Bengali", native: "বাংলা" },
  { code: "kn-IN", file: "kn", name: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml-IN", file: "ml", name: "Malayalam", native: "മലയാളം" },
  { code: "mr-IN", file: "mr", name: "Marathi", native: "मराठी" },
  { code: "od-IN", file: "od", name: "Odia", native: "ଓଡ଼ିଆ" },
  { code: "pa-IN", file: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "ta-IN", file: "ta", name: "Tamil", native: "தமிழ்" },
  { code: "te-IN", file: "te", name: "Telugu", native: "తెలుగు" },
] as const;

export type DraftedCode = (typeof NEW_LANGUAGES)[number]["code"];

const NATIVE_KEYS: Record<string, string> = {
  languageGuNative: "ગુજરાતી",
  languageHiNative: "हिंदी",
  languageEnNative: "English",
  languageBnNative: "বাংলা",
  languageKnNative: "ಕನ್ನಡ",
  languageMlNative: "മലയാളം",
  languageMrNative: "मराठी",
  languageOdNative: "ଓଡ଼ିଆ",
  languagePaNative: "ਪੰਜਾਬੀ",
  languageTaNative: "தமிழ்",
  languageTeNative: "తెలుగు",
};

const SERVER_SOURCE = {
  "causes.longer_period": "billing period length",
  "causes.daily_use": "daily electricity use",
  "causes.average_rate": "average cost per unit",
  "causes.fixed": "fixed charges",
  "causes.other": "other current charges",
  "causes.rounding": "rounding",
  "gasCauses.daily_use": "daily gas use",
  "gasCauses.average_rate": "average cost per SCM",
  "templates.main": "The biggest difference came from {cause} ({amount}).",
  "templates.saving": "Using the appliance less could save about {saving}.",
  "templates.electricity.unchanged": "Your current charges stayed the same (₹0.00 change).",
  "templates.electricity.rose": "Your current charges rose by {amount}.",
  "templates.electricity.fell": "Your current charges fell by {amount}.",
  "templates.gas.unchanged": "Your current gas charges stayed the same (₹0.00 change).",
  "templates.gas.rose": "Your current gas charges rose by {amount}.",
  "templates.gas.fell": "Your current gas charges fell by {amount}.",
  savingsEstimate: "Using the appliance less could save about {amount} on the next bill (about {units} kWh). This is an estimate.",
  "ask.gasNoSavings": "There is no savings tip for piped gas bills yet.",
  "ask.pickSavings": "Pick one appliance and fewer hours to see an estimated saving for the next bill.",
  "ask.otherElectricity": "I can explain why your bill changed, its biggest cause, or how to save on the next bill. Ask one of those or tap a question.",
  "ask.otherGas": "I can explain why your gas bill changed or its biggest cause. Ask one of those or tap a question.",
} as const;

export class SafeError extends Error {}
export class TransientTranslationError extends SafeError {}

function readConstObject(source: string, name: string): Record<string, string> {
  const start = source.indexOf(`export const ${name} = {`);
  const end = source.lastIndexOf("} as const;");
  if (start < 0 || end < 0) throw new SafeError(`Could not read ${name} from source.`);
  const startOfLiteral = start + `export const ${name} = `.length;
  const literal = source.slice(startOfLiteral, end + 1);
  // The literals contain only strings; evaluate our own source object.
  return new Function(`"use strict"; return (${literal});`)() as Record<string, string>;
}

export function protectPlaceholders(text: string) {
  const tokens = new Map<string, string>();
  const protectedText = text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const token = `ZXQ${tokens.size}QZ`;
    tokens.set(token, `{${name}}`);
    return token;
  });
  return { protectedText, tokens };
}

export function restorePlaceholders(text: string, tokens: Map<string, string>) {
  let output = text;
  for (const [token, placeholder] of tokens) {
    // Translation can change token case; restore it case-insensitively.
    output = output.replace(new RegExp(token, "gi"), placeholder);
  }
  return output.trim();
}

export function placeholdersMatch(original: string, translated: string) {
  const expected = [...original.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  const actual = [...translated.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  return expected.length === actual.length && expected.every((name, index) => name === actual[index]);
}

export function validTranslation(original: string, translated: string) {
  return Boolean(translated.trim()) && placeholdersMatch(original, translated) && !/ZXQ\d+QZ/i.test(translated);
}

const apiKeyFromEnv = () => process.env.SARVAM_API_KEY;

export type TranslateOptions = {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
};

export async function callTranslate(input: string, target: string, options: TranslateOptions = {}): Promise<string> {
  if (!input.trim() || input.length > 2000) throw new SafeError("Translation input was empty or over 2000 characters.");
  const apiKey = options.apiKey ?? apiKeyFromEnv();
  if (!apiKey) throw new SafeError("SARVAM_API_KEY is empty in .env.local.");
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? delay;
  const maxAttempts = options.maxAttempts ?? 6;
  const body = JSON.stringify({
    input,
    source_language_code: "en-IN",
    target_language_code: target,
    model: "sarvam-translate:v1",
    mode: "formal",
  });

  const backoff = (attempt: number) => Math.min(1500 * 2 ** attempt, 30000);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const lastAttempt = attempt === maxAttempts - 1;
    let response: Response;
    try {
      response = await fetchImpl("https://api.sarvam.ai/translate", {
        method: "POST",
        headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(60000),
      });
    } catch {
      if (lastAttempt) throw new TransientTranslationError("Sarvam Translate could not be reached.");
      await sleep(backoff(attempt));
      continue;
    }
    const reply = await response.json().catch(() => null) as
      { translated_text?: unknown; error?: { code?: unknown } } | null;
    if (response.ok) {
      if (typeof reply?.translated_text !== "string" || !reply.translated_text.trim()) {
        if (lastAttempt) throw new TransientTranslationError("Sarvam Translate returned no text.");
        await sleep(backoff(attempt));
        continue;
      }
      return reply.translated_text;
    }
    if (response.status === 429 || response.status >= 500) {
      if (lastAttempt) throw new TransientTranslationError("Sarvam Translate stayed unavailable after retries.");
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 30000)
        : backoff(attempt));
      continue;
    }
    throw new SafeError("Sarvam Translate HTTP " + response.status + " (" +
      String(reply?.error?.code ?? "unknown") + ").");
  }
  throw new TransientTranslationError("Sarvam Translate stayed unavailable after retries.");
}

export const separator = "\n@@KHSEP@@\n";

export function batches(texts: string[], maxLength = 1700): string[][] {
  const result: string[][] = [];
  let current: string[] = [];
  let length = 0;
  for (const text of texts) {
    const itemLength = protectPlaceholders(text).protectedText.length;
    const addition = current.length ? separator.length + itemLength : itemLength;
    if (current.length && length + addition > maxLength) {
      result.push(current);
      current = [];
      length = 0;
    }
    current.push(text);
    length += current.length === 1 ? itemLength : separator.length + itemLength;
  }
  if (current.length) result.push(current);
  return result;
}

type TranslateText = (input: string, target: string) => Promise<string>;

async function translateSingle(text: string, target: string, translateText: TranslateText, attempts = 2) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const { protectedText, tokens } = protectPlaceholders(text);
    try {
      const raw = await translateText(protectedText, target);
      const restored = restorePlaceholders(raw, tokens);
      if (validTranslation(text, restored)) return { text: restored, ok: true };
    } catch (error) {
      if (!(error instanceof TransientTranslationError)) throw error;
    }
  }
  return { text, ok: false };
}

export type TranslateAllResult = {
  translations: Map<string, string>;
  calls: number;
  fallbacks: number;
};

export async function translateAll(texts: string[], target: string, translateText: TranslateText,
  options: { maxLength?: number; log?: (line: string) => void } = {}): Promise<TranslateAllResult> {
  const unique = [...new Set(texts)];
  const done = new Map<string, string>();
  let calls = 0;
  let fallbacks = 0;
  const invoke: TranslateText = async (input, language) => {
    calls++;
    return translateText(input, language);
  };
  const single = async (text: string) => {
    const result = await translateSingle(text, target, invoke);
    if (result.ok) done.set(text, result.text);
    else {
      // Keep the reviewed English string for this key rather than crashing or writing bad markup.
      done.set(text, text);
      fallbacks++;
    }
  };

  for (const batch of batches(unique, options.maxLength)) {
    const guarded = batch.map(text => protectPlaceholders(text));
    const input = guarded.map(item => item.protectedText).join(separator);
    let raw: string | null = null;
    try {
      raw = await invoke(input, target);
    } catch (error) {
      if (!(error instanceof TransientTranslationError)) throw error;
    }
    const parts = raw === null ? null : raw.split("@@KHSEP@@");
    if (parts && parts.length === batch.length) {
      for (let index = 0; index < batch.length; index++) {
        const text = batch[index];
        const restored = restorePlaceholders(parts[index], guarded[index].tokens);
        if (validTranslation(text, restored)) done.set(text, restored);
        else await single(text);
      }
    } else {
      for (const text of batch) await single(text);
    }
  }
  const line = target + ": " + unique.length + " strings, " + calls + " translate calls" +
    (fallbacks ? ", " + fallbacks + " kept in English after placeholder checks" : "");
  if (options.log) options.log(line);
  return { translations: done, calls, fallbacks };
}

function setPath(target: Record<string, unknown>, path: string, value: string) {
  const keys = path.split(".");
  let cursor = target;
  for (const key of keys.slice(0, -1)) {
    cursor[key] ??= {};
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[keys.at(-1)!] = value;
}

function tsObject(value: unknown, indent = 2): string {
  const spaces = " ".repeat(indent);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(item => tsObject(item, indent + 2)).join(", ") + "]";
  const entries = Object.entries(value as Record<string, unknown>);
  return "{\n" + entries.map(([key, item]) =>
    spaces + "  " + (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)) + ": " + tsObject(item, indent + 2) + ",",
  ).join("\n") + "\n" + spaces + "}";
}

export async function main(options: { root?: string; dryRun?: boolean; translator?: TranslateText } = {}) {
  const root = options.root ?? resolve(import.meta.dirname, "..", "..");
  const dryRun = options.dryRun ?? process.argv.includes("--dry-run");
  const enSource = await readFile(resolve(root, "lib/i18n/en.ts"), "utf8");
  const gasSource = await readFile(resolve(root, "lib/i18n/gas-en.ts"), "utf8");
  const en = readConstObject(enSource, "en");
  const gasEn = readConstObject(gasSource, "gasEn");

  const skipped = new Set(["appName", ...Object.keys(NATIVE_KEYS)]);
  const uiKeys = Object.keys(en).filter(key => !skipped.has(key));
  const gasKeys = Object.keys(gasEn);
  const serverKeys = Object.keys(SERVER_SOURCE);
  const sourceTexts = [
    ...uiKeys.map(key => en[key]),
    ...gasKeys.map(key => gasEn[key]),
    ...serverKeys.map(key => SERVER_SOURCE[key as keyof typeof SERVER_SOURCE]),
  ];
  for (const text of sourceTexts) {
    if (text.includes(separator) || /ZXQ\d+QZ/i.test(text))
      throw new SafeError("Source copy contains a reserved translation marker.");
    if (protectPlaceholders(text).protectedText.length > 2000)
      throw new SafeError("Source copy is over Sarvam Translate's 2000 character limit.");
  }

  let totalCalls = 0;
  let totalFallbacks = 0;
  const translations = new Map<DraftedCode, Map<string, string>>();
  for (const language of NEW_LANGUAGES) {
    if (dryRun) {
      translations.set(language.code, new Map(sourceTexts.map(text => [text, text])));
      console.log(language.code + ": " + new Set(sourceTexts).size + " strings (dry run, no API calls)");
      continue;
    }
    const translate = options.translator ?? ((input: string, target: string) => callTranslate(input, target));
    const result = await translateAll(sourceTexts, language.code, translate, { log: console.log });
    translations.set(language.code, result.translations);
    totalCalls += result.calls;
    totalFallbacks += result.fallbacks;
  }
  if (dryRun) {
    console.log("Dry run complete; no files written.");
    return { calls: 0, fallbacks: 0, written: false };
  }

  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
  }).format(new Date());

  await mkdir(resolve(root, "lib/i18n"), { recursive: true });
  for (const language of NEW_LANGUAGES) {
    const table = translations.get(language.code)!;
    const lines = [
      `// ${language.name} (${language.code}): drafted with Sarvam Translate on ${date}.`,
      "// Needs review by a speaker before release. Generated by scripts/i18n/draft.ts.",
      `export const ${language.file} = {`,
    ];
    for (const key of Object.keys(en)) {
      const value = key === "appName" ? en[key] : NATIVE_KEYS[key] ?? table.get(en[key])!;
      lines.push(`  ${key}: ${JSON.stringify(value)},`);
    }
    lines.push("} as const;", "");
    await writeFile(resolve(root, `lib/i18n/${language.file}.ts`), lines.join("\n"), "utf8");
  }

  const gasLines = [
    `// Gas wording for the eight drafted languages, generated with Sarvam Translate on ${date}.`,
    "// Needs review by a speaker before release. Generated by scripts/i18n/draft.ts.",
    'import type { MessageKey } from "./index";',
    "",
    'export type DraftedLanguage = "bn-IN" | "kn-IN" | "ml-IN" | "mr-IN" | "od-IN" | "pa-IN" | "ta-IN" | "te-IN";',
    "",
    "export const gasDrafted: Record<DraftedLanguage, Partial<Record<MessageKey, string>>> = {",
  ];
  for (const language of NEW_LANGUAGES) {
    const table = translations.get(language.code)!;
    gasLines.push(`  ${JSON.stringify(language.code)}: {`);
    for (const key of gasKeys) gasLines.push(`    ${key}: ${JSON.stringify(table.get(gasEn[key])!)},`);
    gasLines.push("  },");
  }
  gasLines.push("};", "");
  await writeFile(resolve(root, "lib/i18n/gas-drafted.ts"), gasLines.join("\n"), "utf8");

  const drafted: Record<string, Record<string, unknown>> = {};
  for (const language of NEW_LANGUAGES) {
    const table = translations.get(language.code)!;
    const entry: Record<string, unknown> = {};
    for (const key of serverKeys) setPath(entry, key, table.get(SERVER_SOURCE[key as keyof typeof SERVER_SOURCE])!);
    drafted[language.code] = entry;
  }
  const draftedSource = [
    "// Server-side explanation copy for the eight drafted languages.",
    `// Drafted with Sarvam Translate on ${date}; needs review by a speaker before release.`,
    "// Generated by scripts/i18n/draft.ts.",
    "",
    `export const draftedCopy = ${tsObject(drafted, 0)} as const;`,
    "",
    "export type DraftedLanguage = keyof typeof draftedCopy;",
    "",
  ].join("\n");
  await writeFile(resolve(root, "lib/sarvam/drafted.ts"), draftedSource, "utf8");

  console.log("Wrote 8 dictionaries, gas-drafted.ts and lib/sarvam/drafted.ts with " + totalCalls + " translate calls" +
    (totalFallbacks ? " and " + totalFallbacks + " English fallbacks" : "") + ".");
  return { calls: totalCalls, fallbacks: totalFallbacks, written: true };
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error instanceof SafeError ? error.message : "Translation draft failed. " +
      (error instanceof Error ? error.message : ""));
    process.exitCode = 1;
  });
}
