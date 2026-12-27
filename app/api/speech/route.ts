import { z } from "zod";
import { languageSchema, type Language } from "../../../lib/contracts";
import { sarvam } from "../../../lib/sarvam/client";
import { Failure, failure, readJson } from "../../../lib/server/http";
import { digest, verify } from "../../../lib/server/tokens";

const input = z.object({ text: z.string().min(1).max(2500), language: languageSchema, speechToken: z.string().max(1024) });
// Bulbul v4-flash personas for each shipped language. Odia voices use the `or` tag.
const speakers: Record<Language, string> = {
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
export async function POST(request: Request) {
  try {
    const parsed = input.safeParse(await readJson(request));
    if (!parsed.success) throw new Failure("invalid_input");
    const { text, language, speechToken } = parsed.data;
    if (verify("speech", speechToken, digest("speech-language", language)) !== digest("speech-text", text))
      throw new Failure("invalid_input");
    const reply = await sarvam("/text-to-speech", { paid: request, body: JSON.stringify({
      model: "bulbul:v4-flash", text, language_code: language,
      speaker: speakers[language], output_audio_codec: "wav",
    }) });
    const { audios } = z.object({ audios: z.array(z.base64().min(1)).length(1) }).parse(reply);
    const bytes = Buffer.from(audios[0], "base64");
    if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE")
      throw new Failure("provider_error");
    return new Response(bytes, { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}
