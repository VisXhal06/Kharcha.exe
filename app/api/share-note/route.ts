import { explainRequestSchema } from "../../../lib/contracts";
import { familyNote } from "../../../lib/sarvam/factory";
import { calculatedFacts } from "../../../lib/server/facts";
import { Failure, failure, json, readJson } from "../../../lib/server/http";

export async function POST(request: Request) {
  try {
    const input = explainRequestSchema.safeParse(await readJson(request));
    if (!input.success) throw new Failure("invalid_input");
    const basis = calculatedFacts(input.data);
    let note: string | null = null;
    try {
      note = await familyNote(basis, request);
    } catch (error) {
      if (error instanceof Failure && error.code === "limit_reached") throw error;
    }
    return json(basis.settle(note));
  } catch (error) { return failure(error); }
}
