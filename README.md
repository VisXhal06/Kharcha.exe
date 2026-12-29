# Kharcha.exe

Live: https://kharcha-exe.vercel.app

Repo: https://github.com/VisXhal06/Kharcha.exe

**Why did my electricity or gas bill change, and what will lower the next one?**

Kharcha.exe compares two bills from the same connection and explains what changed, by voice and text, in 11 Indian languages: Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Built for the Sarvam Year-End Hackathon, Save More Money track.

> **Status, 29 Dec 2026: in development.** The full flow runs locally on synthetic sample bills, including 11 languages, piped-gas upload, voice questions and the shorter sample path. The live site is updated separately from GitHub. All non-English translations need review by a speaker before release. Reading real bills has not been tested.

## How it works
1. Choose your language (11 options).
2. Start with the sample bills, or add two bills from the same connection as PDF, photo or typed numbers. For piped gas, choose "Upload my gas bills" or "Compare my gas bills".
3. Check and correct every number. Sample bills open a short summary first; Edit numbers shows every field. Gas is read in SCM, electricity in kWh.
4. See one conclusion, then the change split into a longer billing period, higher daily use, a different average cost per unit, and other charges.
5. Read or listen to the answer.
6. Pick an appliance to estimate what fewer hours a day could save (electricity only; no gas savings tip yet).
7. Ask about the bill by voice, or tap one of four questions, and hear a short answer.

AI reads the bill and words the explanation. Plain code does every calculation. You confirm every number.

## Sarvam use
| Product | Job |
|---|---|
| Document AI Extract | Read uploaded electricity and piped-gas bills |
| Sarvam 105B | Explain the calculated result |
| Bulbul | Speak the answer in the chosen language |
| Saaras | Turn a spoken question into text |
| Prism | Pick which of the four bill questions was asked |
| Sarvam Translate | Draft the 8 extra language dictionaries at development time |

Translate is not called from the live app. The live app uses Extract, 105B, Bulbul, Saaras and Prism.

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
