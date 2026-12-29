# Operations

Last verified: 29 Dec 2026.

## Run locally

1. `npm ci`
2. Copy `.env.example` to `.env.local`.
3. Set `SARVAM_API_KEY` and `SIGNING_SECRET`.
4. `npm run dev`, then open http://localhost:3000

The sample demo works without a key. Upload, live explanation, speech, ask, Parse, and extra tools need the key.

Playwright starts its own server on port 3100.

## Environment

| Name | Required | Role |
|---|---|---|
| `SARVAM_API_KEY` | For live Sarvam calls | Server-only Sarvam key |
| `SIGNING_SECRET` | Production | Signs bill, speech, Parse, and dub tokens |
| `REDIS_URL` | Production | Call counters. Optional locally |
| `MAX_CALLS_PER_VISITOR` | No | Default 12 per day |
| `MAX_CALLS_PER_DAY` | No | Default 100 per day |
| `SARVAM_COWORK_AGENT_ID` | No | Shows the bill helper when set |

Never commit `.env.local`. Never put the Sarvam key in a `NEXT_PUBLIC_` variable.

## Checks

These spend no Sarvam credits:

```
npm run lint
npm run typecheck
npm test
npm run build
```

Browser tests:

```
npx playwright test -c tests/e2e/playwright.config.ts
```

Unit and API tests mock Sarvam. Record real results in [EVALUATION.md](EVALUATION.md). Do not invent counts.

## Live smoke checks

Live calls run only through `scripts/smoke` or the running app.

```
npm run smoke:extract -- <file-in-private-bills>
node --env-file=.env.local --experimental-strip-types scripts/smoke/speech.ts
node --env-file=.env.local --experimental-strip-types scripts/smoke/ask.ts
```

`smoke:extract` reads one file from `private-bills/` and asks the operator to type the expected fields. Do not commit that folder. Do not print bill contents, names, addresses, or consumer numbers.

Speech smoke writes a WAV. Ask smoke prints only status, timing, character count, language, and Prism choice.

## Language drafts

`scripts/i18n/draft.ts` calls Sarvam Translate at development time. Drafted dictionaries stay `needs-review-by-speaker` until a speaker checks them.

## Optional helper

Follow the README section **Optional bill helper**. The deployed agent must have every built-in tool off. Without `SARVAM_COWORK_AGENT_ID`, `/api/cowork` reports `configured: false` and the UI hides the helper.

## Deploy

The live project is Vercel `kharcha-exe` at https://kharcha-exe.vercel.app. Production needs `SARVAM_API_KEY`, `SIGNING_SECRET`, and `REDIS_URL`. GitHub is not connected to Vercel, so merging to `main` does not deploy.

## What is still open

- Real electricity and gas bill tests
- Speaker review of non-English copy
- A real phone and a real voice
- Deploy of the latest `main` if the live site is behind GitHub
