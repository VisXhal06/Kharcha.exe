import type { Language } from "../contracts";
import type { MessageKey } from "./index";

// Wording that replaces the electricity text when comparing piped gas bills.
// Gujarati and Hindi must be reviewed by a speaker before release.
export const gas: Record<Language, Partial<Record<MessageKey, string>>> = {
  "en-IN": {
    tagline: "Why did your gas bill change?",
    privacyNote: "These numbers stay in your browser. Nothing is sent to our server.",
    confirmSubtitle: "Type the numbers from two piped gas bills for the same connection. Blank fields are marked.",
    fieldUnits: "Gas used (SCM)",
    fieldEnergy: "Gas charge (₹)",
    fieldFuel: "Other charges based on use (₹)",
    fieldDuty: "VAT or tax on gas (₹)",
    causeDailyUseDesc: "Change in the gas used per day.",
    causeAverageRateDesc: "The average cost per SCM of gas changed. These numbers alone do not show why.",
    ratesLine: "Average cost per SCM: {oldRate} to {newRate}",
  },
  "gu-IN": {
    tagline: "તમારું ગેસનું બિલ કેમ બદલાયું?",
    privacyNote: "આ નંબર તમારા બ્રાઉઝરમાં જ રહે છે. અમારા સર્વર પર કંઈ મોકલાતું નથી.",
    confirmSubtitle: "એક જ કનેક્શનનાં પાઇપ ગેસનાં બે બિલના નંબર ટાઇપ કરો. ખાલી ખાનાં ચિહ્નિત છે.",
    fieldUnits: "વપરાયેલો ગેસ (SCM)",
    fieldEnergy: "ગેસ ચાર્જ (₹)",
    fieldFuel: "વપરાશ આધારિત અન્ય ચાર્જ (₹)",
    fieldDuty: "ગેસ પર VAT કે ટેક્સ (₹)",
    causeDailyUseDesc: "રોજના ગેસ વપરાશમાં ફેરફાર.",
    causeAverageRateDesc: "SCM દીઠ ગેસનો સરેરાશ ખર્ચ બદલાયો. ફક્ત આ નંબરોથી તેનું કારણ ખબર પડતી નથી.",
    ratesLine: "SCM દીઠ સરેરાશ ખર્ચ: {oldRate} થી {newRate}",
  },
  "hi-IN": {
    tagline: "आपका गैस का बिल क्यों बदल गया?",
    privacyNote: "ये नंबर आपके ब्राउज़र में ही रहते हैं। हमारे सर्वर पर कुछ नहीं भेजा जाता।",
    confirmSubtitle: "एक ही कनेक्शन के पाइप गैस के दो बिलों के नंबर टाइप करें। खाली खाने चिह्नित हैं।",
    fieldUnits: "इस्तेमाल हुई गैस (SCM)",
    fieldEnergy: "गैस शुल्क (₹)",
    fieldFuel: "इस्तेमाल पर आधारित अन्य शुल्क (₹)",
    fieldDuty: "गैस पर VAT या टैक्स (₹)",
    causeDailyUseDesc: "रोज़ की गैस खपत में बदलाव।",
    causeAverageRateDesc: "प्रति SCM गैस की औसत लागत बदली। सिर्फ़ इन नंबरों से इसकी वजह पता नहीं चलती।",
    ratesLine: "प्रति SCM औसत लागत: {oldRate} से {newRate}",
  },
};
