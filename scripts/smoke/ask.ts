import { readFile } from "node:fs/promises";
import { basename } from "node:path";

// Live shape check for the voice question: Saaras v4 speech-to-text, then Prism intent choice.
const input = process.argv[2] ?? "content/first-call-gujarati.wav";
const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) throw new Error("SARVAM_API_KEY is empty in .env.local.");

const audio = await readFile(input);
const form = new FormData();
form.set("file", new File([new Uint8Array(audio)], basename(input), { type: "audio/wav" }));
form.set("model", "saaras:v4");
form.set("mode", "transcribe");
form.set("language_code", "unknown");
const headers = { "api-subscription-key": apiKey };

const started = Date.now();
const sttResponse = await fetch("https://api.sarvam.ai/speech-to-text", {
  method: "POST", headers, body: form, signal: AbortSignal.timeout(30000),
});
const sttBody = await sttResponse.json().catch(() => null);
if (!sttResponse.ok) throw new Error("STT HTTP " + sttResponse.status + ": " + (sttBody?.error?.code ?? "unknown error"));
const transcript = typeof sttBody?.transcript === "string" ? sttBody.transcript.trim() : "";
if (!transcript) throw new Error("STT returned no transcript.");
console.log("STT HTTP " + sttResponse.status + " in " + (Date.now() - started) + " ms, " + transcript.length +
  " characters, language " + (sttBody.language_code ?? "unknown"));

const prismStarted = Date.now();
const prismResponse = await fetch("https://api.sarvam.ai/v2/systemone", {
  method: "POST",
  headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "sarvam-prism",
    state: { utility: "electricity", question: transcript },
    questions: {
      intent: {
        type: "choice",
        instructions: "The user is asking about their utility bill comparison. Pick the one intent that best matches their question.",
        criteria: {
          why_change: "Asks why the bill changed, why it went up or down, or what made the charges different.",
          biggest_cause: "Asks for the single biggest or main reason for the change.",
          how_to_save: "Asks how to save money, use less, or lower the next bill.",
          other: "A greeting, unclear speech, unrelated topic, or any question that does not fit the three options above.",
        },
      },
    },
  }),
  signal: AbortSignal.timeout(30000),
});
const prismBody = await prismResponse.json().catch(() => null);
if (!prismResponse.ok) throw new Error("Prism HTTP " + prismResponse.status + ": " + (prismBody?.error?.code ?? "unknown error"));
const choice = prismBody?.answers?.intent?.choice;
if (typeof choice !== "string") throw new Error("Prism returned no choice.");
console.log("Prism HTTP " + prismResponse.status + " in " + (Date.now() - prismStarted) + " ms, choice " + choice);

export {};
