import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { mockExplain, mockSpeech } from "./helpers";

const OUT_DIR = path.resolve("tests/e2e/screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: "360", width: 360, height: 800 },
  { name: "desktop", width: 1280, height: 900 },
];

for (const viewport of VIEWPORTS) {
  test(`screenshots at ${viewport.name === "360" ? "360px" : "desktop"}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Choose your language", level: 1 })).toBeVisible();
    await page.screenshot({ path: path.join(OUT_DIR, `${viewport.name}-language.png`), fullPage: true });

    await page.getByRole("button", { name: /English/ }).click();
    await expect(page.getByRole("heading", { name: "See why your electricity bill changed" })).toBeVisible();
    const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(homeOverflow).toBe(false);
    if (viewport.name === "360") {
      const clipped = await page.locator("nav[aria-label='Progress'] .step-chip span:last-child").evaluateAll((labels) =>
        labels.some((label) => label.scrollWidth > label.clientWidth + 1),
      );
      expect(clipped).toBe(false);
    }
    await page.screenshot({ path: path.join(OUT_DIR, `${viewport.name}-home.png`), fullPage: true });

    await page.getByRole("button", { name: "Try the sample bills" }).click();
    await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
    const confirmOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(confirmOverflow).toBe(false);
    await page.screenshot({ path: path.join(OUT_DIR, `${viewport.name}-confirm.png`), fullPage: true });

    await page.getByRole("button", { name: "Compare these bills" }).click();
    await expect(page.getByRole("heading", { name: "Why it changed" })).toBeVisible();
    const resultOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(resultOverflow).toBe(false);
    await page.screenshot({ path: path.join(OUT_DIR, `${viewport.name}-result.png`), fullPage: true });

    await mockExplain(page, {
      text: "Sample: current charges rose by ₹613.50. Higher daily use added ₹434.00, average cost per unit changed added ₹139.50, and a longer billing period added ₹40.00. One estimate: running a 1,500 W AC one hour less each day for 30 days could save about 45 kWh, or ₹292.50. This is an estimate, not a promise.",
    });
    await mockSpeech(page);
    await page.getByRole("button", { name: "Explain this result" }).click();
    await expect(page.getByText(/Sample: current charges rose by ₹613.50/)).toBeVisible();
    await page.getByRole("button", { name: "Listen", exact: true }).click();
    await expect(page.locator("audio")).toBeVisible();
    await expect(page.getByText(/Sample: current charges rose by ₹613.50/)).toBeVisible();
    const listenOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(listenOverflow).toBe(false);
    await page.screenshot({ path: path.join(OUT_DIR, `${viewport.name}-listen.png`), fullPage: true });
  });
}

test("Gujarati and Hindi screens show translation review notice", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /English/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /ગુજરાતી/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /தமிழ்/ })).toBeVisible();
  await expect(page.getByText("Needs review by a speaker")).toHaveCount(0);
  await expect(page.getByText("Translations other than English need review by a speaker before release.")).toBeVisible();
  await page.getByRole("button", { name: /ગુજરાતી/ }).click();
  await expect(page.getByRole("heading", { name: "તમારું વીજળીનું બિલ કેમ બદલાયું તે જુઓ" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "gu-IN");
  await expect(page.getByText("અંગ્રેજી સિવાયના બધા અનુવાદોની ભાષા જાણકાર દ્વારા સમીક્ષા બાકી છે.")).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: /हिंदी/ }).click();
  await expect(page.getByRole("heading", { name: "देखें आपका बिजली बिल क्यों बदला" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi-IN");
  await expect(page.getByText("अंग्रेज़ी के अलावा सभी अनुवादों की भाषा विशेषज्ञ से समीक्षा बाकी है।")).toBeVisible();
});
