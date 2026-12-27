import { z } from "zod";

export type Language =
  | "bn-IN" | "en-IN" | "gu-IN" | "hi-IN" | "kn-IN" | "ml-IN" | "mr-IN"
  | "od-IN" | "pa-IN" | "ta-IN" | "te-IN";
export type Utility = "electricity" | "gas"; // gas means piped gas (PNG)

export type BillFields = {
  periodStart: string | null;      // YYYY-MM-DD
  periodEnd: string | null;        // YYYY-MM-DD
  billingDays: number | null;
  units: number | null;            // kWh, or SCM for gas; may be decimal
  energyPaise: number | null;
  fuelPaise: number | null;        // fuel surcharge, e.g. FPPPA
  dutyPaise: number | null;
  fixedPaise: number | null;
  otherPaise: number | null;       // other current-period charges
  arrearsPaise: number | null;     // earlier dues and late fees, shown separately
  creditsPaise: number | null;     // positive number, shown separately
  totalPaise: number | null;       // total payable printed on the bill
  connectionKey: string | null;    // server-side HMAC of the consumer number, never the number
};

export type Evidence = {
  confidence: number;              // 0 to 1
  page: number | null;             // 1-based
  box: [number, number, number, number] | null; // normalized x0, y0, x1, y1
};

export type BillStatus =
  | { status: "processing"; pollAfterMs: number }
  | { status: "ready"; fields: BillFields; evidence: Partial<Record<keyof BillFields, Evidence>> }
  | { status: "failed"; error: ApiError };

export type ChangeKind =
  | "longer_period" | "daily_use" | "average_rate" | "fixed" | "other" | "rounding";

export type CompareFailure =
  | "missing_values" | "zero_units_or_days" | "overlapping_periods" | "different_connection";

export type CompareResult =
  | {
      ok: true;
      oldCurrentPaise: number;     // usage-linked + fixed + other
      newCurrentPaise: number;
      changePaise: number;         // new minus old, may be negative
      parts: { kind: ChangeKind; amountPaise: number }[]; // largest absolute amount first
      oldRatePaisePerUnit: number; // average, may be decimal
      newRatePaisePerUnit: number;
      separate: { arrearsPaise: number; creditsPaise: number }; // from the new bill
    }
  | { ok: false; reason: CompareFailure };

export type SavingsInput = {
  watts: number; quantity: number; fewerHoursPerDay: number; days: number;
};
export type SavingsResult = { units: number; paise: number; ratePaisePerUnit: number };

export type ExplainRequest = {
  oldBill: BillFields; newBill: BillFields; savings?: SavingsInput; language: Language;
  utility?: Utility;               // missing means electricity; gas cannot have savings
};
export type ExplainResponse = {
  text: string; source: "model" | "template"; speechToken: string;
};

export type AskIntent = "why_change" | "biggest_cause" | "how_to_save" | "other";
export type AskRequest = {
  context: ExplainRequest;
  intent?: AskIntent;              // button tap; omitted when audio is sent
};
export type AskResponse = {
  transcript: string | null;       // spoken question, null for a button tap
  intent: AskIntent;
  text: string;
  source: "model" | "template";
  speechToken: string;
};

export type ApiError = {
  code: "invalid_input" | "file_too_large" | "unsupported_file" | "password_protected"
    | "unreadable" | "limit_reached" | "provider_error" | "not_found";
  message: string; retryable: boolean;
};

const money = z.int();
const charge = money.nullable();
const fraction = z.number().min(0).max(1);

export const languageSchema = z.enum([
  "bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN",
  "od-IN", "pa-IN", "ta-IN", "te-IN",
]);
export const billFieldsSchema = z.object({
  periodStart: z.iso.date().nullable(), periodEnd: z.iso.date().nullable(),
  billingDays: z.int().nonnegative().nullable(), units: z.number().nonnegative().nullable(),
  energyPaise: charge, fuelPaise: charge, dutyPaise: charge, fixedPaise: charge,
  otherPaise: charge, arrearsPaise: charge, creditsPaise: money.nonnegative().nullable(),
  totalPaise: charge, connectionKey: z.string().min(1).nullable(),
}) satisfies z.ZodType<BillFields>;
export const evidenceSchema = z.object({
  confidence: fraction, page: z.int().positive().nullable(),
  box: z.tuple([fraction, fraction, fraction, fraction]).nullable(),
}) satisfies z.ZodType<Evidence>;
export const apiErrorSchema = z.object({
  code: z.enum(["invalid_input", "file_too_large", "unsupported_file", "password_protected",
    "unreadable", "limit_reached", "provider_error", "not_found"]),
  message: z.string(), retryable: z.boolean(),
}) satisfies z.ZodType<ApiError>;
export const billStatusSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("processing"), pollAfterMs: z.int().nonnegative() }),
  z.object({ status: z.literal("ready"), fields: billFieldsSchema,
    evidence: z.partialRecord(billFieldsSchema.keyof(), evidenceSchema) }),
  z.object({ status: z.literal("failed"), error: apiErrorSchema }),
]) satisfies z.ZodType<BillStatus>;
export const changeKindSchema = z.enum(["longer_period", "daily_use", "average_rate", "fixed", "other", "rounding"]);
export const compareFailureSchema = z.enum(["missing_values", "zero_units_or_days", "overlapping_periods", "different_connection"]);
export const compareResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(false), reason: compareFailureSchema }),
  z.object({ ok: z.literal(true), oldCurrentPaise: money, newCurrentPaise: money,
    changePaise: money, parts: z.array(z.object({ kind: changeKindSchema, amountPaise: money })),
    oldRatePaisePerUnit: z.number(), newRatePaisePerUnit: z.number(),
    separate: z.object({ arrearsPaise: money, creditsPaise: money }) }),
]) satisfies z.ZodType<CompareResult>;
export const savingsInputSchema = z.object({
  watts: z.number().nonnegative(), quantity: z.int().positive(),
  fewerHoursPerDay: z.number().min(0).max(24), days: z.int().positive(),
}) satisfies z.ZodType<SavingsInput>;
export const savingsResultSchema = z.object({
  units: z.number(), paise: money, ratePaisePerUnit: z.number(),
}) satisfies z.ZodType<SavingsResult>;
export const explainRequestSchema = z.object({
  oldBill: billFieldsSchema, newBill: billFieldsSchema, savings: savingsInputSchema.optional(), language: languageSchema,
  utility: z.enum(["electricity", "gas"]).optional(),
}) satisfies z.ZodType<ExplainRequest>;
export const askIntentSchema = z.enum(["why_change", "biggest_cause", "how_to_save", "other"]);
export const askRequestSchema = z.object({
  context: explainRequestSchema, intent: askIntentSchema.optional(),
}) satisfies z.ZodType<AskRequest>;
export const askResponseSchema = z.object({
  transcript: z.string().nullable(), intent: askIntentSchema, text: z.string(),
  source: z.enum(["model", "template"]), speechToken: z.string(),
}) satisfies z.ZodType<AskResponse>;
export const explainResponseSchema = z.object({
  text: z.string(), source: z.enum(["model", "template"]), speechToken: z.string(),
}) satisfies z.ZodType<ExplainResponse>;
