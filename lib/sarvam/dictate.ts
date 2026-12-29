import { z } from "zod";
import { Failure } from "../server/http";
import { sarvam } from "./client";

const dictateReply = z.object({
  transcript: z.string(),
  text: z.string(),
});

export async function dictateClip(audio: File, request: Request): Promise<string> {
  const form = new FormData();
  form.set("file", audio, audio.name || "question.webm");
  form.set("model", "dictate-v1-2026-11-05");
  form.set("mode", "transcribe");
  form.set("language_code", "auto");
  const reply = await sarvam("/v2/dictate", { body: form, paid: request });
  const parsed = dictateReply.safeParse(reply);
  if (!parsed.success) throw new Failure("provider_error");
  const text = (parsed.data.text || parsed.data.transcript).trim();
  if (!text) throw new Failure("invalid_input");
  if (text.length > 2000) throw new Failure("provider_error");
  return text;
}
