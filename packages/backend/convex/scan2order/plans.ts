export const planDefinitions = {
  free_trial: {
    label: "Free Trial",
    monthlyPricePhp: 0,
    trialDays: 14,
    limits: {
      stores: 1,
      tables: 5,
      staff: 1,
    },
  },
  starter: {
    label: "Starter",
    monthlyPricePhp: 499,
    limits: {
      stores: 1,
      tables: 10,
      staff: 3,
    },
  },
  growth: {
    label: "Growth",
    monthlyPricePhp: 999,
    limits: {
      stores: 3,
      tables: 50,
      staff: 10,
    },
  },
  enterprise: {
    label: "Enterprise",
    monthlyPricePhp: null,
    limits: {
      stores: undefined,
      tables: undefined,
      staff: undefined,
    },
  },
} as const;

export const addOnPricingPhp = {
  additionalTableMonthly: 20,
  additionalBranchMonthly: 299,
  additionalStaffMonthly: 49,
  whiteLabelMonthly: 199,
} as const;

export type PlanKey = keyof typeof planDefinitions;

export function getPlanLimit(plan: PlanKey, limit: "stores" | "tables" | "staff") {
  return planDefinitions[plan].limits[limit];
}

export function isWithinLimit(currentCount: number, limit: number | undefined) {
  return limit === undefined || currentCount < limit;
}
