import { describe, expect, it } from 'vitest';
import { evaluateFuelLog } from '../src/model/fuel.ts';
import type { FuelEntry } from '../src/model/schemas.ts';

function makeFuel(overrides: Partial<FuelEntry>): FuelEntry {
  return {
    id: 'f1',
    vehicleId: 'veh-test',
    fillDate: '2026-01-10',
    gallons: 10,
    prevOdometer: 100000,
    odometer: 100280,
    partialFill: false,
    notes: '',
    ...overrides,
  };
}

describe('fuel MPG calculation engine', () => {
  it('returns empty summary for no entries', () => {
    const res = evaluateFuelLog([]);
    expect(res.rows).toEqual([]);
    expect(res.summary.overallMpg).toBeNull();
    expect(res.summary.totalFillUps).toBe(0);
  });

  it('computes weighted overall MPG, best/worst, and infers prevOdometer when omitted', () => {
    const entries: FuelEntry[] = [
      makeFuel({
        id: 'f1',
        fillDate: '2026-01-01',
        gallons: 10,
        prevOdometer: 50000,
        odometer: 50250,
      }),
      makeFuel({
        id: 'f2',
        fillDate: '2026-01-15',
        gallons: 10,
        prevOdometer: null,
        odometer: 50550,
      }),
      makeFuel({
        id: 'f3',
        fillDate: '2026-01-20',
        gallons: 4,
        prevOdometer: 50550,
        odometer: 50650,
        partialFill: true,
      }),
    ];
    const { rows, summary } = evaluateFuelLog(entries);
    expect(rows[0].entry.id).toBe('f3'); // newest first
    expect(rows[0].mpg).toBeNull(); // partial fill excluded from MPG
    expect(rows[1].mpg).toBe(30);
    expect(rows[2].mpg).toBe(25);
    expect(summary.totalFillUps).toBe(3);
    expect(summary.validMpgCount).toBe(2);
    expect(summary.overallMpg).toBe(27.5);
    expect(summary.bestMpg).toBe(30);
    expect(summary.worstMpg).toBe(25);
    expect(summary.totalGallons).toBe(24);
  });
});
