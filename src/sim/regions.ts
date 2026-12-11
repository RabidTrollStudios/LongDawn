// The seven regions of the nation. Each is built on a real problem the transition will meet.
// Map points live on a 1000 x 640 board; regions share points so their borders meet exactly.
// Mixes are per mille (they sum to 1000), in SECTORS order and in age order
// [children, young 18-29, prime 30-49, older 50-66, retired 67+]. techIndex is how quickly the
// region's firms take up automation (per mille of the national pace). housingPressure is how much
// faster than homes are built demand for them grows each year, per mille, before any policy.
export interface RegionDef {
  id: string;
  name: string;
  kind: string;
  problem: string;
  outline: readonly number[];
  population: number;
  ageMix: readonly number[];
  sectorMix: readonly number[];
  unemployment: number;
  wageIndex: number;
  costIndex: number;
  birthRate: number;
  trust: number;
  techIndex: number;
  housingPressure: number;
}

export const MAP_W = 1000;
export const MAP_H = 640;

export const MAP_POINTS: readonly (readonly [number, number])[] = [
  [80, 60], [330, 40], [560, 50], [800, 70], [930, 150],
  [60, 250], [300, 230], [520, 240], [720, 260], [950, 330],
  [90, 430], [310, 420], [540, 430], [740, 450], [900, 520],
  [150, 600], [420, 610], [680, 600],
];

export const REGIONS: readonly RegionDef[] = [
  {
    id: 'silverbay', name: 'Silverbay', kind: 'Tech coast',
    problem: 'Where the automation is built. Fortunes are made overnight, and no teacher can pay the rent.',
    outline: [0, 1, 6, 5],
    population: 6_200_000,
    ageMix: [170, 230, 330, 170, 100],
    sectorMix: [60, 110, 150, 40, 10, 90, 120, 70, 100, 250],
    unemployment: 35, wageIndex: 1250, costIndex: 1500, birthRate: 9, trust: 480, techIndex: 1300, housingPressure: 30,
  },
  {
    id: 'harrow', name: 'Harrow Plains', kind: 'Farm belt',
    problem: 'The big farms already run on machines. Small towns are emptying, and every closure is felt.',
    outline: [1, 2, 3, 8, 7, 6],
    population: 2_800_000,
    ageMix: [220, 150, 250, 200, 180],
    sectorMix: [100, 110, 70, 90, 300, 90, 90, 60, 70, 20],
    unemployment: 45, wageIndex: 850, costIndex: 780, birthRate: 12, trust: 420, techIndex: 900, housingPressure: 0,
  },
  {
    id: 'ironvale', name: 'Ironvale', kind: 'Industrial heartland',
    problem: 'Proud union towns. The factories came back once, with robots, and hired a tenth of the people.',
    outline: [6, 7, 12, 11],
    population: 4_600_000,
    ageMix: [200, 160, 270, 210, 160],
    sectorMix: [110, 100, 90, 330, 30, 110, 90, 50, 70, 20],
    unemployment: 60, wageIndex: 950, costIndex: 880, birthRate: 11, trust: 380, techIndex: 1000, housingPressure: 5,
  },
  {
    id: 'calloway', name: 'Port Calloway', kind: 'Port and freight hub',
    problem: 'Docks, depots and highways. Driverless freight is already on trial along the coast road.',
    outline: [5, 6, 11, 10],
    population: 3_900_000,
    ageMix: [210, 190, 290, 190, 120],
    sectorMix: [290, 130, 110, 120, 20, 100, 80, 50, 70, 30],
    unemployment: 55, wageIndex: 980, costIndex: 1000, birthRate: 11, trust: 450, techIndex: 1100, housingPressure: 15,
  },
  {
    id: 'corvel', name: 'Corvel', kind: 'The capital',
    problem: 'Ministries and head offices full of paperwork that software could finish by Friday.',
    outline: [7, 8, 13, 12],
    population: 3_400_000,
    ageMix: [180, 220, 320, 170, 110],
    sectorMix: [70, 100, 300, 30, 5, 80, 130, 70, 120, 95],
    unemployment: 30, wageIndex: 1150, costIndex: 1300, birthRate: 10, trust: 520, techIndex: 1150, housingPressure: 25,
  },
  {
    id: 'slate', name: 'Slate Hollow', kind: 'Old mining country',
    problem: 'The mines closed a generation ago. The old feel forgotten; most of the young have left.',
    outline: [3, 4, 9, 14, 13, 8],
    population: 1_900_000,
    ageMix: [170, 120, 230, 240, 240],
    sectorMix: [110, 120, 70, 160, 90, 150, 110, 90, 80, 20],
    unemployment: 110, wageIndex: 780, costIndex: 700, birthRate: 8, trust: 260, techIndex: 750, housingPressure: -10,
  },
  {
    id: 'sunmeadow', name: 'Sunmeadow', kind: 'Sunbelt suburbs',
    problem: 'Sprawl, malls and retirees. More people need care every year, and fewer can afford it.',
    outline: [10, 11, 12, 13, 14, 17, 16, 15],
    population: 5_100_000,
    ageMix: [190, 140, 240, 200, 230],
    sectorMix: [90, 200, 120, 60, 40, 140, 140, 110, 80, 20],
    unemployment: 50, wageIndex: 900, costIndex: 950, birthRate: 10, trust: 430, techIndex: 950, housingPressure: 12,
  },
];

export function regionIndex(id: string): number {
  return REGIONS.findIndex((r) => r.id === id);
}
