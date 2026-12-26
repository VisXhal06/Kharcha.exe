import type { ApiError } from "../contracts";

const errors = {
  invalid_input: [400, "Check the supplied fields.", false],
  file_too_large: [413, "Use a file no larger than 4 MB.", false],
  unsupported_file: [415, "Use a PDF, JPEG or PNG.", false],
  password_protected: [400, "Use an unlocked PDF or enter the fields manually.", false],
  unreadable: [400, "Try the original PDF or enter the fields manually.", false],
  not_found: [404, "This job is unavailable or has expired.", false],
  limit_reached: [429, "The call limit has been reached.", true],
  provider_error: [502, "The service is unavailable. Try again later.", true],
} as const;

export class Failure extends Error {
  constructor(readonly code: ApiError["code"]) { super(code); }
  get body(): ApiError {
    const [, message, retryable] = errors[this.code];
    return { code: this.code, message, retryable };
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
export function failure(error: unknown) {
  const safe = error instanceof Failure ? error : new Failure("provider_error");
  return json(safe.body, errors[safe.code][0]);
}

export async function boundedBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) throw new Failure("file_too_large");
  const reader = request.body?.getReader();
  if (!reader) throw new Failure("invalid_input");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new Failure("file_too_large");
      }
      chunks.push(new Uint8Array(value));
    }
  } finally { reader.releaseLock(); }
  return new Response(new Blob(chunks), { headers: { "content-type": request.headers.get("content-type") ?? "" } });
}

export async function readJson(request: Request): Promise<unknown> {
  const body = await boundedBody(request, 64 * 1024);
  return body.json().catch(() => { throw new Failure("invalid_input"); });
}
