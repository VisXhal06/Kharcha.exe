import { z } from "zod";
import { languageSchema } from "../../../lib/contracts";
import { translateWithMayura } from "../../../lib/sarvam/translate";
import { Failure, failure, json, readJson } from "../../../lib/server/http";
import { digest, sign, verify } from "../../../lib/server/tokens";

const input = z.object({
  text: z.string().min(1).max(1000),
  language: languageSchema,
  target: languageSchema,
  speechToken: z.string().max(1024),
});

export async function POST(request: Request) {
  try {
    const parsed = input.safeParse(await readJson(request));
    if (!parsed.success) throw new Failure("invalid_input");
    const { text, language, target, speechToken } = parsed.data;
    if (target === language) throw new Failure("invalid_input");
    if (verify("speech", speechToken, digest("speech-language", language)) !== digest("speech-text", text)) {
      throw new Failure("invalid_input");
    }
    const translated = await translateWithMayura(text, language, target, request);
    const binding = digest("speech-language", target);
    return json({
      text: translated,
      language: target,
      speechToken: sign("speech", digest("speech-text", translated), binding),
    });
  } catch (error) { return failure(error); }
}
