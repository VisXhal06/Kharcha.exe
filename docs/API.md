# API

Last verified: 29 Dec 2026.

All routes run on the Next.js server. Errors use the shared `ApiError` shape: `code`, `message`, `retryable`. Status codes are 400, 404, 413, 415, 429, or 502.

Paid Sarvam calls reserve a Redis slot when `REDIS_URL` is set.

## Health

`GET /api/health`  
Success: `200 { "status": "ok" }`

## Bills

`POST /api/bills`  
Multipart: one `file`. Optional `utility`: `electricity` (default) or `gas`.  
Success: `202 { token, pollAfterMs }` and a job cookie.

`GET /api/bills/[token]`  
Needs the job cookie.  
Success: `200` with `processing`, `ready` (`fields` and `evidence`), or `failed`.

The token is a signed wrapper around the Extract job ID. Gas extraction uses a gas schema.

## Explain and speech

`POST /api/explain`  
Body: `ExplainRequest`. Gas cannot include savings.  
Success: `200 { text, source, speechToken }` where `source` is `model` or `template`.

`POST /api/speech`  
Body: `{ text, language, speechToken }`.  
Success: `200` WAV bytes. The token must match that text and language.

## Ask

`POST /api/ask`  
Multipart: `context` JSON, plus exactly one of `audio` (max 20 seconds) or `intent`.  
Success: `200 { transcript, intent, text, source, speechToken }`.  
`transcript` is null for a button tap.

Audio uses Saaras, then Dictate if Saaras fails, then Prism, then the explanation path.

## Parse

`POST /api/parse`  
Multipart: one `file`.  
Success: `202 { token, pollAfterMs }` and a job cookie.

`GET /api/parse/[token]`  
Success: `processing`, `ready` with `text`, or `failed`.

## Translate

`POST /api/translate`  
Body: `{ text, language, target, speechToken }`. Target must differ from language. Text max 1,000 characters.  
Success: `200 { text, language, speechToken }` for the target language. Uses Mayura `mayura:v1`.

## Family note

`POST /api/share-note`  
Body: `ExplainRequest`.  
Success: `200` with checked `text` and `source`. Uses Gemma 4 `gemma4`. A provider failure other than the call limit falls back to the template.

## Dubbing

`POST /api/dub`  
Body: `{ text, language, target, speechToken }`.  
Success: `202 { token, pollAfterMs }` and a job cookie. The server first speaks the signed text, then starts a Content Studio dub with voice cloning off and voice `ishita`. Odia is sent as `or-IN`.

`GET /api/dub/[token]`  
Success: `processing`, `failed`, or `200` audio bytes.

## Helper

`GET /api/cowork`  
Success: `200 { configured: boolean }`.

`POST /api/cowork`  
Body: `{ context, question }` with question length 1 to 300.  
If `SARVAM_COWORK_AGENT_ID` is unset: `404 not_found`.  
Otherwise: checked `text` and `source`. The app never creates or deploys the agent.

## Error codes

| Code | Typical cause |
|---|---|
| `invalid_input` | Missing file, bad JSON, both audio and intent, gas with savings |
| `file_too_large` | Body or file over the route limit |
| `unsupported_file` | Not PDF, JPEG, or PNG |
| `password_protected` | Encrypted PDF |
| `unreadable` | Extract or Parse could not read the file |
| `limit_reached` | Redis cap or Sarvam 402 mapped by a route |
| `provider_error` | Sarvam or Redis failed |
| `not_found` | Bad token, missing cookie, expired job, helper off |

## Contract routes

The original six routes are also listed in [CONTRACT.md](CONTRACT.md): health, bills, explain, speech, and ask. Extra product routes above are implemented in the app and are not yet copied into that contract file.
