import { z } from "zod";
import type { AskIntent, CompareResult, ExplainRequest, SavingsResult } from "../contracts";
import { sarvam } from "./client";

const copy = {
  "en-IN": {
    longer_period: "billing period length", daily_use: "daily electricity use", average_rate: "average cost per unit",
    fixed: "fixed charges", other: "other current charges", rounding: "rounding" },
  "hi-IN": {
    longer_period: "बिल की अवधि", daily_use: "रोज़ की बिजली खपत", average_rate: "प्रति यूनिट औसत लागत",
    fixed: "स्थिर शुल्क", other: "अन्य चालू शुल्क", rounding: "पूर्णांकन" },
  "gu-IN": {
    longer_period: "બિલનો સમયગાળો", daily_use: "રોજનો વીજ વપરાશ", average_rate: "યુનિટ દીઠ સરેરાશ ખર્ચ",
    fixed: "નિયત ચાર્જ", other: "અન્ય ચાલુ ચાર્જ", rounding: "રાઉન્ડિંગ" },
};
const gasCopy = {
  "en-IN": { daily_use: "daily gas use", average_rate: "average cost per SCM" },
  "hi-IN": { daily_use: "रोज़ की गैस खपत", average_rate: "प्रति SCM औसत लागत" },
  "gu-IN": { daily_use: "રોજનો ગેસ વપરાશ", average_rate: "SCM દીઠ સરેરાશ ખર્ચ" },
};
// Format integer paise by splitting digits, including negative sub-rupee changes.
function rupees(paise: number) {
  const digits = String(Math.abs(paise)).padStart(3, "0");
  return (paise < 0 ? "-" : "") + "₹" + digits.slice(0, -2) + "." + digits.slice(-2);
}


function template(input: ExplainRequest, change: number, main?: { cause: string; amount: string }, saving?: string) {
  const amount = rupees(Math.abs(change));
  const gas = input.utility === "gas";
  const sentences: string[] = [];
  switch (input.language) {
    case "en-IN":
      sentences.push(change === 0 ? "Your current charges stayed the same (₹0.00 change)." :
        "Your current charges " + (change > 0 ? "rose" : "fell") + " by " + amount + ".");
      if (main) sentences.push("The biggest difference came from " + main.cause + " (" + main.amount + ").");
      if (saving) sentences.push("Using the appliance less could save about " + saving + ".");
      break;
    case "hi-IN":
      sentences.push(change === 0 ? "इस बार आपके " + (gas ? "गैस" : "बिजली") + " शुल्क में कोई बदलाव नहीं हुआ (₹0.00)।" :
        "इस बार आपका " + (gas ? "गैस" : "बिजली") + " शुल्क " + amount + (change > 0 ? " बढ़ा।" : " घटा।"));
      if (main) sentences.push("सबसे ज़्यादा असर " + main.cause + " का रहा (" + main.amount + ")।");
      if (saving) sentences.push("उपकरण कम चलाने से लगभग " + saving + " बच सकते हैं।");
      break;
    case "gu-IN":
      sentences.push(change === 0 ? "આ વખતે તમારા " + (gas ? "ગેસના" : "વીજળીના") + " ચાર્જમાં કોઈ ફેરફાર થયો નથી (₹0.00)." :
        "આ વખતે તમારો " + (gas ? "ગેસનો" : "વીજળીનો") + " ચાર્જ " + amount + (change > 0 ? " વધ્યો." : " ઘટ્યો."));
      if (main) sentences.push("સૌથી વધુ અસર " + main.cause + "ની થઈ (" + main.amount + ").");
      if (saving) sentences.push("ઉપકરણ ઓછું ચલાવવાથી આશરે " + saving + " બચી શકે છે.");
  }
  return sentences.join(" ");
}

function normalize(text: string) {
  return text.normalize("NFKC").replace(/[૦-૯]/g, c => String(c.charCodeAt(0) - 0xAE6))
    .replace(/[०-९]/g, c => String(c.charCodeAt(0) - 0x966)).replace(/−/g, "-");
}

// Compare decimal strings exactly, including values beyond floating-point precision.
function magnitude(token: string) {
  const [whole, fraction = ""] = token.split(".");
  const decimals = fraction.replace(/0+$/, "");
  return (whole.replace(/^0+/, "") || "0") + (decimals ? "." + decimals : "");
}
const quantityWords = /\b(?:hundreds?|thousands?|lakhs?|lacs?|crores?|millions?|billions?|per\s*cent(?:age)?|per\s+cent)\b|[%٪‰]|सौ|ह[ज़ज]+ार|लाख|करोड़|करोड|प्रतिशत|फ़?ीसदी|ટકા|ટકાવારી|પ્રતિશત|સો(?![\p{L}\p{M}])|હજાર|લાખ|કરોડ/iu;
const rate = /\b(?:tariffs?|rates?|prices? per unit)\b|टैरिफ|टेरिफ|दर(?:ें|ों)?(?![\p{L}\p{M}])|ટેરિફ|ટૅરિફ|દર(?:માં|ો)?(?![\p{L}\p{M}])/iu;
const rise = /\b(?:rose|risen|rise|rises|up|higher|more expensive|increas\w*|rais\w*|hik\w*|grew|climbed)\b|बढ़|बढ|वृद्धि|महंग|महँग|વધ|વૃદ્ધિ|મોંઘ/iu;
const fall = /\b(?:fell|fallen|fall|down|lower|less expensive|decreas\w*|dropp?ed|reduc\w*|declin\w*|cheaper)\b|घट|गिर|कमी|कम (?:हु|है|हो|रहा)|ઘટ|ઘટાડ|ઓછ[ુંાીો]* (?:થ|છ|હત)/iu;
const flat = /\b(?:unchanged|same|no change|did not change|didn't change)\b|बदलाव नहीं|कोई अंतर नहीं|बराबर रह|ફેરફાર (?:થયો )?નથી|બદલાયું નથી|સરખું રહ/iu;
const numberToken = /([+-]?)\s*(₹?)\s*([+-]?)(\d+(?:\.\d+)?|\.\d+)(\s*(?:rupees?|रुपय|रुपए|रु|રૂપિયા|રૂ))?/giu;
const savingWords = /\bsav(?:e|es|ed|ing|ings)\b|बचत|बचा|બચત|બચાવ|બચી/iu;
// The request never names the appliance, so any specific one is invented.
const applianceNames = /\b(?:fan|ac|air conditioner|geyser|heater|fridge|refrigerator|cooler|iron|tv)s?\b|पंख|गीज़र|गीजर|हीटर|फ्रिज|कूलर|एसी|પંખ|ગીઝર|હીટર|ફ્રિજ|કૂલર|એસી/iu;
// A gas bill explained as electricity, or the reverse, is wrong however good the numbers are.
const otherUtility = {
  gas: /electric|\bk?wh?\b|\bwatts?\b|\bpower\b|बिजली|विद्युत|वाट|વીજ|વિદ્યુત|વોટ/iu,
  electricity: /\bgas\b|\bscm\b|गैस|ગેસ/iu,
};
const languageNames = { "en-IN": "English", "hi-IN": "Hindi in Devanagari script", "gu-IN": "Gujarati in Gujarati script" };

// The comparison has billing periods and charges, but no payment schedule.
const paymentAdvice = /\b(?:pay (?:your|the|this) bill|payment (?:is due|deadline)|due date)\b|भुगतान (?:करें|करना|कीजिए)|बिल (?:भरें|चुकाएं|चुकाएँ)|ચુકવણી કર(?:ો|વી)|બિલ ભર(?:ો|વું)/iu;

function inLanguage(text: string, language: ExplainRequest["language"]) {
  const gujarati = /\p{Script=Gujarati}/u.test(text), devanagari = /\p{Script=Devanagari}/u.test(text);
  if (language === "en-IN") return !gujarati && !devanagari;
  const latin = text.match(/[a-z]+/gi) ?? [];
  return (language === "gu-IN" ? gujarati && !devanagari : devanagari && !gujarati)
    && latin.every(word => /^(?:kwh|w|watts?|units?|scm|rs|inr)$/i.test(word));
}

type Quantity = number | string | null | undefined;
function grounded(text: string, changePaise: number, money: Quantity[], counts: Quantity[], hasSavings: boolean,
  requireChange = true, requiredCauseAmount?: string) {
  let normalized = normalize(text);
  if (paymentAdvice.test(normalized)) return false;
  if (applianceNames.test(normalized) || (!hasSavings && savingWords.test(normalized))) return false;
  // Treat every uninterrupted comma-separated digit sequence as one numeral.
  const groups = normalized.match(/\d+(?:,\d+)+/g) ?? [];
  if (groups.some(group => !/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})$/.test(group))) return false;
  normalized = normalized.replace(/(?<=\d),(?=\d)/g, "").replace(/(?:\b(?:Rs|INR)|रु|રૂ)\.?(?=\s*[+-]?\d)/giu, "₹");
  if (/\d[eE][+-]?\d|\d\.\d+\.|\d\.\./.test(normalized.replace(/\.(?=\s|$)/g, ""))) return false;
  if (quantityWords.test(normalized) || /\p{Nd}/u.test(normalized.replace(/\d/g, ""))) return false;
  const known = (amounts: Quantity[]) => new Set(amounts.filter(value => value != null).map(value => String(value).replace("₹", ""))
    .map(value => (value.startsWith("-") ? "-" : "") + magnitude(value.replace(/^-/, ""))));
  const allowedMoney = known(money), allowedCounts = known(counts);
  const change = magnitude(rupees(Math.abs(changePaise)).slice(1));
  const causeMagnitude = requiredCauseAmount && magnitude(requiredCauseAmount.replace(/[-\u20b9]/g, ""));
  let foundCauseAmount = false;
  let foundChange = false;
  const sentences = normalized.split(/\.(?!\d)|[!?।\n]+/u).filter(sentence => sentence.trim());
  if (sentences.length > 3) return false;
  for (const sentence of sentences) {
    for (const clause of sentence.split(/[,;]|\bbecause\b|\bwhile\b|क्योंकि|કારણ કે/iu)) {
      if (rate.test(clause) && rise.test(clause)) return false;
      let mentionsChange = false;
      for (const match of clause.matchAll(numberToken)) {
        const [, before, symbol, after, digits, word] = match;
        if (before && after) return false;
        const sign = before || after;
        const value = magnitude(digits);
        if ((symbol || word) && value === causeMagnitude) foundCauseAmount = true;
        if (value === change) {
          if ((sign === "-" && changePaise >= 0) || (sign === "+" && changePaise < 0)) return false;
          mentionsChange = true;
          foundChange = true;
        } else {
          const signed = (sign === "-" ? "-" : "") + value;
          if (!allowedMoney.has(signed) && (symbol || word || !allowedCounts.has(signed))) return false;
        }
      }
      if (mentionsChange || /\b(?:bill|current charges)\b|बिल|शुल्क|બિલ|ચાર્જ/iu.test(clause)) {
        const saysLess = /\b(?:was|is|paid)\s+[^,;]*\bless\b|\bless than (?:before|last)\b/iu.test(clause);
        const deniesRise = /\b(?:did not|didn't|no|never)\s+(?:rise|increase|go up)\b|नहीं बढ़|વધ્યો નથી/iu.test(clause);
        const deniesFall = /\b(?:did not|didn't|no|never)\s+(?:fall|decrease|go down)\b|नहीं घट|ઘટ્યો નથી/iu.test(clause);
        if ((changePaise <= 0 && rise.test(clause)) || (changePaise >= 0 && (fall.test(clause) || saysLess))
          || (changePaise > 0 && deniesRise) || (changePaise < 0 && deniesFall)
          || (changePaise !== 0 && flat.test(clause))) return false;
      }
    }
  }
  return (!requireChange || foundChange) && (!requiredCauseAmount || foundCauseAmount);
}

const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })) });
const wording = z.strictObject({ text: z.string().trim().min(1).max(2500) });

export async function explain(comparison: Extract<CompareResult, { ok: true }>, estimate: SavingsResult | null,
  input: ExplainRequest, request: Request) {
  const { oldBill, newBill, language, utility = "electricity" } = input;
  const gas = utility === "gas";
  const causes = { ...copy[language], ...(gas && gasCopy[language]) };
  const parts = comparison.parts.filter(part => part.amountPaise !== 0).map(part => ({
    cause: causes[part.kind], amount: rupees(part.amountPaise),
  }));
  const savings = estimate && input.savings ? { ...input.savings, unitsSaved: estimate.units,
    estimatedSavings: rupees(estimate.paise) } : null;
  const facts = { ...(gas && { utility: "piped gas", unitName: "SCM" }), change: rupees(comparison.changePaise), oldUnits: oldBill.units, newUnits: newBill.units,
    oldBillingDays: oldBill.billingDays, newBillingDays: newBill.billingDays, parts,
    // Leave out absent amounts: given a zero or null, the model writes a sentence about it.
    ...(savings && { savings }),
    ...(comparison.separate.arrearsPaise && { arrears: rupees(comparison.separate.arrearsPaise) }),
    ...(comparison.separate.creditsPaise && { credits: rupees(comparison.separate.creditsPaise) }) };
  const draft = template(input, comparison.changePaise, parts[0], savings?.estimatedSavings);
  const reply = await sarvam("/v2/chat/completions", { paid: request, body: JSON.stringify({
    model: "sarvam-105b-conversations", response_format: { type: "json_schema", json_schema: {
      name: "bill_explanation", strict: true, schema: { type: "object", properties: { text: { type: "string" } },
        required: ["text"], additionalProperties: false },
    } }, messages: [
      { role: "system", content: "Explain the change in current " + (gas ? "piped gas" : "electricity") + " charges and its largest cause in " + languageNames[language] +
        ". Write every word in that language. Follow the meaning of the draft and make it warm and natural." +
        " Use at most three short, simple sentences a household can follow. State the change amount and its direction." +
        " Use only numbers from the facts, written as digits. Never use percentages or claim the tariff or rate was raised." +
        (gas ? " The quantity used is in SCM. Never mention electricity, kWh or watts." : "") +
        " Write ₹ only before money, never before units, days, hours or watts. Never name a specific appliance." +
        (savings ? " Describe the savings as an estimate." : " Do not mention savings.") },
      { role: "user", content: JSON.stringify({ ...facts, draft }) },
    ],
  }) });
  const response = completion.safeParse(reply);
  const content = response.success && response.data.choices[0]?.message.content;
  if (content) {
    let parsed: unknown;
    try { parsed = JSON.parse(content); } catch { /* Invalid model output uses the localized template. */ }
    const result = wording.safeParse(parsed);
    const money = [facts.change, facts.arrears, facts.credits, savings?.estimatedSavings, ...parts.map(part => part.amount)];
    const counts = [oldBill.units, newBill.units, oldBill.billingDays, newBill.billingDays,
      savings?.unitsSaved, savings?.watts, savings?.quantity, savings?.fewerHoursPerDay, savings?.days];
    if (result.success && inLanguage(result.data.text, language)
      && !otherUtility[utility].test(result.data.text)
      && grounded(result.data.text, comparison.changePaise, money, counts, savings !== null)) {
      return { source: "model" as const, text: result.data.text };
    }
  }
  return { source: "template" as const, text: draft };
}

const askCopy = {
  "en-IN": {
    gasNoSavings: "There is no savings tip for piped gas bills yet.",
    pickSavings: "Pick one appliance and fewer hours to see an estimated saving for the next bill.",
    otherElectricity: "I can explain why your bill changed, its biggest cause, or how to save on the next bill. Ask one of those or tap a question.",
    otherGas: "I can explain why your gas bill changed or its biggest cause. Ask one of those or tap a question.",
  },
  "hi-IN": {
    gasNoSavings: "पाइप गैस बिलों के लिए बचत का सुझाव अभी उपलब्ध नहीं है।",
    pickSavings: "अगले बिल पर अनुमानित बचत देखने के लिए कोई एक उपकरण और कम घंटे चुनें।",
    otherElectricity: "मैं बता सकता हूँ कि बिल क्यों बदला, सबसे बड़ा कारण क्या था, या अगले बिल पर बचत कैसे करें। इनमें से कुछ पूछें या नीचे कोई सवाल दबाएँ।",
    otherGas: "मैं बता सकता हूँ कि गैस बिल क्यों बदला या सबसे बड़ा कारण क्या था। इनमें से कुछ पूछें या नीचे कोई सवाल दबाएँ।",
  },
  "gu-IN": {
    gasNoSavings: "પાઇપ ગેસ બિલ માટે બચતનો ઉપાય હજી ઉપલબ્ધ નથી.",
    pickSavings: "આગલા બિલ પર અંદાજિત બચત જોવા એક ઉપકરણ અને ઓછા કલાક પસંદ કરો.",
    otherElectricity: "હું કહી શકું કે બિલ કેમ બદલાયું, સૌથી મોટું કારણ શું હતું, અથવા આગલા બિલ પર બચત કેમ કરવી. એમાંથી કંઈ પૂછો અથવા નીચે સવાલ પસંદ કરો.",
    otherGas: "હું કહી શકું કે ગેસ બિલ કેમ બદલાયું અથવા સૌથી મોટું કારણ શું હતું. એમાંથી કંઈ પૂછો અથવા નીચે સવાલ પસંદ કરો.",
  },
};

function savingsTemplate(language: ExplainRequest["language"], estimate: SavingsResult) {
  const amount = rupees(estimate.paise), units = String(estimate.units);
  switch (language) {
    case "en-IN":
      return "Using the appliance less could save about " + amount + " on the next bill (about " + units +
        " kWh). This is an estimate.";
    case "hi-IN":
      return "उपकरण कम चलाने से अगले बिल पर लगभग " + amount + " (करीब " + units +
        " kWh) बच सकते हैं। यह सिर्फ़ अनुमान है।";
    case "gu-IN":
      return "ઉપકરણ ઓછું ચલાવવાથી આગલા બિલ પર આશરે " + amount + " (લગભગ " + units +
        " kWh) બચી શકે છે. આ ફક્ત અંદાજ છે.";
  }
}

async function modelReply(prompt: string, facts: Record<string, unknown>, draft: string,
  request: Request, schemaName: string) {
  const reply = await sarvam("/v2/chat/completions", { paid: request, body: JSON.stringify({
    model: "sarvam-105b-conversations", response_format: { type: "json_schema", json_schema: {
      name: schemaName, strict: true, schema: { type: "object", properties: { text: { type: "string" } },
        required: ["text"], additionalProperties: false },
    } }, messages: [
      { role: "system", content: prompt },
      { role: "user", content: JSON.stringify({ ...facts, draft }) },
    ],
  }) });
  const response = completion.safeParse(reply);
  const content = response.success && response.data.choices[0]?.message.content;
  if (!content) return null;
  try { return wording.safeParse(JSON.parse(content)); } catch { return null; }
}

async function explainBiggestCause(comparison: Extract<CompareResult, { ok: true }>, input: ExplainRequest,
  request: Request) {
  const { oldBill, newBill, language, utility = "electricity" } = input;
  const gas = utility === "gas";
  const causes = { ...copy[language], ...(gas && gasCopy[language]) };
  const parts = comparison.parts.filter(part => part.amountPaise !== 0).map(part => ({
    cause: causes[part.kind], amount: rupees(part.amountPaise),
  }));
  const draft = template(input, comparison.changePaise, parts[0]);
  if (comparison.changePaise === 0 || !parts[0]) return { source: "template" as const, text: draft };
  const facts = { ...(gas && { utility: "piped gas", unitName: "SCM" }), change: rupees(comparison.changePaise),
    largestCause: parts[0], oldUnits: oldBill.units, newUnits: newBill.units,
    oldBillingDays: oldBill.billingDays, newBillingDays: newBill.billingDays };
  const prompt = "Explain only the single largest cause of the change in current " + (gas ? "piped gas" : "electricity") +
    " charges in " + languageNames[language] + ". Write every word in that language. Follow the meaning of the draft and make it warm and natural." +
    " Use at most two short, simple sentences a household can follow. State the change amount and its direction, and state the largest cause and its amount." +
    " Use only numbers from the facts, written as digits. Never use percentages or claim the tariff or rate was raised." +
    (gas ? " The quantity used is in SCM. Never mention electricity, kWh or watts." : "") +
    " Write ₹ only before money, never before units, days, hours or watts. Never name a specific appliance. Do not mention savings.";
  const result = await modelReply(prompt, facts, draft, request, "bill_biggest_cause");
  const money = [facts.change, parts[0].amount];
  const counts = [oldBill.units, newBill.units, oldBill.billingDays, newBill.billingDays];
  if (result?.success && inLanguage(result.data.text, language) && !otherUtility[utility].test(result.data.text)
    && grounded(result.data.text, comparison.changePaise, money, counts, false, true, parts[0].amount)) {
    return { source: "model" as const, text: result.data.text };
  }
  return { source: "template" as const, text: draft };
}

async function explainSavings(comparison: Extract<CompareResult, { ok: true }>, estimate: SavingsResult | null,
  input: ExplainRequest, request: Request) {
  const { oldBill, newBill, language, utility = "electricity" } = input;
  const local = askCopy[language];
  if (utility === "gas") return { source: "template" as const, text: local.gasNoSavings };
  if (!estimate || !input.savings) return { source: "template" as const, text: local.pickSavings };
  const draft = savingsTemplate(language, estimate);
  const savings = { ...input.savings, unitsSaved: estimate.units, estimatedSavings: rupees(estimate.paise) };
  const facts = { change: rupees(comparison.changePaise), oldUnits: oldBill.units, newUnits: newBill.units,
    oldBillingDays: oldBill.billingDays, newBillingDays: newBill.billingDays, savings };
  const prompt = "Explain how to save on the next electricity bill in " + languageNames[language] +
    ". Write every word in that language. Follow the meaning of the draft and make it warm and natural." +
    " Use at most two short, simple sentences a household can follow. Use only numbers from the facts, written as digits." +
    " Include the estimated saving amount and the estimated units saved. Say that it is an estimate." +
    " Never use percentages or claim the tariff or rate was raised. Write ₹ only before money, never before units, hours or watts." +
    " Never name a specific appliance. Do not mention arrears or credits.";
  const result = await modelReply(prompt, facts, draft, request, "bill_savings_answer");
  const money = [facts.change, savings.estimatedSavings];
  const counts = [oldBill.units, newBill.units, oldBill.billingDays, newBill.billingDays,
    savings.unitsSaved, savings.watts, savings.quantity, savings.fewerHoursPerDay, savings.days];
  if (result?.success && inLanguage(result.data.text, language) && !otherUtility[utility].test(result.data.text)
    && grounded(result.data.text, comparison.changePaise, money, counts, true, false)) {
    return { source: "model" as const, text: result.data.text };
  }
  return { source: "template" as const, text: draft };
}

export async function answerIntent(intent: AskIntent, comparison: Extract<CompareResult, { ok: true }>,
  estimate: SavingsResult | null, input: ExplainRequest, request: Request) {
  if (intent === "why_change") return explain(comparison, estimate, input, request);
  if (intent === "other") {
    const local = askCopy[input.language];
    return { source: "template" as const, text: input.utility === "gas" ? local.otherGas : local.otherElectricity };
  }
  if (intent === "how_to_save") return explainSavings(comparison, estimate, input, request);
  return explainBiggestCause(comparison, input, request);
}
