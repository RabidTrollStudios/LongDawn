import { describe, expect, it } from 'vitest';
import { MAP_POINTS, REGIONS } from '../../src/sim/regions';
import { SECTOR_COUNT, SECTORS } from '../../src/sim/sectors';
import { labelPoint, regionAt } from '../../src/ui/map';

describe('region data', () => {
  it('has unique ids', () => {
    expect(new Set(REGIONS.map((r) => r.id)).size).toBe(REGIONS.length);
    expect(new Set(SECTORS.map((s) => s.id)).size).toBe(SECTOR_COUNT);
  });

  it('has mixes that sum to 1000', () => {
    for (const r of REGIONS) {
      expect(r.sectorMix.length).toBe(SECTOR_COUNT);
      expect(r.sectorMix.reduce((a, b) => a + b, 0)).toBe(1000);
      expect(r.ageMix.length).toBe(5);
      expect(r.ageMix.reduce((a, b) => a + b, 0)).toBe(1000);
    }
  });

  it('outlines regions with real map points', () => {
    for (const r of REGIONS) {
      expect(r.outline.length).toBeGreaterThanOrEqual(3);
      for (const p of r.outline) expect(p).toBeLessThan(MAP_POINTS.length);
    }
  });
});

describe('map hit testing', () => {
  // A full-board canvas at 1:1 plus the map's padding.
  const W = 1072;
  const H = 712;

  it('finds every region at its own label', () => {
    REGIONS.forEach((_, i) => {
      const [x, y] = labelPoint(i);
      expect(regionAt(x + 36, y + 36, W, H)).toBe(i);
    });
  });

  it('finds the sea outside the nation', () => {
    expect(regionAt(5, 5, W, H)).toBe(-1);
  });
});
