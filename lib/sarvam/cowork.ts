import { z } from "zod";
import { Failure } from "../server/http";

// The agent is created and deployed by the owner. This server never creates, changes or deploys one.
const BASE = "https://chat.sarvamclaw.sarvam.ai";
const maxStreamBytes = 512 * 1024;

// Events that mean the turn failed, was cut short, or used a tool the helper must not have.
const refused = new Set([
  "error", "data-stream-interrupted", "data-stopped", "data-turn-limit", "data-output-error",
  "data-clarify-request", "data-function-call-request", "data-approval-request", "data-auth-request",
  "data-file-shared", "data-subagent-event", "data-subagent-folded",
]);
const refusedFinish = new Set(["length", "error", "content-filter", "content_filter", "tool-calls", "tool_calls"]);
const streamEvent = z.object({ type: z.string(), id: z.unknown().optional(), delta: z.unknown().optional(),
  finishReason: z.unknown().optional() });

export function coworkAgentId(): string | null {
  const id = process.env.SARVAM_COWORK_AGENT_ID?.trim();
  return id && process.env.SARVAM_API_KEY ? id : null;
}

async function cowork(path: string, options: { method?: string; body?: unknown; timeoutMs?: number } = {}) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Failure("provider_error");
  const response = await fetch(BASE + path, {
    method: options.method ?? "POST",
    headers: {
      Authorization: "Bearer " + key,
      "X-Panja-Origin": "managed_agents",
      "Content-Type": "application/json",
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Failure("provider_error");
  }
  return response;
}

// Reads server-sent events and returns only the answer text of a finished turn.
async function readReply(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new Failure("provider_error");
  const decoder = new TextDecoder();
  let buffer = "", size = 0, text = "", finished = false;
  let block: unknown;

  const handle = (line: string) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    let raw: unknown;
    try { raw = JSON.parse(data); } catch { throw new Failure("provider_error"); }
    const parsed = streamEvent.safeParse(raw);
    if (!parsed.success) throw new Failure("provider_error");
    const event = parsed.data;
    if (refused.has(event.type) || event.type.startsWith("tool-")) throw new Failure("provider_error");
    if (event.type === "text-delta") {
      if (typeof event.delta !== "string" || finished) throw new Failure("provider_error");
      if (text && event.id !== block && !/\s$/.test(text)) text += "\n";
      block = event.id;
      text += event.delta;
    } else if (event.type === "finish") {
      if (typeof event.finishReason === "string" && refusedFinish.has(event.finishReason)) throw new Failure("provider_error");
      finished = true;
    }
  };

  try {
    while (!finished) {
      const { value, done } = await reader.read();
      if (done) {
        handle((buffer + decoder.decode()).trim());
        break;
      }
      size += value.length;
      if (size > maxStreamBytes) throw new Failure("provider_error");
      const lines = (buffer + decoder.decode(value, { stream: true })).split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handle(line.trim());
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const reply = text.trim();
  if (!finished || !reply) throw new Failure("provider_error");
  return reply;
}

async function quietly(path: string, method: string) {
  try {
    const response = await cowork(path, { method, timeoutMs: 5_000 });
    await response.body?.cancel();
  } catch { /* Cleanup is best effort and must not hide the turn's outcome. */ }
}

export async function askCowork(agentId: string, message: string): Promise<string> {
  const session = z.object({ id: z.string().min(1) }).parse(
    await (await cowork("/v1/conversations", { body: { agentId } })).json(),
  );
  const path = "/v1/conversations/" + encodeURIComponent(session.id);
  let finished = false;
  try {
    const response = await cowork("/v1/responses", { body: {
      id: session.id,
      agentId,
      message: { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: message }] },
    } });
    const reply = await readReply(response);
    finished = true;
    return reply;
  } finally {
    if (!finished) await quietly(path + "/stop", "POST");
    await quietly(path, "DELETE");
  }
}
