import { z } from "zod";
import type { AskIntent, CompareResult, ExplainRequest, Language, SavingsResult } from "../contracts";
import { sarvam } from "./client";
import { draftedCopy, type DraftedLanguage } from "./drafted";

type HandLanguage = "en-IN" | "hi-IN" | "gu-IN";
type CauseKind = "longer_period" | "daily_use" | "average_rate" | "fixed" | "other" | "rounding";
type GasCauseKind = "daily_use" | "average_rate";
type AskCopy = { gasNoSavings: string; pickSavings: string; otherElectricity: string; otherGas: string };
type Templates = {
  main: string;
  saving: string;
  electricity: { unchanged: string; rose: string; fell: string };
  gas: { unchanged: string; rose: string; fell: string };
};
type ServerCopy = {
  causes: Record<CauseKind, string>;
  gasCauses: Partial<Record<GasCauseKind, string>>;
  templates: Templates;
  savingsEstimate: string;
  ask: AskCopy;
};

const handCauses: Record<HandLanguage, Record<CauseKind, string>> = {
  "en-IN": {
    longer_period: "billing period length", daily_use: "daily electricity use", average_rate: "average cost per unit",
    fixed: "fixed charges", other: "other current charges", rounding: "rounding",
  },
  "hi-IN": {
    longer_period: "बिल की अवधि", daily_use: "रोज़ की बिजली खपत", average_rate: "प्रति यूनिट औसत लागत",
    fixed: "स्थिर शुल्क", other: "अन्य चालू शुल्क", rounding: "पूर्णांकन",
  },
  "gu-IN": {
    longer_period: "બિલનો સમયગાળો", daily_use: "રોજનો વીજ વપરાશ", average_rate: "યુનિટ દીઠ સરેરાશ ખર્ચ",
    fixed: "નિયત ચાર્જ", other: "અન્ય ચાલુ ચાર્જ", rounding: "રાઉન્ડિંગ",
  },
};
const handGasCauses: Record<HandLanguage, Partial<Record<GasCauseKind, string>>> = {
  "en-IN": { daily_use: "daily gas use", average_rate: "average cost per SCM" },
  "hi-IN": { daily_use: "रोज़ की गैस खपत", average_rate: "प्रति SCM औसत लागत" },
  "gu-IN": { daily_use: "રોજનો ગેસ વપરાશ", average_rate: "SCM દીઠ સરેરાશ ખર્ચ" },
};
const handAsk: Record<HandLanguage, AskCopy> = {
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

const drafted = draftedCopy as unknown as Record<DraftedLanguage, ServerCopy>;
const isDrafted = (language: Language): language is DraftedLanguage => language in draftedCopy;

function causesFor(language: Language, gas: boolean): Record<CauseKind, string> {
  if (isDrafted(language)) {
    const copy = drafted[language];
    return gas ? { ...copy.causes, ...copy.gasCauses } : copy.causes;
  }
  return gas ? { ...handCauses[language], ...handGasCauses[language] } : handCauses[language];
}
function askFor(language: Language): AskCopy {
  return isDrafted(language) ? drafted[language].ask : handAsk[language];
}
function fillTemplate(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

// Format integer paise by splitting digits, including negative sub-rupee changes.
function rupees(paise: number) {
  const digits = String(Math.abs(paise)).padStart(3, "0");
  return (paise < 0 ? "-" : "") + "₹" + digits.slice(0, -2) + "." + digits.slice(-2);
}

function template(input: ExplainRequest, change: number, main?: { cause: string; amount: string }, saving?: string) {
  const amount = rupees(Math.abs(change));
  const gas = input.utility === "gas";
  const sentences: string[] = [];
  if (isDrafted(input.language)) {
    const copy = drafted[input.language].templates;
    const group = gas ? copy.gas : copy.electricity;
    sentences.push(fillTemplate(change === 0 ? group.unchanged : change > 0 ? group.rose : group.fell, { amount }));
    if (main) sentences.push(fillTemplate(copy.main, { cause: main.cause, amount: main.amount }));
    if (saving) sentences.push(fillTemplate(copy.saving, { saving }));
    return sentences.join(" ");
  }
  if (input.language === "en-IN") {
    sentences.push(change === 0 ? "Your current " + (gas ? "gas " : "") + "charges stayed the same (₹0.00 change)." :
      "Your current " + (gas ? "gas " : "") + "charges " + (change > 0 ? "rose" : "fell") + " by " + amount + ".");
    if (main) sentences.push("The biggest difference came from " + main.cause + " (" + main.amount + ").");
    if (saving) sentences.push("Using the appliance less could save about " + saving + ".");
  } else if (input.language === "hi-IN") {
    sentences.push(change === 0 ? "इस बार आपके " + (gas ? "गैस" : "बिजली") + " शुल्क में कोई बदलाव नहीं हुआ (₹0.00)।" :
      "इस बार आपका " + (gas ? "गैस" : "बिजली") + " शुल्क " + amount + (change > 0 ? " बढ़ा।" : " घटा।"));
    if (main) sentences.push("सबसे ज़्यादा असर " + main.cause + " का रहा (" + main.amount + ")।");
    if (saving) sentences.push("उपकरण कम चलाने से लगभग " + saving + " बच सकते हैं।");
  } else {
    sentences.push(change === 0 ? "આ વખતે તમારા " + (gas ? "ગેસના" : "વીજળીના") + " ચાર્જમાં કોઈ ફેરફાર થયો નથી (₹0.00)." :
      "આ વખતે તમારો " + (gas ? "ગેસનો" : "વીજળીનો") + " ચાર્જ " + amount + (change > 0 ? " વધ્યો." : " ઘટ્યો."));
    if (main) sentences.push("સૌથી વધુ અસર " + main.cause + "ની થઈ (" + main.amount + ").");
    if (saving) sentences.push("ઉપકરણ ઓછું ચલાવવાથી આશરે " + saving + " બચી શકે છે.");
  }
  return sentences.join(" ");
}

// Indic decimal digits normalized to ASCII so grounded amounts can be compared exactly.
const digitSets: [number, number][] = [
  [0x0966, 0x096f], [0x09e6, 0x09ef], [0x0a66, 0x0a6f], [0x0ae6, 0x0aef],
  [0x0b66, 0x0b6f], [0x0be6, 0x0bef], [0x0c66, 0x0c6f], [0x0ce6, 0x0cef], [0x0d66, 0x0d6f],
];
function normalize(text: string) {
  let normalized = text.normalize("NFKC");
  for (const [start, end] of digitSets) {
    const from = String.fromCharCode(start), to = String.fromCharCode(end);
    normalized = normalized.replace(new RegExp("[" + from + "-" + to + "]", "g"),
      char => String(char.charCodeAt(0) - start));
  }
  return normalized.replace(/[−–]/g, "-");
}

// Compare decimal strings exactly, including values beyond floating-point precision.
function magnitude(token: string) {
  const [whole, fraction = ""] = token.split(".");
  const decimals = fraction.replace(/0+$/, "");
  return (whole.replace(/^0+/, "") || "0") + (decimals ? "." + decimals : "");
}
const quantityWords = /\b(?:hundreds?|thousands?|lakhs?|lacs?|crores?|millions?|billions?|per\s*cent(?:age)?|per\s+cent)\b|[%٪‰]|सौ|ह[ज़ज]+ार|लाख|करोड़|करोड|प्रतिशत|फ़?ीसदी|टक्के|शेकडा|शेकडो|ટકા|ટકાવારી|પ્રતિશત|સો(?![\p{L}\p{M}])|હજાર|લાખ|કરોડ|শতাংশ|শতকরা|শত(?![\p{L}\p{M}])|হাজার|হাজাৰ|লক্ষ|লাখ|কোটি|মিলিয়ন|বিলিয়ন|ಪ್ರತಿಶತ|ಶೇಕಡಾ|ನೂರಾರು|ನೂರು(?![\p{L}\p{M}])|ಸಾವಿರ|ಲಕ್ಷ|ಕೋಟಿ|മില്യൺ|ബില്യൺ|ശതമാനം|നൂറുകണക്കിന്|നൂറ്(?![\p{L}\p{M}])|ആയിരം|ലക്ഷം|കോടി|ପ୍ରତିଶତ|ଶତକଡ଼ା|ଶହ(?![\p{L}\p{M}])|ହଜାର|ଲକ୍ଷ|କୋଟି|ਪ੍ਰਤੀਸ਼ਤ|ਫ਼ੀਸਦੀ|ਫੀਸਦੀ|ਸੈਂਕੜੇ|ਸੌ(?![\p{L}\p{M}])|ਹਜ਼ਾਰ|ਲੱਖ|ਕਰੋੜ|சதவீதம்|சதவிகிதம்|நூற்றுக்கணக்கான|நூறு(?![\p{L}\p{M}])|ஆயிரம்|லட்சம்|கோடி|శాతం|వందలు|వంద(?![\p{L}\p{M}])|వేలు|వేల(?![\p{L}\p{M}])|లక్ష|లక్షలు|కోటి/iu;
const rate = /\b(?:tariffs?|rates?|prices? per unit)\b|टैरिफ|टेरिफ|दर(?:ें|ों)?(?![\p{L}\p{M}])|टॅरिफ|दरात|ટેરિફ|ટૅરિફ|દર(?:માં|ો)?(?![\p{L}\p{M}])|ট্যারিফ|শুল্কহার|দর(?![\p{L}\p{M}])|হার(?![\p{L}\p{M}])|ರೇಟ್|ದರ(?![\p{L}\p{M}])|ಟ್ಯಾರಿಫ|നിരക്ക|താരിഫ|ଦର(?![\p{L}\p{M}])|ଟ୍ୟାରିଫ୍|ହାର(?![\p{L}\p{M}])|ਦਰ(?![\p{L}\p{M}])|ਰੇਟ|ਟੈਰਿਫ|விகிதம்|தாரிஃப|ரேட்|రేటు|రేట్లు|టారిఫ్/iu;
const rise = /\b(?:rose|risen|rise|rises|up|higher|more expensive|increas\w*|rais\w*|hik\w*|grew|climbed)\b|बढ़|बढ|वृद्धि|महंग|महँग|अधिक|ज़्यादा|ज्यादा|उच्च|વધ|વૃદ્ધિ|મોંઘ|વધુ|અધિક|ઊંચ|বেড়|বৃদ্ধি|বাড়|অধিক|উচ্চ|ಏರಿಕ|ಏರಿದ|ಹೆಚ್ಚ|ಅಧಿಕ|ವೃದ್ಧಿ|ഉയർ|കൂടുതൽ|കൂടിയ|വർദ്ധ|വർധ|അധിക|वाढ|जास्त|अधिक|महाग|ବୃଦ୍ଧି|ବଢ|ଅଧିକ|ବେଶି|ଉଚ୍ଚ|ਵੱਧ|ਵਧ(?!ੀਆ)|ਵਾਧ|ਜ਼ਿਆਦਾ|ਜਿਆਦਾ|ਮਹਿੰਗ|அதிகரி|அதிக|உயர்ந்த|உயர்வு|கூடுதல|పెరిగ|పెరుగుదల|ఎక్కువ|అధిక/iu;
const fall = /\b(?:fell|fallen|fall|down|lower|less expensive|decreas\w*|dropp?ed|reduc\w*|declin\w*|cheaper)\b|घट|गिर|कमी|कम (?:हु|है|हो|रहा|गया|गई|गए|था|थी|थे)|ઘટ|ઘટાડ|ઓછ[ુંાીો]* (?:થ|છ|હત)|কমে|হ্রাস|কম (?:হয়|ছিল|হবে|হল)|নিম্ন|ಕಡಿಮೆ|ಇಳಿಕ|ಇಳಿದ|ಕುಸಿತ|കുറഞ്ഞ|കുറവ|കുറയ|कमी झाल|कमी हो|कमी आह|घट|उतर|ହ୍ରାସ|କମି(?:ଛି|ଗଲା|ଯାଇଛି|ଲା)|କମ୍ (?:ହେଲା|ହୋଇଛି|ଥିଲା)|ନିମ୍ନ|ਘਟਿਆ|ਘਟੀ|ਘਟ|ਕਮੀ (?:ਹੋਈ|ਹੋਇਆ|ਹੈ|ਸੀ)|ਘੱਟ (?:ਗਏ|ਹੋਏ|ਹੋਇਆ|ਹੋਈ|ਸੀ|ਹੈ|ਹੋ)|குறைந்த|குறைவு|குறைய|తగ్గ/iu;
const flat = /\b(?:unchanged|same|no change|did not change|didn't change)\b|बदलाव नहीं|कोई अंतर नहीं|बराबर रह|ફેરફાર (?:થયો )?નથી|બદલાયું નથી|સરખું રહ|একই আছে|অপরিবর্তিত|কোনও পরিবর্তন নেই|পরিবর্তন হয়নি|বদলায়নি|সমান|ಒಂದೇ ಆಗಿವೆ|ಅದೇ ಆಗಿವೆ|ಬದಲಾಗಿಲ್ಲ|ಬದಲಾವಣೆ ಇಲ್ಲ|ಸಮಾನ|അതേപടി|അതേപോലെ|മാറിയിട്ടില്ല|മാറ്റമില്ല|മാറ്റം ഉണ്ടായിട്ടില്ല|तेच राहिले|बदल झाला नाही|बदलले नाही|बदल नाही|सारखेच|ସମାନ ରହିଲା|ସେହି ରହିଲା|ପରିବର୍ତ୍ତନ ନାହିଁ|ବଦଳିନାହିଁ|ବଦଳି ନାହିଁ|ଅପରିବର୍ତ୍ତିତ|ਉਹੀ ਰਹੇ|ਇੱਕੋ ਰਹੇ|ਕੋਈ ਬਦਲਾਅ ਨਹੀਂ|ਬਦਲਾਅ ਨਹੀਂ|ਬਦਲਿਆ ਨਹੀਂ|ਸਮਾਨ|அப்படியே இருந்தன|மாற்றம் இல்லை|மாற்றமில்லை|மாறவில்லை|అలాగే ఉంది|మారలేదు|మార్పు లేదు|మార్పులేదు|సమానంగా/iu;
const numberToken = /([+-]?)\s*(₹?)\s*([+-]?)(\d+(?:\.\d+)?|\.\d+)(\s*(?:rupees?|रुपय|रुपए|रु|રૂ|টাকা|ਰੁਪਏ|ரூபாய்|ரூ|రూపాయలు|రూ|ರೂಪಾಯಿ|രൂപ|ରୁପି|ରୁ))?/giu;
const savingWords = /\bsav(?:e|es|ed|ing|ings)\b|बचत|बचा|બચત|બચાવ|બચી|সাশ্রয়|সঞ্চয়|বাঁচ|ಉಳಿತಾಯ|ಉಳಿಸ|ലാഭ|സമ്പാദ്യ|बचत|वाचव|ସଞ୍ଚୟ|ବଚତ|ਬਚਤ|ਬਚਾ|சேமிப்ப|சேமி|ఆదా|పొదుపు|పొదుప/iu;
// The request never names the appliance, so any specific one is invented.
const applianceNames = /\b(?:fan|ac|air conditioner|geyser|heater|fridge|refrigerator|cooler|iron|tv)s?\b|पंख|गीज़र|गीजर|हीटर|फ्रिज|कूलर|एसी|પંખ|ગીઝર|હીટર|ફ્રિજ|કૂલર|એસી|ফ্যান|গিজার|হিটার|ফ্রিজ|কুলার|ಫ್ಯಾನ್|ಗೀಜರ್|ಹೀಟರ್|ಫ್ರಿಜ್|ಕೂಲರ್|ಫാൻ|ഗീസർ|ഹീറ്റർ|ഫ്രിഡ്ജ്|കൂളർ|पंखा|गीझर|फ्रिज|ଫ୍ୟାନ୍|ଗୀଜର|ହିଟର|ଫ୍ରିଜ୍|କୁଲର|ਪੱਖਾ|ਗੀਜ਼ਰ|ਹੀਟਰ|ਫਰਿੱਜ|ਕੂਲਰ|ஃபேன்|கீசர்|ஹீட்டர்|பிரிட்ஜ்|கூலர்|ఫ్యాన్|గీజర్|హీటర్|ఫ్రిజ్|కూలర్/iu;
// A gas bill explained as electricity, or the reverse, is wrong however good the numbers are.
const otherUtility = {
  gas: /electric|\bk?wh?\b|\bwatts?\b|\bpower\b|बिजली|विद्युत|वाट|કરંટ|વીજ|વિદ્યુત|વોટ|বিদ্যুৎ|বৈদ্যুতিক|ওয়াট|কারেন্ট|ವಿದ್ಯುತ್|ವ್ಯಾಟ್|ವಾಟ್|കറന്റ്|വൈദ്യുതി|വാട്ട്|वीज|विद्युत|वॅट|करंट|ବିଦ୍ୟୁତ|ୱାଟ୍|କରେଣ୍ଟ|ਬਿਜਲੀ|ਬਿਜਲੀ|ਵਾਟ|ਕਰੰਟ|மின்சாரம்|மின்|வாட்|கரண்ட்|విద్యుత్|వాట్|కరెంట్/iu,
  electricity: /\bgas\b|\bscm\b|गैस|ગેસ|গ্যাস|ಗ್ಯಾಸ್|ಅನಿಲ|ഗ്യാസ്|വാതക|गॅस|वायू|ଗ୍ୟାସ୍|ଗ୍ୟାସ|ਗੈਸ|எரிவாயு|கேஸ்|வாயு|గ్యాస్|వాయువు/iu,
};
const languageNames: Record<Language, string> = {
  "bn-IN": "Bengali in Bengali script",
  "en-IN": "English",
  "gu-IN": "Gujarati in Gujarati script",
  "hi-IN": "Hindi in Devanagari script",
  "kn-IN": "Kannada in Kannada script",
  "ml-IN": "Malayalam in Malayalam script",
  "mr-IN": "Marathi in Devanagari script",
  "od-IN": "Odia in Odia script",
  "pa-IN": "Punjabi in Gurmukhi script",
  "ta-IN": "Tamil in Tamil script",
  "te-IN": "Telugu in Telugu script",
};
// The comparison has billing periods and charges, but no payment schedule.
const paymentAdvice = /\b(?:pay (?:your|the|this) bill|payment (?:is due|deadline)|due date)\b|भुगतान (?:करें|करना|कीजिए)|बिल (?:भरें|चुकाएं|चुकाएँ)|ચુકવણી કર(?:ો|વી)|બિલ ભર(?:ો|વું)|বিল পরিশোধ|পরিশোধ করুন|বিল জমা|টাকা দিন|পেমেন্ট|ಬಿಲ್ ಪಾವತಿಸಿ|ಪಾವತಿಸಿ|ಬಿಲ್ ಕಟ್ಟಿ|ಪಾವತಿ|ബിൽ അടയ്ക്കുക|അടയ്ക്കുക|പണമടയ്ക്കുക|പേയ്മെന്റ്|बिल भरा|भुगतान|पेमेंट|रक्कम भरा|जमा करा|ବିଲ୍ ଦିଅନ୍ତୁ|ବିଲ୍ ଦିଅ|ପରିଶୋଧ|ଦେୟ|ਬਿੱਲ ਭਰੋ|ਬਿੱਲ ਭਰ|ਭੁਗਤਾਨ|ਅਦਾਇਗੀ|பில் செலுத்த|கட்டணம் செலுத்த|பணம் செலுத்த|செலுத்தவும்|செலுத்துங்கள்|బిల్లు చెల్లించండి|బిల్ చెల్లించు|చెల్లించండి|చెల్లింపు/iu;
const billOrCharge = /\b(?:bill|current charges)\b|बिल|शुल्क|चार्ज|બિલ|ચાર્જ|বিল|চার্জ|শুল্ক|ಬಿಲ್|ಶುಲ್ಕ|ಚಾರ್ಜ್|ബിൽ|ചാർജ്|बिल|शुल्क|चार्ज|ବିଲ୍|ଚାର୍ଜ|ଶୁଳ୍କ|ਬਿੱਲ|ਖਰਚ|ਚਾਰਜ|பில்|கட்டண|சார்ஜ்|బిల్లు|బిల్|ఛార్జీ|ఛార్జ్|శుల్క/iu;
const deniesRise = /\b(?:did not|didn't|no|never)\s+(?:rise|increase|go up)\b|नहीं बढ़|वધ્યો નથી|વધ્યું નથી|বাড়েনি|বাড়ে নি|বৃদ্ধি পায়নি|বৃদ্ধি হয়নি|ಏರಿಲ್ಲ|ಹೆಚ್ಚಾಗಿಲ್ಲ|ഉയർന്നിട്ടില്ല|ഉയർന്നില്ല|കൂടിയിട്ടില്ല|वाढले नाही|वाढला नाही|वाढली नाही|ବଢ଼ିନାହିଁ|ବୃଦ୍ଧି ପାଇନାହିଁ|ਵਧਿਆ ਨਹੀਂ|ਨਹੀਂ ਵਧਿਆ|ਵਾਧਾ ਨਹੀਂ|அதிகரிக்கவில்லை|உயரவில்லை|పెరగలేదు|పెరుగుదల లేదు/iu;
const deniesFall = /\b(?:did not|didn't|no|never)\s+(?:fall|decrease|go down)\b|नहीं घट|ઘટ્યો નથી|ઘટ્યું નથી|কমেনি|হ্রাস পায়নি|ಕಡಿಮೆಯಾಗಿಲ್ಲ|ಇಳಿಯಿಲ್ಲ|കുറഞ്ഞിട്ടില്ല|കുറഞ്ഞില്ല|कमी झाले नाही|कमी झाला नाही|କମିନାହିଁ|ହ୍ରାସ ପାଇନାହିଁ|ਘਟਿਆ ਨਹੀਂ|ਨਹੀਂ ਘਟਿਆ|ਕਮੀ ਨਹੀਂ|குறையவில்லை|குறைந்ததில்லை|తగ్గలేదు|తగ్గుదల లేదు/iu;
const SCRIPT = {
  "bn-IN": /\p{Script=Bengali}/u,
  "gu-IN": /\p{Script=Gujarati}/u,
  "hi-IN": /\p{Script=Devanagari}/u,
  "kn-IN": /\p{Script=Kannada}/u,
  "ml-IN": /\p{Script=Malayalam}/u,
  "mr-IN": /\p{Script=Devanagari}/u,
  "od-IN": /\p{Script=Oriya}/u,
  "pa-IN": /\p{Script=Gurmukhi}/u,
  "ta-IN": /\p{Script=Tamil}/u,
  "te-IN": /\p{Script=Telugu}/u,
} as const satisfies Record<Exclude<Language, "en-IN">, RegExp>;
const ALL_SCRIPTS = [/\p{Script=Devanagari}/u, /\p{Script=Gujarati}/u, /\p{Script=Bengali}/u,
  /\p{Script=Gurmukhi}/u, /\p{Script=Kannada}/u, /\p{Script=Malayalam}/u, /\p{Script=Oriya}/u,
  /\p{Script=Tamil}/u, /\p{Script=Telugu}/u];
// Hindi and Marathi share Devanagari; reject clear markers of the other language.
const MARATHI_MARKERS = /तुमच|आहे|झाले|झाला|झाली|वाढले|वाढला|वाढली|कमी झाल|गेल|मुळे|सर्वात|बदल झाल/;
const HINDI_MARKERS = /आपका|आपकी|आपके|बढ़ा|बढ़ी|बढ़े|घटा|घटी|बदलाव|करें|हुआ|हुई|हुए|गया|गई|गए|था|थी|थे|है|हैं|नहीं/;

function inLanguage(text: string, language: Language) {
  if (language === "en-IN") return !ALL_SCRIPTS.some(test => test.test(text));
  const target = SCRIPT[language];
  if (!target.test(text) || ALL_SCRIPTS.some(test => test.source !== target.source && test.test(text))) return false;
  if (language === "hi-IN" && MARATHI_MARKERS.test(text)) return false;
  if (language === "mr-IN" && HINDI_MARKERS.test(text)) return false;
  const latin = text.match(/[a-z]+/gi) ?? [];
  return latin.every(word => /^(?:kwh|kw|w|watts?|units?|scm|rs|inr|vat|png|lpg)$/i.test(word));
}

type Quantity = number | string | null | undefined;
function grounded(text: string, changePaise: number, money: Quantity[], counts: Quantity[], hasSavings: boolean,
  requireChange = true) {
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
  let foundChange = false;
  const sentences = normalized.split(/\.(?!\d)|[!?।\n|]+/u).filter(sentence => sentence.trim());
  if (sentences.length > 3) return false;
  for (const sentence of sentences) {
    for (const clause of sentence.split(/[,;]|\bbecause\b|\bwhile\b|क्योंकि|કારણ કે|कारण|কারণ|ಏಕೆಂದರೆ|കാരണം|କାରଣ|ਕਿਉਂਕਿ|ஏனெனில்|ఎందుకంటే/iu)) {
      if (rate.test(clause) && rise.test(clause)) return false;
      let mentionsChange = false;
      for (const match of clause.matchAll(numberToken)) {
        const [, before, symbol, after, digits, word] = match;
        if (before && after) return false;
        const sign = before || after;
        const value = magnitude(digits);
        if (value === change) {
          if ((sign === "-" && changePaise >= 0) || (sign === "+" && changePaise < 0)) return false;
          mentionsChange = true;
          foundChange = true;
        } else {
          const signed = (sign === "-" ? "-" : "") + value;
          if (!allowedMoney.has(signed) && (symbol || word || !allowedCounts.has(signed))) return false;
        }
      }
      if (mentionsChange || billOrCharge.test(clause)) {
        const saysLess = /\b(?:was|is|paid)\s+[^,;]*\bless\b|\bless than (?:before|last)\b/iu.test(clause);
        if ((changePaise <= 0 && rise.test(clause)) || (changePaise >= 0 && (fall.test(clause) || saysLess))
          || (changePaise > 0 && deniesRise.test(clause)) || (changePaise < 0 && deniesFall.test(clause))
          || (changePaise !== 0 && flat.test(clause))) return false;
      }
    }
  }
  return requireChange ? foundChange : true;
}

const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })) });
const wording = z.strictObject({ text: z.string().trim().min(1).max(2500) });

// Facts, localized template and reply checks shared by every feature that words a comparison.
export function explanationBasis(comparison: Extract<CompareResult, { ok: true }>, estimate: SavingsResult | null,
  input: ExplainRequest) {
  const { oldBill, newBill, language, utility = "electricity" } = input;
  const gas = utility === "gas";
  const causes = causesFor(language, gas);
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
  const money = [facts.change, facts.arrears, facts.credits, savings?.estimatedSavings, ...parts.map(part => part.amount)];
  const counts = [oldBill.units, newBill.units, oldBill.billingDays, newBill.billingDays,
    savings?.unitsSaved, savings?.watts, savings?.quantity, savings?.fewerHoursPerDay, savings?.days];
  const accepts = (text: string) => inLanguage(text, language)
    && !otherUtility[utility].test(text)
    && grounded(text, comparison.changePaise, money, counts, savings !== null);
  const rules = " Use only numbers from the facts, written as digits. Never use percentages or claim the tariff or rate was raised." +
    (gas ? " The quantity used is in SCM. Never mention electricity, kWh or watts." : "") +
    " Write ₹ only before money, never before units, days, hours or watts. Never name a specific appliance." +
    (savings ? " Describe the savings as an estimate." : " Do not mention savings.");
  const settle = (candidate: string | null) => {
    const result = wording.safeParse({ text: candidate });
    return result.success && accepts(result.data.text)
      ? { source: "model" as const, text: result.data.text }
      : { source: "template" as const, text: draft };
  };
  return { facts, draft, rules, settle, languageName: languageNames[language],
    charges: "current " + (gas ? "piped gas" : "electricity") + " charges" };
}
export type ExplanationBasis = ReturnType<typeof explanationBasis>;

export async function explain(comparison: Extract<CompareResult, { ok: true }>, estimate: SavingsResult | null,
  input: ExplainRequest, request: Request) {
  const { facts, draft, rules, settle, languageName, charges } = explanationBasis(comparison, estimate, input);
  const reply = await sarvam("/v2/chat/completions", { paid: request, body: JSON.stringify({
    model: "sarvam-105b-conversations", response_format: { type: "json_schema", json_schema: {
      name: "bill_explanation", strict: true, schema: { type: "object", properties: { text: { type: "string" } },
        required: ["text"], additionalProperties: false },
    } }, messages: [
      { role: "system", content: "Explain the change in " + charges + " and its largest cause in " + languageName +
        ". Write every word in that language. Follow the meaning of the draft and make it warm and natural." +
        " Use at most three short, simple sentences a household can follow. State the change amount and its direction." + rules },
      { role: "user", content: JSON.stringify({ ...facts, draft }) },
    ],
  }) });
  const response = completion.safeParse(reply);
  const content = response.success && response.data.choices[0]?.message.content;
  if (content) {
    let parsed: unknown;
    try { parsed = JSON.parse(content); } catch { /* Invalid model output uses the localized template. */ }
    const result = wording.safeParse(parsed);
    if (result.success) return settle(result.data.text);
  }
  return { source: "template" as const, text: draft };
}

function savingsTemplate(language: Language, estimate: SavingsResult) {
  const amount = rupees(estimate.paise), units = String(estimate.units);
  if (isDrafted(language)) return fillTemplate(drafted[language].savingsEstimate, { amount, units });
  if (language === "en-IN") return "Using the appliance less could save about " + amount + " on the next bill (about " + units +
    " kWh). This is an estimate.";
  if (language === "hi-IN") return "उपकरण कम चलाने से अगले बिल पर लगभग " + amount + " (करीब " + units +
    " kWh) बच सकते हैं। यह सिर्फ़ अनुमान है।";
  return "ઉપકરણ ઓછું ચલાવવાથી આગલા બિલ પર આશરે " + amount + " (લગભગ " + units +
    " kWh) બચી શકે છે. આ ફક્ત અંદાજ છે.";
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
  const causes = causesFor(language, gas);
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
    && grounded(result.data.text, comparison.changePaise, money, counts, false)) {
    return { source: "model" as const, text: result.data.text };
  }
  return { source: "template" as const, text: draft };
}

async function explainSavings(comparison: Extract<CompareResult, { ok: true }>, estimate: SavingsResult | null,
  input: ExplainRequest, request: Request) {
  const { oldBill, newBill, language, utility = "electricity" } = input;
  const local = askFor(language);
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
    const local = askFor(input.language);
    return { source: "template" as const, text: input.utility === "gas" ? local.otherGas : local.otherElectricity };
  }
  if (intent === "how_to_save") return explainSavings(comparison, estimate, input, request);
  return explainBiggestCause(comparison, input, request);
}
