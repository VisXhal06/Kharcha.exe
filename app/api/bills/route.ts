import type { Utility } from "../../../lib/contracts";
import { randomBytes } from "node:crypto";
import { startJob, pollAfterMs } from "../../../lib/sarvam/extract";
import { Failure, boundedBody, failure, json } from "../../../lib/server/http";
import { digest, jobCookie, sign } from "../../../lib/server/tokens";

const limit = 4 * 1024 * 1024;
export async function POST(request: Request) {
  try {
    const body = await boundedBody(request, limit + 16 * 1024);
    const form = await body.formData().catch(() => { throw new Failure("invalid_input"); });
    const file = form.get("file");
    if (!(file instanceof File) || form.getAll("file").length !== 1) throw new Failure("invalid_input");
    const utilityFields = form.getAll("utility");
    const rawUtility = utilityFields[0] ?? null;
    if (utilityFields.length > 1
      || (rawUtility !== null && rawUtility !== "electricity" && rawUtility !== "gas")) {
      throw new Failure("invalid_input");
    }
    const utility: Utility = rawUtility === "gas" ? "gas" : "electricity";
    if (file.size > limit) throw new Failure("file_too_large");
    const owner = randomBytes(32).toString("base64url");
    const binding = digest("owner", owner);
    const token = sign("bill", JSON.stringify(await startJob(file, request, utility)), binding);
    const response = json({ token, pollAfterMs }, 202);
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.headers.set("set-cookie", jobCookie(token) + "=" + owner + "; Path=/api/bills/; HttpOnly; SameSite=Strict; Max-Age=1800" + secure);
    return response;
  } catch (error) { return failure(error); }
}
