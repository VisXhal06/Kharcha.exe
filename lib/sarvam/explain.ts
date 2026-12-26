import { z } from "zod";
import type { CompareResult, Language, SavingsResult } from "../contracts";
import { sarvam } from "./client";

const copy = {
  "en-IN": { change: "Change in current charges", main: "Largest contributor", estimate: "Estimated savings",
    longer_period: "billing period length", daily_use: "daily electricity use", average_rate: "average cost per unit",
    fixed: "fixed charges", other: "other current charges", rounding: "rounding" },
  "hi-IN": { change: "चालू अवधि के शुल्क में बदलाव", main: "सबसे बड़ा कारण", estimate: "अनुमानित बचत",
    longer_period: "बिल की अवधि", daily_use: "रोज़ की बिजली खपत", average_rate: "प्रति यूनिट औसत लागत",
    fixed: "स्थिर शुल्क", other: "अन्य चालू शुल्क", rounding: "पूर्णांकन" },
  "gu-IN": { change: "ચાલુ સમયગાળાના ચાર્જમાં ફેરફાર", main: "સૌથી મોટું કારણ", estimate: "અંદાજિત બચત",
    longer_period: "બિલનો સમયગાળો", daily_use: "રોજનો વીજ વપરાશ", average_rate: "યુનિટ દીઠ સરેરાશ ખર્ચ",
    fixed: "નિયત ચાર્જ", other: "અન્ય ચાલુ ચાર્જ", rounding: "રાઉન્ડિંગ" },
};
// Format integer paise by splitting digits, including negative sub-rupee changes.
function rupees(paise: number) {
  const digits = String(Math.abs(paise)).padStart(3, "0");
  return (paise < 0 ? "-" : "") + "₹" + digits.slice(0, -2) + "." + digits.slice(-2);
}

export async function explain(comparison: Extract<CompareResult, { ok: true }>, savings: SavingsResult | null,
  language: Language, request: Request) {
  const labels = copy[language];
  const parts = comparison.parts.filter(part => part.amountPaise !== 0).map(part => ({
    cause: labels[part.kind], amount: rupees(part.amountPaise),
  }));
  const change = rupees(comparison.changePaise);
  const sentences = [labels.change + ": " + change + "."];
  if (parts.length) sentences.push(labels.main + ": " + parts[0].cause + " (" + parts[0].amount + ").");
  if (savings) sentences.push(labels.estimate + ": " + rupees(savings.paise) + ".");
  const facts = { change, parts, estimatedSavings: savings && rupees(savings.paise),
    arrears: rupees(comparison.separate.arrearsPaise), credits: rupees(comparison.separate.creditsPaise) };
  const reply = await sarvam("/v2/chat/completions", { paid: request, body: JSON.stringify({
    model: "sarvam-105b-conversations", messages: [
      { role: "system", content: "Explain the signed change in current electricity charges and its largest cause in " + language +
        ". Write short plain-text sentences using these labels: " + Object.values(labels).join(", ") +
        ". Use punctuation and exact signed currency strings. Keep savings an estimate. Never claim the tariff changed." },
      { role: "user", content: JSON.stringify(facts) },
    ],
  }) });
  const response = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })) }).safeParse(reply);
  const content = response.success && response.data.choices[0]?.message.content;
  const fallback = { source: "template" as const, text: sentences.join(" ") };
  if (!content) return fallback;
  const text = content.trim();
  const allowed = new Set([change, ...parts.map(part => part.amount), facts.arrears, facts.credits, facts.estimatedSavings]);
  if (!text || text.length > 2500 || !text.includes(change)) return fallback;
  // A closed vocabulary also rejects spelled-out quantities in all three languages.
  const words = (value: string) => value.match(/[\p{L}\p{M}]+/gu) ?? [];
  const vocabulary = new Set(words(Object.values(labels).join(" ").toLowerCase()));
  if (words(text.toLowerCase()).some(word => !vocabulary.has(word))) return fallback;
  const remainder = text.replace(/-?₹\d+\.\d{2}/g, amount => allowed.has(amount) ? " " : amount);
  if (/[^\p{L}\p{M}\s.,:;()।]/u.test(remainder)) return fallback;
  return { source: "model" as const, text };
}
