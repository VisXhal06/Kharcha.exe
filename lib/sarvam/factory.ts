import { z } from "zod";
import { Failure } from "../server/http";
import { sarvam } from "./client";
import type { ExplanationBasis } from "./explain";

const maxLength = 800;
const completion = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string().nullable() }),
    finish_reason: z.string(),
  })).min(1),
});

export async function familyNote(basis: ExplanationBasis, request: Request): Promise<string> {
  const reply = await sarvam("/v2/chat/completions", {
    paid: request,
    body: JSON.stringify({
      model: "gemma4",
      max_tokens: 600,
      messages: [
        {
          role: "system",
          content:
            "Write one short note in " + basis.languageName +
            " that a person can send to their family about the change in " + basis.charges +
            " and its largest cause. Write every word in that language. Follow the meaning of the draft." +
            " Reply with plain text only, in at most three short, simple sentences. State the change amount and its direction." +
            basis.rules,
        },
        { role: "user", content: JSON.stringify({ ...basis.facts, draft: basis.draft }) },
      ],
    }),
  });
  const parsed = completion.safeParse(reply);
  const choice = parsed.success ? parsed.data.choices[0] : undefined;
  // A reply cut short can end in the middle of a number, so only a natural stop is usable.
  if (choice?.finish_reason !== "stop") throw new Failure("provider_error");
  const text = choice.message.content?.trim();
  if (!text || text.length > maxLength) throw new Failure("provider_error");
  return text;
}
