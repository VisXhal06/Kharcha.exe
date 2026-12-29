# Features

Last verified: 29 Dec 2026.

Kharcha.exe answers: why did this electricity or piped-gas bill change, and what could lower the next electricity bill? AI reads bills and words explanations. Plain code in `lib/calc` does every calculation. The user confirms every extracted number. Money is integer paise.

The live site is https://kharcha-exe.vercel.app. GitHub is not connected to Vercel, so a push does not deploy.

| Feature | Where it lives |
|---|---|
| Language | First screen, 11 languages |
| Sample demo | Home, labelled sample bills |
| Electricity upload | One bill at a time, Older or Newer |
| Typed entry | Upload screen, or gas typed compare |
| Piped gas | Upload or typed compare, SCM, no savings |
| Confirm numbers | Editable fields before any comparison |
| Result split | One conclusion, then causes that add up |
| Explanation and speech | Explain, then Listen on tap |
| Savings estimate | Electricity Result only |
| Voice and tap questions | Four intents, 20-second clip |
| Extra tools | Collapsed until tapped |
| Call limits | Redis caps, sample fallback |

## Promise and limits

- Two bills from the same connection are compared. One bill is not enough.
- Sample data is labelled as sample data.
- Real electricity and gas bills have not been scored. See [EVALUATION.md](EVALUATION.md).
- English UI copy is hand-authored. Every other language is marked `needs-review-by-speaker`.
- There is no login, account, budget, expense log, chart, or savings log.
- LPG cylinders are out of scope. Piped gas (PNG) is in scope.
- There is no gas savings tip.

## Screen flow

The app is one page. After language, the steps are Start, Upload, Confirm, Result.

1. Choose a language.
2. Start with sample bills, upload two bills, or type the numbers.
3. Confirm or correct every field.
4. Read the split, listen, estimate savings, and ask a question.

Bills and results stay in the browser session. The server does not store them.

## 1. Language

The first screen lists 11 languages: Gujarati, Hindi, English, Bengali, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu.

The chosen language sets UI text, explanation language, and speech language. The header **Change language** button returns to this list and then back to the current step.

Gas screens swap electricity wording for piped-gas wording, including SCM instead of kWh.

## 2. Sample demo

Home shows two synthetic sample-bill previews, a **SAMPLE DATA** badge, and this privacy note: bills stay in the browser session, the server does not store them, and Sarvam processes uploaded bills to read them.

**Try the sample bills** loads two synthetic electricity bills from `lib/client/sample.ts`. The sample path skips upload and opens Confirm with a short summary. **Edit numbers** opens every field.

Sample figures match the worked example in [PLAN.md](PLAN.md):

| Bill | Period | Days | Units | Current charges | Total payable |
|---|---|---|---|---|---|
| Older | 1 Jan 2026 to 1 Mar 2026 | 60 | 200 kWh | Rs 1,300.00 | Rs 1,300.00 |
| Newer | 3 Mar 2026 to 4 May 2026 | 62 | 279 kWh | Rs 1,913.50 | Rs 1,913.50 |

The rise is Rs 613.50 = Rs 40.00 longer period + Rs 434.00 higher daily use + Rs 139.50 average rate.

The sample confirm screen makes no `/api/` call. Live explanation starts only when the user asks for it.

If Explain fails with a limit or provider error, and the bills plus default savings still match the sample, the app shows a saved sample explanation labelled as saved. Listen stays hidden on that fallback, because there is no speech token.

## 3. Electricity upload

**Add my two bills** opens Upload. Home also notes that typed entry is always available. The user picks **Older bill** or **Newer bill**, then adds one PDF, JPEG, or PNG at a time. Both slots stay in memory. Only the chosen slot is visible.

Photos are compressed in the browser to JPEG. Files over 4 MB are rejected. The server starts Document AI Extract and returns a signed job token. The browser polls until the fields are ready.

Continue stays disabled until both bills are ready. **Type the numbers instead** is always available and can keep any bill that already uploaded.

Upload errors cover invalid input, file too large, unsupported file, password-protected PDF, unreadable file, call limit, provider error, and missing job.

## 4. Typed entry

Typed entry opens Confirm with empty or partly filled fields. Required fields are period start, period end, billing days, units, energy charge, fixed charge, and total. Fuel, duty, other charges, arrears, and credits must be confirmed, including as zero. The app does not assume a missing charge is zero.

Money fields accept rupees with up to two decimal places. The client converts them to paise.

## 5. Piped gas

Home has two gas actions:

- **Upload my gas bills** uses the same one-at-a-time upload, with `utility=gas`.
- **Compare my gas bills** opens typed entry.

Gas uses the same comparison code. Units are SCM. Extract uses a gas schema. There is no gas sample demo and no gas savings planner. Result shows a note that gas has no savings tip.

## 6. Confirm numbers

Confirm is the gate before any comparison.

- Sample bills start as a short summary: period, units, days, total.
- Uploaded or typed bills open the full editor.
- Missing fields and Extract confidence below 0.8 are highlighted.
- If the printed total differs from the sum of charges by more than Rs 1.00, the editor warns.
- Compare refuses missing values, zero units or days, overlapping periods, and different connection keys.
- If the newer period was entered first, the app swaps the bills before comparing.

On uploaded bills, Confirm can show Document AI Parse text so the user can fill a missing date or amount. Parse can reuse the file already uploaded. Showing the same text again does not start a second job.

## 7. Result split

Result shows one conclusion, then the rupee change split into causes, largest absolute amount first:

| Cause | Meaning |
|---|---|
| Longer or shorter period | Billing days changed |
| Higher or lower daily use | Units per day changed |
| Average cost per unit | Usage-linked cost per unit changed. This is not a claim that the tariff was raised |
| Fixed charges | Fixed charge changed |
| Other charges | Other current-period charges changed |
| Rounding | Leftover paise so the parts add up exactly |

Comparison uses current-period charges only: energy + fuel + duty + fixed + other. Arrears, late fees, and credits from the newer bill are shown separately.

The parts always sum to the total change. Falling bills and unchanged bills are handled.

Result also shows older and newer current-period totals, the average rates, and **Edit numbers** or **Start over**. Sample results keep the sample badge.

## 8. Explanation and speech

**Explain this result** sends the confirmed bills to the server. The server recalculates, then asks Sarvam 105B (`sarvam-105b-conversations`) to word the result from those facts. If the reply invents a number or fails a wording check, the app uses a fixed template in the chosen language.

The reply includes a speech token bound to that exact text and language. **Listen** sends the token to Bulbul `bulbul:v4-flash`. Audio plays only after a tap. If speech fails, the text stays.

Speech personas:

| Language | Speaker |
|---|---|
| Bengali | `roopa_bn_conversational` |
| English | `shubh_enhi_ads` |
| Gujarati | `pooja_gu_customer` |
| Hindi | `aarti_hi_customer` |
| Kannada | `sahana_kn_customer` |
| Malayalam | `sreejith_ml_customer` |
| Marathi | `ishita_mr_conversational` |
| Odia | `ipsita_or_customer` |
| Punjabi | `anand_pa_customer` |
| Tamil | `arun_ta_customer` |
| Telugu | `bindu_te_customer` |

## 9. Savings estimate

Electricity Result includes a savings planner. Default appliance is an AC at 1,500 W, quantity 1, 1 hour less per day, 30 days.

Presets: AC 1,500 W, fan 75 W, fridge 200 W, cooler 250 W, geyser 2,000 W, bulb 9 W, or custom watts.

Formula: watts × quantity × fewer hours × days / 1000 = units. Units × newer average rate = rupees. The result is always labelled an estimate. If the estimated daily saving is higher than the bill's own daily use, the app refuses the estimate.

On the sample newer bill, 1,500 W for 1 hour less over 30 days is 45 units. At Rs 6.50 per unit that estimate is Rs 292.50, matching the worked example in [PLAN.md](PLAN.md).

Changing savings after an explanation asks the user to explain again.

## 10. Voice and tap questions

Result can record a question for up to 20 seconds, or the user can tap one of four buttons:

- Why did it change?
- What was the biggest cause?
- How can I save?
- Something else

Voice clips are sent to Sarvam to transcribe the question. The app does not store them.

A spoken clip goes to Saaras `saaras:v4`. If Saaras fails, Dictate `dictate-v1-2026-11-05` is the fallback. Prism then picks one of the four intents. The answer reuses the same explanation and speech-token rules. Buttons work when the microphone is missing or denied.

Gas questions cannot include a savings estimate.

## 11. Extra tools

After an explanation, **More ways to use this result** stays closed until tapped. Extra tools load only then.

| Tool | What it does | Needs a speech token |
|---|---|---|
| Mayura translate | Translates the signed explanation into another of the 11 languages | Yes |
| Content Studio Dubbing | Dubs that spoken explanation into another language | Yes |
| Family note | Gemma 4 writes a short note from the calculated facts | No |
| Bill helper | Typed follow-up through Managed Agents | No, and only if `SARVAM_COWORK_AGENT_ID` is set |

Translate and dub stay hidden when there is no speech token, including the saved sample fallback. The helper stays hidden when the agent ID is unset. Helper questions are limited to 300 characters.

Sarvam Translate is not a user-facing tool. It drafts the eight extra dictionaries at development time.

## 12. Call limits and failures

Paid routes count against Redis when `REDIS_URL` is set. Defaults are 12 calls per visitor per day and 100 calls per day. Local visitors who are not on Vercel share one bucket. Production refuses paid calls without Redis.

When a limit is reached:

- Sample Explain can fall back to the saved sample text.
- Upload, speech, ask, Parse, and extra tools show a limit message.
- The calculated result stays on screen.

Speech failure keeps the text. An unreadable bill offers typed entry.

## Out of scope

Accounts, budgets, expense logging, charts, slab recalculation, official tariff lookup, LPG, image highlight of Extract boxes, and a shareable summary file. Voice Agents were removed.
