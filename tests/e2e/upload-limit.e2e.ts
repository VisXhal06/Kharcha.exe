import { expect, test } from "@playwright/test";
import { mockUploadReady, NEW_BILL, OLD_BILL, TINY_PNG } from "./helpers";

test("upload reads two bills, compresses a photo, highlights low-confidence and missing fields", async ({ page }) => {
  const uploadBodies: string[] = [];
  const oldFields = { ...OLD_BILL, otherPaise: null };
  const newFields = { ...NEW_BILL, arrearsPaise: 25000, creditsPaise: 3000 };
  await mockUploadReady(
    page,
    {
      old: {
        fields: oldFields,
        evidence: { energyPaise: { confidence: 0.42, page: 1, box: [0.1, 0.2, 0.5, 0.25] } },
      },
      new: {
        fields: newFields,
        evidence: { totalPaise: { confidence: 0.97, page: 1, box: [0.2, 0.8, 0.8, 0.85] } },
      },
    },
    (body) => uploadBodies.push(body),
  );

  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await expect(page.getByRole("heading", { name: "Add two bills from the same connection" })).toBeVisible();
  await expect(page.getByText(/Bills stay in your browser session/)).toBeVisible();

  const fileInputs = page.locator('input[type="file"]');
  await expect(fileInputs).toHaveCount(2);
  await fileInputs.nth(0).setInputFiles({ name: "old.png", mimeType: "image/png", buffer: TINY_PNG });
  await fileInputs.nth(1).setInputFiles({
    name: "new.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic sample"),
  });

  await expect(page.getByText("Bill read. Check the numbers next.")).toHaveCount(2, { timeout: 20_000 });
  expect(uploadBodies).toHaveLength(2);
  expect(uploadBodies.some((body) => body.includes('filename="old.jpg"'))).toBe(true);
  expect(uploadBodies.some((body) => body.includes('filename="new.pdf"'))).toBe(true);

  await page.getByRole("button", { name: "Continue to confirm numbers" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();

  // Low-confidence value is highlighted.
  const oldEnergyGroup = page.locator("#old-energy").locator("..");
  await expect(oldEnergyGroup.getByText("Low confidence (42%) - please check")).toBeVisible();
  await expect(page.locator("#old-energy")).toHaveClass(/field-input-low/);
  await page.locator("#old-energy").fill("1100.00");
  await expect(oldEnergyGroup.getByText("Low confidence (42%) - please check")).toHaveCount(0);
  await page.locator("#old-energy").fill("1000.00");

  // Missing extracted value is highlighted and requires an explicit zero.
  const oldOtherGroup = page.locator("#old-other").locator("..");
  await expect(oldOtherGroup.getByText("Missing - please enter")).toBeVisible();
  await expect(page.locator("#old-other")).toHaveClass(/field-input-missing/);
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByText("Please fix the marked fields.")).toBeVisible();
  await oldOtherGroup.getByRole("button", { name: "Enter 0" }).click();
  await page.getByRole("button", { name: "Compare these bills" }).click();

  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  const separateSection = page.locator("section", { hasText: "Arrears and credits (shown separately)" });
  await expect(separateSection.getByText("₹250.00")).toBeVisible();
  await expect(separateSection.getByText("₹30.00")).toBeVisible();
  await expect(page.getByText("Sample data result")).toHaveCount(0);
});

test("uploaded bills keep different connection keys through editing and are rejected", async ({ page }) => {
  await mockUploadReady(page, {
    old: { fields: { ...OLD_BILL, connectionKey: "connection-key-old" }, evidence: {} },
    new: { fields: { ...NEW_BILL, connectionKey: "connection-key-new" }, evidence: {} },
  });

  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  const fileInputs = page.locator('input[type="file"]');
  await fileInputs.nth(0).setInputFiles({
    name: "old.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic old"),
  });
  await fileInputs.nth(1).setInputFiles({
    name: "new.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic new"),
  });
  await expect(page.getByText("Bill read. Check the numbers next.")).toHaveCount(2, { timeout: 20_000 });
  await page.getByRole("button", { name: "Continue to confirm numbers" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();

  // Editing numbers must not wipe the uploaded connection keys.
  await page.locator("#old-units").fill("201");
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(
    page.getByText("These bills look like different connections. Please use two bills from the same connection."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toHaveCount(0);
});

test("upload retries after a provider error", async ({ page }) => {
  let posts = 0;
  await page.route("**/api/bills", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts += 1;
    if (posts === 1) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ code: "provider_error", message: "down", retryable: true }),
      });
    } else {
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ token: "retry-token", pollAfterMs: 10 }),
      });
    }
  });
  await page.route("**/api/bills/retry-token", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ready",
        fields: OLD_BILL,
        evidence: {},
      }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.locator('input[type="file"]').nth(0).setInputFiles({
    name: "old.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic"),
  });
  await expect(page.getByText("The bill reader is not responding right now. Try again or type the numbers instead.")).toBeVisible();
  await expect(page.getByText("Could not read this bill.").first()).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Bill read. Check the numbers next.")).toBeVisible();
  expect(posts).toBe(2);
});

test("upload limit-reached state offers the sample and typed entry", async ({ page }) => {
  await page.route("**/api/bills", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ code: "limit_reached", message: "cap", retryable: false }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.locator('input[type="file"]').nth(0).setInputFiles({
    name: "old.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic"),
  });
  await expect(page.getByText("Limit reached")).toBeVisible();
  await expect(page.getByText("Today's reading limit was reached. Try the sample or type the numbers instead.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Type the numbers instead" })).toBeVisible();
  await page.getByRole("button", { name: "Try the sample instead" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByText("This is sample data. Edit any field to see how the result changes.")).toBeVisible();
});

test("upload reads top-level password_protected ApiError and offers typed entry", async ({ page }) => {
  await page.route("**/api/bills", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: "password_protected", message: "locked", retryable: false }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.locator('input[type="file"]').nth(0).setInputFiles({
    name: "locked.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 encrypted"),
  });
  await expect(page.getByText("This PDF is password protected. Remove the password or type the numbers instead.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Type the numbers instead" })).toBeVisible();
});

test("upload rejects unsupported files and shows the error state", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.locator('input[type="file"]').nth(0).setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a bill"),
  });
  await expect(page.getByText("Please choose a PDF, JPEG or PNG file.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Type the numbers instead" })).toBeVisible();
});
