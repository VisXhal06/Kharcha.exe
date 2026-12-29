import { expect, type Page, type Route } from "@playwright/test";
import type { BillFields, Evidence, Language } from "../../lib/contracts";
import { SAMPLE_NEW, SAMPLE_OLD } from "../../lib/client/sample";

export const OLD_BILL: BillFields = { ...SAMPLE_OLD };
export const NEW_BILL: BillFields = { ...SAMPLE_NEW };

export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgQIAH0k7WQAAAABJRU5ErkJggg==",
  "base64",
);

// Sample data: synthetic bills, not real bills.
export const ALL_LANGUAGES: { code: Language; label: string }[] = [
  { code: "en-IN", label: "English" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "hi-IN", label: "Hindi" },
  { code: "bn-IN", label: "Bengali" },
  { code: "kn-IN", label: "Kannada" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "mr-IN", label: "Marathi" },
  { code: "od-IN", label: "Odia" },
  { code: "pa-IN", label: "Punjabi" },
  { code: "ta-IN", label: "Tamil" },
  { code: "te-IN", label: "Telugu" },
];

export async function chooseLanguage(page: Page, languageCode: Language) {
  const item = ALL_LANGUAGES.find((l) => l.code === languageCode);
  if (!item) throw new Error(`Unknown language: ${languageCode}`);
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(item.label) }).click();
}

export async function chooseEnglish(page: Page) {
  await chooseLanguage(page, "en-IN");
  await expect(page.getByRole("heading", { name: "See why your electricity bill changed" })).toBeVisible();
}

export async function openSampleConfirm(page: Page) {
  await chooseEnglish(page);
  await page.getByRole("button", { name: "Try the sample bills" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByText("This is sample data. Edit any field to see how the result changes.")).toBeVisible();
}

export async function submitSampleToResult(page: Page) {
  await openSampleConfirm(page);
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
}

export async function chooseBillSlot(page: Page, which: "old" | "new", labels = { old: "Older bill", new: "Newer bill" }) {
  const radio = page.getByRole("radio", { name: new RegExp(labels[which]) });
  await radio.click();
  await expect(radio).toHaveAttribute("aria-checked", "true");
}

export async function uploadBillFile(
  page: Page,
  which: "old" | "new",
  file: { name: string; mimeType: string; buffer: Buffer },
  labels = { old: "Older bill", new: "Newer bill" },
) {
  await chooseBillSlot(page, which, labels);
  await page.locator('input[type="file"]:visible').setInputFiles(file);
}

export async function expectBillReady(page: Page, readyText = "Bill read. Check the numbers next.") {
  await expect(page.getByText(readyText, { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 20_000 });
}

export async function uploadTwoBills(
  page: Page,
  oldFile: { name: string; mimeType: string; buffer: Buffer },
  newFile: { name: string; mimeType: string; buffer: Buffer },
  readyText = "Bill read. Check the numbers next.",
  labels = { old: "Older bill", new: "Newer bill" },
) {
  await uploadBillFile(page, "old", oldFile, labels);
  await expectBillReady(page, readyText);
  await uploadBillFile(page, "new", newFile, labels);
  await expectBillReady(page, readyText);
}

export async function fillBill(page: Page, prefix: "old" | "new", bill: BillFields) {
  const money = (paise: number | null) => (paise === null ? "" : (paise / 100).toFixed(2));
  await page.locator(`#${prefix}-periodStart`).fill(bill.periodStart ?? "");
  await page.locator(`#${prefix}-periodEnd`).fill(bill.periodEnd ?? "");
  await page.locator(`#${prefix}-billingDays`).fill(bill.billingDays === null ? "" : String(bill.billingDays));
  await page.locator(`#${prefix}-units`).fill(bill.units === null ? "" : String(bill.units));
  await page.locator(`#${prefix}-energy`).fill(money(bill.energyPaise));
  await page.locator(`#${prefix}-fuel`).fill(money(bill.fuelPaise));
  await page.locator(`#${prefix}-duty`).fill(money(bill.dutyPaise));
  await page.locator(`#${prefix}-fixed`).fill(money(bill.fixedPaise));
  await page.locator(`#${prefix}-other`).fill(money(bill.otherPaise));
  await page.locator(`#${prefix}-arrears`).fill(money(bill.arrearsPaise));
  await page.locator(`#${prefix}-credits`).fill(money(bill.creditsPaise));
  await page.locator(`#${prefix}-total`).fill(money(bill.totalPaise));
}

export function silentWav(): Buffer {
  const sampleRate = 8000;
  const samples = 400;
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

export async function mockExplain(
  page: Page,
  options: { text?: string; source?: "model" | "template"; speechToken?: string; onRequest?: (body: unknown) => void } = {},
) {
  await page.route("**/api/explain", async (route: Route) => {
    const request = route.request();
    try {
      options.onRequest?.(request.postDataJSON());
    } catch {
      options.onRequest?.(null);
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        text: options.text ?? "Your current charges rose by ₹613.50. Higher daily use was the biggest cause.",
        source: options.source ?? "model",
        speechToken: options.speechToken ?? "speech-token-1",
      }),
    });
  });
}

export async function mockSpeech(page: Page, onRequest?: (body: unknown) => void) {
  await page.route("**/api/speech", async (route: Route) => {
    try {
      onRequest?.(route.request().postDataJSON());
    } catch {
      onRequest?.(null);
    }
    await route.fulfill({
      status: 200,
      contentType: "audio/wav",
      body: silentWav(),
    });
  });
}

export async function mockUploadReady(
  page: Page,
  bills: {
    old: { fields: BillFields; evidence: Partial<Record<keyof BillFields, Evidence>> };
    new: { fields: BillFields; evidence: Partial<Record<keyof BillFields, Evidence>> };
  },
  onUpload?: (body: string) => void,
) {
  const statusCounts: Record<string, number> = {};
  await page.route("**/api/bills", async (route: Route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    let body = "";
    try {
      body = route.request().postDataBuffer()?.toString("latin1") ?? "";
      onUpload?.(body);
    } catch {
      onUpload?.("");
    }
    const token = body.includes('filename="old') ? "job-old" : "job-new";
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ token, pollAfterMs: 10 }),
    });
  });
  await page.route("**/api/bills/*", async (route: Route) => {
    const token = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    const count = (statusCounts[token] ?? 0) + 1;
    statusCounts[token] = count;
    const bill = token === "job-old" ? bills.old : bills.new;
    if (count === 1) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "processing", pollAfterMs: 10 }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "ready", fields: bill.fields, evidence: bill.evidence }),
      });
    }
  });
}
