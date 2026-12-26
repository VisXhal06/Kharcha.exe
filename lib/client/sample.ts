import type { BillFields } from "../contracts";

// Synthetic sample data. Matches the worked example in docs/PLAN.md.
export const SAMPLE_OLD: BillFields = {
  periodStart: "2026-01-01",
  periodEnd: "2026-03-01",
  billingDays: 60,
  units: 200,
  energyPaise: 100000,
  fuelPaise: 10000,
  dutyPaise: 10000,
  fixedPaise: 10000,
  otherPaise: 0,
  arrearsPaise: 0,
  creditsPaise: 0,
  totalPaise: 130000,
  connectionKey: null,
};

export const SAMPLE_NEW: BillFields = {
  periodStart: "2026-03-03",
  periodEnd: "2026-05-04",
  billingDays: 62,
  units: 279,
  energyPaise: 151350,
  fuelPaise: 15000,
  dutyPaise: 15000,
  fixedPaise: 10000,
  otherPaise: 0,
  arrearsPaise: 0,
  creditsPaise: 0,
  totalPaise: 191350,
  connectionKey: null,
};

export const SAMPLE_SAVINGS_DEFAULT = {
  watts: 1500,
  quantity: 1,
  fewerHoursPerDay: 1,
  days: 30,
};
