import { z } from "zod";
import { Failure } from "../server/http";
import { sarvam } from "./client";

const base = "/doc-ai/v1/job/";
export const parsePollAfterMs = 5000;

const resultsSchema = z.object({
  documents: z.array(z.object({
    pages: z.array(z.object({
      page_num: z.number(),
      blocks: z.array(z.object({
        text: z.string().optional(),
        reading_order: z.number().optional(),
      })),
    })).optional(),
  })).optional(),
});

function fileMeta(file: File, bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === "%PDF-") return { type: "application/pdf", ext: "pdf" };
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return { type: "image/jpeg", ext: "jpg" };
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return { type: "image/png", ext: "png" };
  throw new Failure("unsupported_file");
}

export async function startParse(file: File, request: Request) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const meta = fileMeta(file, bytes);
  const form = new FormData();
  form.set("file", new File([bytes], "bill." + meta.ext, { type: meta.type }));
  form.set("output_format", "md");
  form.set("content_type", "printed");
  const reply = await sarvam(base + "parse", { body: form, paid: request, retry: false });
  return z.object({ job_id: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/) }).parse(reply).job_id;
}

export async function readParse(jobId: string): Promise<
  { status: "processing" } | { status: "ready"; text: string } | { status: "failed" }
> {
  const { status } = z.object({ status: z.string() }).parse(await sarvam(base + jobId + "/status"));
  if (status === "failed" || status === "rejected") return { status: "failed" };
  if (status !== "completed" && status !== "partially_completed") return { status: "processing" };
  const parsed = resultsSchema.safeParse(await sarvam(base + jobId + "/results"));
  if (!parsed.success) throw new Failure("provider_error");
  const lines: string[] = [];
  for (const document of parsed.data.documents ?? []) {
    for (const page of document.pages ?? []) {
      const blocks = [...page.blocks].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));
      for (const block of blocks) {
        const text = (block.text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        if (text) lines.push(text);
      }
    }
  }
  return { status: "ready", text: lines.join("\n").slice(0, 4000) };
}
