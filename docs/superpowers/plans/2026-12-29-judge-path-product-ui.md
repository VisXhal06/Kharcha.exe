# Judge-path product UI fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the two-bill sample demo short for judges, hide unfinished Voice Agents, let Parse reuse the already uploaded bill files, and draft the new extra-tool strings for the eight remaining languages.

**Architecture:** Keep `compareBills`, `docs/CONTRACT.md` and `lib/contracts.ts` unchanged. Extra Sarvam tools stay on the result screen, collapsed until tapped. Voice Agents UI appears only when `/api/voice-agent` reports `configured: true`. Uploaded `File` objects stay in browser memory only. Dictionary drafting uses Sarvam Translate for the new keys only.

**Tech Stack:** Next.js App Router, TypeScript, existing i18n dictionaries, Vitest, Playwright.

**Spec:** Owner asked on 29 Dec 2026 to fix the advisor findings before submission. Binding product rules remain `docs/PLAN.md` and `docs/CONTRACT.md`. The comparison still uses two bills. AI reads and explains. Plain code calculates. The user confirms every number.

## Global Constraints

- Build only what this plan lists. No accounts, budgets, expense logging, charts or extra services.
- AI reads bills and words explanations. Plain code in lib/calc does every calculation. The user confirms every extracted number.
- Money is integer paise. Never use rupee floats for money.
- Do not change docs/CONTRACT.md or lib/contracts.ts.
- Never invent a tariff, test result, accuracy figure, live response or translation.
- Keep all 11 current languages: bn-IN, en-IN, gu-IN, hi-IN, kn-IN, ml-IN, mr-IN, od-IN, pa-IN, ta-IN, te-IN.
- Keep two-bill comparison. Do not add official slab rates or a one-bill recalculation.
- Keep electricity and piped gas (PNG). Do not add LPG or other bill types.
- Keep the confirm screen. Every extracted number stays editable.
- Label sample data as sample data.
- Do not call Sarvam from unit or browser tests.
- Work on branch `feat/sarvam-products`. Do not commit, push, merge, or force-push unless the owner asks.
- Never read, print or commit `.env.local` or `private-bills/`. Never log bill contents, names, addresses or consumer numbers.
- SARVAM_API_KEY stays on the server.
- Before saying a task is done, run lint, typecheck, tests and build, and paste the real results.

## Review Focus

- Sample demo still finishes with no `/api/` calls before Explain, and the result still shows `+₹613.50`.
- After Explain, Listen stays visible without opening extra tools.
- Unconfigured Voice Agents shows no start button and no “not configured” alert on the sample path.
- Sample confirm still hides Parse. Upload confirm can read the already chosen files without picking them again.
- Extra-tool labels in Bengali, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu are no longer the English source strings.

## File map

- Modify: `components/ExtraTools.tsx` — collapse by default; hide Voice Agents unless configured; fetch config only after the extra-tools section opens.
- Modify: `components/ListenPanel.tsx` only if ExtraTools props change.
- Modify: `components/UploadStep.tsx`, `components/Flow.tsx`, `components/ConfirmStep.tsx`, `components/ParseHelp.tsx` — keep uploaded files in memory and offer one-tap Parse.
- Modify: `lib/i18n/en.ts`, `hi.ts`, `gu.ts` if a collapse label is added; draft the same keys into the other eight dictionaries.
- Modify: `tests/e2e/sample-flow.e2e.ts` and add a focused unit or e2e check for collapsed extra tools.
- Do not modify: `lib/calc/`, `lib/contracts.ts`, `docs/CONTRACT.md`.
- Do not run the full `scripts/i18n/draft.ts` rewrite of every dictionary.

## Implementation scope contract

- Required: sample path stays short; extra tools collapsed; Voice Agents hidden unless configured; Parse can use the uploaded files; new extra-tool keys drafted for eight languages.
- Compatibility: two-bill math, confirm screen, 11 languages, existing routes.
- Unsupported: new Sarvam products, CONTRACT edits, live Voice Agents without dashboard IDs, committing or deploying.
- Alternative: typed entry if Parse fails; existing Listen and voice-question buttons if extra tools stay closed.

---

### Task 1: Collapse extra tools and hide unconfigured Voice Agents

**Files:**
- Modify: `components/ExtraTools.tsx`
- Modify: `lib/i18n/en.ts`, `lib/i18n/hi.ts`, `lib/i18n/gu.ts`
- Modify: `lib/i18n/bn.ts`, `kn.ts`, `ml.ts`, `mr.ts`, `od.ts`, `pa.ts`, `ta.ts`, `te.ts` with the English source for the new collapse keys only; Task 3 drafts them
- Modify: `tests/e2e/sample-flow.e2e.ts`

**Interfaces:**
- Consumes: existing ExtraTools props; `requestVoiceAgentConfig()`
- Produces: extra tools closed by default behind one disclosure button; Voice Agents block rendered only when `configured === true`

- [ ] **Step 1: Write the failing sample-flow assertion**

After Explain, assert:

```ts
await expect(page.getByRole("button", { name: "Listen", exact: true })).toBeVisible();
await expect(page.getByTestId("extra-tools")).toHaveCount(0);
await expect(page.getByRole("button", { name: "More ways to use this result" })).toBeVisible();
await expect(page.getByText("Voice agent is not configured on this server yet. The other tools still work.")).toHaveCount(0);
```

- [ ] **Step 2: Run the sample-flow test and confirm it fails**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/sample-flow.e2e.ts`
Expected: FAIL because extra tools currently render open after Explain.

- [ ] **Step 3: Collapse ExtraTools and hide unconfigured Voice Agents**

Add English key `extraToolsOpen`: `More ways to use this result`.
Hand-author Hindi and Gujarati for that key.
Keep ExtraTools unmounted until that button is tapped. Load ExtraTools with a lazy import so the Voice Agents SDK loader is not fetched on first page load.
Do not call `/api/voice-agent` until the section is open.
Render the Voice Agents block only when config is `configured: true`.
Do not show `voiceAgentMissing` on the judge path.

Measured baseline on local `next dev` port 3100, 29 Dec 2026: after Explain and before any extra-tool click, the sample path made 2 `GET /api/voice-agent` calls and rendered ExtraTools open. A 570-byte Voice Agents SDK loader was fetched on first page load. Sample confirm made 0 `/api/` calls.

- [ ] **Step 4: Re-run the sample-flow test**

Expected: PASS. Listen remains visible. Extra tools stay closed. No Voice Agents missing alert.

- [ ] **Step 5: Run unit tests**

Run: `npm test`
Expected: all current tests pass.

---

### Task 2: Reuse uploaded bill files for Parse

**Files:**
- Modify: `components/UploadStep.tsx`
- Modify: `components/Flow.tsx`
- Modify: `components/ConfirmStep.tsx`
- Modify: `components/ParseHelp.tsx`
- Modify: `lib/i18n/en.ts`, `hi.ts`, `gu.ts` and the eight drafted dictionaries for any new Parse button label
- Test: `tests/e2e/sample-flow.e2e.ts` still hides Parse on sample confirm

**Interfaces:**
- Consumes: uploaded `File` from the upload slot after `prepareBillFile`
- Produces: `ReadyBill` may include `file?: File`; ConfirmStep passes `oldFile` and `newFile` into ParseHelp; ParseHelp shows `Read this bill as text` when a file is present, and keeps the file picker as fallback

- [ ] **Step 1: Keep the prepared file on ReadyBill**

`ReadyBill` becomes `{ fields, evidence, fileName, file?: File }`.
Store the prepared file in memory only. Do not put file bytes in logs, URLs or session storage.

- [ ] **Step 2: Pass files through Flow to ConfirmStep**

Typed entry and sample confirm pass no files. ParseHelp then keeps the current file picker.

- [ ] **Step 3: One-tap Parse when a file is already present**

If `file` is set, show a button that starts Parse with that file. Keep `Choose the bill file again` as fallback.
Parsed text stays in the browser. Never log it.

- [ ] **Step 4: Sample confirm still has no Parse and no `/api/` calls**

Run: `npx playwright test -c tests/e2e/playwright.config.ts tests/e2e/sample-flow.e2e.ts`
Expected: PASS.

---

### Task 3: Draft extra-tool strings for the eight remaining languages

**Files:**
- Modify: `lib/i18n/bn.ts`, `kn.ts`, `ml.ts`, `mr.ts`, `od.ts`, `pa.ts`, `ta.ts`, `te.ts`
- Do not rewrite `lib/i18n/gas-drafted.ts` or `lib/sarvam/drafted.ts`
- Do not run the full dictionary rewrite in `scripts/i18n/draft.ts`

**Interfaces:**
- Consumes: English source strings for keys `extraToolsTitle` through `parseClear`, plus any new keys from Tasks 1 and 2
- Produces: drafted translations in the eight dictionaries, still marked `needs-review-by-speaker`

- [ ] **Step 1: Translate only the missing extra-tool and Parse keys with Sarvam Translate**

Use the existing `callTranslate` helper from `scripts/i18n/draft.ts`.
Do not invent translations. If a call fails, keep the English source and record the failure.
Never print the API key.

- [ ] **Step 2: Confirm every dictionary still has every English key**

Run: `npm test`
Expected: PASS.

---

### Task 4: Measure, then keep the sample result cheap

**Files:**
- Modify: `components/ExtraTools.tsx` only if measurement shows the closed section still loads the Voice Agents SDK or calls `/api/voice-agent`
- Record: `docs/EVALUATION.md`

**Interfaces:**
- Consumes: local app on port 3100
- Produces: a recorded baseline and after measurement for sample result network calls after Explain

- [ ] **Step 1: Measure sample result after Explain**

Budget: after Explain, before opening extra tools, the page makes 0 calls to `/api/voice-agent` and does not download `@sarvam/voice-agents-sdk`.

- [ ] **Step 2: Keep the change only if it meets the budget**

- [ ] **Step 3: Run lint, typecheck, tests and build**

Run: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
Expected: lint 0 errors, typecheck 0, tests pass, build success. Paste the real results into `docs/EVALUATION.md`. Do not invent numbers.
