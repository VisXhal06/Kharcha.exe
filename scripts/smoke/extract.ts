import { readFile, realpath } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";

const fields = {
  periodStart: "First date in the billing period (YYYY-MM-DD)",
  periodEnd: "Last date in the billing period (YYYY-MM-DD)",
  billingDays: "Number of billing days", units: "Billed energy in kWh",
  energy: "Energy charge alone", fuel: "Fuel surcharge (FPPPA)",
  duty: "Electricity duty", fixed: "Fixed charges", other: "Other current charges",
  arrears: "Earlier dues and late fees", credits: "Credits as a positive amount",
  total: "Total amount payable",
};
type Field = keyof typeof fields;
const keys = Object.keys(fields) as Field[];

/** Only this class's messages are printed, so nothing from a bill or a response can leak. */
class SafeError extends Error {}

const httpReasons: Record<number, string> = {
  400: "Sarvam rejected the request or schema.", 401: "The Sarvam API key is missing or not valid.",
  402: "The Sarvam account has no credits or no access to this product.",
  403: "This key is not allowed to use Document AI.", 413: "The file is too large.",
  429: "Too many requests. Wait a minute and try again.",
};

export function normalized(key: Field, value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  let text = String(value).trim();
  if (key === "periodStart" || key === "periodEnd") {
    const indian = /^(\d{2})[-/.](\d{2})[-/.](\d{4})$/.exec(text); // DD-MM-YYYY
    if (indian) text = indian[3] + "-" + indian[2] + "-" + indian[1];
    const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(text + "T00:00:00Z") : null;
    return date && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : null;
  }
  text = text.replace(/^(-?)\s*(?:₹|rs\.?|inr)\s*/i, "$1").replace(/\s*(?:kwh|units?|days?)$/i, "").replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  if (key === "units" || key === "billingDays") return Number.isFinite(Number(text)) ? Number(text) : null;
  const [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  if (fraction.length > 2) return null;
  const paise = Number(whole + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? (text.startsWith("-") ? -paise : paise) : null;
}

async function main() {
  const name = process.argv[2];
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) throw new SafeError("SARVAM_API_KEY is empty in .env.local.");
  if (!name || basename(name) !== name) throw new SafeError("Give one file name from private-bills, without a folder.");
  const root = await realpath("private-bills").catch(() => { throw new SafeError("The private-bills folder was not found."); });
  const file = await realpath(join(root, name)).catch(() => { throw new SafeError("That file was not found in private-bills."); });
  if (dirname(file) !== root) throw new SafeError("The file must be directly inside private-bills.");
  const ext = extname(file).toLowerCase();
  const mime = new Map([[".pdf","application/pdf"], [".jpg","image/jpeg"], [".jpeg","image/jpeg"], [".png","image/png"]]).get(ext);
  if (!mime) throw new SafeError("Use a PDF, JPG, JPEG or PNG file.");

  const expected = new Map<Field, string | number | null>();
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const key of keys) {
      const answer = (await input.question(key + " (YYYY-MM-DD, kWh, days or INR; blank if absent): ")).trim();
      const value = normalized(key, answer);
      if (answer && value === null) throw new SafeError("The value typed for " + key + " is not in the expected format.");
      expected.set(key, value);
    }
  } finally { input.close(); }

  const properties = Object.fromEntries(keys.map(key => [key, { type: "string",
    description: fields[key] + ". Use plain decimal digits for numbers, INR for charges. Omit if absent." }]));
  const form = new FormData();
  form.set("schema", JSON.stringify({ type: "object", properties }));
  form.set("mode", "basic");
  form.set("instructions", "Amounts are in INR. Return amounts and units as plain numbers without currency symbols or commas. Return dates as YYYY-MM-DD.");
  form.set("file", new Blob([new Uint8Array(await readFile(file))], { type: mime }), "bill" + ext);
  async function request(path: string, body?: FormData) {
    const response = await fetch("https://api.sarvam.ai/doc-ai/v1/job/" + path, {
      method: body ? "POST" : "GET", body, headers: { "api-subscription-key": apiKey! },
      redirect: "error", signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new SafeError("HTTP " + response.status + ". " + (httpReasons[response.status] ?? "Sarvam could not complete the request."));
    return response.json();
  }
  const { job_id: id } = await request("extract", form);
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new SafeError("Sarvam returned no usable job ID.");
  for (let attempt = 0; attempt < 120; attempt++) {
    await delay(5000);
    const { status } = await request(id + "/status");
    if (status === "failed" || status === "rejected") throw new SafeError("Sarvam could not read this file (job " + status + ").");
    if (status !== "completed" && status !== "partially_completed") continue;
    const { result, annotations } = await request(id + "/results");
    if (!result || typeof result !== "object") throw new SafeError("The result format was not the documented one.");
    let correct = 0;
    for (const key of keys) {
      const confidence = annotations?.[key]?.confidence;
      const score = typeof confidence === "number" && confidence >= 0 && confidence <= 1 ? confidence : "unknown";
      const target = expected.get(key);
      const pass = target === null ? result[key] == null : normalized(key, result[key]) === target;
      console.log(key, score, pass ? "PASS" : "FAIL");
      if (pass) correct++; else process.exitCode = 1;
    }
    console.log(correct + " of " + keys.length + " fields correct" + (status === "partially_completed" ? " (job only partly completed)" : ""));
    return;
  }
  throw new SafeError("Sarvam did not finish within 10 minutes.");
}
if (import.meta.main) main().catch((error: unknown) => {
  const timedOut = error instanceof Error && error.name === "TimeoutError";
  console.error("Smoke check could not complete. " + (error instanceof SafeError ? error.message
    : timedOut ? "Sarvam took too long to respond." : "Check your internet connection and try again."));
  process.exitCode = 1;
});
