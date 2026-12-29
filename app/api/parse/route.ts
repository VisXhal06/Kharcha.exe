import { randomBytes } from "node:crypto";
import { parsePollAfterMs, startParse } from "../../../lib/sarvam/parse";
import { Failure, boundedBody, failure, json } from "../../../lib/server/http";
import { digest, jobCookie, sign } from "../../../lib/server/tokens";

const limit = 4 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const body = await boundedBody(request, limit + 16 * 1024);
    const form = await body.formData().catch(() => { throw new Failure("invalid_input"); });
    const file = form.get("file");
    if (!(file instanceof File) || form.getAll("file").length !== 1) throw new Failure("invalid_input");
    if (file.size > limit) throw new Failure("file_too_large");
    const owner = randomBytes(32).toString("base64url");
    const binding = digest("owner", owner);
    const token = sign("parse", await startParse(file, request), binding);
    const response = json({ token, pollAfterMs: parsePollAfterMs }, 202);
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.headers.set("set-cookie", jobCookie(token) + "=" + owner + "; Path=/api/parse/; HttpOnly; SameSite=Strict; Max-Age=1800" + secure);
    return response;
  } catch (error) { return failure(error); }
}
