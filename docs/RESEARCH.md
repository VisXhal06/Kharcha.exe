# Research notes

Checked on 26 Dec 2026 by reading web pages and docs. No live Sarvam call had been made. docs/PLAN.md and docs/CONTRACT.md decide what we build; this file records why and where facts came from.

## Hackathon rules
Source: https://www.sarvam.ai/year-end-hackathon and https://www.sarvam.ai/year-end-hackathon/faq
- Closes 00:00 IST on 30 Dec 2026, so 29 Dec is the last full day.
- Solo or up to 4 people. Every teammate must have registered on Luma before registration closed.
- Judges' review is 90% of the final score, the leaderboard 10%.
- At least one Sarvam product is required. Each participant gets 1,000 credits.
- Project score covers: does it work, Sarvam depth, usefulness, originality, polish.
- Social posts: 4 points each, up to 5 a day, reset at 00:00 IST. Product feedback: 10 points, once.
- The update form is not the final submission. Final details will be shared on Discord.

## Sarvam APIs
Base URL https://api.sarvam.ai, header `api-subscription-key`.

| Job | Endpoint and model | Facts from the docs |
|---|---|---|
| Read a bill | POST /doc-ai/v1/job/extract | Send `file` and a JSON Schema string. Modes: basic (default), advanced |
| Check a job | GET /doc-ai/v1/job/{id}/status | Poll every 5 seconds or more. Ends as completed, partially_completed, failed or rejected |
| Get fields | GET /doc-ai/v1/job/{id}/results | Per field: confidence 0-1, page_num, bbox_norm. A missing field is null with confidence 0 |
| Explain | POST /v2/chat/completions, sarvam-105b-conversations | 32K context, no reasoning. response_format is documented |
| Speak | POST /text-to-speech, bulbul:v4-flash | Default is v3, so set the model. Up to 2,500 characters. Base64 WAV by default. gu-IN, hi-IN, en-IN supported |
| Listen (P1) | POST /speech-to-text, saaras:v4 | Up to 30 seconds per request. WebM accepted |
| Pick intent (P1) | POST /v2/systemone, sarvam-prism | Chooses from fixed options and returns probabilities. Text only |

- Extract price per page before GST: basic Rs 1, advanced Rs 2.50 on pay-as-you-go. Prism: Rs 4 per 1M input tokens.
- Pay-as-you-go limits per minute: Extract 30, speech 150, Sarvam 105B 60, Prism 120. Status and results 6,000.
- 402 means credits are finished, not a rate limit.
- Docs: https://docs.sarvam.ai/doc-ai/extract/overview, https://docs.sarvam.ai/api/token-factory/chat-completions, https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api, https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api, https://docs.sarvam.ai/api/token-factory/models/sarvam-prism, https://docs.sarvam.ai/api/getting-started/rate-limits

## Why electricity bills
- Public projects in this track already cover general bill checks, voice expense logging and purchase advice.
- We found no electricity-bill entry in GitHub and web searches. X and the full leaderboard were not searched, so this does not prove there is none.

## Decisions
- One Next.js app instead of Next.js plus FastAPI: fewer parts to break in a short build.
- No bill database: comparison needs only the two bills in the browser session.
- Code does the maths: results are repeatable and testable.
- Average cost per unit instead of tariff slabs: it works without tariff data we have not verified.

## Not verified yet
- Extract accuracy on real electricity bills, as PDF and phone photo.
- JSON-schema output on Sarvam 105B models; the docs page did not make per-model support clear.
- Speech and chat pricing, and Sarvam's retention terms for uploaded bills.
- Gujarat tariff figures. The official schedule could not be opened by our tools: https://gercin.org/wp-content/uploads/2026/03/Tariff-Schedule-of-DGVCL-MGVCL-PGVCL-UGVCL-w.e.f.-01.04.2026.pdf. It covers DGVCL, MGVCL, PGVCL and UGVCL, not Torrent Power.
