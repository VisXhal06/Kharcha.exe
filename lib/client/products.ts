import { apiErrorSchema, languageSchema, type ExplainRequest, type Language } from "../contracts";
import { RequestError, toRequestError } from "./errors";

async function readError(response: Response): Promise<never> {
  try {
    const parsed = apiErrorSchema.safeParse(await response.json());
    if (parsed.success) throw new RequestError(parsed.data.code, parsed.data.retryable, parsed.data.message);
  } catch (error) {
    if (error instanceof RequestError) throw error;
  }
  throw new RequestError("provider_error", true);
}

async function postJson(path: string, body: unknown, signal?: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) await readError(response);
  return response;
}

export async function requestTranslate(payload: {
  text: string; language: Language; target: Language; speechToken: string;
}, signal?: AbortSignal) {
  const response = await postJson("/api/translate", payload, signal);
  const data = await response.json() as { text?: unknown; language?: unknown; speechToken?: unknown };
  if (typeof data.text !== "string" || !languageSchema.safeParse(data.language).success || typeof data.speechToken !== "string") {
    throw new RequestError("provider_error", true);
  }
  return { text: data.text, language: data.language as Language, speechToken: data.speechToken };
}

export type CheckedReply = { text: string; source: "model" | "template" };

async function readCheckedReply(response: Response): Promise<CheckedReply> {
  const data = await response.json() as { text?: unknown; source?: unknown };
  if (typeof data.text !== "string" || (data.source !== "model" && data.source !== "template")) {
    throw new RequestError("provider_error", true);
  }
  return { text: data.text, source: data.source };
}

export async function requestShareNote(payload: ExplainRequest, signal?: AbortSignal) {
  return readCheckedReply(await postJson("/api/share-note", payload, signal));
}

export async function requestCowork(payload: { context: ExplainRequest; question: string }, signal?: AbortSignal) {
  return readCheckedReply(await postJson("/api/cowork", payload, signal));
}

export async function requestCoworkConfig(signal?: AbortSignal) {
  const response = await fetch("/api/cowork", { signal });
  if (!response.ok) await readError(response);
  const data = await response.json() as { configured?: unknown };
  return data.configured === true;
}

export async function startParse(file: File, signal?: AbortSignal) {
  const form = new FormData();
  form.set("file", file);
  let response: Response;
  try {
    response = await fetch("/api/parse", { method: "POST", body: form, signal });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) await readError(response);
  const data = await response.json() as { token?: unknown; pollAfterMs?: unknown };
  if (typeof data.token !== "string") throw new RequestError("provider_error", true);
  return { token: data.token, pollAfterMs: typeof data.pollAfterMs === "number" ? data.pollAfterMs : 5000 };
}

export async function waitForParse(token: string, firstDelayMs: number, signal?: AbortSignal) {
  let delay = firstDelayMs;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (signal?.aborted) throw new RequestError("provider_error", true, "aborted");
    const response = await fetch("/api/parse/" + encodeURIComponent(token), { signal });
    if (!response.ok) await readError(response);
    const data = await response.json() as { status?: unknown; text?: unknown; pollAfterMs?: unknown };
    if (data.status === "ready" && typeof data.text === "string") return data.text;
    if (data.status === "failed") throw new RequestError("unreadable", true);
    delay = typeof data.pollAfterMs === "number" ? data.pollAfterMs : 5000;
  }
  throw new RequestError("provider_error", true);
}

export async function startDub(payload: {
  text: string; language: Language; target: Language; speechToken: string;
}, signal?: AbortSignal) {
  const response = await postJson("/api/dub", payload, signal);
  const data = await response.json() as { token?: unknown; pollAfterMs?: unknown };
  if (typeof data.token !== "string") throw new RequestError("provider_error", true);
  return { token: data.token, pollAfterMs: typeof data.pollAfterMs === "number" ? data.pollAfterMs : 5000 };
}

export async function waitForDub(token: string, firstDelayMs: number, signal?: AbortSignal) {
  let delay = firstDelayMs;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (signal?.aborted) throw new RequestError("provider_error", true, "aborted");
    const response = await fetch("/api/dub/" + encodeURIComponent(token), { signal });
    if (!response.ok) await readError(response);
    const type = response.headers.get("content-type") ?? "";
    if (type.includes("audio/")) return response.blob();
    const data = await response.json() as { status?: unknown; pollAfterMs?: unknown };
    if (data.status === "failed") throw new RequestError("provider_error", true);
    delay = typeof data.pollAfterMs === "number" ? data.pollAfterMs : 5000;
  }
  throw new RequestError("provider_error", true);
}
