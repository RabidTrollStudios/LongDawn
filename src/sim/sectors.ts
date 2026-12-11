// The ten job sectors. Wages are national weekly averages; jobless scales a region's joblessness
// for the sector (per mille: steady work below 1000, churning work above); exposure is how much
// of the work automation can eventually take over (0-100); demand is how strongly the need for
// the work grows as the nation grows richer (per mille of output growth).
export interface SectorDef {
  id: string;
  name: string;
  wage: number;
  jobless: number;
  exposure: number;
  demand: number;
  blurb: string;
}

export const SECTORS: readonly SectorDef[] = [
  { id: 'transport', name: 'Transport', wage: 1050, jobless: 1000, exposure: 80, demand: 600, blurb: 'Trucking, delivery, docks and depots.' },
  { id: 'retail', name: 'Retail', wage: 700, jobless: 1300, exposure: 70, demand: 400, blurb: 'Shops, checkouts, stockrooms and call centres.' },
  { id: 'admin', name: 'Office', wage: 950, jobless: 1100, exposure: 85, demand: 300, blurb: 'Clerks, bookkeepers, claims and paperwork.' },
  { id: 'manufacturing', name: 'Factory', wage: 1150, jobless: 1200, exposure: 75, demand: 500, blurb: 'Assembly lines, plants and warehouses.' },
  { id: 'agriculture', name: 'Farming', wage: 800, jobless: 1100, exposure: 60, demand: 200, blurb: 'Fields, orchards, herds and food processing.' },
  { id: 'construction', name: 'Trades', wage: 1200, jobless: 1000, exposure: 40, demand: 700, blurb: 'Builders, electricians, plumbers and repair.' },
  { id: 'health', name: 'Health', wage: 1400, jobless: 500, exposure: 35, demand: 1000, blurb: 'Nurses, doctors, clinics and hospitals.' },
  { id: 'care', name: 'Care', wage: 650, jobless: 800, exposure: 20, demand: 1200, blurb: 'Childcare, eldercare and home help.' },
  { id: 'education', name: 'Teaching', wage: 1100, jobless: 600, exposure: 35, demand: 900, blurb: 'Schools, colleges and training.' },
  { id: 'tech', name: 'Tech', wage: 2200, jobless: 700, exposure: 55, demand: 1300, blurb: 'Software, research and the machines themselves.' },
];

export const SECTOR_COUNT = SECTORS.length;
