# Simpler steps and clearer result Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the existing 11-language, two-bill flow easier to follow, and put a one-sentence conclusion on the result for electricity and piped gas.

**Architecture:** Keep `compareBills` and the contract unchanged. UI copy and layout change in the existing step components. The conclusion is assembled in the browser from the already calculated `CompareResult` and the existing cause labels. No new languages, no tariff slabs, no one-bill calculator.

**Tech Stack:** Next.js App Router, TypeScript, existing i18n dictionaries, Vitest, Playwright.

**Spec:** Owner chose Option A on 28 Dec 2026: keep 11 languages and two-bill math; simplify steps, UI, and the result conclusion. Binding product rules remain `docs/PLAN.md` and `docs/CONTRACT.md`.

## Global Constraints

- Build only what the plan lists. No accounts, budgets, expense logging, charts or extra services.
- AI reads bills and words explanations. Plain code in lib/calc does every calculation. The user confirms every extracted number.
- Money is integer paise. Never use rupee floats for money.
- Do not change docs/CONTRACT.md or lib/contracts.ts alone. Propose the change and wait.
- Never invent a tariff, test result, accuracy figure or live response.
- Keep all 11 current languages: bn-IN, en-IN, gu-IN, hi-IN, kn-IN, ml-IN, mr-IN, od-IN, pa-IN, ta-IN, te-IN.
- Keep two-bill comparison. Do not add official slab rates or a one-bill recalculation.
- Keep electricity and piped gas (PNG). Do not add LPG or other bill types.
- Keep the confirm screen. Every extracted number stays editable.
- Label sample data as sample data.
- Do not call Sarvam from unit or browser tests.
- Work on branch `feat/simpler-steps`. Do not push, merge, or force-push unless the owner asks.
- Start from the current working tree. Keep the uncommitted visual restyle already on `feat/bill-payment-wording` unless it blocks a step.
- Before saying a task is done, run lint, typecheck, tests and build, and paste the real results.

## Review Focus

- Sample demo still finishes with no `/api/` calls, and the result still shows `+₹613.50` with causes `daily_use`, `average_rate`, `longer_period`.
- Gas result still never shows `kWh` or electricity wording, including the new conclusion sentence.
- A falling bill still shows a conclusion that names the biggest cause, using the absolute change.
- Language picker still offers all 11 languages and still shows one review notice for non-English copy.
- Typed entry and upload still reach confirm; the confirm screen still exposes every bill field.

## File map

- Modify: `lib/i18n/en.ts`, `lib/i18n/gu.ts`, `lib/i18n/hi.ts` — hand-authored copy for new keys and clearer step labels.
- Modify: `lib/i18n/bn.ts`, `kn.ts`, `ml.ts`, `mr.ts`, `od.ts`, `pa.ts`, `ta.ts`, `te.ts` — same keys, drafted meaning, still `needs-review-by-speaker`.
- Modify: `components/ResultStep.tsx` — conclusion sentence; result order becomes conclusion, causes, arrears, listen, savings or gas note, voice.
- Modify: `components/LanguageStep.tsx` — keep 11 languages; move the review badge off every row.
- Modify: `components/HomeStep.tsx` — one primary start action; remove the inner 01/02/03 numbers that compete with the step rail.
- Modify: `components/Flow.tsx` — only if step-rail labels need a wrapping tweak after the longer names.
- Modify: `components/ConfirmStep.tsx`, `components/BillEditor.tsx` — group fields into “Period and use” and “Charges”; do not hide fields.
- Modify: `components/UploadStep.tsx` — keep older-then-newer order; make the next action obvious when both bills are ready.
- Modify: `tests/e2e/sample-flow.e2e.ts`, `tests/e2e/gas-flow.e2e.ts`, `tests/e2e/screenshots.e2e.ts`, `tests/gas-wording.test.ts`.
- Create: `tests/result-conclusion.test.ts` — conclusion text from sample compare results.
- Create: `lib/client/conclusion.ts` — `conclusionText(...)`.
- Do not modify: `lib/calc/index.ts`, `lib/contracts.ts`, `docs/CONTRACT.md`, Sarvam clients, API routes.

---

### Task 1: Result conclusion from calculated facts

**Files:**
- Create: `lib/client/conclusion.ts`
- Create: `tests/result-conclusion.test.ts`
- Modify: `lib/i18n/en.ts`, `lib/i18n/gu.ts`, `lib/i18n/hi.ts`, and the other eight dictionaries
- Modify: `components/ResultStep.tsx`
- Modify: `tests/e2e/sample-flow.e2e.ts`
- Modify: `tests/e2e/gas-flow.e2e.ts`
- Modify: `tests/gas-wording.test.ts`

**Interfaces:**
- Consumes: `CompareResult` from `@/lib/contracts`; `makeT` / `TFunction` from `@/lib/i18n`; `formatPaise` from `@/lib/client/format`; `CAUSE_LABEL_KEYS` already in `ResultStep.tsx`
- Produces: `conclusionText(t: TFunction, result: Extract<CompareResult, { ok: true }>, causeLabel: (kind: ChangeKind) => string): string`

- [ ] **Step 1: Write the failing unit test**

```ts
import { expect, it } from "vitest";
import { compareBills } from "../lib/calc";
import { conclusionText } from "../lib/client/conclusion";
import { makeT } from "../lib/i18n";
import { SAMPLE_NEW, SAMPLE_OLD } from "../lib/client/sample";

it("names the sample rise and the biggest cause", () => {
  const result = compareBills(SAMPLE_OLD, SAMPLE_NEW);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const t = makeT("en-IN");
  expect(conclusionText(t, result, (kind) => t(
    kind === "daily_use" ? "causeDailyUse"
      : kind === "average_rate" ? "causeAverageRate"
      : kind === "longer_period" ? "causeLongerPeriod"
      : kind === "fixed" ? "causeFixed"
      : kind === "other" ? "causeOther"
      : "causeRounding",
  ))).toBe("Conclusion: current charges went up by ₹613.50. The biggest cause was Higher daily use.");
});
```

- [ ] **Step 2: Run the unit test and confirm it fails**

Run: `npx vitest run tests/result-conclusion.test.ts`
Expected: FAIL because `lib/client/conclusion.ts` does not exist.

- [ ] **Step 3: Add the conclusion keys and `conclusionText`**

Add these English strings to `lib/i18n/en.ts`:

```ts
conclusionRise: "Conclusion: current charges went up by {amount}. The biggest cause was {cause}.",
conclusionFall: "Conclusion: current charges went down by {amount}. The biggest cause was {cause}.",
conclusionSame: "Conclusion: current charges did not change.",
```

Add these Gujarati strings to `lib/i18n/gu.ts`:

```ts
conclusionRise: "નિષ્કર્ષ: ચાલુ ચાર્જ {amount} વધ્યા. સૌથી મોટું કારણ {cause} હતું.",
conclusionFall: "નિષ્કર્ષ: ચાલુ ચાર્જ {amount} ઘટ્યા. સૌથી મોટું કારણ {cause} હતું.",
conclusionSame: "નિષ્કર્ષ: ચાલુ ચાર્જ બદલાયા નથી.",
```

Add these Hindi strings to `lib/i18n/hi.ts`:

```ts
conclusionRise: "निष्कर्ष: मौजूदा शुल्क {amount} बढ़े। सबसे बड़ा कारण {cause} था।",
conclusionFall: "निष्कर्ष: मौजूदा शुल्क {amount} घटे। सबसे बड़ा कारण {cause} था।",
conclusionSame: "निष्कर्ष: मौजूदा शुल्क नहीं बदले।",
```

Add the same three keys to the other eight dictionaries. Keep `{amount}` and `{cause}`. Do not use the words electricity or kWh in these three strings, because gas uses the same keys. Do not call Sarvam Translate.

Implement `conclusionText` in `lib/client/conclusion.ts`:

- If `result.changePaise === 0`, return `t("conclusionSame")`.
- Otherwise take the first part in `result.parts` whose `amountPaise !== 0`. `compareBills` already sorts by absolute amount.
- Use `formatPaise(Math.abs(result.changePaise))` for `{amount}`.
- Use `causeLabel(part.kind)` for `{cause}`.
- Rise uses `conclusionRise`. Fall uses `conclusionFall`.

In `ResultStep.tsx`, render the conclusion under the existing headline, with `data-testid="result-conclusion"`.

- [ ] **Step 4: Extend the sample and gas browser tests**

In `tests/e2e/sample-flow.e2e.ts`, after the total-change assertion, add:

```ts
await expect(page.getByTestId("result-conclusion")).toHaveText(
  "Conclusion: current charges went up by ₹613.50. The biggest cause was Higher daily use.",
);
```

In `tests/e2e/gas-flow.e2e.ts`, after `+₹315.00`, add:

```ts
await expect(page.getByTestId("result-conclusion")).toContainText("₹315.00");
await expect(page.locator("main")).not.toContainText(/kWh|electricity/i);
```

In `tests/gas-wording.test.ts`, add `conclusion` to the `shown` key regex so gas conclusion copy is checked for electricity/kWh leakage.

- [ ] **Step 5: Run the unit and sample tests**

Run: `npx vitest run tests/result-conclusion.test.ts tests/gas-wording.test.ts tests/calc.test.ts`
Expected: PASS

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/sample-flow.e2e.ts tests/e2e/gas-flow.e2e.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add lib/client/conclusion.ts tests/result-conclusion.test.ts lib/i18n components/ResultStep.tsx tests/e2e/sample-flow.e2e.ts tests/e2e/gas-flow.e2e.ts tests/gas-wording.test.ts
git commit -m "feat: show a one-sentence result conclusion from calculated causes"
```

---

### Task 2: Clearer language list and step names

**Files:**
- Modify: `components/LanguageStep.tsx`
- Modify: `lib/i18n/en.ts`, `gu.ts`, `hi.ts`, and the other eight dictionaries
- Modify: `tests/e2e/screenshots.e2e.ts`
- Modify: `tests/e2e/sample-flow.e2e.ts`

**Interfaces:**
- Consumes: `LANGUAGES` from `@/lib/i18n`
- Produces: language buttons still named by English label (`English`, `Gujarati`, …) so `chooseLanguage` keeps working

- [ ] **Step 1: Write the failing browser assertions**

In `tests/e2e/screenshots.e2e.ts`, replace the badge count assertion with:

```ts
await expect(page.getByRole("button", { name: /English/ })).toBeVisible();
await expect(page.getByRole("button", { name: /ગુજરાતી/ })).toBeVisible();
await expect(page.getByRole("button", { name: /தமிழ்/ })).toBeVisible();
await expect(page.getByText("Needs review by a speaker")).toHaveCount(0);
await expect(page.getByText("Translations other than English need review by a speaker before release.")).toBeVisible();
```

In `tests/e2e/sample-flow.e2e.ts`, after choosing English, add:

```ts
await expect(page.getByText("Add bills")).toBeVisible();
await expect(page.getByText("Check numbers")).toBeVisible();
await expect(page.getByText("Why it changed")).toBeVisible();
```

- [ ] **Step 2: Run the two browser files and confirm they fail**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/screenshots.e2e.ts tests/e2e/sample-flow.e2e.ts`
Expected: FAIL on the badge count and the new step labels.

- [ ] **Step 3: Update copy and the language list**

English step labels:

```ts
stepStart: "Start",
stepUpload: "Add bills",
stepConfirm: "Check numbers",
stepResult: "Why it changed",
```

Gujarati:

```ts
stepUpload: "બિલ ઉમેરો",
stepConfirm: "નંબર ચકાસો",
stepResult: "ફેરફાર કેમ થયો",
```

Hindi:

```ts
stepUpload: "बिल जोड़ें",
stepConfirm: "नंबर जाँचें",
stepResult: "बदलाव क्यों हुआ",
```

Update the other eight dictionaries with the same meaning. Keep the 11 language buttons. In `LanguageStep.tsx`, stop rendering the per-row `languageNeedsReview` badge. Keep the footer `translationReview` sentence.

- [ ] **Step 4: Re-run the two browser files**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/screenshots.e2e.ts tests/e2e/sample-flow.e2e.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/LanguageStep.tsx lib/i18n tests/e2e/screenshots.e2e.ts tests/e2e/sample-flow.e2e.ts
git commit -m "feat: clearer step names and a quieter language list"
```

---

### Task 3: Home, upload, and confirm with one next action

**Files:**
- Modify: `components/HomeStep.tsx`
- Modify: `components/UploadStep.tsx`
- Modify: `components/BillEditor.tsx`
- Modify: `lib/i18n/en.ts`, `gu.ts`, `hi.ts`, and the other eight dictionaries
- Modify: `lib/i18n/gas.ts`, `lib/i18n/gas-en.ts`, `lib/i18n/gas-drafted.ts` if a new confirm heading would otherwise say electricity on gas screens
- Modify: `tests/e2e/sample-flow.e2e.ts`
- Modify: `tests/e2e/corrections.e2e.ts`

**Interfaces:**
- Consumes: existing `HomeStep` callbacks `onTrySample`, `onAddBills`, `onGasBills`, `onGasUpload`
- Produces: the same four callbacks; button names `Try the sample bills`, `Add my two bills`, `Upload my gas bills`, and `Compare my gas bills` stay unchanged so existing helpers keep working

- [ ] **Step 1: Write the failing home and confirm assertions**

In `tests/e2e/sample-flow.e2e.ts`, after the home heading assertion, add:

```ts
await expect(page.getByRole("button", { name: "Try the sample bills" })).toBeVisible();
await expect(page.getByRole("button", { name: "Add my two bills" })).toBeVisible();
await expect(page.getByText("01")).toHaveCount(0);
await expect(page.getByText("Start with the sample, or add two bills from the same connection.")).toBeVisible();
```

After opening sample confirm, add:

```ts
await expect(page.getByRole("heading", { name: "Check every number" })).toBeVisible();
```

In `tests/e2e/corrections.e2e.ts`, after typed confirm opens, add:

```ts
await expect(page.getByText("Period and use")).toBeVisible();
await expect(page.getByText("Charges")).toBeVisible();
await expect(page.locator("input[id^='old-'], input[id^='new-']")).toHaveCount(24);
```

- [ ] **Step 2: Run those browser files and confirm they fail**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/sample-flow.e2e.ts tests/e2e/corrections.e2e.ts`
Expected: FAIL on the new home lead sentence and the confirm group headings.

- [ ] **Step 3: Implement the simpler screens**

Add English keys:

```ts
homeLead: "Start with the sample, or add two bills from the same connection.",
confirmGroupPeriod: "Period and use",
confirmGroupCharges: "Charges",
```

Gujarati:

```ts
homeLead: "પહેલાં નમૂના બિલ જુઓ, અથવા એક જ કનેક્શનનાં બે બિલ ઉમેરો.",
confirmGroupPeriod: "અવધિ અને વપરાશ",
confirmGroupCharges: "ચાર્જ",
```

Hindi:

```ts
homeLead: "पहले नमूना बिल आज़माएँ, या एक ही कनेक्शन के दो बिल जोड़ें।",
confirmGroupPeriod: "अवधि और इस्तेमाल",
confirmGroupCharges: "शुल्क",
```

Add the same keys to the other eight dictionaries.

In `HomeStep.tsx`:
- Show `homeLead` under the existing subtitle.
- Keep sample as the first and visually primary action.
- Keep electricity upload and both gas actions.
- Remove the inner `01` / `02` / `03` index tabs.

In `BillEditor.tsx`:
- Render period start, period end, billing days, and units under `confirmGroupPeriod`.
- Render the money fields under `confirmGroupCharges`.
- Keep all 12 fields per bill, including optional total.

In `UploadStep.tsx`:
- Keep older bill then newer bill.
- Keep Continue disabled until both bills are ready.
- Keep typed entry available.

- [ ] **Step 4: Re-run the browser files**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/sample-flow.e2e.ts tests/e2e/corrections.e2e.ts tests/e2e/gas-flow.e2e.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/HomeStep.tsx components/UploadStep.tsx components/BillEditor.tsx lib/i18n tests/e2e/sample-flow.e2e.ts tests/e2e/corrections.e2e.ts
git commit -m "feat: simplify home, upload, and confirm around one next action"
```

---

### Task 4: Result order and full gates

**Files:**
- Modify: `components/ResultStep.tsx`
- Modify: `tests/e2e/sample-flow.e2e.ts`
- Modify: `README.md` only if the how-it-works list no longer matches the screens
- Modify: `docs/EVALUATION.md` with the real gate results from this task

**Interfaces:**
- Consumes: `conclusionText` from Task 1; existing `ListenPanel`, `SavingsPlanner`, `VoiceQuestion`
- Produces: result section order `result-conclusion`, causes, arrears, listen, savings or gas note, voice

- [ ] **Step 1: Write the failing order assertion**

In `tests/e2e/sample-flow.e2e.ts`, after the sample result loads, add:

```ts
const order = await page.locator("main").evaluate((main) => {
  const ids = ["result-conclusion", "causes", "listen-panel", "savings-planner", "voice-question"];
  return ids.map((id) => {
    const node = id === "causes" ? main.querySelector('[data-testid="causes"]') : main.querySelector(`[data-testid="${id}"]`);
    return node ? Array.from(main.querySelectorAll("*")).indexOf(node) : -1;
  });
});
expect(order.every((value, index) => value >= 0 && (index === 0 || value > order[index - 1]))).toBe(true);
```

Add `data-testid="listen-panel"` to `ListenPanel`’s outer card, `data-testid="savings-planner"` to `SavingsPlanner`’s outer card, and `data-testid="voice-question"` to `VoiceQuestion`’s outer card if those ids are missing.

- [ ] **Step 2: Run the sample browser test and confirm it fails**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/sample-flow.e2e.ts`
Expected: FAIL because listen currently comes after savings.

- [ ] **Step 3: Reorder `ResultStep.tsx`**

Render in this order:
1. Conclusion card, including `result-conclusion`
2. Causes
3. Arrears and credits
4. `ListenPanel`
5. `SavingsPlanner` for electricity, or the gas limit note
6. `VoiceQuestion`

Do not change savings math, explain requests, or speech-on-tap.

- [ ] **Step 4: Run the project gates**

Run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright test -c tests/e2e/playwright.config.ts
```

Expected: lint 0 errors, typecheck 0 errors, unit/API tests pass, build succeeds, browser tests pass. Record the real counts in `docs/EVALUATION.md`. Do not invent skipped-check results.

- [ ] **Step 5: Commit**

```bash
git add components/ResultStep.tsx components/ListenPanel.tsx components/SavingsPlanner.tsx components/VoiceQuestion.tsx tests/e2e/sample-flow.e2e.ts README.md docs/EVALUATION.md
git commit -m "feat: put listen before savings and record the simpler-flow gates"
```

---

## Self-review

1. Spec coverage: 11 languages stay; two-bill math stays; steps get clearer names; home/confirm/result get simpler; electricity and gas both get a conclusion. Tariff slabs, extra languages, and new bill types are out, matching Option A.
2. Step scan: each step names the file, the assertion or the exact copy, and the command.
3. Type consistency: `conclusionText` uses `CompareResult` and `ChangeKind` from the existing contract.
4. Review Focus items are pinned in Tasks 1–4.
5. Proportion: four tasks, no calc or contract rewrite.
