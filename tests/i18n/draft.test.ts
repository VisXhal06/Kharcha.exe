import { afterEach, expect, it, vi } from "vitest";
import {
  SafeError,
  TransientTranslationError,
  batches,
  callTranslate,
  placeholdersMatch,
  protectPlaceholders,
  restorePlaceholders,
  translateAll,
  validTranslation,
} from "../../scripts/i18n/draft";

afterEach(() => { vi.unstubAllEnvs(); });

// Sample data used only inside tests; never real bill copy.
const sampleText = "The {oldRate} changed.";
const sampleProtected = "The ZXQ0QZ changed.";

it("protects placeholders and restores them unchanged", () => {
  const { protectedText, tokens } = protectPlaceholders(sampleText);
  expect(protectedText).toBe(sampleProtected);
  expect(tokens.get("ZXQ0QZ")).toBe("{oldRate}");
  expect(restorePlaceholders(protectedText, tokens)).toBe(sampleText);
});

it.each([
  ["a {x} b {y}", "c {x} d {y}", true],
  ["a {x} b {y}", "c {x} d {z}", false],
  ["a {x}", "a {x} {y}", false],
  ["no placeholders", "still no placeholders", true],
] as const)("placeholdersMatch(%s, %s) → %s", (original, translated, expected) => {
  expect(placeholdersMatch(original, translated)).toBe(expected);
});

it.each([
  ["a {x}", "", false], // empty translation
  ["a {x}", "a", false], // missing placeholder
  ["a {x}", "a {x} {y}", false], // extra placeholder
  ["a {x}", "a ZXQ0QZ", false], // leaked protection token
  ["a {x} b", "a {x} b", true], // valid
] as const)("validTranslation(%s, %s) → %s", (original, translated, expected) => {
  expect(validTranslation(original, translated)).toBe(expected);
});

it("retries on 429 then succeeds", async () => {
  const fetchImpl = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ translated_text: "bonjour" }));
  const sleep = vi.fn().mockResolvedValue(undefined);
  const result = await callTranslate("hello", "bn-IN", {
    apiKey: "sample-key", fetchImpl, sleep, maxAttempts: 3,
  });
  expect(result).toBe("bonjour");
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  expect(sleep).toHaveBeenCalledTimes(1);
});

it("retries on 503 then succeeds", async () => {
  const fetchImpl = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ translated_text: "bonjour" }));
  const sleep = vi.fn().mockResolvedValue(undefined);
  const result = await callTranslate("hello", "bn-IN", {
    apiKey: "sample-key", fetchImpl, sleep, maxAttempts: 3,
  });
  expect(result).toBe("bonjour");
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it("retries on network throw then succeeds", async () => {
  const fetchImpl = vi.fn()
    .mockRejectedValueOnce(new Error("network down"))
    .mockResolvedValueOnce(Response.json({ translated_text: "bonjour" }));
  const sleep = vi.fn().mockResolvedValue(undefined);
  const result = await callTranslate("hello", "bn-IN", {
    apiKey: "sample-key", fetchImpl, sleep, maxAttempts: 3,
  });
  expect(result).toBe("bonjour");
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  expect(sleep).toHaveBeenCalledTimes(1);
});

it("throws SafeError immediately on non-retryable 400 and does not retry", async () => {
  const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 400 }));
  const sleep = vi.fn().mockResolvedValue(undefined);
  await expect(callTranslate("hello", "bn-IN", {
    apiKey: "sample-key", fetchImpl, sleep, maxAttempts: 3,
  })).rejects.toBeInstanceOf(SafeError);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(sleep).not.toHaveBeenCalled();
});

it("throws SafeError immediately on empty input", async () => {
  await expect(callTranslate("", "bn-IN", { apiKey: "sample-key" }))
    .rejects.toBeInstanceOf(SafeError);
});

it("throws SafeError immediately on input over 2000 characters", async () => {
  await expect(callTranslate("x".repeat(2001), "bn-IN", { apiKey: "sample-key" }))
    .rejects.toBeInstanceOf(SafeError);
});

it("throws SafeError immediately when the API key is missing", async () => {
  vi.stubEnv("SARVAM_API_KEY", "");
  await expect(callTranslate("hello", "bn-IN", {}))
    .rejects.toBeInstanceOf(SafeError);
});

it("respects maxAttempts, exhausting retries on repeated 429", async () => {
  const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
  const sleep = vi.fn().mockResolvedValue(undefined);
  await expect(callTranslate("hello", "bn-IN", {
    apiKey: "sample-key", fetchImpl, sleep, maxAttempts: 2,
  })).rejects.toBeInstanceOf(TransientTranslationError);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  expect(sleep).toHaveBeenCalledTimes(1);
});

it("dedupes duplicate texts in a single batch", async () => {
  const translateText = vi.fn().mockImplementation((input: string) =>
    input.split("@@KHSEP@@").map(part => "translated:" + part).join("@@KHSEP@@"));
  const result = await translateAll(["alpha", "alpha", "beta"], "bn-IN", translateText);
  expect(result.translations.size).toBe(2);
  expect(result.calls).toBe(1);
  expect(result.fallbacks).toBe(0);
});

it("splits a batch on @@KHSEP@@ and falls back to single translation when parts mismatch", async () => {
  const translateText = vi.fn().mockResolvedValue("no-separator-here");
  const result = await translateAll(["one", "two"], "bn-IN", translateText);
  expect(result.calls).toBe(3); // one batch call + two single fallbacks
  expect(result.translations.size).toBe(2);
  expect(result.fallbacks).toBe(0);
});

it("keeps the original English and increments fallbacks when a single translation is invalid", async () => {
  const translateText = vi.fn().mockResolvedValue("no placeholder here");
  const result = await translateAll(["The {rate} is high."], "bn-IN", translateText);
  expect(result.translations.get("The {rate} is high.")).toBe("The {rate} is high.");
  expect(result.fallbacks).toBe(1);
});

it.each([
  [["hello", "world"], 20, [["hello"], ["world"]]],
  [["hello", "world"], 100, [["hello", "world"]]],
] as const)("batches(%s, %s) → %s", (texts, maxLength, expected) => {
  expect(batches([...texts], maxLength)).toEqual(expected);
});

it("counts the separator between batched items", () => {
  // separator "\n@@KHSEP@@\n" is 11 chars; two 5-char items need 5 + 11 + 5 = 21
  expect(batches(["hello", "world"], 21)).toEqual([["hello", "world"]]);
  expect(batches(["hello", "world"], 20)).toEqual([["hello"], ["world"]]);
});
