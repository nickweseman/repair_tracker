import { describe, expect, it } from 'vitest';
import {
  formatCurrencyCents,
  formatDurationDays,
  formatInterval,
  formatMiles,
} from '../src/lib/format.ts';

describe('display formatters', () => {
  it('formats mileage and currency cleanly', () => {
    expect(formatMiles(135448)).toBe('135,448 mi');
    expect(formatMiles(null)).toBe('—');
    expect(formatCurrencyCents(78309)).toBe('$783.09');
    expect(formatCurrencyCents(0)).toBe('$0.00');
    expect(formatCurrencyCents(null)).toBe('—');
  });

  it('formats combined mileage and time intervals', () => {
    expect(formatInterval(3000, 6)).toBe('Every 3,000 mi / 6 mo');
    expect(formatInterval(150000, 60)).toBe('Every 150,000 mi / 5 yrs');
    expect(formatInterval(null, 12)).toBe('Every 1 yr');
    expect(formatInterval(null, null)).toBe('As needed');
  });

  it('formats elapsed or remaining durations in days, months, or years', () => {
    expect(formatDurationDays(1)).toBe('1 day');
    expect(formatDurationDays(-14)).toBe('14 days');
    expect(formatDurationDays(90)).toBe('3 mo');
    expect(formatDurationDays(-730)).toBe('2 yrs');
  });
});
