import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as translate } from "../../app/api/translate/route";
import { POST as shareNote } from "../../app/api/share-note/route";
import { POST as explainRoute } from "../../app/api/explain/route";
import { POST as parseStart } from "../../app/api/parse/route";
import { GET as parsePoll } from "../../app/api/parse/[token]/route";
import { POST as dubStart } from "../../app/api/dub/route";
import { GET as dubPoll } from "../../app/api/dub/[token]/route";
import * as coworkRoute from "../../app/api/cowork/route";
import { digest, sign } from "../../lib/server/tokens";
import { requestCowork, requestShareNote } from "../../lib/client/products";
import { dictionaries } from "../../lib/i18n";
import type { ExplainRequest, Language } from "../../lib/contracts";

const sample = {
  periodStart: "2026-01-01", periodEnd: "2026-02-01", billingDays: 60, units: 200,
  energyPaise: 120000, fixedPaise: 0, fuelPaise: 0, dutyPaise: 0, otherPaise: 0,
  arrearsPaise: 0, creditsPaise: 0, totalPaise: 120000, connectionKey: "sample-private-identifier",
};
const fetcher = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetcher);
  vi.stubEnv("SARVAM_API_KEY", "mock");
  vi.stubEnv("REDIS_URL", "");
  vi.stubEnv("SIGNING_SECRET", "sample-signing-secret");
  vi.stubEnv("SARVAM_COWORK_AGENT_ID", "agent-1");
});
afterEach(() => {
  fetcher.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const post = (body: unknown) => new Request("http://local", { method: "POST", body: JSON.stringify(body) });
const context = (language: Language = "en-IN", change = 61350, extra: Partial<ExplainRequest> = {}): ExplainRequest => ({
  oldBill: sample,
  newBill: { ...sample, periodStart: "2026-02-01", periodEnd: "2026-03-01", units: 279, billingDays: 62, energyPaise: 120000 + change },
  language,
  ...extra,
});
const speechToken = (text: string, language = "en-IN") =>
  sign("speech", digest("speech-text", text), digest("speech-language", language));
const good = "Our bill rose by ₹613.5 this time. We used 279 units in 62 days.";
const enTemplate = "Your current charges rose by ₹613.50. The biggest difference came from daily electricity use (₹434.00).";
const hiTemplate = "इस बार आपका बिजली शुल्क ₹613.50 बढ़ा। सबसे ज़्यादा असर रोज़ की बिजली खपत का रहा (₹434.00)।";

describe("translate", () => {
  it("translates only a signed explanation with Mayura", async () => {
    const text = "Your current charges rose by ₹613.50.";
    fetcher.mockResolvedValueOnce(Response.json({ translated_text: "आपके चालू शुल्क ₹613.50 बढ़े।" }));
    const response = await translate(post({ text, language: "en-IN", target: "hi-IN", speechToken: speechToken(text) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ language: "hi-IN", text: "आपके चालू शुल्क ₹613.50 बढ़े।" });
    expect(fetcher.mock.calls[0][0]).toBe("https://api.sarvam.ai/translate");
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ model: "mayura:v1", source_language_code: "en-IN" });
  });

  it("refuses unsigned text and reports a bad provider reply", async () => {
    const body = { text: "Hello", language: "en-IN", target: "hi-IN", speechToken: "nope" };
    expect((await translate(post(body))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(Response.json({}));
    expect((await translate(post({ ...body, speechToken: speechToken("Hello") }))).status).toBe(502);
  });
});

describe("family note", () => {
  const gemma = (content: string, finish_reason: string | undefined = "stop") =>
    Response.json({ choices: [{ message: { content }, finish_reason }] });
  const note = async (input: ExplainRequest) => {
    const response = await shareNote(post(input));
    expect(response.status).toBe(200);
    return response.json();
  };

  it("returns Gemma's grounded note as model text, from localized calculated facts", async () => {
    fetcher.mockResolvedValueOnce(gemma(good));
    expect(await note(context())).toMatchObject({ text: good, source: "model" });
    const sent = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(sent.model).toBe("gemma4");
    expect(sent.messages[0].content).toContain("English");
    expect(JSON.stringify(sent)).not.toContain(sample.connectionKey);
    expect(sent.messages[1].content).not.toContain("average_rate");
    expect(JSON.parse(sent.messages[1].content)).toMatchObject({
      change: "₹613.50", draft: enTemplate,
      parts: expect.arrayContaining([{ cause: "average cost per unit", amount: "₹139.50" }]),
    });
  });

  it("sends localized cause names in Hindi", async () => {
    const text = "इस बार हमारा बिल ₹613.50 बढ़ा।";
    fetcher.mockResolvedValueOnce(gemma(text));
    expect(await note(context("hi-IN"))).toMatchObject({ text, source: "model" });
    const sent = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(sent.messages[0].content).toContain("Hindi in Devanagari script");
    expect(sent.messages[1].content).toContain("प्रति यूनिट औसत लागत");
  });

  it.each([
    ["invented Devanagari amount", "hi-IN", -61350, "हमारा बिल ₹613.50 घटा। कुल ₹९९९ है।"],
    ["wrong direction", "en-IN", -61350, "Our bill rose by ₹613.50."],
    ["tariff claim", "en-IN", 61350, "Our bill rose by ₹613.50 because the tariff went up."],
    ["units as rupees", "en-IN", 61350, "Our bill rose by ₹613.50. Now it costs ₹279."],
    ["amount in words", "en-IN", 61350, "Our bill rose by ₹613.50. Two thousand rupees more."],
    ["wrong language", "gu-IN", 61350, "Our bill rose by ₹613.50."],
    ["wrong utility", "en-IN", 61350, "Our gas bill rose by ₹613.50."],
    ["invented appliance", "en-IN", 61350, "Our bill rose by ₹613.50. Switch off the fan."],
    ["savings without estimate", "en-IN", 61350, "Our bill rose by ₹613.50. We can save next time."],
  ] as const)("rejects %s", async (_name, language, change, text) => {
    fetcher.mockResolvedValueOnce(gemma(text));
    const body = await note(context(language, change));
    expect(body.source).toBe("template");
    expect(body.text).not.toBe(text);
  });

  it.each(["length", "content_filter", "tool_calls"])("rejects a reply that ended with %s", async (reason) => {
    fetcher.mockResolvedValueOnce(gemma(good, reason));
    expect(await note(context())).toMatchObject({ text: enTemplate, source: "template" });
  });

  it("rejects a reply without finish_reason", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: good } }] }));
    expect(await note(context())).toMatchObject({ text: enTemplate, source: "template" });
  });

  it("rejects an over-long reply instead of cutting it", async () => {
    fetcher.mockResolvedValueOnce(gemma("Our bill rose by ₹613.50 " + "and so ".repeat(400) + "on."));
    expect(await note(context())).toMatchObject({ text: enTemplate, source: "template" });
  });

  it("falls back to the localized template", async () => {
    fetcher.mockResolvedValueOnce(new Response("no", { status: 400 }));
    expect(await note(context("hi-IN"))).toMatchObject({ text: hiTemplate, source: "template" });
    fetcher.mockResolvedValueOnce(gemma("Nonsense."));
    const fallen = await note(context("en-IN", -50000));
    expect(fallen.text).toMatch(/^Your current charges fell by ₹500\.00\./);
  });

  it("uses the same template as explain in all 11 languages", async () => {
    for (const language of Object.keys(dictionaries) as Language[]) {
      const input = context(language, 61350, { utility: "gas" });
      fetcher.mockResolvedValueOnce(Response.json({ choices: [] }));
      const expected = await (await explainRoute(post(input))).json();
      fetcher.mockResolvedValueOnce(gemma(""));
      expect(await note(input)).toMatchObject({ text: expected.text, source: "template" });
    }
  });

  it("rejects invalid input without a provider call", async () => {
    const savings = { watts: 100, quantity: 1, fewerHoursPerDay: 1, days: 30 };
    expect((await shareNote(post(context("en-IN", 61350, { utility: "gas", savings })))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps source on the client", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ text: enTemplate, source: "template" }));
    expect(await requestShareNote(context())).toEqual({ text: enTemplate, source: "template" });
    fetcher.mockResolvedValueOnce(Response.json({ text: enTemplate }));
    await expect(requestShareNote(context())).rejects.toMatchObject({ code: "provider_error" });
  });
});

describe("bill helper", () => {
  const base = "https://chat.sarvamclaw.sarvam.ai";
  const sse = (...events: object[]) => events.map((event, index) => `id: ${index + 1}\ndata: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
  const start = { type: "start", messageId: "resp_1" };
  const delta = (text: string) => ({ type: "text-delta", id: "txt_1", delta: text });
  const finish = { type: "finish", finishReason: "stop" };
  let calls: string[];

  function mockAgent(stream: string | (() => Response), remove: () => Response = () => new Response(null, { status: 204 })) {
    calls = [];
    fetcher.mockImplementation(async (url: string, init: RequestInit) => {
      const call = `${init.method ?? "GET"} ${url.replace(base, "")}`;
      calls.push(call);
      if (call === "POST /v1/conversations") return Response.json({ id: "conv-1" });
      if (call === "POST /v1/responses") return typeof stream === "string" ? new Response(stream) : stream();
      if (call === "POST /v1/conversations/conv-1/stop") return Response.json({});
      if (call === "DELETE /v1/conversations/conv-1") return remove();
      return new Response("unexpected", { status: 404 });
    });
  }
  const ask = (input = context()) => coworkRoute.POST(post({ context: input, question: "Why did my bill change?" }));

  it("reports whether a pre-provisioned agent is configured", async () => {
    expect(await (await coworkRoute.GET()).json()).toEqual({ configured: true });
    vi.stubEnv("SARVAM_COWORK_AGENT_ID", "");
    expect(await (await coworkRoute.GET()).json()).toEqual({ configured: false });
    vi.stubEnv("SARVAM_COWORK_AGENT_ID", "agent-1");
    vi.stubEnv("SARVAM_API_KEY", "");
    expect(await (await coworkRoute.GET()).json()).toEqual({ configured: false });
  });

  it("never creates or deploys an agent when the ID is absent", async () => {
    vi.stubEnv("SARVAM_COWORK_AGENT_ID", "");
    mockAgent(sse(start, delta(good), finish));
    expect((await ask()).status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps only text-delta events and deletes the conversation", async () => {
    const text = "Our bill rose by ₹613.50. Use went from 200 to 279. 62 days were billed.";
    mockAgent(": ping\n\n" + sse(start, { type: "start-step" },
      { type: "reasoning-delta", id: "r1", delta: "I should think about this." },
      { type: "text-start", id: "txt_1" }, delta(text.slice(0, 10)), delta(text.slice(10)),
      { type: "text-end", id: "txt_1" }, { type: "some-future-event" }, finish).replace(/\n/g, "\r\n"));
    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text, source: "model" });
    expect(calls).toEqual(["POST /v1/conversations", "POST /v1/responses", "DELETE /v1/conversations/conv-1"]);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ agentId: "agent-1" });
    const message: string = JSON.parse(fetcher.mock.calls[1][1].body).message.parts[0].text;
    expect(message).toContain("daily electricity use");
    expect(message).toContain("Why did my bill change?");
    expect(message).not.toContain(sample.connectionKey);
  });

  it.each([
    ["an invented amount", "en-IN", "Your bill rose by ₹613.50 and is now ₹2500.00.", enTemplate],
    ["a percentage", "en-IN", "Your bill rose by ₹613.50, about 50%.", enTemplate],
    ["no change amount", "en-IN", "Your bill is fine.", enTemplate],
    ["the wrong language", "hi-IN", good, hiTemplate],
    ["the wrong utility", "en-IN", "Your gas bill rose by ₹613.50.", enTemplate],
  ] as const)("replaces %s with the localized template", async (_name, language, text, expected) => {
    mockAgent(sse(start, delta(text), finish));
    expect(await (await ask(context(language))).json()).toEqual({ text: expected, source: "template" });
  });

  it.each([
    ["error only", sse(start, { type: "error", errorText: "secret detail" })],
    ["error after text", sse(start, delta(good), { type: "error", errorText: "secret detail" }, finish)],
    ["interruption", sse(start, delta(good), { type: "data-stream-interrupted", data: { reason: "x" } }, finish)],
    ["stopped", sse(start, delta(good), { type: "data-stopped", data: { reason: "x" } }, finish)],
    ["turn limit", sse(start, delta(good), { type: "data-turn-limit", data: { kind: "tokens" } }, finish)],
    ["truncated", sse(start, delta(good), { type: "finish", finishReason: "length" })],
    ["missing finish", sse(start, delta(good))],
    ["empty text", sse(start, delta("  "), finish)],
    ["reasoning only", sse(start, { type: "reasoning-delta", delta: good }, finish)],
    ["tool use", sse(start, { type: "tool-input-available", toolCallId: "t", toolName: "web_search", input: {} }, delta(good), finish)],
    ["clarify", sse(start, { type: "data-clarify-request", data: { requestId: "q" } })],
    ["malformed JSON", "data: {\"type\": \"text-delta\", \"delta\": \"" + good + "\"\n\n" + sse(finish)],
    ["non-stream body", JSON.stringify({ delta: good })],
  ])("fails on %s and still deletes the conversation", async (_name, stream) => {
    mockAgent(stream);
    const response = await ask();
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "provider_error" });
    expect(calls.at(-1)).toBe("DELETE /v1/conversations/conv-1");
  });

  it("stops reading as soon as the turn needs an action", async () => {
    mockAgent(() => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ type: "data-clarify-request", data: {} })}\n\n`));
      },
    })));
    expect((await ask()).status).toBe(502);
    expect(calls.at(-1)).toBe("DELETE /v1/conversations/conv-1");
  });

  it("deletes the conversation when sending fails", async () => {
    mockAgent(() => new Response("down", { status: 500 }));
    expect((await ask()).status).toBe(502);
    expect(calls.at(-1)).toBe("DELETE /v1/conversations/conv-1");
  });

  it("keeps a checked answer when deletion fails", async () => {
    mockAgent(sse(start, delta(good), finish), () => new Response("down", { status: 500 }));
    expect(await (await ask()).json()).toEqual({ text: good, source: "model" });
  });

  it("rejects invalid input without a provider call", async () => {
    expect((await coworkRoute.POST(post({ context: context(), question: " " }))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps source on the client", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ text: good, source: "model" }));
    expect(await requestCowork({ context: context(), question: "Why?" })).toEqual({ text: good, source: "model" });
  });
});

describe("parse", () => {
  async function begin() {
    fetcher.mockResolvedValueOnce(Response.json({ job_id: "parse-job" }));
    const form = new FormData();
    form.set("file", new Blob(["%PDF-1.7 sample"], { type: "application/pdf" }), "sample.pdf");
    const started = await parseStart(new Request("http://local/api/parse", { method: "POST", body: form }));
    expect(started.status).toBe(202);
    const { token } = await started.json();
    const cookie = started.headers.get("set-cookie")!.split(";")[0];
    return (withCookie = true) => parsePoll(new Request("http://local", { headers: withCookie ? { cookie } : {} }),
      { params: Promise.resolve({ token }) });
  }

  it("starts Parse and binds polling to the browser", async () => {
    const poll = await begin();
    const parseForm = fetcher.mock.calls[0][1].body as FormData;
    expect(parseForm.get("output_format")).toBe("md");
    expect((await poll(false)).status).toBe(404);
    fetcher.mockResolvedValueOnce(Response.json({ status: "running" }));
    expect(await (await poll()).json()).toEqual({ status: "processing", pollAfterMs: 5000 });
  });

  it("returns completed text in reading order", async () => {
    const poll = await begin();
    fetcher.mockResolvedValueOnce(Response.json({ status: "completed" })).mockResolvedValueOnce(Response.json({
      documents: [{ pages: [{ page_num: 1, blocks: [
        { text: "<b>Units 200</b>", reading_order: 2 }, { text: "Sample bill", reading_order: 1 },
      ] }] }],
    }));
    expect(await (await poll()).json()).toEqual({ status: "ready", text: "Sample bill\nUnits 200" });
  });

  it("reports failed jobs and malformed results", async () => {
    const poll = await begin();
    fetcher.mockResolvedValueOnce(Response.json({ status: "failed" }));
    expect(await (await poll()).json()).toMatchObject({ status: "failed", error: { code: "unreadable" } });
    fetcher.mockResolvedValueOnce(Response.json({ status: "completed" })).mockResolvedValueOnce(Response.json({ documents: "x" }));
    expect((await poll()).status).toBe(502);
  });

  it("refuses an unsupported file", async () => {
    const form = new FormData();
    form.set("file", new Blob(["plain text"]), "a.txt");
    expect((await parseStart(new Request("http://local", { method: "POST", body: form }))).status).toBe(415);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("dubbing", () => {
  const wav = Buffer.from("RIFF0000WAVEfmt ");
  const text = "Your current charges rose by ₹613.50.";
  const body = (target = "hi-IN") => ({ text, language: "en-IN", target, speechToken: speechToken(text) });
  const exported = (status: string, target_language = "hi-IN") => Response.json({ data: { exports: [
    { export_type: "audio", target_language, status, download_url: status === "completed" ? "https://files.example/dub.wav" : null },
  ] } });
  const live = (status: string) => Response.json({ data: { status } });

  async function begin(target = "hi-IN") {
    fetcher.mockResolvedValueOnce(Response.json({ audios: [wav.toString("base64")] }))
      .mockResolvedValueOnce(Response.json({ data: { job_id: "dub-1", upload_url: "https://files.example/up" } }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ data: { job_id: "dub-1", status: "queued" } }));
    const started = await dubStart(post(body(target)));
    expect(started.status).toBe(202);
    const { token } = await started.json();
    const cookie = started.headers.get("set-cookie")!.split(";")[0];
    return (withCookie = true) => dubPoll(new Request("http://local", { headers: withCookie ? { cookie } : {} }),
      { params: Promise.resolve({ token }) });
  }

  it("refuses dubbing without a matching speech token", async () => {
    expect((await dubStart(post({ ...body(), speechToken: "nope" }))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends a documented preset voice with cloning off", async () => {
    await begin("od-IN");
    expect(fetcher.mock.calls[1][0]).toBe("https://api.sarvam.ai/dubbing/jobs");
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({
      src_lang: "en-IN", target_langs: ["or-IN"], export_options: ["audio"],
      voice_cloning: false, voice_id: "ishita", num_speakers: 1, editor_flow: false,
    });
    expect(fetcher.mock.calls[2][1].method).toBe("PUT");
    expect(fetcher.mock.calls[3][0]).toBe("https://api.sarvam.ai/dubbing/jobs/dub-1/start");
  });

  it("reports a rejected job", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ audios: [wav.toString("base64")] }))
      .mockResolvedValueOnce(new Response("no", { status: 400 }));
    expect((await dubStart(post(body()))).status).toBe(502);
  });

  it("polls until the audio is ready", async () => {
    const poll = await begin();
    expect((await poll(false)).status).toBe(404);
    fetcher.mockResolvedValueOnce(live("in_progress"));
    expect(await (await poll()).json()).toEqual({ status: "processing", pollAfterMs: 5000 });
    fetcher.mockResolvedValueOnce(live("completed")).mockResolvedValueOnce(exported("in_progress"));
    expect(await (await poll()).json()).toEqual({ status: "processing", pollAfterMs: 5000 });
    fetcher.mockResolvedValueOnce(live("completed")).mockResolvedValueOnce(exported("completed"))
      .mockResolvedValueOnce(new Response(new Uint8Array(wav)));
    const ready = await poll();
    expect(ready.headers.get("content-type")).toBe("audio/wav");
    expect(Buffer.from(await ready.arrayBuffer())).toEqual(wav);
  });

  it.each(["failed", "deleted"])("stops polling a %s job", async (status) => {
    const poll = await begin();
    fetcher.mockResolvedValueOnce(live(status));
    expect(await (await poll()).json()).toMatchObject({ status: "failed", error: { code: "provider_error" } });
  });

  it.each(["completed", "partial_failure"])("stops polling a failed export on a %s job", async (status) => {
    const poll = await begin();
    fetcher.mockResolvedValueOnce(live(status)).mockResolvedValueOnce(exported("failed"));
    expect(await (await poll()).json()).toMatchObject({ status: "failed" });
  });

  it("refuses audio whose declared size is over the limit", async () => {
    const poll = await begin();
    fetcher.mockResolvedValueOnce(live("completed")).mockResolvedValueOnce(exported("completed"))
      .mockResolvedValueOnce(new Response(new Uint8Array(wav), { headers: { "content-length": String(64 * 1024 * 1024) } }));
    expect((await poll()).status).toBe(502);
  });

  it("cuts off an undeclared download that passes the limit", async () => {
    const poll = await begin();
    let sent = 0;
    const chunk = new Uint8Array(1024 * 1024);
    fetcher.mockResolvedValueOnce(live("completed")).mockResolvedValueOnce(exported("completed"))
      .mockResolvedValueOnce(new Response(new ReadableStream({
        pull(controller) {
          if (sent++ < 40) controller.enqueue(chunk); else controller.close();
        },
      })));
    const response = await poll();
    if (response.ok) await expect(response.arrayBuffer()).rejects.toThrow();
    else expect(response.status).toBe(502);
    expect(sent).toBeLessThan(30);
  });
});

describe("Voice Agents", () => {
  it("is switched off and its SDK is not installed", () => {
    expect(existsSync("app/api/sarvam/[...path]/route.ts")).toBe(false);
    expect(existsSync("app/api/voice-agent/route.ts")).toBe(false);
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    expect(manifest.dependencies["@sarvam/voice-agents-sdk"]).toBeUndefined();
    const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
    expect(lock.packages["node_modules/node"]).toBeUndefined();
  });
});

describe("disclosure copy", () => {
  it("says where the Parse file and the helper question go", () => {
    expect(dictionaries["en-IN"].parseHint).toMatch(/sent to Sarvam AI to read/);
    expect(dictionaries["en-IN"].parseHint).toMatch(/Our server does not store it/);
    expect(dictionaries["en-IN"].parseHint).not.toMatch(/stays in this browser/);
    expect(dictionaries["en-IN"]).toHaveProperty("coworkPrivacy", expect.stringMatching(/sent to the Sarvam AI service/));
    for (const copy of Object.values(dictionaries)) expect(copy).toHaveProperty("coworkPrivacy", expect.any(String));
  });
});
