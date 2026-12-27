import { expect, test } from "@playwright/test";
import { mockSpeech, submitSampleToResult } from "./helpers";

test("blocked microphone still lets tapped questions answer and be spoken", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          throw new DOMException("Permission denied", "NotAllowedError");
        },
      },
    });
  });

  const askBodies: string[] = [];
  await page.route("**/api/ask", async (route) => {
    askBodies.push(route.request().postDataBuffer()?.toString("latin1") ?? "");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        transcript: null,
        intent: "biggest_cause",
        text: "Higher daily use was the biggest cause (₹434.00).",
        source: "model",
        speechToken: "voice-token-1",
      }),
    });
  });
  const speechRequests: unknown[] = [];
  await mockSpeech(page, (body) => speechRequests.push(body));

  await submitSampleToResult(page);
  const voice = page.getByTestId("voice-question");
  await expect(voice.getByRole("heading", { name: "Ask about your bill" })).toBeVisible();

  await voice.getByRole("button", { name: "Ask by voice (up to 20 seconds)" }).click();
  await expect(voice.getByText("Microphone access was blocked. Tap a question below instead.")).toBeVisible();
  expect(askBodies).toHaveLength(0);

  await voice.getByRole("button", { name: "What was the biggest cause?" }).click();
  await expect(voice.getByText("Higher daily use was the biggest cause (₹434.00).")).toBeVisible();
  await expect(voice.getByText("You asked")).toHaveCount(0);
  await expect(voice.getByText("Explanation by AI")).toBeVisible();
  await expect(voice.locator("audio")).toHaveCount(0);
  expect(askBodies).toHaveLength(1);
  expect(askBodies[0]).toContain('name="context"');
  expect(askBodies[0]).toContain('name="intent"');
  expect(askBodies[0]).toContain("biggest_cause");
  expect(askBodies[0]).toContain('"language":"en-IN"');
  expect(askBodies[0]).toContain('"savings"');
  expect(askBodies[0]).not.toContain('name="audio"');
  expect(speechRequests).toHaveLength(0);

  await voice.getByRole("button", { name: "Listen to answer" }).click();
  await expect(voice.locator("audio")).toBeVisible();
  expect(speechRequests).toHaveLength(1);
  expect(speechRequests[0]).toMatchObject({
    text: "Higher daily use was the biggest cause (₹434.00).",
    language: "en-IN",
    speechToken: "voice-token-1",
  });
});

test("recorded voice question uploads audio, shows the transcript and speaks the answer", async ({ page }) => {
  await page.addInitScript(() => {
    const stream = { getTracks: () => [{ stop: () => {} }] };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => stream },
    });
    class FakeMediaRecorder {
      static isTypeSupported(type: string) {
        return type === "audio/webm;codecs=opus";
      }
      state: "inactive" | "recording" = "inactive";
      mimeType = "audio/webm;codecs=opus";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        if (this.state === "inactive") return;
        this.state = "inactive";
        this.ondataavailable?.({
          data: new Blob([new Uint8Array([26, 69, 223, 163])], { type: "audio/webm" }),
        });
        this.onstop?.();
      }
    }
    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      writable: true,
      value: FakeMediaRecorder,
    });
  });

  const askBodies: string[] = [];
  await page.route("**/api/ask", async (route) => {
    askBodies.push(route.request().postDataBuffer()?.toString("latin1") ?? "");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        transcript: "Why did my bill go up?",
        intent: "why_change",
        text: "Your bill rose by ₹613.50. Higher daily use was the biggest cause.",
        source: "model",
        speechToken: "voice-token-2",
      }),
    });
  });
  const speechRequests: unknown[] = [];
  await mockSpeech(page, (body) => speechRequests.push(body));

  await submitSampleToResult(page);
  const voice = page.getByTestId("voice-question");

  await voice.getByRole("button", { name: "Ask by voice (up to 20 seconds)" }).click();
  await expect(voice.getByRole("button", { name: "Stop and ask" })).toBeVisible();
  await expect(voice.getByText(/Recording\.\.\. \d+ of 20 seconds/)).toBeVisible();
  await voice.getByRole("button", { name: "Cancel" }).click();
  await expect(voice.getByRole("button", { name: "Ask by voice (up to 20 seconds)" })).toBeVisible();
  expect(askBodies).toHaveLength(0);

  await voice.getByRole("button", { name: "Ask by voice (up to 20 seconds)" }).click();
  await voice.getByRole("button", { name: "Stop and ask" }).click();

  await expect(voice.getByText("You asked")).toBeVisible();
  await expect(voice.getByText("Why did my bill go up?")).toBeVisible();
  await expect(voice.getByText("Your bill rose by ₹613.50. Higher daily use was the biggest cause.")).toBeVisible();
  await expect(voice.getByText("Explanation by AI")).toBeVisible();
  expect(askBodies).toHaveLength(1);
  expect(askBodies[0]).toContain('name="audio"');
  expect(askBodies[0]).toContain('filename="question.webm"');
  expect(askBodies[0]).toContain('name="durationMs"');
  expect(askBodies[0]).toContain('name="context"');
  expect(askBodies[0]).toContain('"language":"en-IN"');
  expect(askBodies[0]).not.toContain('name="intent"');
  expect(speechRequests).toHaveLength(0);

  await voice.getByRole("button", { name: "Listen to answer" }).click();
  await expect(voice.locator("audio")).toBeVisible();
  expect(speechRequests).toHaveLength(1);
  expect(speechRequests[0]).toMatchObject({
    text: "Your bill rose by ₹613.50. Higher daily use was the biggest cause.",
    language: "en-IN",
    speechToken: "voice-token-2",
  });
});
