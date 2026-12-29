import { expect, test, type Page } from "@playwright/test";
import { chooseEnglish, mockUploadReady, NEW_BILL, OLD_BILL, TINY_PNG } from "./helpers";

// Synthetic sample files and mocked responses only. No request reaches Sarvam.
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4 synthetic ${name}`) });

async function mockParse(page: Page, options: { failFirst?: boolean } = {}) {
  const sent: string[] = [];
  await page.route("**/api/parse", async (route) => {
    const body = route.request().postDataBuffer()?.toString("latin1") ?? "";
    const name = /filename="([^"]+)"/.exec(body)?.[1] ?? "";
    sent.push(name);
    if (options.failFirst && sent.length === 1) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ code: "provider_error", message: "down", retryable: true }),
      });
      return;
    }
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ token: name, pollAfterMs: 10 }),
    });
  });
  await page.route("**/api/parse/*", async (route) => {
    const token = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop() ?? "");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ready", text: `Synthetic text of ${token}` }),
    });
  });
  return sent;
}

async function openUpload(page: Page) {
  await page.route("**/api/**", (route) => route.abort());
  await chooseEnglish(page);
  await page.getByRole("button", { name: "Add my two bills" }).click();
}

async function uploadBoth(page: Page) {
  const inputs = page.locator('input[type="file"]');
  await inputs.nth(0).setInputFiles({ name: "old.png", mimeType: "image/png", buffer: TINY_PNG });
  await inputs.nth(1).setInputFiles(pdf("new.pdf"));
  await expect(page.getByText("Bill read. Check the numbers next.")).toHaveCount(2, { timeout: 20_000 });
}

const readButtons = (page: Page) => page.getByRole("button", { name: "Read this bill as text" });
const pickers = (page: Page) => page.getByLabel("Choose the bill file again");

test("upload confirm reads the prepared files in one tap and keeps the picker", async ({ page }) => {
  await openUpload(page);
  await mockUploadReady(page, { old: { fields: OLD_BILL, evidence: {} }, new: { fields: NEW_BILL, evidence: {} } });
  const sent = await mockParse(page, { failFirst: true });
  await uploadBoth(page);
  await page.getByRole("button", { name: "Continue to confirm numbers" }).click();

  await expect(readButtons(page)).toHaveCount(2);
  await expect(pickers(page)).toHaveCount(2);
  expect(sent).toEqual([]);
  await expect(page.getByText(/The file is sent to Sarvam AI to read its contents\. Our server does not store it\./)).toHaveCount(2);

  await readButtons(page).nth(0).click();
  await expect(page.getByText("The bill text could not be read. Type the missing numbers instead.")).toBeVisible();
  await readButtons(page).nth(0).click();
  await expect(page.getByText("Synthetic text of old.jpg")).toBeVisible();
  // A successful read cannot be paid for twice.
  await expect(readButtons(page).nth(0)).toBeDisabled();
  await expect(readButtons(page).nth(1)).toBeEnabled();
  await page.getByRole("button", { name: "Hide bill text" }).click();
  await readButtons(page).nth(0).click();
  await expect(page.getByText("Synthetic text of old.jpg")).toBeVisible();
  await readButtons(page).nth(1).click();
  await expect(page.getByText("Synthetic text of new.pdf")).toBeVisible();
  await pickers(page).nth(1).setInputFiles(pdf("other.pdf"));
  await expect(page.getByText("Synthetic text of other.pdf")).toBeVisible();
  await readButtons(page).nth(1).click();
  await expect(page.getByText("Synthetic text of new.pdf")).toBeVisible();
  expect(sent).toEqual(["old.jpg", "old.jpg", "new.pdf", "other.pdf"]);
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();

  const stored = await page.evaluate(() => [localStorage.length, sessionStorage.length, location.href]);
  expect(stored).toEqual([0, 0, "http://localhost:3100/"]);
});

test("files and evidence follow their bills after reordering and are dropped on start over", async ({ page }) => {
  await openUpload(page);
  await mockUploadReady(page, {
    old: { fields: NEW_BILL, evidence: { energyPaise: { confidence: 0.42, page: 1, box: null } } },
    new: { fields: OLD_BILL, evidence: {} },
  });
  const sent = await mockParse(page);
  await uploadBoth(page);
  await page.getByRole("button", { name: "Continue to confirm numbers" }).click();
  await expect(page.locator("#old-energy")).toHaveClass(/field-input-low/);
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await page.getByRole("button", { name: "Edit numbers" }).click();
  await expect(readButtons(page)).toHaveCount(2);
  await expect(page.locator("#new-energy")).toHaveClass(/field-input-low/);
  await expect(page.locator("#old-energy")).not.toHaveClass(/field-input-low/);

  await readButtons(page).nth(0).click();
  await expect(page.getByText("Synthetic text of new.pdf")).toBeVisible();
  await readButtons(page).nth(1).click();
  await expect(page.getByText("Synthetic text of old.jpg")).toBeVisible();
  expect(sent).toEqual(["new.pdf", "old.jpg"]);

  await page.getByRole("button", { name: "Compare these bills" }).click();
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Compare my gas bills" }).click();
  await expect(pickers(page)).toHaveCount(2);
  await expect(readButtons(page)).toHaveCount(0);
});

test("typed entry passes no files even after an upload", async ({ page }) => {
  await openUpload(page);
  await mockUploadReady(page, { old: { fields: OLD_BILL, evidence: {} }, new: { fields: NEW_BILL, evidence: {} } });
  await uploadBoth(page);
  await page.getByRole("button", { name: "Type the numbers instead" }).click();
  await expect(pickers(page)).toHaveCount(2);
  await expect(readButtons(page)).toHaveCount(0);
});
