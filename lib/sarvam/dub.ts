import { z } from "zod";
import type { Language } from "../contracts";
import { Failure } from "../server/http";

const dubLang: Record<Language, string> = {
  "bn-IN": "bn-IN", "en-IN": "en-IN", "gu-IN": "gu-IN", "hi-IN": "hi-IN",
  "kn-IN": "kn-IN", "ml-IN": "ml-IN", "mr-IN": "mr-IN", "od-IN": "or-IN",
  "pa-IN": "pa-IN", "ta-IN": "ta-IN", "te-IN": "te-IN",
};

function key() {
  const value = process.env.SARVAM_API_KEY;
  if (!value) throw new Failure("provider_error");
  return value;
}

async function dubFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("api-subscription-key", key());
  const response = await fetch("https://api.sarvam.ai/dubbing" + path, {
    ...init,
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Failure(response.status === 402 ? "limit_reached" : "provider_error");
  }
  return response.json();
}

export async function startDub(wav: Buffer, source: Language, target: Language) {
  const created = z.object({
    data: z.object({
      job_id: z.string().min(1),
      upload_url: z.string().url(),
    }),
  }).parse(await dubFetch("/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      src_lang: dubLang[source],
      target_langs: [dubLang[target]],
      export_options: ["audio"],
      voice_cloning: false,
      // With cloning off, Sarvam requires one of its preset dubbing voices.
      voice_id: "ishita",
      num_speakers: 1,
      editor_flow: false,
      job_name: "kharcha-explanation",
    }),
  }));
  const upload = await fetch(created.data.upload_url, {
    method: "PUT",
    headers: { "Content-Type": "audio/wav", "x-ms-blob-type": "BlockBlob" },
    body: new Uint8Array(wav),
    signal: AbortSignal.timeout(30_000),
  });
  if (!upload.ok) {
    await upload.body?.cancel();
    throw new Failure("provider_error");
  }
  await dubFetch("/jobs/" + created.data.job_id + "/start", { method: "POST" });
  return created.data.job_id;
}

export async function readDub(jobId: string, target: Language): Promise<
  { status: "processing" } | { status: "ready"; url: string } | { status: "failed" }
> {
  const live = z.object({ data: z.object({ status: z.string() }) }).parse(
    await dubFetch("/jobs/" + jobId + "/live-status"),
  );
  if (live.data.status === "failed" || live.data.status === "deleted") return { status: "failed" };
  if (live.data.status !== "completed" && live.data.status !== "partial_failure") {
    return { status: "processing" };
  }
  const exports = z.object({
    data: z.object({
      exports: z.array(z.object({
        export_type: z.string(),
        target_language: z.string(),
        status: z.string(),
        download_url: z.string().url().nullable().optional(),
      })),
    }),
  }).parse(await dubFetch("/jobs/" + jobId + "/export-status?limit=10"));
  const audio = exports.data.exports.filter((item) =>
    (item.export_type === "audio" || item.export_type === "audio_vocals") &&
    item.target_language === dubLang[target],
  );
  const match = audio.find((item) => item.status === "completed" && item.download_url);
  if (match?.download_url) return { status: "ready", url: match.download_url };
  // An empty list is normal just after the job completes, so only a settled export ends the wait.
  if (audio.length > 0 && audio.every((item) => item.status === "failed" || item.status === "completed")) {
    return { status: "failed" };
  }
  return { status: "processing" };
}

// Sarvam does not document the sample rate of dubbed WAV files. 16 MiB holds over a minute even at 48 kHz stereo.
export const maxDubBytes = 16 * 1024 * 1024;

// Streams the export so it is never held whole in memory, and cuts it off past the limit.
export async function downloadDub(url: string): Promise<ReadableStream<Uint8Array>> {
  const audio = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!audio.ok || !audio.body || Number(audio.headers.get("content-length")) > maxDubBytes) {
    await audio.body?.cancel();
    throw new Failure("provider_error");
  }
  let size = 0;
  return audio.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.length;
      if (size > maxDubBytes) controller.error(new Failure("provider_error"));
      else controller.enqueue(chunk);
    },
  }));
}
