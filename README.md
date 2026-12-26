# Kharcha.exe

**Why did my electricity bill go up, and what will lower the next one?**

Kharcha.exe compares two electricity bills and explains what changed, by voice and text, in Gujarati, Hindi and English. Built for the Sarvam Year-End Hackathon, Save More Money track.

> **Status, 26 Dec 2026: in development.** There is no working demo yet, and reading real bills has not been tested. Features below are planned until this note changes.

## How it will work
1. Add two bills from the same connection, as PDF or photo, or type the numbers.
2. Check and correct every number.
3. See the change split into a longer billing period, higher daily use, a different average cost per unit, and other charges.
4. Pick an appliance to estimate what fewer hours a day could save.
5. Read or listen to the answer.

AI reads the bill and words the explanation. Plain code does every calculation.

## Planned Sarvam use
| Product | Job |
|---|---|
| Document AI Extract | Read the bill |
| Sarvam 105B | Explain the calculated result |
| Bulbul | Speak the answer |
| Saaras and Prism | Voice questions, if time allows |

## Run it
The app code is being built on `feat/foundation` and is not on `main` yet. Setup steps will be added here when it is merged and checked. Copy `.env.example` to `.env.local` for your own keys, and never commit that file.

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
