import { z } from "zod";
import { languageSchema } from "../../../../lib/contracts";
import { downloadDub, readDub } from "../../../../lib/sarvam/dub";
import { Failure, failure, json } from "../../../../lib/server/http";
import { digest, jobCookie, verify } from "../../../../lib/server/tokens";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const name = jobCookie(token) + "=";
    const cookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(name));
    const raw = cookie && verify("dub", token, digest("owner", cookie.slice(name.length)));
    if (!raw) throw new Failure("not_found");
    const job = z.object({ id: z.string().min(1), target: languageSchema }).parse(JSON.parse(raw));
    const result = await readDub(job.id, job.target);
    if (result.status === "processing") return json({ status: "processing", pollAfterMs: 5000 });
    if (result.status === "failed") return json({ status: "failed", error: new Failure("provider_error").body });
    return new Response(await downloadDub(result.url), { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}
