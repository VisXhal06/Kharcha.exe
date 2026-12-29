// English source for gas-specific wording. Run scripts/i18n/draft.ts to draft new languages.
export const gasEn = {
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
} as const;
