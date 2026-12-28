import { describe, expect, it } from 'vitest';
import {
  addMonthsIso,
  buildDefaultRules,
  buildRulesFromPresets,
  diffDays,
  EQUINOX_2016_24L_RULES,
  evaluateAllRules,
  evaluateRule,
} from '../src/model/schedule.ts';
import type { ServiceEntry } from '../src/model/schemas.ts';

function makeEntry(overrides: Partial<ServiceEntry>): ServiceEntry {
  return {
    id: 'entry-1',
    vehicleId: 'veh-test',
    categoryKey: 'oil_change',
    task: 'Oil Change',
    serviceDate: '2026-06-01',
    dateEstimated: false,
    mileage: 100000,
    mileageEstimated: false,
    costCents: null,
    shop: '',
    comments: '',
    ...overrides,
  };
}

describe('date helpers', () => {
  it('clamps month rollover on end-of-month dates', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsIso('2026-11-18', 6)).toBe('2027-05-18');
  });

  it('computes exact UTC day differences', () => {
    expect(diffDays('2026-01-01', '2026-01-31')).toBe(30);
    expect(diffDays('2026-02-01', '2026-01-31')).toBe(-1);
  });
});

describe('maintenance interval engine', () => {
  const rules = buildDefaultRules('veh-test');
  const oilRule = rules.find((r) => r.categoryKey === 'oil_change')!;
  const coolantRule = rules.find((r) => r.categoryKey === 'coolant')!;

  it('marks unrecorded maintenance items as unknown', () => {
    const result = evaluateRule(oilRule, [], 100000, '2026-12-27', 'city');
    expect(result.status).toBe('unknown');
    expect(result.dueReason).toBe('never_recorded');
  });

  it('marks recently serviced items as ok', () => {
    const entries = [makeEntry({ serviceDate: '2026-11-18', mileage: 100000 })];
    const result = evaluateRule(oilRule, entries, 100400, '2026-12-27', 'city');
    expect(result.status).toBe('ok');
    expect(result.milesRemaining).toBe(2600);
    expect(result.nextDueMileage).toBe(103000);
    expect(result.nextDueDate).toBe('2027-05-18');
  });

  it('marks items overdue by mileage even when recent in time', () => {
    const entries = [makeEntry({ serviceDate: '2026-12-01', mileage: 100000 })];
    const result = evaluateRule(oilRule, entries, 103200, '2026-12-27', 'city');
    expect(result.status).toBe('overdue');
    expect(result.dueReason).toBe('mileage');
    expect(result.milesRemaining).toBe(-200);
  });

  it('marks items overdue by time even with low miles driven', () => {
    const entries = [
      makeEntry({
        categoryKey: 'coolant',
        task: 'Coolant Flush',
        serviceDate: '2020-01-15',
        mileage: 95000,
      }),
    ];
    const result = evaluateRule(coolantRule, entries, 100000, '2026-12-27', 'city');
    expect(result.status).toBe('overdue');
    expect(result.dueReason).toBe('time');
    expect(result.nextDueDate).toBe('2025-01-15');
  });

  it('distinguishes city vs highway intervals', () => {
    const entries = [makeEntry({ serviceDate: '2026-08-01', mileage: 100000 })];
    const city = evaluateRule(oilRule, entries, 104000, '2026-12-27', 'city');
    const highway = evaluateRule(oilRule, entries, 104000, '2026-12-27', 'highway');
    expect(city.status).toBe('overdue');
    expect(highway.status).toBe('ok');
  });

  it('sorts overdue ahead of due_soon, unknown, and ok', () => {
    const entries = [
      makeEntry({
        id: 'e1',
        categoryKey: 'oil_change',
        serviceDate: '2026-12-15',
        mileage: 100000,
      }),
      makeEntry({ id: 'e2', categoryKey: 'air_filter', serviceDate: '2020-01-01', mileage: 80000 }),
      makeEntry({
        id: 'e3',
        categoryKey: 'wiper_blades',
        serviceDate: '2026-01-10',
        mileage: 99000,
      }),
    ];
    const results = evaluateAllRules(rules, entries, 100200, '2026-12-27', 'city');
    const firstAir = results.findIndex((r) => r.rule.categoryKey === 'air_filter');
    const firstWiper = results.findIndex((r) => r.rule.categoryKey === 'wiper_blades');
    const firstOil = results.findIndex((r) => r.rule.categoryKey === 'oil_change');
    expect(results[firstAir].status).toBe('overdue');
    expect(results[firstWiper].status).toBe('due_soon');
    expect(results[firstOil].status).toBe('ok');
    expect(firstAir).toBeLessThan(firstWiper);
    expect(firstWiper).toBeLessThan(firstOil);
  });

  it('builds official 2016 Equinox 2.4L rules including cabin air filter', () => {
    const eqRules = buildRulesFromPresets('veh-eq', EQUINOX_2016_24L_RULES);
    const cabin = eqRules.find((r) => r.categoryKey === 'cabin_air_filter');
    expect(cabin).toBeDefined();
    expect(cabin?.cityIntervalMiles).toBe(22500);
    expect(cabin?.cityIntervalMonths).toBe(24);
  });
});
