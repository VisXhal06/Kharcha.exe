# Architecture

Last verified: 29 Dec 2026.

Kharcha.exe is one Next.js App Router app. The browser holds the session. The server talks to Sarvam and, when configured, Redis. There is no database of bills.

## Stack

| Piece | Choice |
|---|---|
| App | Next.js 16.5.1, React 19.2.3, TypeScript |
| Style | Tailwind 3.4 |
| Validation | Zod 4 |
| Unit and API tests | Vitest, Sarvam mocked |
| Browser tests | Playwright on port 3100 |
| Host | Vercel, Node runtime |
| Call counters | Redis, optional locally, required in production |

## Folders

| Path | Role |
|---|---|
| `app/` | Page and API routes |
| `components/` | Language, home, upload, confirm, result, extra tools |
| `lib/calc/` | `compareBills`, `estimateSavings`, `orderBills` |
| `lib/contracts.ts` | Shared types. Do not change without a contract proposal |
| `lib/sarvam/` | Extract, Parse, 105B, Gemma 4, Bulbul, Saaras, Dictate, Prism, Mayura, dubbing, Managed Agents |
| `lib/i18n/` | 11 dictionaries and gas wording |
| `lib/server/` | HTTP errors, signed tokens, Redis caps |
| `lib/client/` | Sample bills, upload helpers, formatting, extra-tool requests |
| `public/samples/` | Synthetic sample bill SVGs |
| `scripts/smoke/` | Live Extract, speech, and ask checks |
| `scripts/i18n/draft.ts` | Dev-time Sarvam Translate drafts |
| `tests/` | Calculation, API, i18n, and Playwright tests |

## Who does what

1. The browser collects language, files, and confirmed numbers.
2. `lib/calc` compares the two bills. The same functions run in the browser and on the server.
3. `/api/explain` recalculates on the server. It does not trust totals from the browser.
4. Sarvam 105B may word the explanation. A grounding check replaces any reply that uses a number not in the calculated facts.
5. Speech uses a token that signs the exact text and language.

AI never calculates the split. The user never has to trust an unread extracted number.

## Money and units

- Money is integer paise.
- Units may be decimal: kWh for electricity, SCM for piped gas.
- Display converts paise to rupees. Calculation does not use rupee floats.
- Rounding leftover is its own cause, so the parts still add up.

## Session and privacy

- Uploaded files live in React state only.
- The server does not store bills, audio, transcripts, names, addresses, or consumer numbers.
- Extract may return a consumer number. The server stores only an HMAC `connectionKey`.
- Bill, Parse, and dub tokens are signed and expire after 30 minutes. A cookie binds the job to the visitor who started it.
- Upload and Parse screens say that Sarvam processes the file.

## Caps

`REDIS_URL` turns on two counters: per visitor and per day. Defaults are `MAX_CALLS_PER_VISITOR=12` and `MAX_CALLS_PER_DAY=100`. On Vercel the visitor key comes from `x-vercel-forwarded-for`. Elsewhere every local visitor shares one bucket.

## Secrets

`SARVAM_API_KEY` stays on the server. It must never use a `NEXT_PUBLIC_` prefix. `.env.local` and `private-bills/` are not committed.

## Contract note

[CONTRACT.md](CONTRACT.md) is the binding shared contract for bill types and the original routes. The app also serves Parse, translate, family note, dubbing, and the optional helper. Those extra routes are listed in [API.md](API.md). Changing `docs/CONTRACT.md` or `lib/contracts.ts` needs a proposal first.
