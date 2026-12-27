import { describe, expect, it } from 'vitest';
import { mapFuelRow, mapRuleRow, mapServiceRow, mapVehicleRow, mapWatchRow } from '../server/db.ts';

describe('D1 row mappers', () => {
  it('maps vehicle rows with defaults and schedule coercion', () => {
    const vehicle = mapVehicleRow({
      id: 'veh-1',
      name: '2001 Sample Sedan',
      year: 2001,
      make: 'Chevrolet',
      model: 'Cavalier',
      engine: '2.2L OHV',
      vin: '',
      purchase_info: '',
      current_odometer: 120000,
      odometer_updated_at: '2026-12-01',
      driving_schedule: 'highway',
      epa_city: 21,
      epa_highway: 29,
      epa_combined: 24,
    });
    expect(vehicle.drivingSchedule).toBe('highway');
    expect(vehicle.currentOdometer).toBe(120000);
  });

  it('maps rule, service, watch, and fuel rows cleanly', () => {
    const rule = mapRuleRow({
      id: 'r1',
      vehicle_id: 'veh-1',
      category_key: 'oil_change',
      label: 'Oil Change',
      description: '5W-30',
      city_interval_miles: 3000,
      city_interval_months: 6,
      highway_interval_miles: 7500,
      highway_interval_months: 12,
      official_source: 'Manual',
      enabled: 1,
      sort_order: 10,
    });
    expect(rule.enabled).toBe(true);
    expect(rule.cityIntervalMiles).toBe(3000);

    const svc = mapServiceRow({
      id: 's1',
      vehicle_id: 'veh-1',
      category_key: 'oil_change',
      task: 'Oil Change',
      service_date: '2026-11-18',
      date_estimated: 0,
      mileage: 120000,
      mileage_estimated: 1,
      cost_cents: 5299,
      shop: 'DIY',
      comments: 'Synthetic',
    });
    expect(svc.dateEstimated).toBe(false);
    expect(svc.mileageEstimated).toBe(true);
    expect(svc.costCents).toBe(5299);

    const watch = mapWatchRow({
      id: 'w1',
      vehicle_id: 'veh-1',
      title: 'Check coolant level',
      severity: 'high',
      status: 'monitoring',
      notes: 'Watch reservoir',
      first_noted_date: '2026-10-01',
      resolved_date: null,
    });
    expect(watch.severity).toBe('high');
    expect(watch.status).toBe('monitoring');

    const fuel = mapFuelRow({
      id: 'f1',
      vehicle_id: 'veh-1',
      fill_date: '2026-11-01',
      gallons: 9.5,
      prev_odometer: 119700,
      odometer: 120000,
      partial_fill: 0,
      notes: '',
    });
    expect(fuel.partialFill).toBe(false);
    expect(fuel.gallons).toBe(9.5);
  });
});
