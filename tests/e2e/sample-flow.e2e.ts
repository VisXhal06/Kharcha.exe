import { expect, test } from "@playwright/test";
import { fillBill, mockExplain, mockSpeech, NEW_BILL, OLD_BILL, openSampleConfirm, submitSampleToResult } from "./helpers";

test("sample flow works without API calls, edits, confirms, shows causes, savings and tap-to-listen", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) apiRequests.push(`${request.method()} ${url.pathname}`);
  });

  await page.goto("/");

  // Keyboard focus is visible on the first language control.
  await page.keyboard.press("Tab");
  const focusStyle = await page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) return null;
    const style = getComputedStyle(element);
    return { tag: element.tagName, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  expect(focusStyle?.tag).toBe("BUTTON");
  expect(focusStyle?.outlineStyle).not.toBe("none");

  await page.getByRole("button", { name: /English/ }).click();
  await expect(page.getByRole("heading", { name: "See why your electricity bill changed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try the sample bills" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add my two bills" })).toBeVisible();
  await expect(page.getByText("01")).toHaveCount(0);
  await expect(page.getByText("Start with the sample, or add two bills from the same connection.")).toBeVisible();
  await expect(page.getByText("Add bills")).toBeVisible();
  await expect(page.getByText("Check numbers")).toBeVisible();
  await expect(page.getByText("Why it changed")).toBeVisible();
  await expect(page.getByText("Two made-up bills. No login, no key and no API call.")).toBeVisible();
  await expect(page.locator('img[alt*="Synthetic sample electricity bill 1"]')).toBeVisible();
  await expect(page.locator('img[alt*="Synthetic sample electricity bill 2"]')).toBeVisible();

  await openSampleConfirm(page);
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByText("Read the older bill as text")).toHaveCount(0);
  await expect(page.getByText("Read the newer bill as text")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Read this bill as text" })).toHaveCount(0);
  await expect(page.getByText("Choose the bill file again")).toHaveCount(0);
  expect(apiRequests).toEqual([]);

  // Sample confirm is a compact summary with Compare near the top and an Edit numbers button.
  await expect(page.getByRole("button", { name: "Compare these bills" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Compare these bills" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Edit numbers" })).toBeVisible();
  await expect(page.locator("input[id^='old-'], input[id^='new-']")).toHaveCount(0);
  await expect(page.getByText("200")).toBeVisible();
  await expect(page.getByText("279")).toBeVisible();
  await expect(page.getByText("₹1,300.00")).toBeVisible();
  await expect(page.getByText("₹1,913.50")).toBeVisible();

  // Edit numbers opens the full form, where every field is editable.
  await page.getByRole("button", { name: "Edit numbers" }).click();
  const inputs = page.locator("input[id^='old-'], input[id^='new-']");
  await expect(inputs).toHaveCount(24);
  for (const input of await inputs.all()) {
    await expect(input).toBeEditable();
  }
  await expect(page.locator("#old-units")).toHaveValue("200");
  await expect(page.locator("#new-units")).toHaveValue("279");
  await expect(page.locator("#new-energy")).toHaveValue("1513.50");
  await page.locator("#old-units").fill("210");
  await expect(page.locator("#old-units")).toHaveValue("210");
  await page.locator("#old-units").fill("200");

  // Missing value is highlighted and blocks comparison until fixed or explicitly zero.
  await page.locator("#new-fuel").fill("");
  const newFuelGroup = page.locator("#new-fuel").locator("..");
  await expect(newFuelGroup.getByText("Missing - please enter")).toBeVisible();
  await expect(page.locator("#new-fuel")).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByText("Please fix the marked fields.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await newFuelGroup.getByRole("button", { name: "Enter 0" }).click();
  await expect(page.locator("#new-fuel")).toHaveValue("0");
  await expect(newFuelGroup.getByText("Missing - please enter")).toHaveCount(0);
  await page.locator("#new-fuel").fill("150.00");

  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  expect(apiRequests).toEqual([]);

  // Total change first, then causes largest first.
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  await expect(page.getByTestId("result-conclusion")).toHaveText(
    "Conclusion: current charges went up by ₹613.50. The biggest cause was Higher daily use.",
  );
  const order = await page.locator("main").evaluate((main) => {
    const ids = ["result-conclusion", "causes", "listen-panel", "savings-planner", "voice-question"];
    return ids.map((id) => {
      const node = id === "causes" ? main.querySelector('[data-testid="causes"]') : main.querySelector(`[data-testid="${id}"]`);
      return node ? Array.from(main.querySelectorAll("*")).indexOf(node) : -1;
    });
  });
  expect(order.every((value, index) => value >= 0 && (index === 0 || value > order[index - 1]))).toBe(true);
  await expect(page.getByText("Current charges went up by ₹613.50", { exact: true })).toBeVisible();
  const kinds = await page
    .locator('[data-testid="causes"] li')
    .evaluateAll((items) => items.map((item) => item.getAttribute("data-kind")));
  expect(kinds).toEqual(["daily_use", "average_rate", "longer_period"]);
  await expect(page.getByText("Average cost per unit changed", { exact: true })).toBeVisible();
  await expect(page.getByText(/does not mean the tariff was raised/)).toBeVisible();
  await expect(page.getByText("Larger billing period")).toHaveCount(0);

  // Arrears and credits are separate.
  const separateSection = page.locator("section", { hasText: "Arrears and credits (shown separately)" });
  await expect(separateSection.getByText("Arrears and late fees on the newer bill")).toBeVisible();
  await expect(separateSection.getByText("Credits on the newer bill")).toBeVisible();
  await expect(separateSection.getByText("₹0.00")).toHaveCount(2);

  // Savings action is an estimate and updates live.
  await expect(page.getByText("Estimate only")).toBeVisible();
  await expect(page.getByText("Estimated saving: 45 kWh and ₹292.50 on the next bill")).toBeVisible();
  await expect(page.getByText(/This is an estimate/)).toBeVisible();
  await page.locator("#savings-hours").fill("5");
  await expect(
    page.getByText("This saving is more than the newer bill's daily use. Lower the watts, quantity, hours or days."),
  ).toBeVisible();
  await expect(page.getByText(/Estimated saving:/)).toHaveCount(0);
  await page.locator("#savings-hours").fill("2");
  await expect(page.getByText("Estimated saving: 90 kWh and ₹585.00 on the next bill")).toBeVisible();
  await page.locator("#savings-hours").fill("1");

  // Explain and listen are mocked; audio is fetched only on tap.
  const explainRequests: unknown[] = [];
  const speechRequests: unknown[] = [];
  await mockExplain(page, {
    text: "Your current charges rose by ₹613.50. Higher daily use was the biggest cause.",
    onRequest: (body) => explainRequests.push(body),
  });
  await mockSpeech(page, (body) => speechRequests.push(body));

  await expect(page.getByText("Audio plays only when you tap Listen.")).toHaveCount(0);
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("Your current charges rose by ₹613.50. Higher daily use was the biggest cause.")).toBeVisible();
  expect(explainRequests).toHaveLength(1);
  expect(explainRequests[0]).toMatchObject({
    language: "en-IN",
    savings: { watts: 1500, quantity: 1, fewerHoursPerDay: 1, days: 30 },
    oldBill: { units: 200, billingDays: 60 },
    newBill: { units: 279, billingDays: 62 },
  });
  expect(speechRequests).toHaveLength(0);
  await expect(page.locator("audio")).toHaveCount(0);

  await expect(page.getByRole("button", { name: "Listen", exact: true })).toBeVisible();
  await expect(page.getByTestId("extra-tools")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More ways to use this result" })).toBeVisible();
  await expect(page.getByText("Voice agent is not configured on this server yet. The other tools still work.")).toHaveCount(0);

  await page.getByRole("button", { name: "Listen", exact: true }).click();
  await expect(page.locator("audio")).toBeVisible();
  expect(speechRequests).toHaveLength(1);
  expect(speechRequests[0]).toMatchObject({
    language: "en-IN",
    speechToken: "speech-token-1",
    text: "Your current charges rose by ₹613.50. Higher daily use was the biggest cause.",
  });
  await expect(
    page.getByText("Your current charges rose by ₹613.50. Higher daily use was the biggest cause."),
  ).toBeVisible();
});

test("changing savings after an explanation keeps the explanation and asks to explain again", async ({ page }) => {
  await mockExplain(page, {
    text: "Your current charges rose by ₹613.50. Higher daily use was the biggest cause.",
  });
  await submitSampleToResult(page);
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("Your current charges rose by ₹613.50. Higher daily use was the biggest cause.")).toBeVisible();
  await page.locator("#savings-hours").fill("2");
  await expect(page.getByText("Your current charges rose by ₹613.50. Higher daily use was the biggest cause.")).toBeVisible();
  await expect(page.getByText("Savings changed. Explain again to include the new estimate.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Listen", exact: true })).toHaveCount(0);
});

test("sample stays usable with a saved explanation when the explain limit is reached", async ({ page }) => {
  await page.route("**/api/explain", async (route) => {
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ code: "limit_reached", message: "limit", retryable: false }),
    });
  });
  await submitSampleToResult(page);
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("Saved sample explanation", { exact: true })).toBeVisible();
  await expect(page.getByText(/Showing the saved sample explanation/)).toBeVisible();
  await expect(page.getByText(/Sample bills: current charges rose from ₹1,300.00 to ₹1,913.50/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Listen", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try explaining again" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
});

test("edited sample shows the normal explain error and retry, not the saved sample explanation", async ({ page }) => {
  let explainCalls = 0;
  await page.route("**/api/explain", async (route) => {
    explainCalls += 1;
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ code: "limit_reached", message: "limit", retryable: false }),
    });
  });
  await submitSampleToResult(page);
  await expect(page.getByText("Estimated saving: 45 kWh and ₹292.50 on the next bill")).toBeVisible();

  // Change only the savings input: fallback must not be used.
  await page.locator("#savings-hours").fill("2");
  await expect(page.getByText("Estimated saving: 90 kWh and ₹585.00 on the next bill")).toBeVisible();
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("Today's explanation limit was reached. The numbers above still work.")).toBeVisible();
  await expect(page.getByText("Saved sample explanation", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Sample bills: current charges rose/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try explaining again" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  expect(explainCalls).toBe(1);

  // Change a bill value: fallback must not be used either.
  await page.getByRole("button", { name: "Edit numbers" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await page.getByRole("button", { name: "Edit numbers" }).click();
  await page.locator("#old-units").fill("210");
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  await expect(page.getByText("Estimated saving: 45 kWh and ₹292.50 on the next bill")).toBeVisible();
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("Today's explanation limit was reached. The numbers above still work.")).toBeVisible();
  await expect(page.getByText("Saved sample explanation", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try explaining again" })).toBeVisible();
  expect(explainCalls).toBe(2);
});

test("older bill is shown first when two bills are entered in reverse date order", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await page.getByRole("button", { name: "Type the numbers instead" }).click();
  await fillBill(page, "old", NEW_BILL);
  await fillBill(page, "new", OLD_BILL);
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  await expect(page.getByText("Older bill current charges")).toBeVisible();
  await expect(page.getByText("₹1,300.00")).toBeVisible();
  await expect(page.getByText("₹1,913.50")).toBeVisible();
  // Savings uses the newer bill's rate even though it was typed in the first card.
  await expect(page.getByText("Estimated saving: 45 kWh and ₹292.50 on the next bill")).toBeVisible();
});

test("typed entry leads when upload is skipped, validates, retries explain and speech", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /English/ }).click();
  await page.getByRole("button", { name: "Add my two bills" }).click();
  await expect(page.getByRole("heading", { name: "Add two bills from the same connection" })).toBeVisible();
  await page.getByRole("button", { name: "Type the numbers instead" }).click();
  await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
  await expect(page.getByText("Choose the bill file again")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Read this bill as text" })).toHaveCount(0);

  // Blank typed entry is highlighted.
  await expect(page.getByText("Missing - please enter").first()).toBeVisible();
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByText("Please fix the marked fields.")).toBeVisible();

  const oldBill = {
    periodStart: "2026-01-01", periodEnd: "2026-03-01", billingDays: 60, units: 200,
    energyPaise: 100000, fuelPaise: 10000, dutyPaise: 10000, fixedPaise: 10000, otherPaise: 0,
    arrearsPaise: 0, creditsPaise: 0, totalPaise: 130000, connectionKey: null,
  };
  const newBill = {
    periodStart: "2026-03-03", periodEnd: "2026-05-04", billingDays: 62, units: 279,
    energyPaise: 151350, fuelPaise: 15000, dutyPaise: 15000, fixedPaise: 10000, otherPaise: 0,
    arrearsPaise: 25000, creditsPaise: 3000, totalPaise: 191350, connectionKey: null,
  };
  const money = (paise: number) => (paise / 100).toFixed(2);
  for (const [prefix, bill] of [["old", oldBill], ["new", newBill]] as const) {
    await page.locator(`#${prefix}-periodStart`).fill(bill.periodStart);
    await page.locator(`#${prefix}-periodEnd`).fill(bill.periodEnd);
    await page.locator(`#${prefix}-billingDays`).fill(String(bill.billingDays));
    await page.locator(`#${prefix}-units`).fill(String(bill.units));
    await page.locator(`#${prefix}-energy`).fill(money(bill.energyPaise));
    await page.locator(`#${prefix}-fuel`).fill(money(bill.fuelPaise));
    await page.locator(`#${prefix}-duty`).fill(money(bill.dutyPaise));
    await page.locator(`#${prefix}-fixed`).fill(money(bill.fixedPaise));
    await page.locator(`#${prefix}-other`).fill(money(bill.otherPaise));
    await page.locator(`#${prefix}-arrears`).fill(money(bill.arrearsPaise));
    await page.locator(`#${prefix}-credits`).fill(money(bill.creditsPaise));
    await page.locator(`#${prefix}-total`).fill(money(bill.totalPaise));
  }

  // Invalid money and zero units/overlap are caught.
  await page.locator("#old-energy").fill("12.345");
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByText("Enter rupees like 1813.50 (up to 2 decimals).")).toBeVisible();
  await page.locator("#old-energy").fill("1000.00");
  await page.locator("#old-units").fill("0");
  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByText("Units and billing days must be more than zero.")).toBeVisible();
  await page.locator("#old-units").fill("200");

  await page.getByRole("button", { name: "Compare these bills" }).click();
  await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  const separateSection = page.locator("section", { hasText: "Arrears and credits (shown separately)" });
  await expect(separateSection.getByText("₹250.00")).toBeVisible();
  await expect(separateSection.getByText("₹30.00")).toBeVisible();

  let explainCalls = 0;
  await page.route("**/api/explain", async (route) => {
    explainCalls += 1;
    if (explainCalls === 1) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ code: "provider_error", message: "down", retryable: true }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ text: "Typed explanation text.", source: "template", speechToken: "tok-typed" }),
      });
    }
  });

  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText("The explanation service is not responding right now.")).toBeVisible();
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
  await page.getByRole("button", { name: "Try explaining again" }).click();
  await expect(page.getByText("Typed explanation text.")).toBeVisible();
  await expect(page.getByText("Fixed template")).toBeVisible();
  expect(explainCalls).toBe(2);

  let speechCalls = 0;
  await page.route("**/api/speech", async (route) => {
    speechCalls += 1;
    if (speechCalls === 1) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ code: "provider_error", message: "down", retryable: true }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "audio/wav",
        body: Buffer.from("RIFF0000WAVEfmt "),
      });
    }
  });

  await page.getByRole("button", { name: "Listen", exact: true }).click();
  await expect(page.getByText("Audio could not be played. The text stays here.")).toBeVisible();
  await expect(page.getByText("Typed explanation text.")).toBeVisible();
  await page.getByRole("button", { name: "Try audio again" }).click();
  await expect(page.locator("audio")).toBeVisible();
  await expect(page.getByText("Typed explanation text.")).toBeVisible();
  expect(speechCalls).toBe(2);
});
