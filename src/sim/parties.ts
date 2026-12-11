// The five parties and the three questions that divide them. Positions run from -1000 to 1000 on each axis.
// The player leads New Dawn, a small new movement; the other four are run by the game.
export const AXES = [
  { id: 'ownership', name: 'Ownership', low: 'Markets', high: 'Shared' },
  { id: 'pace', name: 'Automation', low: 'Slow it', high: 'Speed it' },
  { id: 'welfare', name: 'Provision', low: 'Lean state', high: 'Universal' },
] as const;
export const AXIS_COUNT = AXES.length;

export interface PartyDef {
  id: string;
  name: string;
  platform: readonly number[];
  // Name recognition at the start, per mille.
  recognition: number;
  blurb: string;
}

export const PARTIES: readonly PartyDef[] = [
  {
    id: 'dawn', name: 'New Dawn', platform: [300, 200, 600], recognition: 150,
    blurb: 'A young movement: let the machines work, and share what they make.',
  },
  {
    id: 'enterprise', name: 'Enterprise', platform: [-600, 600, -400], recognition: 1000,
    blurb: 'Growth first. Cut taxes, back the builders, let the market sort it out.',
  },
  {
    id: 'workers', name: "Workers' Alliance", platform: [500, -400, 500], recognition: 1000,
    blurb: 'The unions\' party. Protect jobs, raise wages, slow the machines down.',
  },
  {
    id: 'heartland', name: 'Heartland League', platform: [-200, -800, 100], recognition: 1000,
    blurb: 'For the towns the cities forgot. Stop the machines, bring the old jobs home.',
  },
  {
    id: 'civic', name: 'Civic Centre', platform: [0, 200, 100], recognition: 1000,
    blurb: 'Sensible, careful, always willing to make a deal.',
  },
];
export const PARTY_COUNT = PARTIES.length;
export const PLAYER = 0;

// Distance between two positions, 0 (identical) to 2000 (opposite on every axis).
export function distance(a: readonly number[], b: readonly number[]): number {
  let d = 0;
  for (let i = 0; i < AXIS_COUNT; i++) d += Math.abs(a[i] - b[i]);
  return Math.floor(d / AXIS_COUNT);
}
