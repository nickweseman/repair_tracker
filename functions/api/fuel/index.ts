import { z } from 'zod';
import { getVehicleById } from '../../../server/db.ts';
import { json, jsonError, type Env } from '../../../server/http.ts';
import { isoDateSchema, type FuelEntry } from '../../../src/model/schemas.ts';

const createFuelSchema = z
  .object({
    vehicleId: z.string().min(1).optional(),
    fillDate: isoDateSchema,
    gallons: z.number().positive().max(100),
    prevOdometer: z.number().int().min(0).max(2_000_000).nullable().optional().default(null),
    odometer: z.number().int().min(0).max(2_000_000),
    partialFill: z.boolean().optional().default(false),
    notes: z.string().max(1000).optional().default(''),
  })
  .strict();

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = createFuelSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const vehicle = await getVehicleById(context.env.DB, parsed.data.vehicleId);
  if (!vehicle) {
    return jsonError(404, 'No vehicle configured yet', 'NO_VEHICLE');
  }

  const now = new Date().toISOString();
  const entry: FuelEntry = {
    id: `${vehicle.id}:fuel-${crypto.randomUUID().slice(0, 12)}`,
    vehicleId: vehicle.id,
    fillDate: parsed.data.fillDate,
    gallons: parsed.data.gallons,
    prevOdometer: parsed.data.prevOdometer,
    odometer: parsed.data.odometer,
    partialFill: parsed.data.partialFill,
    notes: parsed.data.notes.trim(),
  };

  const stmts = [
    context.env.DB.prepare(
      `INSERT INTO fuel_entries (
        id, vehicle_id, fill_date, gallons, prev_odometer, odometer,
        partial_fill, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      entry.id,
      entry.vehicleId,
      entry.fillDate,
      entry.gallons,
      entry.prevOdometer,
      entry.odometer,
      entry.partialFill ? 1 : 0,
      entry.notes,
      now,
    ),
  ];

  let nextOdometer = vehicle.currentOdometer;
  if (entry.odometer > vehicle.currentOdometer) {
    nextOdometer = entry.odometer;
    stmts.push(
      context.env.DB.prepare(
        'UPDATE vehicles SET current_odometer = ?, odometer_updated_at = ?, updated_at = ? WHERE id = ?',
      ).bind(entry.odometer, entry.fillDate, now, vehicle.id),
    );
  }

  await context.env.DB.batch(stmts);
  return json({ entry, currentOdometer: nextOdometer }, { status: 201 });
};
