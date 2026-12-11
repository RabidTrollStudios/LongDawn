// A record of the nation every four weeks, for the trend charts and the end-of-generation look back.
// Recording only: nothing in the sim reads it, and it is not part of the world hash.
export const SAMPLE_WEEKS = 4;

export interface Sample {
  tick: number;
  capability: number;
  jobless: number;
  labourShare: number;
  ownerShare: number;
  mood: number;
  trust: number;
  priceLevel: number;
  debtRatio: number;
  housing: number;
  afford: number;
  safety: number;
  // The player's share of the vote, per mille, and seats.
  support: number;
  seats: number;
  // Mood in each region, in REGIONS order.
  regionMood: number[];
}

export type History = Sample[];
