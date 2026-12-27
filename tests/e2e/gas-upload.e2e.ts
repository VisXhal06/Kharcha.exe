import { expect, test } from "@playwright/test";
import { ALL_LANGUAGES, chooseLanguage, NEW_BILL, OLD_BILL, TINY_PNG } from "./helpers";

// Made-up gas numbers, not a real tariff.
const OLD_GAS = { ...OLD_BILL, units: 30, energyPaise: 150000, fuelPaise: 0, dutyPaise: 7500, fixedPaise: 5000, totalPaise: 162500 };
const NEW_GAS = { ...NEW_BILL, billingDays: 60, units: 36, energyPaise: 180000, fuelPaise: 0, dutyPaise: 9000, fixedPaise: 5000, totalPaise: 194000 };

test("gas upload flow sends utility=gas, shows SCM labels, no electricity/kWh leakage", async ({ page }) => {
  const uploadBodies: string[] = [];
  await page.route("**/api/bills", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataBuffer()?.toString("latin1") ?? "";
    uploadBodies.push(body);
    const token = body.includes('filename="old') ? "job-old" : "job-new";
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ token, pollAfterMs: 10 }),
    });
  });
  const statusCounts: Record<string, number> = {};
  await page.route("**/api/bills/*", async (route) => {
    const token = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    const count = (statusCounts[token] ?? 0) + 1;
    statusCounts[token] = count;
    const bill = token === "job-old" ? { fields: OLD_GAS, evidence: {} } : { fields: NEW_GAS, evidence: {} };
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

  await page.goto("/");
  await chooseLanguage(page, "en-IN");
  await page.getByRole("button", { name: "Upload my gas bills" }).click();
  await expect(page.getByRole("heading", { name: "Add two gas bills from the same connection" })).toBeVisible();
  await expect(page.getByText(/Bills stay in your browser session/)).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);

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
  expect(uploadBodies.every((body) => /name="utility"[\s\S]*?\ngas\b/m.test(body))).toBe(true);

  await page.getByRole("button", { name: "Continue to confirm numbers" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByLabel("Gas used (SCM)")).toHaveCount(2);
  await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);

  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹315.00");
  await expect(page.getByText("Average cost per SCM")).toBeVisible();
  await expect(page.getByText("There is no savings tip for gas bills yet.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/kWh/i);
});

test("gas upload works in all 11 languages (UI labels and SCM, no kWh leakage)", async ({ page }) => {
  for (const { code } of ALL_LANGUAGES) {
    const uploadBodies: string[] = [];
    await page.route("**/api/bills", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataBuffer()?.toString("latin1") ?? "";
      uploadBodies.push(body);
      const token = body.includes('filename="old') ? "job-old" : "job-new";
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ token, pollAfterMs: 10 }),
      });
    });
    const statusCounts: Record<string, number> = {};
    await page.route("**/api/bills/*", async (route) => {
      const token = new URL(route.request().url()).pathname.split("/").pop() ?? "";
      const count = (statusCounts[token] ?? 0) + 1;
      statusCounts[token] = count;
      const bill = token === "job-old" ? { fields: OLD_GAS, evidence: {} } : { fields: NEW_GAS, evidence: {} };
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

    await page.goto("/");
    await chooseLanguage(page, code);
    await page.getByRole("button", { name: "Upload my gas bills" }).click();
    await expect(page.getByRole("heading", { name: "Add two gas bills from the same connection" })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);

    const fileInputs = page.locator('input[type="file"]');
    await fileInputs.nth(0).setInputFiles({ name: "old.png", mimeType: "image/png", buffer: TINY_PNG });
    await fileInputs.nth(1).setInputFiles({
      name: "new.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 synthetic sample"),
    });
    await expect(page.getByText("Bill read. Check the numbers next.")).toHaveCount(2, { timeout: 20_000 });
    expect(uploadBodies.every((body) => /name="utility"[\s\S]*?\ngas\b/m.test(body))).toBe(true);

    await page.getByRole("button", { name: "Continue to confirm numbers" }).click();
    await expect(page.getByLabel("Gas used (SCM)")).toHaveCount(2);
    await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);

    // Clean up routes for next iteration.
    await page.unroute("**/api/bills");
    await page.unroute("**/api/bills/*");
  }
});
