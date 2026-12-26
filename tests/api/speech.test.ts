import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/speech/route";
import { digest, sign } from "../../lib/server/tokens";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("accepts only the original signed wording and language before synthesizing WAV", async () => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const bytes = Buffer.from("RIFF0000WAVEsample");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ audios: [bytes.toString("base64")] }));
  vi.stubGlobal("fetch", fetcher);
  const text = "Sample text.";
  const token = sign("speech", digest("speech-text", text), digest("speech-language", "en-IN"));
  const speak = (wording: string, language: string) => POST(new Request("http://local", { method: "POST",
    body: JSON.stringify({ text: wording, language, speechToken: token }) }));
  expect((await speak(text + " ", "en-IN")).status).toBe(400);
  expect((await speak(text, "hi-IN")).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  const res = await speak(text, "en-IN");
  expect(res.headers.get("content-type")).toBe("audio/wav");
  expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ text, language_code: "en-IN", model: "bulbul:v4-flash" });
});
