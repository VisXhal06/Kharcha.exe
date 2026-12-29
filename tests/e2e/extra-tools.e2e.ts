import { expect, test, type Page } from "@playwright/test";
import { mockExplain, silentWav, submitSampleToResult } from "./helpers";

// Every /api/ request is mocked or aborted. No request reaches Sarvam.
const explanation = "Your current charges rose by ₹613.50. Higher daily use was the biggest cause.";
const down = { code: "provider_error", message: "down", retryable: true };

async function openExtraTools(page: Page, helper: boolean) {
  const calls: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/")) calls.push(`${request.method()} ${pathname}`);
  });
  await page.route("**/api/**", (route) => route.abort());
  await mockExplain(page, { text: explanation });
  await page.route("**/api/cowork", (route) => route.fulfill({ json: { configured: helper } }));
  await submitSampleToResult(page);
  await page.getByRole("button", { name: "Explain this result" }).click();
  await expect(page.getByText(explanation)).toBeVisible();
  expect(calls).toEqual(["POST /api/explain"]);
  const config = page.waitForResponse("**/api/cowork");
  await page.getByRole("button", { name: "More ways to use this result" }).click();
  await config;
  const tools = page.getByTestId("extra-tools");
  await expect(tools).toBeVisible();
  return tools;
}

test("extra tools translate, dub and write a family note, with the helper hidden", async ({ page }) => {
  const tools = await openExtraTools(page, false);
  await expect(tools.getByLabel("Ask the bill helper")).toHaveCount(0);
  await expect(tools.getByRole("button", { name: "Ask helper" })).toHaveCount(0);
  await expect(tools.getByRole("button", { name: "Start voice agent" })).toHaveCount(0);

  let translateBody: unknown;
  await page.route("**/api/translate", (route) => {
    translateBody = route.request().postDataJSON();
    return route.fulfill({ json: { text: "आपके चालू शुल्क ₹613.50 बढ़े।", language: "hi-IN", speechToken: "t2" } });
  });
  await tools.getByLabel("Translate the explanation into").selectOption("hi-IN");
  await tools.getByRole("button", { name: "Translate with Mayura" }).click();
  await expect(tools.getByText("आपके चालू शुल्क ₹613.50 बढ़े।")).toBeVisible();
  expect(translateBody).toEqual({ text: explanation, language: "en-IN", target: "hi-IN", speechToken: "speech-token-1" });

  await expect(tools.getByText("It uses more credits.")).toBeVisible();
  await page.route("**/api/dub", (route) => route.fulfill({ status: 202, json: { token: "dub-1", pollAfterMs: 10 } }));
  let polls = 0;
  await page.route("**/api/dub/*", (route) => {
    polls += 1;
    return polls === 1
      ? route.fulfill({ json: { status: "failed", error: down } })
      : route.fulfill({ contentType: "audio/wav", body: silentWav() });
  });
  const dub = tools.getByRole("button", { name: "Dub the spoken explanation" });
  await dub.click();
  await expect(tools.getByText("That extra tool could not finish. The numbers above still work.")).toBeVisible();
  expect(polls).toBe(1);
  await dub.click();
  await expect(tools.getByLabel("Dubbed explanation audio")).toBeVisible();

  let noteBody: unknown;
  await page.route("**/api/share-note", (route) => {
    noteBody = route.request().postDataJSON();
    return route.fulfill({ json: { text: "Mocked family note: ₹613.50.", source: "template" } });
  });
  await tools.getByRole("button", { name: "Write a family note" }).click();
  await expect(tools.getByText("Mocked family note: ₹613.50.")).toBeVisible();
  await expect(tools.getByText("Fixed template")).toBeVisible();
  expect(noteBody).toMatchObject({ language: "en-IN", utility: "electricity", oldBill: { units: 200 } });
  await expect(page.getByTestId("total-change")).toHaveText("+₹613.50");
});

test("a configured bill helper discloses Sarvam and shows checked answers or an error", async ({ page }) => {
  const tools = await openExtraTools(page, true);
  await expect(tools.getByText(/Your typed question and the calculated figures are sent to the Sarvam AI service/)).toBeVisible();
  const ask = tools.getByRole("button", { name: "Ask helper" });
  await expect(ask).toBeDisabled();
  await tools.getByLabel("Ask the bill helper").fill("Why did it rise?");

  let asked: unknown;
  await page.route("**/api/cowork", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true } });
    const first = asked === undefined;
    asked = route.request().postDataJSON();
    return first
      ? route.fulfill({ status: 502, json: down })
      : route.fulfill({ json: { text: "Mocked helper answer: ₹613.50.", source: "model" } });
  });
  await ask.click();
  await expect(tools.getByText("That extra tool could not finish. The numbers above still work.")).toBeVisible();
  await ask.click();
  await expect(tools.getByText("Mocked helper answer: ₹613.50.")).toBeVisible();
  await expect(tools.getByText("Explanation by AI")).toBeVisible();
  expect(asked).toMatchObject({ question: "Why did it rise?", context: { language: "en-IN" } });
});
