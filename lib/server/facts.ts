import { compareBills, estimateSavings, orderBills } from "../calc";
import { compareResultSchema, type ExplainRequest } from "../contracts";
import { explanationBasis } from "../sarvam/explain";
import { Failure } from "./http";

// Recalculates on the server and returns the same facts, template and checks that /api/explain uses.
export function calculatedFacts(input: ExplainRequest) {
  if (input.utility === "gas" && input.savings) throw new Failure("invalid_input");
  const result = compareBills(input.oldBill, input.newBill);
  if (!result.ok || !compareResultSchema.safeParse(result).success) throw new Failure("invalid_input");
  const [older, newer] = orderBills(input.oldBill, input.newBill);
  const estimate = input.savings ? estimateSavings(input.savings, newer) : null;
  if (input.savings && !estimate) throw new Failure("invalid_input");
  return explanationBasis(result, estimate, { ...input, oldBill: older, newBill: newer });
}
