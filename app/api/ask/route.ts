import { compareBills, estimateSavings, orderBills } from "../../../lib/calc";
import { askIntentSchema, compareResultSchema, explainRequestSchema, type AskIntent } from "../../../lib/contracts";
import { pickIntent, transcribe } from "../../../lib/sarvam/ask";
import { answerIntent } from "../../../lib/sarvam/explain";
import { Failure, boundedBody, failure, json } from "../../../lib/server/http";
import { digest, sign } from "../../../lib/server/tokens";

const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const MAX_DURATION_MS = 20_000;
const MAX_BODY_BYTES = MAX_AUDIO_BYTES + 64 * 1024;

async function wavDurationMs(file: File): Promise<number | null> {
  const head = Buffer.from(await file.slice(0, 12).arrayBuffer());
  if (head.length < 12 || head.toString("ascii", 0, 4) !== "RIFF" || head.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  let offset = 12, byteRate = 0, dataSize = 0;
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    if (id === "fmt " && size >= 16 && offset + 20 <= bytes.length) {
      byteRate = bytes.readUInt32LE(offset + 16);
    }
    if (id === "data") {
      dataSize = Math.min(size, bytes.length - offset - 8);
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (!byteRate || !dataSize) return null;
  return Math.round((dataSize / byteRate) * 1000);
}

export async function POST(request: Request) {
  try {
    const body = await boundedBody(request, MAX_BODY_BYTES);
    const form = await body.formData().catch(() => { throw new Failure("invalid_input"); });
    const contexts = form.getAll("context");
    if (contexts.length !== 1 || typeof contexts[0] !== "string") throw new Failure("invalid_input");
    let rawContext: unknown;
    try { rawContext = JSON.parse(contexts[0]); } catch { throw new Failure("invalid_input"); }
    const input = explainRequestSchema.safeParse(rawContext);
    if (!input.success) throw new Failure("invalid_input");
    const context = input.data;
    if (context.utility === "gas" && context.savings) throw new Failure("invalid_input");

    const audios = form.getAll("audio");
    const intents = form.getAll("intent");
    if ((audios.length > 0) === (intents.length > 0)) throw new Failure("invalid_input");
    if (audios.length > 1 || intents.length > 1) throw new Failure("invalid_input");

    let audio: File | null = null;
    let intent: AskIntent;
    if (intents.length === 1) {
      const parsed = askIntentSchema.safeParse(intents[0]);
      if (!parsed.success) throw new Failure("invalid_input");
      intent = parsed.data;
    } else {
      const rawAudio = audios[0];
      if (!(rawAudio instanceof File) || rawAudio.size === 0) throw new Failure("invalid_input");
      if (rawAudio.size > MAX_AUDIO_BYTES) throw new Failure("file_too_large");
      const duration = form.get("durationMs");
      if (duration !== null) {
        if (typeof duration !== "string" || !/^\d+$/.test(duration)) throw new Failure("invalid_input");
        const ms = Number(duration);
        if (!Number.isSafeInteger(ms) || ms <= 0 || ms > MAX_DURATION_MS) throw new Failure("invalid_input");
      }
      const wavMs = await wavDurationMs(rawAudio);
      if (wavMs !== null && wavMs > MAX_DURATION_MS) throw new Failure("invalid_input");
      audio = rawAudio;
      intent = "other";
    }

    const result = compareBills(context.oldBill, context.newBill);
    if (!result.ok || !compareResultSchema.safeParse(result).success) throw new Failure("invalid_input");
    const [older, newer] = orderBills(context.oldBill, context.newBill);
    const estimate = context.savings ? estimateSavings(context.savings, newer) : null;
    if (context.savings && !estimate) throw new Failure("invalid_input");

    let transcript: string | null = null;
    if (audio) {
      transcript = await transcribe(audio, request);
      intent = await pickIntent(transcript, context.utility ?? "electricity", request);
    }
    const reply = await answerIntent(intent, result, estimate,
      { oldBill: older, newBill: newer, savings: context.savings, language: context.language, utility: context.utility }, request);
    const binding = digest("speech-language", context.language);
    return json({
      transcript, intent, ...reply,
      speechToken: sign("speech", digest("speech-text", reply.text), binding),
    });
  } catch (error) { return failure(error); }
}
