# Kharcha.exe

Live: https://kharcha-exe.vercel.app

Repo: https://github.com/VisXhal06/Kharcha.exe

**Why did my electricity or gas bill change, and what will lower the next one?**

Kharcha.exe compares two bills from the same connection and explains what changed, by voice and text, in 11 Indian languages: Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Built for the Sarvam Year-End Hackathon, Save More Money track.

> **Status, 29 Dec 2026: submission build.** The full flow runs in 11 languages on synthetic sample bills, including piped-gas upload, Document AI Parse, voice questions and extra Sarvam tools. Live local checks passed for Explain, Speech, Ask (Saaras + Prism), Translate, family note, Extract, Parse, Dubbing and Dictate on synthetic data; gas explanations used the fixed template. Managed Agents stays hidden until `SARVAM_COWORK_AGENT_ID` is set. All non-English translations need review by a speaker before release. Reading real bills has not been scored.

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
| Document AI Parse | Show bill text on the confirm screen when a date or amount is missing |
| Sarvam 105B | Explain the calculated result |
| Token Factory Gemma 4 | Write a short family note from the calculated facts |
| Bulbul | Speak the answer in the chosen language |
| Saaras | Turn a spoken question into text |
| Dictate | Transcribe the spoken question if Saaras cannot |
| Prism | Pick which of the four bill questions was asked |
| Mayura | Translate the signed explanation into another of the 11 languages |
| Sarvam Translate | Draft the 8 extra language dictionaries at development time |
| Content Studio Dubbing | Dub the spoken explanation into another language |
| Managed Agents | Optional bill helper for a typed follow-up, hidden unless `SARVAM_COWORK_AGENT_ID` is set |

The comparison still uses two bills. Code calculates every amount. You confirm every extracted number.

## Run it
1. Install the packages: `npm ci`
2. Copy `.env.example` to `.env.local` and set `SARVAM_API_KEY` and `SIGNING_SECRET` (any long random text). Never commit this file.
3. Start the app: `npm run dev`, then open http://localhost:3000

The sample bills work without a key. `REDIS_URL` is optional locally and required in production, where it enforces the daily call limits.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. These use mocks and spend no Sarvam credits.

### Optional bill helper
The app never creates, changes or deploys a Managed Agents agent. To turn the helper on, create an agent yourself, save a version, deploy it, and put its ID in `SARVAM_COWORK_AGENT_ID`. Without that ID the helper is hidden.

A new agent has every built-in tool on, and visitors' typed questions reach it. The deployed version **must** have every `builtin_tools` entry set to `false`, `tool_choice` set to `none`, low limits, and no connectors, custom APIs, function tools, skills or knowledge bases. The app does not inspect these settings before use. It only rejects a reply in which a tool was used. Send these `settings` to `POST https://chat.sarvamclaw.sarvam.ai/v2/agents`:

```json
{
  "version": 1,
  "tool_choice": "none",
  "limits": { "max_turns": 2, "max_tool_calls_per_turn": 1, "max_tokens_per_turn": 8000 },
  "builtin_tools": {
    "web_search": false, "sandbox": false, "code_mode": false, "todo": false,
    "schedules": false, "clarify": false, "subagents": false
  }
}
```

These limit values are suggestions and have not been tried live. See Sarvam's [Built-in tools](https://docs.sarvam.ai/managed-agents/features/built-in-tools) and [Define an agent](https://docs.sarvam.ai/managed-agents/features/agents-and-models) pages. Do not reuse a `kharcha-bill-helper` agent made by an earlier build, because those were created with the default tools on.

Each question opens one session, and the app asks Sarvam to delete it afterwards. Sarvam's docs do not say what deleting a single session removes. Answers pass the same checks as explanations or are replaced by the fixed template.

## Privacy
The app is designed not to store bills on its own server. Bills are sent to Sarvam for reading. This repo must contain synthetic bills only.

## Documents
- [Documentation map](docs/README.md)
- [Features](docs/FEATURES.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Operations](docs/OPERATIONS.md)
- [Build plan](docs/PLAN.md)
- [Shared contract](docs/CONTRACT.md)
- [Research and sources](docs/RESEARCH.md)
- [Evaluation](docs/EVALUATION.md)
- [Submission checklist](docs/SUBMISSION.md)
- [Rules for coding agents](AGENTS.md)

## License
[MIT](LICENSE)
