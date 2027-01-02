import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/speech/route";
import { POST as explain } from "../../app/api/explain/route";
import { SAMPLE_NEW, SAMPLE_OLD } from "../../lib/client/sample";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it.each([
  ["model", "Your bill rose by ₹613.50."],
  ["template", "Your bill rose by ₹999.00."],
])("speaks the signed %s explanation and rejects changes", async (source, modelText) => {
  vi.stubEnv("SARVAM_API_KEY", "sample"); vi.stubEnv("REDIS_URL", "");
  const bytes = Buffer.from("RIFF0000WAVEsample");
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ text: modelText }) } }] }))
    .mockResolvedValueOnce(Response.json({ audios: [bytes.toString("base64")] }));
  vi.stubGlobal("fetch", fetcher);
  const explanation = await explain(new Request("http://local/api/explain", { method: "POST",
    body: JSON.stringify({ oldBill: SAMPLE_OLD, newBill: SAMPLE_NEW, language: "en-IN" }) }));
  expect(explanation.status).toBe(200);
  const { text, speechToken: token, source: actualSource } = await explanation.json();
  expect(actualSource).toBe(source);
  const speak = (wording: string, language: string) => POST(new Request("http://local", { method: "POST",
    body: JSON.stringify({ text: wording, language, speechToken: token }) }));
  expect((await speak(text + " ", "en-IN")).status).toBe(400);
  expect((await speak(text, "hi-IN")).status).toBe(400);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const res = await speak(text, "en-IN");
  expect(res.headers.get("content-type")).toBe("audio/wav");
  expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({ text, language_code: "en-IN", model: "bulbul:v4-flash" });
});
