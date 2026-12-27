import {
  apiErrorSchema,
  askResponseSchema,
  billFieldsSchema,
  billStatusSchema,
  explainResponseSchema,
  type ApiError,
  type AskIntent,
  type AskResponse,
  type BillStatus,
  type ExplainRequest,
  type ExplainResponse,
  type Language,
  type Utility,
} from "../contracts";
import { RequestError, toRequestError, type ApiErrorCode } from "./errors";

const DEFAULT_RETRYABLE: Record<ApiErrorCode, boolean> = {
  invalid_input: false,
  file_too_large: false,
  unsupported_file: false,
  password_protected: false,
  unreadable: true,
  limit_reached: false,
  provider_error: true,
  not_found: false,
};

function fallbackFromStatus(status: number): ApiError {
  let code: ApiErrorCode = "provider_error";
  if (status === 400) code = "invalid_input";
  else if (status === 404) code = "not_found";
  else if (status === 413) code = "file_too_large";
  else if (status === 415) code = "unsupported_file";
  else if (status === 429) code = "limit_reached";
  return {
    code,
    message: "request_failed",
    retryable: DEFAULT_RETRYABLE[code],
  };
}

async function errorFromResponse(response: Response): Promise<RequestError> {
  let apiError: ApiError | null = null;
  try {
    const data: unknown = await response.json();
    const parsed = apiErrorSchema.safeParse(data);
    if (parsed.success) apiError = parsed.data;
  } catch {
    // Body was not valid JSON; fall back to the HTTP status mapping.
  }
  const error = apiError ?? fallbackFromStatus(response.status);
  return new RequestError(error.code, error.retryable, error.message);
}

export async function uploadBill(file: File, utility: Utility = "electricity",
  signal?: AbortSignal): Promise<{ token: string; pollAfterMs: number }> {
  const form = new FormData();
  form.set("file", file);
  form.set("utility", utility);
  let response: Response;
  try {
    response = await fetch("/api/bills", { method: "POST", body: form, signal });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) throw await errorFromResponse(response);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new RequestError("provider_error", true);
  }
  const parsed = data as { token?: unknown; pollAfterMs?: unknown };
  if (typeof parsed.token !== "string" || !parsed.token) throw new RequestError("provider_error", true);
  const pollAfterMs = typeof parsed.pollAfterMs === "number" && parsed.pollAfterMs >= 0 ? parsed.pollAfterMs : 5000;
  return { token: parsed.token, pollAfterMs };
}

export async function getBillStatus(token: string, signal?: AbortSignal): Promise<BillStatus> {
  let response: Response;
  try {
    response = await fetch(`/api/bills/${encodeURIComponent(token)}`, { signal });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) throw await errorFromResponse(response);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new RequestError("provider_error", true);
  }
  const parsed = billStatusSchema.safeParse(data);
  if (!parsed.success) throw new RequestError("provider_error", true);
  if (parsed.data.status === "ready") {
    // Validate again through the public contract shape.
    billFieldsSchema.parse(parsed.data.fields);
  }
  return parsed.data;
}

export async function waitForBill(
  token: string,
  firstDelayMs: number,
  options: { signal?: AbortSignal; onStatus?: (status: BillStatus) => void } = {},
): Promise<BillStatus> {
  let delay = firstDelayMs;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (delay > 0) await sleep(delay, options.signal);
    const status = await getBillStatus(token, options.signal);
    options.onStatus?.(status);
    if (status.status !== "processing") return status;
    delay = Math.max(status.pollAfterMs, 0);
  }
  throw new RequestError("provider_error", true);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function requestExplain(payload: ExplainRequest, signal?: AbortSignal): Promise<ExplainResponse> {
  let response: Response;
  try {
    response = await fetch("/api/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) throw await errorFromResponse(response);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new RequestError("provider_error", true);
  }
  const parsed = explainResponseSchema.safeParse(data);
  if (!parsed.success) throw new RequestError("provider_error", true);
  return parsed.data;
}

export type AskPayload = {
  context: ExplainRequest;
  intent?: AskIntent;
  audio?: Blob;
  audioName?: string;
  durationMs?: number;
};

export async function requestAsk(payload: AskPayload, signal?: AbortSignal): Promise<AskResponse> {
  const form = new FormData();
  form.set("context", JSON.stringify(payload.context));
  if (payload.intent) form.set("intent", payload.intent);
  if (payload.audio) {
    const name = payload.audioName ?? (payload.audio instanceof File ? payload.audio.name : "question.webm");
    form.set("audio", payload.audio, name);
    if (payload.durationMs !== undefined) form.set("durationMs", String(payload.durationMs));
  }
  let response: Response;
  try {
    response = await fetch("/api/ask", { method: "POST", body: form, signal });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) throw await errorFromResponse(response);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new RequestError("provider_error", true);
  }
  const parsed = askResponseSchema.safeParse(data);
  if (!parsed.success) throw new RequestError("provider_error", true);
  return parsed.data;
}

export async function requestSpeech(
  payload: { text: string; language: Language; speechToken: string },
  signal?: AbortSignal,
): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch("/api/speech", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    throw toRequestError(error);
  }
  if (!response.ok) throw await errorFromResponse(response);
  let blob: Blob;
  try {
    blob = await response.blob();
  } catch {
    throw new RequestError("provider_error", true);
  }
  if (!blob.size) throw new RequestError("provider_error", true);
  return blob;
}
