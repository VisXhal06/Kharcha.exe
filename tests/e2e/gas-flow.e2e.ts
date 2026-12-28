import { expect, test } from "@playwright/test";
import { fillBill, mockExplain, mockSpeech, NEW_BILL, OLD_BILL } from "./helpers";

// Made-up numbers, not a real tariff.
const OLD_GAS = { ...OLD_BILL, units: 30, energyPaise: 150000, fuelPaise: 0, dutyPaise: 7500, fixedPaise: 5000, totalPaise: 162500 };
const NEW_GAS = { ...NEW_BILL, billingDays: 60, units: 36, energyPaise: 180000, fuelPaise: 0, dutyPaise: 9000, fixedPaise: 5000, totalPaise: 194000 };

test("typed gas bills are compared in SCM, then explained as gas", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) calls.push(request.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Compare my gas bills" }).click();
  await expect(page.getByLabel("Gas used (SCM)")).toHaveCount(2);
  await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);

  await fillBill(page, "old", OLD_GAS);
  await fillBill(page, "new", NEW_GAS);
  await page.getByRole("button", { name: "Compare these bills" }).click();

  await expect(page.getByTestId("total-change")).toHaveText("+₹315.00");
  await expect(page.getByTestId("result-conclusion")).toContainText("₹315.00");
  await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);
  await expect(page.locator('[data-kind="daily_use"]')).toContainText("+₹315.00");
  await expect(page.getByText("Average cost per SCM")).toBeVisible();
  await expect(page.getByText("There is no savings tip for gas bills yet.")).toBeVisible();
  await expect(page.getByText("One savings action")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/kWh/i);
  expect(calls).toEqual([]);

  let sent: unknown;
  await mockExplain(page, { text: "Your gas bill rose by ₹315.00.", onRequest: (body) => { sent = body; } });
  await mockSpeech(page);
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("Your gas bill rose by ₹315.00.")).toBeVisible();
  expect(sent).toMatchObject({ utility: "gas", language: "en-IN" });
  expect(sent).not.toHaveProperty("savings");
  await page.getByRole("button", { name: "Listen", exact: true }).click();
  await expect(page.locator("audio")).toBeVisible();
});

test("leaving gas brings the electricity wording back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Compare my gas bills" }).click();
  await expect(page.getByText("Why did your gas bill change?")).toBeVisible();
  await page.getByRole("button", { name: /Back/ }).click();
  await expect(page.getByText("Why did your electricity bill change?")).toBeVisible();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.getByRole("button", { name: "Type the numbers instead" }).click();
  await expect(page.getByLabel("Units used (kWh)")).toHaveCount(2);
});
