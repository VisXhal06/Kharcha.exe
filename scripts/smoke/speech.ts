import { writeFile } from "node:fs/promises";

// First Sarvam call: speaks one sample sentence in Gujarati and saves it as a WAV file.
const output = process.argv[2] ?? "content/first-call-gujarati.wav";
const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) throw new Error("SARVAM_API_KEY is empty in .env.local.");

const started = Date.now();
const response = await fetch("https://api.sarvam.ai/text-to-speech", {
  method: "POST",
  headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
  body: JSON.stringify({
    text: "તમારું વીજળી બિલ 613 રૂપિયા 50 પૈસા વધ્યું છે. સૌથી મોટું કારણ છે રોજનો વધારે વપરાશ.",
    language_code: "gu-IN", model: "bulbul:v4-flash", speaker: "pooja_gu_customer",
  }),
  signal: AbortSignal.timeout(30000),
});
const body = await response.json();
if (!response.ok) throw new Error("HTTP " + response.status + ": " + (body?.error?.code ?? "unknown error"));
const audio = Buffer.from(body.audios[0], "base64");
await writeFile(output, audio);
console.log("HTTP " + response.status + ", " + audio.length + " bytes of audio in " + (Date.now() - started) + " ms, saved to " + output);

export {};
