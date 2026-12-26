import { getJob } from "../../../../lib/sarvam/extract";
import { Failure, failure, json } from "../../../../lib/server/http";
import { digest, jobCookie, verify } from "../../../../lib/server/tokens";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const name = jobCookie(token) + "=";
    const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(name));
    const id = cookie && verify("bill", token, digest("owner", cookie.slice(name.length)));
    if (!id) throw new Failure("not_found");
    return json(await getJob(id));
  } catch (error) { return failure(error); }
}
