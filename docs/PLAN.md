# Kharcha.exe build plan

## Status, 27 Dec 2026
- Built and joined on main: P0-1 to P0-6 (sample demo, upload, confirm, result, savings, text and speech in 11 languages), plus piped gas (PNG) by typed entry and upload.
- Tested only with synthetic bills, on one computer. Results are in EVALUATION.md.
- Not done: real bill test, review by speakers, test on a real phone.

### Change from the plan: we built before the real-bill gate
- Section 7 said to wait for real bill results before building upload, bill APIs or UI. No real bills were available on 26 Dec, so the UI and backend were built first, using synthetic bills.
- Gained: most of the 27 Dec work and the savings action are finished early.
- Risk: we still do not know if Extract reads real bills or phone photos. If it fails, typed entry leads and the upload screen must change.
- The gate still applies before we claim that bill reading works.

### Deployment, 26 Dec
- The owner chose to deploy before the real-bill gate. Live at https://kharcha-exe.vercel.app (Vercel project `kharcha-exe`, framework preset Next.js).
- Works live: the sample bills, typed entry for electricity and piped gas, comparison and the saved sample explanation.
- Switched on later on 26 Dec, after the owner added Redis and the Sarvam key: bill upload, live explanations and speech. The app refuses paid calls without Redis. We have not yet tested what happens live when the call limit is reached.
- GitHub is not connected to Vercel, so a push does not deploy by itself.

### Piped gas bills, added 26 Dec at the owner's request
- Why it fits: a piped gas (PNG) bill also has a period, a metered quantity and charges, so the same split works. LPG cylinders do not fit: there is no meter reading.
- Step 1, built 26 Dec: typed entry for two gas bills, units in SCM, the same comparison code, screens in three languages. No upload, sample or savings tip for gas yet.
- Step 2, built 26 Dec after the owner approved the contract change: `utility: "electricity" | "gas"` in ExplainRequest, so the text and speech say gas and SCM instead of electricity and kWh.
- Step 3 (this session): gas upload UI and backend — `POST /api/bills` accepts optional `utility` field, gas schema in Extract, gas labels/SCM/privacy copy in all 11 languages. No gas savings tip.
- Step 4, only after a real gas bill passes the smoke test: read gas bills with Extract, using a gas schema.
- No gas savings tip until we have a sourced way to estimate it. Never reuse the watts formula for gas.
- Electricity stays first: the real electricity bill test comes before step 4.

### 11 languages, added 27 Dec
- All 11 Sarvam languages supported: bn-IN, en-IN, gu-IN, hi-IN, kn-IN, ml-IN, mr-IN, od-IN, pa-IN, ta-IN, te-IN.
- English, Hindi and Gujarati dictionaries are hand-authored. Bengali, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu dictionaries are drafted with Sarvam Translate and need review by a speaker before release.
- Gas wording is hand-authored for en/gu/hi and drafted for the other 8 languages. All non-English dictionaries are marked `needs-review-by-speaker`.
- TTS uses `bulbul:v4-flash` with one persona per language. Odia uses speaker ID `ipsita_or_customer` with `language_code: od-IN`.
- Sarvam Translate is dev-time only (`sarvam-translate:v1`, `mode: "formal"`), used by `scripts/i18n/draft.ts` to generate the 8 dictionaries, gas overrides and server copy.

### Voice questions, 27 Dec 2026
- P1 ask-by-voice built on branch `feat/voice-question` at 45dcf3d: POST /api/ask sends audio to Saaras v4, lets Prism pick one of four intents, then reuses the explanation and speech token. Four tap buttons do the same job if voice fails. Gas has no savings tip.
- Tested with mocks (155 unit/API, 21 browser), plus a live full `/api/ask` -> `/api/speech` check on a synthetic Gujarati clip and sample bills (HTTP 200, 7.4 s + 3.1 s, model answer, WAV). A real phone, real voice and real bill are still untested. Not merged or deployed.

## 1. Product
- Hackathon: Sarvam Year-End Hackathon, track "Save More Money". Hard cutoff 00:00 IST on 30 Dec; our target is 18:00 on 29 Dec.
- Question we answer: "Why did my bijli bill go up, and what will lower the next one?"
- User: an Indian household member who pays the electricity bill and prefers Gujarati, Hindi or English speech to reading it.
- Promise: AI reads and explains; plain code does every calculation; the user confirms every number.

## 2. Scope
- P0-1 Sample demo: one tap, two synthetic bills, no login, clearly labelled as sample data.
- P0-2 Upload two bills (PDF, JPEG or PNG) from the same connection. Typed entry is always available.
- P0-3 Confirm screen: every extracted number is editable; missing or low-confidence values are highlighted.
- P0-4 Result: the rupee change split into causes, with the biggest cause first.
- P0-5 Savings action: appliance, watts, quantity, fewer hours per day; shows estimated units and rupees.
- P0-6 Answer as text and speech in Gujarati, Hindi and English. Audio plays only on tap.
- P1, added 26 Dec: typed comparison of two piped gas bills (see Status).
- P1, in this order: ask by voice, highlight the source on the bill image, shareable summary.
- P2, only after reading the official tariff: slab position and full bill recalculation.
- Removed: expense logging, Spend Check, budgets, goals, savings log, general receipt audit, accounts, charts.

## 3. Calculation rules (pure functions, tested first)
- Money is integer paise. Units may be decimal. Round only final figures; show any leftover as "rounding".
- Fields per bill: period start, period end, billing days, units, energy charge, fuel charge, electricity duty, fixed charge, other current charges, arrears, credits, total payable.
- Compare current-period charges only. Show arrears, late fees and credits separately, never as higher usage.
- Usage-linked cost = energy + fuel + duty. Average rate = usage-linked cost / units. Daily use = units / days.
- Longer period = (new days - old days) x old daily use x old average rate.
- Higher daily use = new days x (new daily use - old daily use) x old average rate.
- Rate change = new units x (new average rate - old average rate). Label it "average cost per unit changed"; slabs can cause this, so do not say the tariff was raised.
- Fixed and other charges = new minus old. All parts must add up exactly to the total change.
- Test case: old bill 200 units, 60 days, Rs 1,200 usage-linked, Rs 100 fixed. New bill 279 units, 62 days, Rs 1,813.50 usage-linked, Rs 100 fixed. Rise Rs 613.50 = Rs 40.00 longer period + Rs 434.00 higher daily use + Rs 139.50 average rate.
- Savings: watts x quantity x fewer hours x days / 1000 = units; units x new average rate = rupees. Example: 1,500 W, 1 hour less, 30 days = 45 units, Rs 292.50 at Rs 6.50.
- Always call savings an estimate. Appliances such as ACs cycle on and off, so real use can be lower.
- Refuse to compare if units or days are zero or missing, periods overlap, or bills look like different connections. Handle a falling bill too.

## 4. Architecture
- One Next.js App Router app in TypeScript on Vercel, Node runtime, Tailwind and shadcn/ui, Zod, Vitest, Playwright.
- No FastAPI, proxy or Postgres. Bills and results stay in the browser session; our server does not store them. Sarvam does process them, so say that on the upload screen and check its retention terms.
- One small managed Redis store holds only call counters: a per-visitor cap and a global daily cap. Keep 25% of credits for judging.
- The server signs each Extract job ID so one visitor cannot read another visitor's bill.
- Compress photos in the browser; reject files over 4 MB, because Vercel limits request bodies to 4.5 MB.
- Routes: POST /api/bills (start extraction), GET /api/bills/[token] (status and fields), POST /api/explain, POST /api/speech, POST /api/ask (P1), GET /api/health. The calculation runs from the same shared code in browser and server.
- Folders: app/, components/, lib/calc/, lib/sarvam/, lib/i18n/, public/samples/, scripts/smoke/, tests/.

## 5. Sarvam use (checked against docs and with live calls on synthetic data, 26 Dec)
- Auth header `api-subscription-key`; the key stays on the server.
- Bills: Document AI Extract. POST /doc-ai/v1/job/extract with file and JSON Schema, poll /status every 5+ seconds, then GET /results. It returns confidence, page and normalized box per field. Basic mode Rs 1 per page, advanced Rs 2.50.
- Explanation: `sarvam-105b-conversations` on /v2/chat/completions, given only the calculated facts. If the reply contains a number not in those facts, use our fixed template in that language.
- Speech: `bulbul:v4-flash`, always set explicitly because the default is v3. Codes gu-IN, hi-IN, en-IN.
- Voice question (P1): `saaras:v4`, 20-second clips, then Prism picks one of: why did it rise, biggest cause, how to save, something else. Buttons do the same job if voice fails.
- Verified live: JSON-schema output on 105B, speech in all three languages, Extract on two clean synthetic bills.
- UNVERIFIED: Extract accuracy on real electricity bills, speech pricing, all Gujarat tariff figures.

## 6. Failure and safety rules
- Unreadable photo: ask for the PDF, then offer typed entry. Password-protected PDF: explain and offer typed entry.
- Speech fails: keep the text. Credits or cap reached: the sample demo still works from saved results labelled "saved sample".
- Treat bill text as data, never as instructions. Never log names, addresses, consumer numbers or bill contents.
- The public repo contains synthetic bills only.

## 7. Build order and gates (IST)
- 26 Dec: commit the project docs, scaffold the app, write calculation tests before implementing the calculations, and prepare the Extract smoke script. The owner then runs it on two consecutive bills, each as a PDF and a phone photo, and reports pass or fail for units, dates, charges and total. Wait for those results and the owner's go-ahead before starting upload, bill-processing APIs or UI work. (Changed on 26 Dec: see Status.)
- Gate: photos fail means PDF-first; both fail means typed entry leads, and we say so openly.
- 27 Dec: real bill test first, then fixes, language review, Redis, live on HTTPS and tested on a phone.
- 28 Dec: voice question, about 10 bills measured, 3 real users. Feature freeze in the evening.
- 29 Dec: fixes, README, 2-minute video, submit by 18:00.
- If late, cut in this order: shareable summary, image highlight, voice question. Never cut the confirm screen or tests.

## 8. Proof and submission
- Done means: a judge finishes the sample demo in under a minute without help, and the split always adds up to the exact difference.
- Record in EVALUATION.md: fields correct out of fields checked, bills completed, time per step, failures. Real counts only.
- Video: the problem, two bills, the confirm screen, spoken Gujarati answer, one savings action, how Sarvam is used.
- Judges decide 90% and the leaderboard 10%. Commit and post genuine progress daily. Final form details will appear in Discord #rules.

