import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/speech/route";
import { digest, sign } from "../../lib/server/tokens";

const speakers: Record<string, string> = {
  "bn-IN": "roopa_bn_conversational",
  "en-IN": "shubh_enhi_ads",
  "gu-IN": "pooja_gu_customer",
  "hi-IN": "aarti_hi_customer",
  "kn-IN": "sahana_kn_customer",
  "ml-IN": "sreejith_ml_customer",
  "mr-IN": "ishita_mr_conversational",
  "od-IN": "ipsita_or_customer",
  "pa-IN": "anand_pa_customer",
  "ta-IN": "arun_ta_customer",
  "te-IN": "bindu_te_customer",
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each(Object.entries(speakers) as [string, string][])("synthesizes WAV for %s with persona %s", async (language, speaker) => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const bytes = Buffer.from("RIFF0000WAVEsample");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ audios: [bytes.toString("base64")] }));
  vi.stubGlobal("fetch", fetcher);
  const text = "Sample text.";
  const token = sign("speech", digest("speech-text", text), digest("speech-language", language));
  const res = await POST(new Request("http://local", { method: "POST",
    body: JSON.stringify({ text, language, speechToken: token }) }));
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("audio/wav");
  expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
  const sent = JSON.parse(fetcher.mock.calls[0][1].body);
  expect(sent).toMatchObject({ text, language_code: language, model: "bulbul:v4-flash", speaker });
});

it("rejects token bound to the wrong language", async () => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ audios: ["cmFmZg=="] }));
  vi.stubGlobal("fetch", fetcher);
  const text = "Sample text.";
  const wrongToken = sign("speech", digest("speech-text", text), digest("speech-language", "hi-IN"));
  const res = await POST(new Request("http://local", { method: "POST",
    body: JSON.stringify({ text, language: "en-IN", speechToken: wrongToken }) }));
  expect(res.status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});

it("rejects token bound to the wrong text", async () => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ audios: ["cmFmZg=="] }));
  vi.stubGlobal("fetch", fetcher);
  const token = sign("speech", digest("speech-text", "original text"), digest("speech-language", "en-IN"));
  const res = await POST(new Request("http://local", { method: "POST",
    body: JSON.stringify({ text: "tampered text", language: "en-IN", speechToken: token }) }));
  expect(res.status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
