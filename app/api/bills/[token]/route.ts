import { getJob } from "../../../../lib/sarvam/extract";
import { Failure, failure, json } from "../../../../lib/server/http";
import { digest, jobCookie, verify } from "../../../../lib/server/tokens";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const name = jobCookie(token) + "=";
    const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(name));
    const value = cookie && verify("bill", token, digest("owner", cookie.slice(name.length)));
    if (!value) throw new Failure("not_found");
    // Older signed tokens contained just the provider job ID.
    const job = value.startsWith("{") ? JSON.parse(value) : { id: value, encrypted: false };
    return json(await getJob(job.id, job.encrypted));
  } catch (error) { return failure(error); }
}
