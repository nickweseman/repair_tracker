import { describe, expect, it } from 'vitest';
import type { VehicleBundleData } from '../src/model/index.ts';
import { searchVehicles } from '../server/search.ts';

const bundle = (id: string, name: string, extra: object) =>
  ({
    vehicle: { id, name },
    rules: [],
    serviceEntries: [],
    watchItems: [],
    fuelEntries: [],
    ...extra,
  }) as unknown as VehicleBundleData;

const fill = (id: string, fillDate: string, odometer: number, notes = '') => ({
  id,
  vehicleId: 'a',
  fillDate,
  gallons: 10,
  prevOdometer: odometer - 250,
  odometer,
  partialFill: false,
  notes,
});

const bundles = [
  bundle('a', 'Test Sedan', {
    serviceEntries: [
      {
        id: 's1',
        task: 'Front brake pads',
        serviceDate: '2026-05-01',
        costCents: 41250,
        mileage: 90000,
        shop: 'Corner Garage',
        comments: '',
      },
    ],
    watchItems: [
      {
        id: 'w1',
        title: 'Brake squeal',
        severity: 'low',
        status: 'open',
        notes: 'cold mornings',
        firstNotedDate: '2026-04-01',
      },
    ],
    fuelEntries: [fill('f2', '2024-02-01', 50250), fill('f1', '2020-01-01', 50000, 'road trip')],
  }),
  bundle('b', 'Test Wagon', {
    rules: [
      {
        id: 'oil',
        label: 'Engine oil',
        description: 'Every 6 months',
        officialSource: 'Manual',
        enabled: true,
      },
    ],
  }),
];
const ids = (query: string, extra = {}) =>
  searchVehicles(bundles, { query, limit: 20, ...extra }).results.map((r) => r.id);

describe('searchVehicles', () => {
  it('covers service, watch items, rules and old fill-ups on every vehicle', () => {
    expect(ids('BRAKE')).toEqual(['s1', 'w1']);
    expect(ids('brake squeal')).toEqual(['w1', 's1']);
    expect(ids('oil')).toEqual(['b:oil']);
    expect(ids('road trip')).toEqual(['f1']);
    expect(ids('fuel')).toEqual(['f2', 'f1']);
    expect(ids('nothing-like-this')).toEqual([]);
  });

  it('gives cost in dollars, and filters by date and limit', () => {
    expect(searchVehicles(bundles, { query: 'pads', limit: 5 }).results[0]).toMatchObject({
      amount: 412.5,
      type: 'service',
    });
    expect(ids('sedan', { after: '2024-02-01', before: '2026-05-01' })).toEqual(['w1', 'f2']);
    const one = searchVehicles(bundles, { query: 'sedan', limit: 1 });
    expect([one.count, one.results.length]).toEqual([4, 1]);
  });
});
