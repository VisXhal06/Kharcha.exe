import { compareBills, estimateSavings, orderBills } from "../../../lib/calc";
import { compareResultSchema, explainRequestSchema } from "../../../lib/contracts";
import { explain } from "../../../lib/sarvam/explain";
import { Failure, failure, json, readJson } from "../../../lib/server/http";
import { digest, sign } from "../../../lib/server/tokens";

export async function POST(request: Request) {
  try {
    const input = explainRequestSchema.safeParse(await readJson(request));
    if (!input.success) throw new Failure("invalid_input");
    const { oldBill, newBill, savings, language, utility } = input.data;
    if (utility === "gas" && savings) throw new Failure("invalid_input");
    const result = compareBills(oldBill, newBill);
    if (!result.ok || !compareResultSchema.safeParse(result).success) throw new Failure("invalid_input");
    const [older, newer] = orderBills(oldBill, newBill);
    const estimate = savings ? estimateSavings(savings, newer) : null;
    if (savings && !estimate) throw new Failure("invalid_input");
    const binding = digest("speech-language", language);
    const reply = await explain(result, estimate, { oldBill: older, newBill: newer, savings, language, utility }, request);
    return json({ ...reply, speechToken: sign("speech", digest("speech-text", reply.text), binding) });
  } catch (error) { return failure(error); }
}
