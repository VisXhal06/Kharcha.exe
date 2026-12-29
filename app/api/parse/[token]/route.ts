import { readParse } from "../../../../lib/sarvam/parse";
import { Failure, failure, json } from "../../../../lib/server/http";
import { digest, jobCookie, verify } from "../../../../lib/server/tokens";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const name = jobCookie(token) + "=";
    const cookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(name));
    const jobId = cookie && verify("parse", token, digest("owner", cookie.slice(name.length)));
    if (!jobId) throw new Failure("not_found");
    const result = await readParse(jobId);
    if (result.status === "processing") return json({ status: "processing", pollAfterMs: 5000 });
    if (result.status === "failed") return json({ status: "failed", error: new Failure("unreadable").body });
    return json({ status: "ready", text: result.text });
  } catch (error) { return failure(error); }
}
