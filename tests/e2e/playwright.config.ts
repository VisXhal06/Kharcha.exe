import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

function findInstalledChromium(): string | undefined {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "ms-playwright") : undefined,
    path.join(os.homedir(), ".cache", "ms-playwright"),
  ].filter((root): root is string => Boolean(root));
  const candidates: string[] = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root)) {
      if (entry.startsWith("chromium_headless_shell-")) {
        candidates.push(path.join(root, entry, "chrome-headless-shell-win64", "chrome-headless-shell.exe"));
        candidates.push(path.join(root, entry, "chrome-headless-shell-linux64", "chrome-headless-shell"));
      } else if (entry.startsWith("chromium-")) {
        candidates.push(path.join(root, entry, "chrome-win64", "chrome.exe"));
        candidates.push(path.join(root, entry, "chrome-linux64", "chrome"));
      }
    }
  }
  return candidates.filter((candidate) => fs.existsSync(candidate)).sort().reverse()[0];
}

const fallbackExecutable = findInstalledChromium();

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  outputDir: "../../test-results/e2e",
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    launchOptions: fallbackExecutable ? { executablePath: fallbackExecutable } : undefined,
  },
  webServer: {
    command: "npm run dev -- --port 3100",
    url: "http://localhost:3100/api/health",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
