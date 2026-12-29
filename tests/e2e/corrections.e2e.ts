import { expect, test, type Page } from "@playwright/test";
import { fillBill, NEW_BILL, OLD_BILL } from "./helpers";

async function openTypedConfirm(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.getByRole("button", { name: "Type the numbers instead" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Period and use" })).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Charges", exact: true })).toHaveCount(2);
  await expect(page.locator("input[id^='old-'], input[id^='new-']")).toHaveCount(24);
}

test("typed entry accepts negative fuel but keeps credits non-negative", async ({ page }) => {
  await openTypedConfirm(page);
  await fillBill(page, "old", {
    ...OLD_BILL,
    fuelPaise: -5000,
    creditsPaise: -900,
    totalPaise: 115000,
  });
  await fillBill(page, "new", NEW_BILL);
  await expect(page.locator("#old-fuel")).toHaveValue("-50.00");
  await expect(page.locator("#old-fuel")).not.toHaveAttribute("aria-invalid", "true");

  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByText("Please fix the marked fields.")).toBeVisible();
  await expect(page.locator("#old-credits")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter rupees like 1813.50 (up to 2 decimals).").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();

  await page.locator("#old-credits").fill("0");
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹763.50");
});

test("printed total warning includes arrears and credits, ignores Rs 1, and is non-blocking", async ({ page }) => {
  await openTypedConfirm(page);
  await fillBill(page, "old", OLD_BILL);
  await fillBill(page, "new", {
    ...NEW_BILL,
    arrearsPaise: 25000,
    creditsPaise: 3000,
    totalPaise: 213350,
  });
  const newCard = page.locator("fieldset").filter({ has: page.locator("legend", { hasText: "Newer bill" }) });
  const oldCard = page.locator("fieldset").filter({ has: page.locator("legend", { hasText: "Older bill" }) });

  // Exact match: no warning.
  await expect(newCard.getByText(/printed total differs/)).toHaveCount(0);
  // Different by exactly Rs 1: no warning.
  await page.locator("#new-total").fill("2134.50");
  await expect(newCard.getByText(/printed total differs/)).toHaveCount(0);
  // Different by Rs 2: warning only on the newer bill.
  await page.locator("#new-total").fill("2135.50");
  await expect(
    newCard.getByText(
      "The printed total differs from current charges + arrears - credits by +₹2.00. Check the numbers. You can still compare.",
    ),
  ).toBeVisible();
  await expect(oldCard.getByText(/printed total differs/)).toHaveCount(0);

  // Non-blocking: comparison still runs with the warning showing.
  await page.locator("#new-total").fill("2150.00");
  await expect(newCard.getByText(/differs from current charges/)).toBeVisible();
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  const separateSection = page.locator("section", { hasText: "Arrears and credits (shown separately)" });
  await expect(separateSection.getByText("₹250.00")).toBeVisible();
  await expect(separateSection.getByText("₹30.00")).toBeVisible();
});

test("printed total warning is translated in Gujarati and Hindi", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /ગુજરાતી/ }).click();
  await page.getByRole("button", { name: "નમૂના બિલ જુઓ" }).click();
  await expect(page.getByRole("heading", { name: "દરેક નંબર ચકાસો" })).toBeVisible();
  await page.getByRole("button", { name: "નંબર બદલો" }).click();
  await page.locator("#new-total").fill("1950.00");
  await expect(
    page.getByText(
      "છપાયેલી કુલ રકમ ચાલુ ચાર્જ + બાકી રકમ - ક્રેડિટથી +₹36.50 જુદી છે. નંબર ચકાસો. તમે હજી પણ સરખાવી શકો છો.",
    ),
  ).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: /हिंदी/ }).click();
  await page.getByRole("button", { name: "नमूना बिल आज़माएँ" }).click();
  await expect(page.getByRole("heading", { name: "हर नंबर जाँचें" })).toBeVisible();
  await page.getByRole("button", { name: "नंबर बदलें" }).click();
  await page.locator("#new-total").fill("1950.00");
  await expect(
    page.getByText(
      "छपी कुल राशि मौजूदा शुल्क + बकाया - क्रेडिट से +₹36.50 अलग है। नंबर जाँचें। आप फिर भी तुलना कर सकते हैं।",
    ),
  ).toBeVisible();
});
