import { z } from "zod";
import type { Language } from "../contracts";
import { Failure } from "../server/http";
import { sarvam } from "./client";

const translated = z.object({ translated_text: z.string().min(1) });

export async function translateWithMayura(
  text: string,
  source: Language,
  target: Language,
  request: Request,
): Promise<string> {
  if (text.length > 1000) throw new Failure("invalid_input");
  const reply = await sarvam("/translate", {
    paid: request,
    body: JSON.stringify({
      input: text,
      source_language_code: source,
      target_language_code: target,
      model: "mayura:v1",
      mode: "modern-colloquial",
      numerals_format: "international",
    }),
  });
  const parsed = translated.safeParse(reply);
  if (!parsed.success) throw new Failure("provider_error");
  return parsed.data.translated_text.trim();
}
