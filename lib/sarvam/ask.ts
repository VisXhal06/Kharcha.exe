import { z } from "zod";
import { askIntentSchema, type AskIntent, type Utility } from "../contracts";
import { Failure } from "../server/http";
import { sarvam } from "./client";
import { dictateClip } from "./dictate";

const transcription = z.object({ transcript: z.string() });
const prismAnswer = z.object({
  answers: z.object({
    intent: z.object({ type: z.literal("choice"), choice: askIntentSchema }),
  }),
});

export async function transcribe(audio: File, request: Request): Promise<string> {
  const form = new FormData();
  form.set("file", audio, audio.name || "question.webm");
  form.set("model", "saaras:v4");
  form.set("mode", "transcribe");
  form.set("language_code", "unknown");
  try {
    const reply = await sarvam("/speech-to-text", { body: form, paid: request });
    const parsed = transcription.safeParse(reply);
    if (!parsed.success) throw new Failure("provider_error");
    const transcript = parsed.data.transcript.trim();
    if (!transcript) throw new Failure("invalid_input");
    if (transcript.length > 2000) throw new Failure("provider_error");
    return transcript;
  } catch (error) {
    if (error instanceof Failure && (error.code === "limit_reached" || error.code === "invalid_input")) throw error;
    return dictateClip(audio, request);
  }
}

export async function pickIntent(transcript: string, utility: Utility, request: Request): Promise<AskIntent> {
  const body = {
    model: "sarvam-prism",
    state: { utility: utility === "gas" ? "piped gas" : "electricity", question: transcript },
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
  };
  const reply = await sarvam("/v2/systemone", { paid: request, body: JSON.stringify(body) });
  const parsed = prismAnswer.safeParse(reply);
  if (!parsed.success) throw new Failure("provider_error");
  return parsed.data.answers.intent.choice;
}
