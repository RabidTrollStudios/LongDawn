// The game clock: one tick is one week of a fictional calendar.
export const WEEKS_PER_YEAR = 52;
export const GENERATION_YEARS = 40;
export const GENERATION_TICKS = WEEKS_PER_YEAR * GENERATION_YEARS;

export interface GameDate {
  year: number;
  week: number;
}

export function dateOf(tick: number): GameDate {
  return { year: Math.floor(tick / WEEKS_PER_YEAR) + 1, week: (tick % WEEKS_PER_YEAR) + 1 };
}

export function formatDate(tick: number): string {
  const d = dateOf(tick);
  return `Year ${d.year}, Week ${d.week}`;
}
