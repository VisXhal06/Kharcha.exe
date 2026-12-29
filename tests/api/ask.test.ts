import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/ask/route";
import type { AskIntent } from "../../lib/contracts";
import { digest, verify } from "../../lib/server/tokens";

const sample = {
  periodStart: "2026-01-01", periodEnd: "2026-02-01", billingDays: 60, units: 200,
  energyPaise: 120000, fixedPaise: 0, fuelPaise: 0, dutyPaise: 0, otherPaise: 0, arrearsPaise: 0, creditsPaise: 0,
  totalPaise: 99999999, connectionKey: "sample-private-identifier",
};
const newer = {
  ...sample, periodStart: "2026-02-01", periodEnd: "2026-03-01", units: 279, billingDays: 62,
  energyPaise: 181350,
};
const savings = { watts: 1500, quantity: 1, fewerHoursPerDay: 1, days: 30 };
const context = (overrides: Record<string, unknown> = {}) => ({
  oldBill: sample, newBill: newer, language: "en-IN", ...overrides,
});

const fetcher = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetcher);
  vi.stubEnv("SARVAM_API_KEY", "mock");
  vi.stubEnv("REDIS_URL", "");
});
afterEach(() => {
  fetcher.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const modelReply = (text: string) =>
  Response.json({ choices: [{ message: { content: JSON.stringify({ text }) } }] });
const transcriptionReply = (transcript: string) =>
  Response.json({ request_id: "sample", transcript, language_code: "en-IN" });
const prismReply = (choice: AskIntent) =>
  Response.json({
    model: "sarvam-prism",
    answers: { intent: { type: "choice", choice, confidence: 0.91, probabilities: {} } },
    usage: { input_tokens: 20, output_tokens: 0 },
  });

type Fields = {
  context?: unknown; intent?: string; audio?: Blob; audioName?: string;
  durationMs?: string; extraIntent?: string;
};

function form(fields: Fields) {
  const data = new FormData();
  if ("context" in fields) {
    data.set("context", typeof fields.context === "string" ? fields.context : JSON.stringify(fields.context));
  }
  if (fields.intent !== undefined) data.set("intent", fields.intent);
  if (fields.extraIntent !== undefined) data.append("intent", fields.extraIntent);
  if (fields.audio) data.set("audio", fields.audio, fields.audioName ?? "question.wav");
  if (fields.durationMs !== undefined) data.set("durationMs", fields.durationMs);
  return data;
}
function ask(fields: Fields) {
  return POST(new Request("http://local/api/ask", { method: "POST", body: form(fields) }));
}
function wav(seconds: number, sampleRate = 8000) {
  const dataSize = Math.round(seconds * sampleRate) * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

it("answers a tapped question with the same explanation rules and a bound speech token", async () => {
  const text = "Your bill rose by ₹613.50. Higher daily use was the biggest cause.";
  fetcher.mockResolvedValueOnce(modelReply(text));
  const response = await ask({ context: context(), intent: "why_change" });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toEqual({
    transcript: null, intent: "why_change", text, source: "model", speechToken: expect.any(String),
  });
  expect(verify("speech", body.speechToken, digest("speech-language", "en-IN")))
    .toBe(digest("speech-text", text));

  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, init] = fetcher.mock.calls[0];
  expect(url).toBe("https://api.sarvam.ai/v2/chat/completions");
  expect(new Headers(init.headers).get("api-subscription-key")).toBe("mock");
  const sent = JSON.parse(init.body);
  expect(sent.model).toBe("sarvam-105b-conversations");
  const facts = JSON.parse(sent.messages[1].content);
  expect(facts).toMatchObject({ change: "₹613.50", oldUnits: 200, newUnits: 279 });
  expect(JSON.stringify(sent)).not.toContain(sample.connectionKey);
  expect(JSON.stringify(sent)).not.toContain(String(sample.totalPaise));
});

it("falls back to the fixed template when the model reply is ungrounded", async () => {
  fetcher.mockResolvedValueOnce(modelReply("Your bill rose by ₹613.50 and you used 999 units."));
  const response = await ask({ context: context(), intent: "why_change" });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({ intent: "why_change", source: "template", transcript: null });
  expect(body.text).toContain("₹613.50");
  expect(body.text).not.toContain("999");
});

it.each([
  ["biggest_cause", "en-IN", "electricity"],
  ["biggest_cause", "hi-IN", "gas"],
  ["how_to_save", "en-IN", "electricity"],
] as const)("routes %s in %s for %s to the matching facts and prompt", async (intent, language, utility) => {
  const gas = utility === "gas";
  const text = intent === "biggest_cause"
    ? (gas
      ? "आपका गैस बिल ₹613.50 बढ़ा। सबसे बड़ा कारण रोज़ ज़्यादा गैस खपत थी (₹434.00)।"
      : "Your bill rose by ₹613.50. Higher daily use was the biggest cause (₹434.00).")
    : "Using the appliance less could save about ₹292.50 on the next bill (about 45 kWh). This is an estimate.";
  fetcher.mockResolvedValueOnce(modelReply(text));
  const response = await ask({
    context: context({
      language, utility, newBill: gas ? { ...newer, energyPaise: 181350, fuelPaise: 0, dutyPaise: 0 } : newer,
      ...(intent === "how_to_save" ? { savings } : {}),
    }),
    intent,
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ text, source: "model", intent });
  const sent = JSON.parse(fetcher.mock.calls[0][1].body);
  const [system, user] = sent.messages;
  const facts = JSON.parse(user.content);
  if (intent === "biggest_cause") {
    expect(system.content).toContain("largest cause");
    expect(facts.largestCause).toEqual({
      cause: gas ? "रोज़ की गैस खपत" : "daily electricity use", amount: "₹434.00",
    });
    expect(facts).not.toHaveProperty("savings");
    if (gas) {
      expect(system.content).toContain("piped gas");
      expect(facts).toMatchObject({ utility: "piped gas", unitName: "SCM" });
    }
  } else {
    expect(facts.savings).toMatchObject({ unitsSaved: 45, estimatedSavings: "₹292.50", watts: 1500 });
    expect(system.content).toContain("save on the next electricity bill");
  }
});

it("rejects invented appliances and wrong-utility answers for biggest cause and savings", async () => {
  fetcher.mockResolvedValueOnce(modelReply(
    "Running your AC one hour less could save about ₹292.50 on the next bill (about 45 kWh). This is an estimate.",
  ));
  const savingsResponse = await ask({ context: context({ savings }), intent: "how_to_save" });
  expect(await savingsResponse.json()).toMatchObject({ source: "template", intent: "how_to_save" });

  fetcher.mockResolvedValueOnce(modelReply("Your electricity bill rose by ₹613.50. You used 279 kWh."));
  const gasResponse = await ask({ context: context({ utility: "gas" }), intent: "biggest_cause" });
  const gasBody = await gasResponse.json();
  expect(gasBody).toMatchObject({ source: "template", intent: "biggest_cause" });
  expect(gasBody.text).toContain("daily gas use");
  expect(gasBody.text).not.toMatch(/electric|kwh|बिजली|વીજ/i);
});

it.each([
  ["other", "en-IN", "electricity", "I can explain why your bill changed, its biggest cause, or how to save on the next bill. Ask one of those or tap a question."],
  ["other", "en-IN", "gas", "I can explain why your gas bill changed or its biggest cause. Ask one of those or tap a question."],
  ["how_to_save", "en-IN", "gas", "There is no savings tip for piped gas bills yet."],
  ["how_to_save", "en-IN", "electricity", "Pick one appliance and fewer hours to see an estimated saving for the next bill."],
] as const)("answers %s taps for %s without spending a model call", async (intent, language, utility, text) => {
  const response = await ask({ context: context({ language, utility }), intent });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    transcript: null, intent, text, source: "template", speechToken: expect.any(String),
  });
  expect(fetcher).not.toHaveBeenCalled();
});

it.each([
  ["no audio and no intent", { context: context() }],
  ["invalid JSON context", { context: "{not json", intent: "why_change" }],
  ["invalid context shape", { context: { oldBill: sample }, intent: "why_change" }],
  ["unknown intent", { context: context(), intent: "save" }],
  ["duplicate intent", { context: context(), intent: "why_change", extraIntent: "other" }],
  ["gas with savings", { context: context({ utility: "gas", savings }), intent: "how_to_save" }],
  ["empty audio", { context: context(), audio: new Blob([]), audioName: "question.wav" }],
  ["audio and intent together", { context: context(), intent: "why_change", audio: new Blob([wav(1)]), audioName: "question.wav" }],
  ["bad duration field", { context: context(), audio: new Blob([wav(1)]), audioName: "question.wav", durationMs: "abc" }],
  ["duration over 20 seconds", { context: context(), audio: new Blob([wav(1)]), audioName: "question.wav", durationMs: "20001" }],
  ["WAV over 20 seconds", { context: context(), audio: new Blob([wav(20.5)]), audioName: "question.wav" }],
])("rejects %s before calling Sarvam", async (_, fields) => {
  const response = await ask(fields);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "invalid_input" });
  expect(fetcher).not.toHaveBeenCalled();
});

it("rejects an audio upload over 4 MB with 413", async () => {
  const response = await ask({
    context: context(), audio: new Blob([new Uint8Array(4 * 1024 * 1024 + 1)]), audioName: "question.webm",
  });
  expect(response.status).toBe(413);
  expect(await response.json()).toMatchObject({ code: "file_too_large" });
  expect(fetcher).not.toHaveBeenCalled();
});

it("transcribes audio with saaras:v4, picks intent with Prism, then explains", async () => {
  const text = "Your bill rose by ₹613.50. Higher daily use was the biggest cause.";
  fetcher.mockResolvedValueOnce(transcriptionReply("Why did my bill go up?"))
    .mockResolvedValueOnce(prismReply("why_change"))
    .mockResolvedValueOnce(modelReply(text));
  const response = await ask({
    context: context(), audio: new Blob([wav(2)]), audioName: "question.wav", durationMs: "2000",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    transcript: "Why did my bill go up?", intent: "why_change", text, source: "model",
    speechToken: expect.any(String),
  });
  expect(fetcher).toHaveBeenCalledTimes(3);

  const [sttUrl, sttInit] = fetcher.mock.calls[0];
  expect(sttUrl).toBe("https://api.sarvam.ai/speech-to-text");
  expect(sttInit.method).toBe("POST");
  const sttForm = sttInit.body as FormData;
  expect([...sttForm.keys()].sort()).toEqual(["file", "language_code", "mode", "model"]);
  expect(sttForm.get("model")).toBe("saaras:v4");
  expect(sttForm.get("mode")).toBe("transcribe");
  expect(sttForm.get("language_code")).toBe("unknown");
  expect((sttForm.get("file") as File).name).toBe("question.wav");

  const [prismUrl, prismInit] = fetcher.mock.calls[1];
  expect(prismUrl).toBe("https://api.sarvam.ai/v2/systemone");
  const prismBody = JSON.parse(prismInit.body);
  expect(prismBody.model).toBe("sarvam-prism");
  expect(prismBody.state).toMatchObject({ utility: "electricity", question: "Why did my bill go up?" });
  expect(prismBody.questions.intent.type).toBe("choice");
  expect(Object.keys(prismBody.questions.intent.criteria).sort())
    .toEqual(["biggest_cause", "how_to_save", "other", "why_change"]);
  expect(Object.keys(prismBody.questions.intent).sort()).toEqual(["criteria", "instructions", "type"]);
  expect(JSON.stringify(prismBody)).not.toContain(sample.connectionKey);

  const [chatUrl, chatInit] = fetcher.mock.calls[2];
  expect(chatUrl).toBe("https://api.sarvam.ai/v2/chat/completions");
  const chatBody = JSON.parse(chatInit.body);
  expect(JSON.stringify(chatBody)).not.toContain("Why did my bill go up?");
  expect(JSON.stringify(chatBody)).not.toContain(sample.connectionKey);
});

it("returns the transcript and button-equivalent template for an other intent from voice", async () => {
  fetcher.mockResolvedValueOnce(transcriptionReply("What is the weather?"))
    .mockResolvedValueOnce(prismReply("other"));
  const response = await ask({
    context: context({ utility: "gas" }), audio: new Blob([wav(1)]), audioName: "question.wav",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    transcript: "What is the weather?", intent: "other", source: "template",
    text: "I can explain why your gas bill changed or its biggest cause. Ask one of those or tap a question.",
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("rejects an empty or failed transcript and a malformed Prism answer", async () => {
  fetcher.mockResolvedValueOnce(transcriptionReply("   "));
  const empty = await ask({ context: context(), audio: new Blob([wav(1)]), audioName: "question.wav" });
  expect(empty.status).toBe(400);
  expect(await empty.json()).toMatchObject({ code: "invalid_input" });
  expect(fetcher).toHaveBeenCalledTimes(1);

  fetcher.mockReset();
  fetcher.mockResolvedValueOnce(new Response("bad request", { status: 400 }));
  const rejected = await ask({ context: context(), audio: new Blob([wav(1)]), audioName: "question.wav" });
  expect(rejected.status).toBe(400);
  expect(await rejected.json()).toMatchObject({ code: "invalid_input" });
  expect(fetcher).toHaveBeenCalledTimes(1);

  fetcher.mockReset();
  fetcher.mockResolvedValueOnce(transcriptionReply("Why did my bill go up?"))
    .mockResolvedValueOnce(Response.json({
      model: "sarvam-prism",
      answers: { intent: { type: "choice", choice: "refund_my_money", confidence: 0.5, probabilities: {} } },
    }));
  const malformed = await ask({ context: context(), audio: new Blob([wav(1)]), audioName: "question.wav" });
  expect(malformed.status).toBe(502);
  expect(await malformed.json()).toMatchObject({ code: "provider_error" });
  expect(fetcher).toHaveBeenCalledTimes(2);

  fetcher.mockReset();
  fetcher.mockResolvedValueOnce(transcriptionReply("Why did my bill go up?"))
    .mockResolvedValueOnce(new Response("bad request", { status: 422 }));
  const prismRejected = await ask({ context: context(), audio: new Blob([wav(1)]), audioName: "question.wav" });
  expect(prismRejected.status).toBe(502);
  expect(await prismRejected.json()).toMatchObject({ code: "provider_error" });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("falls back to Dictate when Saaras is unavailable", async () => {
  const text = "Your bill rose by ₹613.50. Higher daily use was the biggest cause.";
  fetcher.mockResolvedValueOnce(new Response("unavailable", { status: 503, headers: { "Retry-After": "0" } }))
    .mockResolvedValueOnce(new Response("unavailable", { status: 503, headers: { "Retry-After": "0" } }))
    .mockResolvedValueOnce(new Response("unavailable", { status: 503, headers: { "Retry-After": "0" } }))
    .mockResolvedValueOnce(Response.json({
      transcript: "why did my bill go up",
      text: "Why did my bill go up?",
    }))
    .mockResolvedValueOnce(prismReply("why_change"))
    .mockResolvedValueOnce(modelReply(text));
  const response = await ask({
    context: context(), audio: new Blob([wav(2)]), audioName: "question.wav", durationMs: "2000",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ transcript: "Why did my bill go up?", intent: "why_change" });
  expect(fetcher.mock.calls[3][0]).toBe("https://api.sarvam.ai/v2/dictate");
  const dictateForm = fetcher.mock.calls[3][1].body as FormData;
  expect(dictateForm.get("model")).toBe("dictate-v1-2026-11-05");
  expect(dictateForm.get("mode")).toBe("transcribe");
});
