// The levers government holds. For now they sit at their starting values; laws passed by the
// legislature will move them. Rates are per mille; amounts are weekly.
export interface Policy {
  // How fast automation research and rollout run (1000 = the natural pace).
  pace: number;
  incomeTax: number;
  capitalTax: number;
  // Weekly support for the jobless and the retired.
  benefit: number;
  pension: number;
  // No cohort's wage falls below this.
  minWage: number;
  // How fast the jobless retrain into sectors that are hiring (1000 = no help).
  retraining: number;
  // Share of capital income paid into the national fund, and the fund's weekly dividend to every adult.
  fundShare: number;
  dividend: number;
  // Share of what flows into the fund that is passed on to the budget instead, per mille.
  fundToBudget: number;
  // Share of each need the state provides free to everyone, per mille.
  freeFood: number;
  freeHousing: number;
  freeHealth: number;
  freeEnergy: number;
  freeTransit: number;
  // Public home building, in extra homes per year per mille of the stock.
  housingBuild: number;
  // Weekly spending per person on police, courts and community safety.
  policing: number;
  // A universal basic income paid from the budget to every adult each week.
  ubi: number;
  // Paid hours against a full week, per mille (800 is a four-day week).
  workweek: number;
  // Civic and creative programmes for people without paid work: how much of the hurt of
  // joblessness they take away, per mille.
  purpose: number;
  // Public oversight of the machines and the advisor, per mille.
  oversight: number;
  // What the government is judged on: 0 = output, 1 = wellbeing.
  measure: number;
}

export function startingPolicy(): Policy {
  return {
    pace: 1000,
    incomeTax: 220,
    capitalTax: 200,
    benefit: 380,
    pension: 600,
    minWage: 450,
    retraining: 1000,
    fundShare: 0,
    dividend: 0,
    fundToBudget: 0,
    freeFood: 0,
    freeHousing: 0,
    freeHealth: 600,
    freeEnergy: 0,
    freeTransit: 300,
    housingBuild: 0,
    policing: 20,
    ubi: 0,
    workweek: 1000,
    purpose: 0,
    oversight: 200,
    measure: 0,
  };
}

export const POLICY_KEYS: readonly (keyof Policy)[] = [
  'pace',
  'incomeTax',
  'capitalTax',
  'benefit',
  'pension',
  'minWage',
  'retraining',
  'fundShare',
  'dividend',
  'fundToBudget',
  'freeFood',
  'freeHousing',
  'freeHealth',
  'freeEnergy',
  'freeTransit',
  'housingBuild',
  'policing',
  'ubi',
  'workweek',
  'purpose',
  'oversight',
  'measure',
];
