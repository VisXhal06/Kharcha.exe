import type { ApiError } from "../contracts";

export type ApiErrorCode = ApiError["code"];

export class RequestError extends Error {
  code: ApiErrorCode;
  retryable: boolean;

  constructor(code: ApiErrorCode, retryable: boolean, message?: string) {
    super(message ?? code);
    this.name = "RequestError";
    this.code = code;
    this.retryable = retryable;
  }
}

export function toRequestError(error: unknown): RequestError {
  if (error instanceof RequestError) return error;
  if (error instanceof DOMException && error.name === "AbortError") {
    return new RequestError("provider_error", true, "aborted");
  }
  return new RequestError("provider_error", true, "network");
}
