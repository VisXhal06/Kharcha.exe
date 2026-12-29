import type { Language } from "../contracts";
import type { MessageKey } from "./index";

// Wording that replaces the electricity text when comparing piped gas bills.
// All non-English wording, including these overrides, needs review by a speaker before release.
export const gas: Partial<Record<Language, Partial<Record<MessageKey, string>>>> = {
  "en-IN": {
    tagline: "Why did your gas bill change?",
    privacyNote: "Your numbers stay in your browser until you tap Explain. Then our server checks the result and Sarvam writes and reads out the explanation. We do not store them.",
    confirmSubtitle: "Type the numbers from two piped gas bills for the same connection. Blank fields are marked.",
    fieldUnits: "Gas used (SCM)",
    fieldEnergy: "Gas charge (₹)",
    fieldFuel: "Other charges based on use (₹)",
    fieldDuty: "VAT or tax on gas (₹)",
    causeDailyUseDesc: "Change in the gas used per day.",
    causeAverageRateDesc: "The average cost per SCM of gas changed. These numbers alone do not show why.",
    ratesLine: "Average cost per SCM: {oldRate} to {newRate}",
    explainSubtitle: "Get a short spoken explanation of the result.",
    uploadTitle: "Add two gas bills from the same connection",
    uploadSubtitle: "Choose the older gas bill or the newer bill, then upload one file. Do the same for the other bill. You can check and edit every number next.",
  },
  "gu-IN": {
    tagline: "તમારું ગેસનું બિલ કેમ બદલાયું?",
    privacyNote: "તમે સમજૂતી માગો ત્યાં સુધી નંબર તમારા બ્રાઉઝરમાં જ રહે છે. પછી અમારું સર્વર પરિણામ ચકાસે છે અને Sarvam સમજૂતી લખે અને વાંચે છે. અમે નંબર સાચવતા નથી.",
    confirmSubtitle: "એક જ કનેક્શનનાં પાઇપ ગેસનાં બે બિલના નંબર ટાઇપ કરો. ખાલી ખાનાં ચિહ્નિત છે.",
    fieldUnits: "વપરાયેલો ગેસ (SCM)",
    fieldEnergy: "ગેસ ચાર્જ (₹)",
    fieldFuel: "વપરાશ આધારિત અન્ય ચાર્જ (₹)",
    fieldDuty: "ગેસ પર VAT કે ટેક્સ (₹)",
    causeDailyUseDesc: "રોજના ગેસ વપરાશમાં ફેરફાર.",
    causeAverageRateDesc: "SCM દીઠ ગેસનો સરેરાશ ખર્ચ બદલાયો. ફક્ત આ નંબરોથી તેનું કારણ ખબર પડતી નથી.",
    ratesLine: "SCM દીઠ સરેરાશ ખર્ચ: {oldRate} થી {newRate}",
    explainSubtitle: "પરિણામની ટૂંકી સમજૂતી સાંભળો.",
    uploadTitle: "એક જ કનેક્શનનાં બે ગેસ બિલ ઉમેરો",
    uploadSubtitle: "જૂનું કે નવું ગેસ બિલ પસંદ કરો, પછી એક ફાઇલ અપલોડ કરો. બીજા બિલ માટે આ જ કરો. આગળ તમે દરેક નંબર ચકાસી અને બદલી શકશો.",
  },
  "hi-IN": {
    tagline: "आपका गैस का बिल क्यों बदल गया?",
    privacyNote: "जब तक आप समझाने को नहीं कहते, नंबर आपके ब्राउज़र में ही रहते हैं। फिर हमारा सर्वर नतीजा जाँचता है और Sarvam समझाइश लिखता और पढ़ता है। हम नंबर सेव नहीं करते।",
    confirmSubtitle: "एक ही कनेक्शन के पाइप गैस के दो बिलों के नंबर टाइप करें। खाली खाने चिह्नित हैं।",
    fieldUnits: "इस्तेमाल हुई गैस (SCM)",
    fieldEnergy: "गैस शुल्क (₹)",
    fieldFuel: "इस्तेमाल पर आधारित अन्य शुल्क (₹)",
    fieldDuty: "गैस पर VAT या टैक्स (₹)",
    causeDailyUseDesc: "रोज़ की गैस खपत में बदलाव।",
    causeAverageRateDesc: "प्रति SCM गैस की औसत लागत बदली। सिर्फ़ इन नंबरों से इसकी वजह पता नहीं चलती।",
    ratesLine: "प्रति SCM औसत लागत: {oldRate} से {newRate}",
    explainSubtitle: "नतीजे की छोटी समझाइश सुनें।",
    uploadTitle: "एक ही कनेक्शन के दो गैस बिल जोड़ें",
    uploadSubtitle: "पुराना या नया गैस बिल चुनें, फिर एक फ़ाइल अपलोड करें। दूसरे बिल के लिए यही दोहराएँ। आगे आप हर नंबर जाँच और बदल सकते हैं।",
  },
};
