import { randomBytes } from "node:crypto";
import { z } from "zod";
import { languageSchema } from "../../../lib/contracts";
import { startDub } from "../../../lib/sarvam/dub";
import { speakWav } from "../../../lib/sarvam/tts";
import { reserveCall } from "../../../lib/server/limits";
import { Failure, failure, json, readJson } from "../../../lib/server/http";
import { digest, jobCookie, sign, verify } from "../../../lib/server/tokens";

const input = z.object({
  text: z.string().min(1).max(2500),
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
    await reserveCall(request);
    const wav = await speakWav(text, language, request);
    const jobId = await startDub(wav, language, target);
    const owner = randomBytes(32).toString("base64url");
    const token = sign("dub", JSON.stringify({ id: jobId, target }), digest("owner", owner));
    const response = json({ token, pollAfterMs: 5000 }, 202);
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.headers.set("set-cookie", jobCookie(token) + "=" + owner + "; Path=/api/dub/; HttpOnly; SameSite=Strict; Max-Age=1800" + secure);
    return response;
  } catch (error) { return failure(error); }
}
