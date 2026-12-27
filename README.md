# Kharcha.exe

Live: https://kharcha-exe.vercel.app (electricity bills by sample, upload or typed entry; piped gas by typed entry; explanations by text and speech)

**Why did my electricity bill go up, and what will lower the next one?**

Kharcha.exe compares two electricity bills and explains what changed, by voice and text, in Gujarati, Hindi and English. Built for the Sarvam Year-End Hackathon, Save More Money track.

> **Status, 26 Dec 2026: in development.** The full flow runs locally on synthetic sample bills. It is also live, with daily call limits. Piped gas (PNG) bills work by typed entry only. Reading real bills has not been tested. Voice questions are built on branch `feat/voice-question`, not yet live.

## How it works
1. Add two bills from the same connection, as PDF or photo, or type the numbers.
2. Check and correct every number.
3. See the change split into a longer billing period, higher daily use, a different average cost per unit, and other charges.
4. Pick an appliance to estimate what fewer hours a day could save.
5. Read or listen to the answer.
6. Ask about the bill by voice, or tap one of four questions, and hear a short answer.

AI reads the bill and words the explanation. Plain code does every calculation.

## Sarvam use
| Product | Job |
|---|---|
| Document AI Extract | Read the bill |
| Sarvam 105B | Explain the calculated result |
| Bulbul | Speak the answer |
| Saaras and Prism | Voice questions (built on branch, not yet live) |

## Run it
1. Install the packages: `npm ci`
2. Copy `.env.example` to `.env.local` and set `SARVAM_API_KEY` and `SIGNING_SECRET` (any long random text). Never commit this file.
3. Start the app: `npm run dev`, then open http://localhost:3000

The sample bills work without a key. `REDIS_URL` is optional locally and required in production, where it enforces the daily call limits.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. These use mocks and spend no Sarvam credits.

## Privacy
The app is designed not to store bills on its own server. Bills are sent to Sarvam for reading. This repo must contain synthetic bills only.

## Documents
- [Build plan](docs/PLAN.md)
- [Shared contract](docs/CONTRACT.md)
- [Research and sources](docs/RESEARCH.md)
- [Evaluation](docs/EVALUATION.md)
- [Submission checklist](docs/SUBMISSION.md)
- [Rules for coding agents](AGENTS.md)

## License
[MIT](LICENSE)
