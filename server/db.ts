import type { D1Database } from '@cloudflare/workers-types';
import {
  buildDefaultRules,
  type AnyImportBundle,
  type DrivingSchedule,
  type FuelEntry,
  type MaintenanceRule,
  type ServiceEntry,
  type Vehicle,
  type VehicleBundleData,
  type WatchItem,
} from '../src/model/index.ts';

export interface VehicleStatePayload {
  vehicles: Vehicle[];
  activeVehicleId: string | null;
  vehicle: Vehicle | null;
  rules: MaintenanceRule[];
  serviceEntries: ServiceEntry[];
  watchItems: WatchItem[];
  fuelEntries: FuelEntry[];
}

interface VehicleRow {
  id: string;
  name: string;
  year: number;
  make: string;
  model: string;
  engine: string;
  vin: string;
  purchase_info: string;
  current_odometer: number;
  odometer_updated_at: string | null;
  driving_schedule: string;
  epa_city: number | null;
  epa_highway: number | null;
  epa_combined: number | null;
}

interface RuleRow {
  id: string;
  vehicle_id: string;
  category_key: string;
  label: string;
  description: string;
  city_interval_miles: number | null;
  city_interval_months: number | null;
  highway_interval_miles: number | null;
  highway_interval_months: number | null;
  official_source: string;
  enabled: number;
  sort_order: number;
}

interface ServiceRow {
  id: string;
  vehicle_id: string;
  category_key: string | null;
  task: string;
  service_date: string;
  date_estimated: number;
  mileage: number | null;
  mileage_estimated: number;
  cost_cents: number | null;
  shop: string;
  comments: string;
}

interface WatchRow {
  id: string;
  vehicle_id: string;
  title: string;
  severity: string;
  status: string;
  notes: string;
  first_noted_date: string;
  resolved_date: string | null;
}

interface FuelRow {
  id: string;
  vehicle_id: string;
  fill_date: string;
  gallons: number;
  prev_odometer: number | null;
  odometer: number;
  partial_fill: number;
  notes: string;
}

export function mapVehicleRow(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    name: row.name,
    year: row.year,
    make: row.make,
    model: row.model,
    engine: row.engine,
    vin: row.vin,
    purchaseInfo: row.purchase_info,
    currentOdometer: row.current_odometer,
    odometerUpdatedAt: row.odometer_updated_at,
    drivingSchedule: (row.driving_schedule === 'highway' ? 'highway' : 'city') as DrivingSchedule,
    epaCity: row.epa_city,
    epaHighway: row.epa_highway,
    epaCombined: row.epa_combined,
  };
}

export function mapRuleRow(row: RuleRow): MaintenanceRule {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    categoryKey: row.category_key,
    label: row.label,
    description: row.description,
    cityIntervalMiles: row.city_interval_miles,
    cityIntervalMonths: row.city_interval_months,
    highwayIntervalMiles: row.highway_interval_miles,
    highwayIntervalMonths: row.highway_interval_months,
    officialSource: row.official_source,
    enabled: Boolean(row.enabled),
    sortOrder: row.sort_order,
  };
}

export function mapServiceRow(row: ServiceRow): ServiceEntry {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    categoryKey: row.category_key,
    task: row.task,
    serviceDate: row.service_date,
    dateEstimated: Boolean(row.date_estimated),
    mileage: row.mileage,
    mileageEstimated: Boolean(row.mileage_estimated),
    costCents: row.cost_cents,
    shop: row.shop,
    comments: row.comments,
  };
}

export function mapWatchRow(row: WatchRow): WatchItem {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    title: row.title,
    severity: (row.severity === 'high' || row.severity === 'low'
      ? row.severity
      : 'medium') as WatchItem['severity'],
    status: (row.status === 'monitoring' || row.status === 'resolved'
      ? row.status
      : 'open') as WatchItem['status'],
    notes: row.notes,
    firstNotedDate: row.first_noted_date,
    resolvedDate: row.resolved_date,
  };
}

export function mapFuelRow(row: FuelRow): FuelEntry {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    fillDate: row.fill_date,
    gallons: row.gallons,
    prevOdometer: row.prev_odometer,
    odometer: row.odometer,
    partialFill: Boolean(row.partial_fill),
    notes: row.notes,
  };
}

export async function listVehicles(db: D1Database): Promise<Vehicle[]> {
  const res = await db
    .prepare('SELECT * FROM vehicles ORDER BY created_at ASC, name ASC')
    .all<VehicleRow>();
  return (res.results ?? []).map(mapVehicleRow);
}

export async function getVehicleById(
  db: D1Database,
  vehicleId?: string | null,
): Promise<Vehicle | null> {
  if (vehicleId) {
    const row = await db
      .prepare('SELECT * FROM vehicles WHERE id = ?')
      .bind(vehicleId)
      .first<VehicleRow>();
    if (row) return mapVehicleRow(row);
  }
  const row = await db
    .prepare('SELECT * FROM vehicles ORDER BY created_at ASC, name ASC LIMIT 1')
    .first<VehicleRow>();
  return row ? mapVehicleRow(row) : null;
}

export async function getPrimaryVehicle(db: D1Database): Promise<Vehicle | null> {
  return getVehicleById(db, null);
}

export async function getVehicleBundleData(
  db: D1Database,
  vehicle: Vehicle,
): Promise<VehicleBundleData> {
  const [rulesRes, servicesRes, watchRes, fuelRes] = await Promise.all([
    db
      .prepare('SELECT * FROM maintenance_rules WHERE vehicle_id = ? ORDER BY sort_order ASC')
      .bind(vehicle.id)
      .all<RuleRow>(),
    db
      .prepare(
        'SELECT * FROM service_entries WHERE vehicle_id = ? ORDER BY service_date DESC, created_at DESC',
      )
      .bind(vehicle.id)
      .all<ServiceRow>(),
    db
      .prepare(
        'SELECT * FROM watch_items WHERE vehicle_id = ? ORDER BY status ASC, first_noted_date DESC',
      )
      .bind(vehicle.id)
      .all<WatchRow>(),
    db
      .prepare(
        'SELECT * FROM fuel_entries WHERE vehicle_id = ? ORDER BY fill_date DESC, odometer DESC',
      )
      .bind(vehicle.id)
      .all<FuelRow>(),
  ]);

  return {
    vehicle,
    rules: (rulesRes.results ?? []).map(mapRuleRow),
    serviceEntries: (servicesRes.results ?? []).map(mapServiceRow),
    watchItems: (watchRes.results ?? []).map(mapWatchRow),
    fuelEntries: (fuelRes.results ?? []).map(mapFuelRow),
  };
}

export async function getFullState(
  db: D1Database,
  requestedVehicleId?: string | null,
): Promise<VehicleStatePayload> {
  const vehicles = await listVehicles(db);
  if (vehicles.length === 0) {
    return {
      vehicles: [],
      activeVehicleId: null,
      vehicle: null,
      rules: [],
      serviceEntries: [],
      watchItems: [],
      fuelEntries: [],
    };
  }

  const active =
    (requestedVehicleId ? vehicles.find((v) => v.id === requestedVehicleId) : null) ?? vehicles[0];
  const data = await getVehicleBundleData(db, active);

  return {
    vehicles,
    activeVehicleId: active.id,
    ...data,
  };
}

export async function initializeDefaultVehicle(
  db: D1Database,
  input?: { name?: string; currentOdometer?: number; drivingSchedule?: DrivingSchedule },
): Promise<VehicleStatePayload> {
  const existing = await getPrimaryVehicle(db);
  if (existing) {
    return getFullState(db);
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const vehicleId = 'cavalier-2001';
  const rules = buildDefaultRules(vehicleId);

  const stmts = [
    db
      .prepare(
        `INSERT INTO vehicles (
          id, name, year, make, model, engine, vin, purchase_info,
          current_odometer, odometer_updated_at, driving_schedule,
          epa_city, epa_highway, epa_combined, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        vehicleId,
        input?.name?.trim() || '2001 Chevrolet Cavalier',
        2001,
        'Chevrolet',
        'Cavalier',
        '2.2L OHV (LN2)',
        '',
        '',
        input?.currentOdometer ?? 0,
        today,
        input?.drivingSchedule ?? 'city',
        21,
        29,
        24,
        now,
        now,
      ),
    ...rules.map((r) =>
      db
        .prepare(
          `INSERT INTO maintenance_rules (
            id, vehicle_id, category_key, label, description,
            city_interval_miles, city_interval_months,
            highway_interval_miles, highway_interval_months,
            official_source, enabled, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          r.id,
          r.vehicleId,
          r.categoryKey,
          r.label,
          r.description,
          r.cityIntervalMiles,
          r.cityIntervalMonths,
          r.highwayIntervalMiles,
          r.highwayIntervalMonths,
          r.officialSource,
          r.enabled ? 1 : 0,
          r.sortOrder,
        ),
    ),
  ];

  await db.batch(stmts);
  return getFullState(db);
}

async function upsertSingleVehicleBundle(db: D1Database, data: VehicleBundleData): Promise<void> {
  const now = new Date().toISOString();
  const v = data.vehicle;

  await db.batch([
    db.prepare('DELETE FROM fuel_entries WHERE vehicle_id = ?').bind(v.id),
    db.prepare('DELETE FROM watch_items WHERE vehicle_id = ?').bind(v.id),
    db.prepare('DELETE FROM service_entries WHERE vehicle_id = ?').bind(v.id),
    db.prepare('DELETE FROM maintenance_rules WHERE vehicle_id = ?').bind(v.id),
    db.prepare('DELETE FROM vehicles WHERE id = ?').bind(v.id),
    db
      .prepare(
        `INSERT INTO vehicles (
          id, name, year, make, model, engine, vin, purchase_info,
          current_odometer, odometer_updated_at, driving_schedule,
          epa_city, epa_highway, epa_combined, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        v.id,
        v.name,
        v.year,
        v.make,
        v.model,
        v.engine,
        v.vin,
        v.purchaseInfo,
        v.currentOdometer,
        v.odometerUpdatedAt,
        v.drivingSchedule,
        v.epaCity,
        v.epaHighway,
        v.epaCombined,
        now,
        now,
      ),
  ]);

  const allInserts = [
    ...data.rules.map((r) =>
      db
        .prepare(
          `INSERT INTO maintenance_rules (
            id, vehicle_id, category_key, label, description,
            city_interval_miles, city_interval_months,
            highway_interval_miles, highway_interval_months,
            official_source, enabled, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          r.id,
          r.vehicleId,
          r.categoryKey,
          r.label,
          r.description,
          r.cityIntervalMiles,
          r.cityIntervalMonths,
          r.highwayIntervalMiles,
          r.highwayIntervalMonths,
          r.officialSource,
          r.enabled ? 1 : 0,
          r.sortOrder,
        ),
    ),
    ...data.serviceEntries.map((s) =>
      db
        .prepare(
          `INSERT INTO service_entries (
            id, vehicle_id, category_key, task, service_date, date_estimated,
            mileage, mileage_estimated, cost_cents, shop, comments, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          s.id,
          s.vehicleId,
          s.categoryKey,
          s.task,
          s.serviceDate,
          s.dateEstimated ? 1 : 0,
          s.mileage,
          s.mileageEstimated ? 1 : 0,
          s.costCents,
          s.shop,
          s.comments,
          now,
          now,
        ),
    ),
    ...data.watchItems.map((w) =>
      db
        .prepare(
          `INSERT INTO watch_items (
            id, vehicle_id, title, severity, status, notes,
            first_noted_date, resolved_date, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          w.id,
          w.vehicleId,
          w.title,
          w.severity,
          w.status,
          w.notes,
          w.firstNotedDate,
          w.resolvedDate,
          now,
          now,
        ),
    ),
    ...data.fuelEntries.map((f) =>
      db
        .prepare(
          `INSERT INTO fuel_entries (
            id, vehicle_id, fill_date, gallons, prev_odometer, odometer,
            partial_fill, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          f.id,
          f.vehicleId,
          f.fillDate,
          f.gallons,
          f.prevOdometer,
          f.odometer,
          f.partialFill ? 1 : 0,
          f.notes,
          now,
        ),
    ),
  ];

  const CHUNK_SIZE = 80;
  for (let i = 0; i < allInserts.length; i += CHUNK_SIZE) {
    await db.batch(allInserts.slice(i, i + CHUNK_SIZE));
  }
}

export async function importBundleIntoDb(
  db: D1Database,
  bundle: AnyImportBundle,
): Promise<{
  vehicleIds: string[];
  serviceEntries: number;
  watchItems: number;
  fuelEntries: number;
}> {
  const items: VehicleBundleData[] =
    bundle.version === 2
      ? bundle.vehicles
      : [
          {
            vehicle: bundle.vehicle,
            rules: bundle.rules,
            serviceEntries: bundle.serviceEntries,
            watchItems: bundle.watchItems,
            fuelEntries: bundle.fuelEntries,
          },
        ];

  for (const item of items) {
    await upsertSingleVehicleBundle(db, item);
  }

  return {
    vehicleIds: items.map((i) => i.vehicle.id),
    serviceEntries: items.reduce((sum, i) => sum + i.serviceEntries.length, 0),
    watchItems: items.reduce((sum, i) => sum + i.watchItems.length, 0),
    fuelEntries: items.reduce((sum, i) => sum + i.fuelEntries.length, 0),
  };
}
