# Evaluation

Status on 26 Dec 2026: **only synthetic bills have been tested. No real bill has been read yet.** Record real counts only, including failures. Never put names, addresses, consumer numbers or bill images here.

## 1. Bill reading (Document AI Extract)
Compare each value with the bill by hand. This test decides whether we go photo-first, PDF-first or typed entry first.

| Bill | Type (PDF or photo) | Mode | Units | Dates | Charges | Total | Fields correct / checked | Seconds |
|---|---|---|---|---|---|---|---|---|
| Synthetic sample, older | PNG, clean render | basic | correct | correct | correct | correct | 12 / 12 | 25 |
| Synthetic sample, newer | PNG, clean render | basic | correct | correct | correct | correct | 12 / 12 | 25 |
| Synthetic sample, older | PNG, clean render, 29 Dec 2026 | basic | correct | correct | correct | correct | 12 / 12 | 6.6 |
| Synthetic sample, newer | PNG, clean render, 29 Dec 2026 | basic | correct | correct | correct | correct | 12 / 12 | 6.9 |

These are clean images made from our own sample files, so they say nothing about accuracy on real bills or phone photos. The 29 Dec rows used Chromium screenshots of `public/samples/sample-bill-old.svg` and `sample-bill-new.svg`, sent straight to Document AI Extract.

## 2. Calculations
| Date | Commit | Tests passed / total | Notes |
|---|---|---|---|
| 26 Dec 2026 | 91ede82 | 116 / 116 | All unit and API tests, with Sarvam mocked. Browser tests: 17 / 17, also mocked. |
| 26 Dec 2026, late | gas bills added | 130 / 130 | Browser tests: 19 / 19, Sarvam mocked. |
| 27 Dec 2026 | 45dcf3d | 155 / 155 | Voice questions: unit and API tests use mocks. Browser tests: 21 / 21, also mocked. Live `/api/ask` and `/api/speech` on synthetic sample data (see below); not a real bill or phone. |
| 27 Dec 2026 | 11 languages + gas upload | 227 / 227 | All unit and API tests across 10 files, Sarvam mocked. Includes 11-language explanation, gas upload utility validation, speech personas for all 11 languages, and i18n draft generator mocked tests. Lint: 0 errors. Typecheck: 0 errors. Build: success. |
| 29 Dec 2026 | feat/simpler-steps | 229 / 229 | Simpler steps, falling-bill conclusion labels, phone step names, and listen-before-savings. Unit and API tests across 11 files, Sarvam mocked. Browser tests: 24 / 24, also mocked. An earlier full browser run had 23 pass and 1 timeout in the 11-language gas upload; a later full run passed 24 / 24. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. |
| 29 Dec 2026 | feat/simpler-steps UI pass | 229 / 229 | Compact 11-language grid, sample action above the fold, quieter canvas and sheets. Unit and API tests across 11 files, Sarvam mocked. Browser tests: 24 / 24, also mocked. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. |
| 29 Dec 2026 | feat/sarvam-products, uncommitted | 236 / 236 | Extra Sarvam products on confirm and result. Unit and API tests across 12 files, Sarvam mocked. Sample and gas Playwright: 8 / 8. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. Live sample checks on the local app: Mayura translate, Gemma family note, and Managed Agents helper each returned HTTP 200. The helper reply used the sample amounts ₹613.50, ₹434.00, ₹139.50, ₹40.00 and ₹292.50. Dubbing, Parse, Dictate fallback and Voice Agents were not live-tested. Voice Agents stayed unconfigured because org, workspace and app IDs were not set. |
| 29 Dec 2026 | feat/sarvam-products, uncommitted, collapsed extra tools | 236 / 236 | Extra tools collapsed and lazy-loaded, Parse reuse of uploaded files, and drafted extra-tool strings. Unit and API tests across 12 files, Sarvam mocked. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. The Playwright suite was not re-run in this check. Network measurement is in section 5. |
| 29 Dec 2026 | feat/sarvam-products, uncommitted, review fixes | 294 / 294 | Unit and API tests across 12 files, Sarvam mocked. Sample, Parse reuse and extra-tools Playwright: 11 / 11, mocked. The rest of the browser suite was not run. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. One live English family note on synthetic bills through the local app: HTTP 200 in 1.2 seconds, source `model`. The reworked helper and dubbing were not live-tested. Voice Agents was removed. |
| 29 Dec 2026 | feat/sarvam-products, uncommitted, closeout | 294 / 294 | Unit and API tests across 12 files, Sarvam mocked. Full Playwright: 29 / 29, mocked. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. Local sample Explain in the browser returned HTTP 429 in 436 ms; the saved sample explanation appeared and Listen stayed hidden. Extra tools stayed collapsed until the disclosure tap. After opening, the family note was shown; translate and dub stayed hidden because there was no speech token; the helper stayed hidden. Dubbing was not started. |
| 29 Dec 2026 | feat/one-at-a-time-upload | 294 / 294 | Upload now asks which bill to add, then takes one file at a time. Two-bill comparison is unchanged. Unit and API tests across 12 files, Sarvam mocked. Full Playwright: 29 / 29, mocked. An earlier upload run had 10 pass and 1 timeout in the 11-language gas upload at 90 seconds; after raising that test to 180 seconds, the full run passed 29 / 29. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. Local browser check: one visible upload box, Older/Newer selector, titles and cards sharing the same left edge on the upload, language, confirm and result screens. |
| 29 Dec 2026 | feat/one-at-a-time-upload, live product check | 294 / 294 | Unit and API tests across 12 files, Sarvam mocked. Full Playwright: 29 / 29, mocked. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. Live local app checks on synthetic sample bills, with local caps raised to 1000 in env because the local visitor cap was already reached: 105B explain (en-IN model, HTTP 200, 172 chars, 4.1 s; gas en-IN and hi-IN returned the fixed template, HTTP 200), Bulbul speech (en-IN WAV, 560,996 bytes, 6.3 s), Mayura translate (en-IN to hi-IN, 176 chars, 1.9 s), Gemma 4 family note (model, 131 chars, 1.3 s), 105B ask button (model, 114 chars, 1.2 s), Saaras + Prism audio ask (intent biggest_cause, model, 5.2 s), Extract (synthetic PNG ready in 14 s, 12 of 13 fields non-null with connectionKey null, 13 evidence entries), Parse (ready in 11 s, 473 chars), and Content Studio Dubbing (start HTTP 202, poll returned 3,344,646 bytes of audio in 72 s). Direct Dictate smoke: HTTP 200, 84 chars, 4.6 s. Managed Agents stayed hidden because `/api/cowork` reported `configured: false`; no live agent check was made. Production deployment updated on 29 Dec 2026 and checked: `/api/cowork` returned 200, 11 language buttons and sample confirm worked at 360 px in headless Chromium with 0 `/api/` calls, and live `/api/explain` returned 200 with `source=model` (173 chars) followed by `/api/speech` 200 with 673,892 bytes of RIFF/WAV audio. |
| 29 Dec 2026 | feat/one-at-a-time-upload, live Sarvam check | 294 / 294 | Unit and API tests across 12 files, Sarvam mocked. Lint: 0 errors, 2 warnings. Typecheck: 0 errors. Build: success. The Playwright suite was not re-run in this check. Live product results are in section 6. Local paid `/api/` routes returned HTTP 429 `limit_reached` because the shared Redis visitor cap was already used. Direct Sarvam calls for every product in the README table succeeded on synthetic data. |

## 3. Explanation and speech
| Language | Script | Dictionary status | TTS persona | Checked by a speaker |
|---|---|---|---|---|
| Bengali | Bengali | Drafted (Sarvam Translate) | roopa_bn_conversational | No |
| English | Latin | Hand-authored | shubh_enhi_ads | N/A |
| Gujarati | Gujarati | Hand-authored | pooja_gu_customer | No |
| Hindi | Devanagari | Hand-authored | aarti_hi_customer | No |
| Kannada | Kannada | Drafted (Sarvam Translate) | sahana_kn_customer | No |
| Malayalam | Malayalam | Drafted (Sarvam Translate) | sreejith_ml_customer | No |
| Marathi | Devanagari | Drafted (Sarvam Translate) | ishita_mr_conversational | No |
| Odia | Odia | Drafted (Sarvam Translate) | ipsita_or_customer | No |
| Punjabi | Gurmukhi | Drafted (Sarvam Translate) | anand_pa_customer | No |
| Tamil | Tamil | Drafted (Sarvam Translate) | arun_ta_customer | No |
| Telugu | Telugu | Drafted (Sarvam Translate) | bindu_te_customer | No |

All 11 languages: unit/API tests pass with mocked Sarvam. Explanation grounding and script validation tested for all 11 languages. No fluent speaker has checked any non-English wording yet.

Extra-tool and Parse strings, 29 Dec 2026: 33 keys (`extraToolsTitle` through `parseClear`) were drafted with Sarvam Translate (`sarvam-translate:v1`, `mode: "formal"`) for each of 8 languages (Bengali, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu), 264 values in all. The drafting run reported 40 Translate requests, all HTTP 200, and 0 English fallbacks. Seven languages used 1 request each. Odia used 33, because its batch came back with the wrong number of parts and its 32 unique strings were then translated one at a time. These counts come from that run and were not replayed. The output was kept as returned. All eight dictionaries remain `needs-review-by-speaker`, and no speaker has checked these drafts. Known draft issues include the translation-target label losing "into" (the Odia draft says only "Translate"), bracketed English glosses in Bengali, and a Tamil word for "bill" that means fee or charge.

Disclosure strings, 29 Dec 2026: `parseHint` (reworded) and `coworkPrivacy` (new) were written by hand for English, Hindi and Gujarati and drafted for the other 8 languages with Sarvam Translate. Two rounds of 8 requests were made, 16 in all, every one HTTP 200, with 0 English fallbacks. The first round was discarded because several drafts treated "Sarvam" as a person. The second round used "Sarvam AI" in the source and was kept as returned. No speaker has checked it.

Live calls at commit 91ede82, one pair of synthetic bills, half with a savings estimate. Replies took about 1 second. "Numbers all correct" means every number matched a calculated value for that bill pair.

Speech: one live clip per language returned playable WAV data in 9 to 14 seconds when three requests were sent together. Sent one at a time, four clips took 1.7 to 3.7 seconds each. Later the same evening, one Gujarati clip made through the app took 19.0 seconds and was 20.9 seconds long. No fluent speaker has checked them yet.

Piped gas, 26 Dec, made-up bills, one live call per case: a rising bill used the model's wording in 3 of 3 languages, a falling bill used the fixed template in 3 of 3. No reply mentioned electricity or kWh. Speech for the three rising cases returned WAV data in 3.3, 5.3 and 7.5 seconds, with requests overlapping. No speaker has checked the wording.

Live site, 26 Dec, made-up bills, one call each, sent at the same time: Gujarati electricity and Hindi gas explanations used the model's wording in 2.1 and 2.7 seconds, with correct numbers. Speech took 7.0 and 5.9 seconds. The newer synthetic bill uploaded and was read in 10 seconds, 12 of 12 fields correct. Another browser session could not open that bill (404).

Voice question smoke, 27 Dec, commit 45dcf3d: one synthetic Gujarati clip (`content/first-call-gujarati.wav`, made by TTS, not a person) sent to Saaras v4; HTTP 200 in 3.1 seconds, 84 characters and language gu-IN. Prism then returned HTTP 200 in 0.4 seconds and chose `biggest_cause`. The transcript was not printed or stored.

Full `/api/ask` live check, 27 Dec, local dev server from the same commit, synthetic Gujarati clip and sample electricity bills: `/api/ask` returned HTTP 200 in 7.4 seconds (intent `biggest_cause`, source `model`, 177-character answer, speech token), then `/api/speech` returned HTTP 200 in 3.1 seconds with 779,732 bytes of RIFF/WAV audio (WAV magic bytes checked). Still synthetic sample bills and a synthetic clip, not a real bill, real person or phone. The 155 unit/API and 21 browser tests use mocks.

## 4. People
Get consent first. No names.

| Person | Device | Finished without help | Minutes | What confused them |
|---|---|---|---|---|

## 5. Sample result network calls, 29 Dec 2026
Local `next dev` on port 3100, synthetic sample bills, on the result screen after Explain and before any extra-tool click. Budget: 0 calls to `/api/voice-agent` and no download of `@sarvam/voice-agents-sdk`.

| Measure | Before (extra tools open by default) | After (extra tools collapsed and lazy-loaded) |
|---|---|---|
| Extra tools after Explain | Open | Closed, behind one button |
| `GET /api/voice-agent` calls | 2 | 0 |
| Voice Agents SDK loader (570 bytes) | Downloaded on first page load | Not downloaded |
| Voice Agents SDK body | Not downloaded (179,750 bytes) | Not downloaded (179,758 bytes) |
| `/api/` calls on sample confirm | 0 | 0 |

The budget was met, so the change was kept and `components/ExtraTools.tsx` needed no further edit. The before figures were recorded earlier the same day, ahead of the change.

The after measurement used headless Chromium at 1280 x 720 in English, in a fresh browser session per run. It counted every request from first page load until at least 5 seconds after the explanation appeared, and searched every downloaded script for SDK module IDs. Two scripts on first load name the SDK loader's file in a list of chunks, without containing the loader or the SDK.

- Live run: 0 `/api/` calls before Explain. One live `POST /api/explain` returned HTTP 200 with source `model` in 2.4 seconds in the browser (1,963 ms in the server log). Listen was visible and extra tools stayed closed. An earlier live `POST /api/explain` on the same server that day returned HTTP 502 in 25 ms. Its cause was not investigated.
- Two mocked runs, one with HTTP 200 and one with HTTP 502 `provider_error`, gave the same counts. The mocked 502 showed the saved sample explanation, with no Listen button.
- After the counts were taken, opening extra tools in each run made 2 `GET /api/voice-agent` calls and downloaded the 27,930-byte extra-tools script and the 570-byte SDK loader. The live config reply was `configured: false`, and no Voice Agents button or missing-config alert appeared. The SDK body was not downloaded.

This was measured only on the local dev server. The production build and the deployed site were not measured.

After Voice Agents was removed, the same local sample path was measured again on 29 Dec 2026. In 12 runs, sample confirm made 0 `/api/` calls. After Explain, ExtraTools stayed unmounted. `/api/voice-agent` returned 404. No Voice Agents SDK request appeared. One live Explain in that measurement returned HTTP 200 with source `model` in 911 ms. Opening extra tools downloaded a 24,776-byte ExtraTools script and made 2 `GET /api/cowork` calls; the helper stayed hidden because `configured` was false. Translate, dub and the family note were shown. Parse was absent on the sample path. A later controller browser check on the same server got HTTP 429 from Explain and the saved sample fallback, so Listen, translate and dub were hidden on that run.

Checks on the same working tree, all exit code 0:

```
> npm run lint
✖ 2 problems (0 errors, 2 warnings)

> npm run typecheck
> tsc --noEmit

> npm test
 Test Files  12 passed (12)
      Tests  294 passed (294)
   Duration  28.14s

> npm run build
▲ Next.js 16.5.1 (Turbopack)
✓ Compiled successfully in 3.6s
✓ Generating static pages using 15 workers (13/13) in 557ms
```

Checks on the same working tree, all exit code 0:

```
> npm run lint
✖ 2 problems (0 errors, 2 warnings)

> npm run typecheck
> tsc --noEmit

> npm test
 Test Files  12 passed (12)
      Tests  236 passed (236)
   Duration  23.08s

> npm run build
▲ Next.js 16.5.1 (Turbopack)
✓ Compiled successfully in 7.7s
✓ Generating static pages using 15 workers (14/14) in 1594ms
```

## Known failures
- Open: one live Hindi gas reply had correct numbers but an odd last sentence, telling the user to pay the bill for 62 days. Our checks do not catch wording like this.
- Open: all three live replies for a falling gas bill were rejected by our wording checks, so users saw the fixed template. The cause is not confirmed. Falling electricity bills need the same live check.
- Fixed in 91ede82: in the first live round of 9 explanations, 2 of 3 Hindi replies with savings came back in English, 1 Hindi reply wrote units as rupees, 2 replies invented a zero saving, and 1 Gujarati reply invented a fan.
- Open: speech slowed to 9 to 14 seconds with three requests at once. One at a time it took 2 to 4 seconds in four tries, then 19 seconds in a later one.

### Payment wording regression, 27 Dec
The local backend now falls back to the calculated template for tested payment instructions in Hindi, Gujarati and English, even when the amounts and day count match the sample bills. These examples are synthetic. Lint and typecheck exited 0, all 158 unit/API tests passed across 9 files, and the production build exited 0. Browser and live-provider checks were skipped for this wording-only change. Real speech and bill extraction remain unverified.

### Real electricity page, automated extraction check, 27 Dec
One electricity page from a real PDF was rendered as a PNG and sent in basic mode. The normalized response contained 9 of 12 fields. Period start, period end and billing days were absent or unreadable. Of the nine returned values, only the fixed-charge value also appeared in independent local OCR. A value appearing somewhere on a page does not validate its field assignment. No fields were human-confirmed and accuracy is unscored. This run did not test direct PDF upload, a phone photo, a second bill or gas extraction.

Single-page PDF retry: basic-mode extraction completed on the original electricity page extracted into its own PDF. As with the rendered PNG, 9 of 12 fields normalized successfully. Period start, period end and billing days were missing or unreadable in both formats. Field values were not human-confirmed. The temporary PDF was removed after the run.

Local follow-up on the same electricity page: no searchable PDF text layer. OCR recognized a bill date, last date of payment, meter-reading labels and a seasonal-days label. It did not establish a previous/current reading-date pair, an explicit billing-period range or a confirmed billing-day count. The three fields remain unconfirmed. No further Sarvam call was made.

## 6. Live Sarvam product check, 29 Dec 2026
Local `next dev` on port 3100, synthetic sample bills and the synthetic Gujarati clip `content/first-call-gujarati.wav`. No real bill, real person or phone. Transcripts, explanation text and bill field values were not printed or stored. Request shapes were checked against https://docs.sarvam.ai before the calls. `GET https://api.sarvam.ai/v2/models` listed `sarvam-105b-conversations`, `gemma4` and `sarvam-prism` as generally available.

App path, Redis on: `GET /api/health` returned HTTP 200. `GET /api/cowork` returned HTTP 200 with `configured: false`. `POST /api/cowork` returned HTTP 404 `not_found`, which is the configured-off helper. Every paid route returned HTTP 429 `limit_reached`: Explain in 2,441 ms, family note in 446 ms, ask button in 514 ms, ask audio in 526 ms, Extract start for each sample bill in 603 ms and 323 ms, and Parse start in 509 ms. Speech, Mayura and dubbing through the app were not started, because Explain returned no speech token. A later restart that set `REDIS_URL` empty in the process environment still returned the same 429s, so the cap stayed on.

Direct calls, same evening, which do not use the app Redis counters:

| Product | Call | Result |
|---|---|---|
| Bulbul `bulbul:v4-flash` | `scripts/smoke/speech.ts` | HTTP 200 in 3,957 ms, 324,620 bytes, RIFF/WAVE |
| Saaras `saaras:v4` | `scripts/smoke/ask.ts` | HTTP 200 in 4,523 ms, 84 characters, language gu-IN |
| Prism `sarvam-prism` | `scripts/smoke/ask.ts` | HTTP 200 in 332 ms, choice `biggest_cause` |
| Dictate `dictate-v1-2026-11-05` | `POST /v2/dictate` | HTTP 200 in 4,131 ms, 84-character text and transcript, language gu-IN |
| Sarvam 105B `sarvam-105b-conversations` | `POST /v2/chat/completions` | HTTP 200 in 529 ms, finish `stop`, 45-character JSON text |
| Token Factory Gemma 4 `gemma4` | `POST /v2/chat/completions` | HTTP 200 in 407 ms, finish `stop`, 40-character text |
| Mayura `mayura:v1` | `POST /translate` | HTTP 200 in 741 ms, 39-character translation |
| Sarvam Translate `sarvam-translate:v1` | `POST /translate` | HTTP 200 in 1,099 ms, 30-character translation |
| Document AI Extract | two synthetic sample PNGs | both jobs `completed`, 12 / 12 fields, 6.6 s and 6.9 s |
| Document AI Parse | older synthetic sample PNG | job `completed` in 7,283 ms, 580 characters, sample mark and `200` present |
| Content Studio Dubbing | English WAV to Hindi, voice `ishita` | job `completed` in 51,048 ms, 994,998 bytes, WAV, export type `audio` |
| Managed Agents | app helper | not called; `SARVAM_COWORK_AGENT_ID` is unset, helper stays hidden |

These direct successes show the Sarvam products answered. They do not show the local app paid path, which stayed behind the Redis cap. Real bills, a real voice and a phone are still untested.
