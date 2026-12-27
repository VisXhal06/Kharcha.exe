# Shared contract

Copy the types into lib/contracts.ts unchanged and add matching Zod schemas there. Both agents import from that file.

```ts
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
```

## Pure functions in lib/calc
- compareBills(oldBill: BillFields, newBill: BillFields): CompareResult
- estimateSavings(input: SavingsInput, newBill: BillFields): SavingsResult | null
- The parts must sum exactly to changePaise.
- Energy, units, billing days, fixed charge and both period dates are required. A missing fuel, duty or other charge must be confirmed as zero by the user, not assumed.
- Check for a different connection only when both bills have a connectionKey.

## Routes
| Route | Request | Success |
|---|---|---|
| GET /api/health | none | 200 { status: "ok" } |
| POST /api/bills | multipart, field `file`; optional field `utility` (`"electricity"` default, or `"gas"`) | 202 { token, pollAfterMs } |
| GET /api/bills/[token] | none | 200 BillStatus |
| POST /api/explain | ExplainRequest | 200 ExplainResponse |
| POST /api/speech | { text, language, speechToken } | 200 audio bytes |
| POST /api/ask | multipart: context (ExplainRequest JSON) and exactly one of audio (file, max 20 seconds) or intent | 200 AskResponse |

- Errors return ApiError with status 400, 404, 413, 415, 429 or 502.
- The bill token is a signed, expiring wrapper around the Extract job ID.
- /api/bills returns invalid_input for a missing file, more than one file, or a `utility` value other than `"electricity"` or `"gas"`. Gas extraction uses a gas schema and never mentions electricity or kWh.
- /api/explain returns invalid_input if a gas request includes savings.
- /api/explain recalculates on the server; it never trusts totals from the browser.
- speechToken signs the exact text and language, so /api/speech cannot be used to read arbitrary text.
- Extract should return amounts as printed; code converts them to paise.
- /api/ask returns invalid_input when neither audio nor intent is sent, when both are sent, or when a gas request includes savings.
- /api/ask transcribes audio with saaras:v4, picks the intent with sarvam-prism, then reuses the explanation and speechToken rules. A button tap sends intent directly, so questions still work if voice fails.
- /api/ask never stores or logs audio, transcripts or bill numbers.
