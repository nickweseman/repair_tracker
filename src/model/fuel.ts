import type { FuelEntry } from './schemas.ts';

export interface FuelEntryWithMpg {
  entry: FuelEntry;
  milesDriven: number | null;
  mpg: number | null;
}

export interface FuelSummary {
  totalFillUps: number;
  validMpgCount: number;
  totalMiles: number;
  totalGallons: number;
  overallMpg: number | null;
  recentMpg: number | null;
  bestMpg: number | null;
  worstMpg: number | null;
}

/**
 * Computes per-fill-up miles driven and MPG in chronological order, then returns
 * entries sorted newest-first along with summary statistics.
 * Partial fills are excluded from individual MPG highs/lows but included in total gallons.
 */
export function evaluateFuelLog(entries: readonly FuelEntry[]): {
  rows: FuelEntryWithMpg[];
  summary: FuelSummary;
} {
  if (entries.length === 0) {
    return {
      rows: [],
      summary: {
        totalFillUps: 0,
        validMpgCount: 0,
        totalMiles: 0,
        totalGallons: 0,
        overallMpg: null,
        recentMpg: null,
        bestMpg: null,
        worstMpg: null,
      },
    };
  }

  // Sort oldest-first so we can infer prevOdometer when not explicitly stored
  const chronological = [...entries].sort((a, b) => {
    if (a.odometer !== b.odometer) return a.odometer - b.odometer;
    return a.fillDate.localeCompare(b.fillDate);
  });

  const computed: FuelEntryWithMpg[] = [];
  let totalMiles = 0;
  let totalGallonsForMpg = 0;
  let totalGallonsAll = 0;
  const validMpgs: number[] = [];

  for (let i = 0; i < chronological.length; i += 1) {
    const entry = chronological[i];
    totalGallonsAll += entry.gallons;
    const prevOdom = entry.prevOdometer ?? (i > 0 ? chronological[i - 1].odometer : null);
    const milesDriven =
      prevOdom !== null && entry.odometer > prevOdom ? entry.odometer - prevOdom : null;

    let mpg: number | null = null;
    if (milesDriven !== null && entry.gallons > 0 && !entry.partialFill) {
      mpg = Math.round((milesDriven / entry.gallons) * 100) / 100;
      // Guard against obvious outlier/partial-fill artifacts when computing min/max
      if (mpg > 5 && mpg < 80) {
        validMpgs.push(mpg);
        totalMiles += milesDriven;
        totalGallonsForMpg += entry.gallons;
      }
    }

    computed.push({ entry, milesDriven, mpg });
  }

  const overallMpg =
    totalGallonsForMpg > 0 ? Math.round((totalMiles / totalGallonsForMpg) * 10) / 10 : null;

  const recentSlice = validMpgs.slice(-10);
  const recentMpg =
    recentSlice.length > 0
      ? Math.round((recentSlice.reduce((a, b) => a + b, 0) / recentSlice.length) * 10) / 10
      : null;

  const bestMpg = validMpgs.length > 0 ? Math.round(Math.max(...validMpgs) * 10) / 10 : null;
  const worstMpg = validMpgs.length > 0 ? Math.round(Math.min(...validMpgs) * 10) / 10 : null;

  // Return newest-first for display
  const rows = [...computed].reverse();

  return {
    rows,
    summary: {
      totalFillUps: entries.length,
      validMpgCount: validMpgs.length,
      totalMiles,
      totalGallons: Math.round(totalGallonsAll * 10) / 10,
      overallMpg,
      recentMpg,
      bestMpg,
      worstMpg,
    },
  };
}
