import { z } from 'zod';
import { getVehicleById } from '../../server/db.ts';
import { json, jsonError, type Env } from '../../server/http.ts';
import { drivingScheduleSchema, isoDateSchema } from '../../src/model/schemas.ts';

const patchVehicleSchema = z
  .object({
    vehicleId: z.string().min(1).optional(),
    name: z.string().min(1).max(120).optional(),
    currentOdometer: z.number().int().min(0).max(2_000_000).optional(),
    odometerUpdatedAt: isoDateSchema.nullable().optional(),
    drivingSchedule: drivingScheduleSchema.optional(),
    vin: z.string().max(40).optional(),
    purchaseInfo: z.string().max(300).optional(),
  })
  .strict();

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = patchVehicleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const vehicle = await getVehicleById(context.env.DB, parsed.data.vehicleId);
  if (!vehicle) {
    return jsonError(404, 'No vehicle configured yet', 'NO_VEHICLE');
  }

  const now = new Date().toISOString();
  const nextOdometer = parsed.data.currentOdometer ?? vehicle.currentOdometer;
  const nextOdometerUpdatedAt =
    parsed.data.odometerUpdatedAt !== undefined
      ? parsed.data.odometerUpdatedAt
      : parsed.data.currentOdometer !== undefined
        ? now.slice(0, 10)
        : vehicle.odometerUpdatedAt;

  const updated = {
    ...vehicle,
    name: parsed.data.name ?? vehicle.name,
    currentOdometer: nextOdometer,
    odometerUpdatedAt: nextOdometerUpdatedAt,
    drivingSchedule: parsed.data.drivingSchedule ?? vehicle.drivingSchedule,
    vin: parsed.data.vin ?? vehicle.vin,
    purchaseInfo: parsed.data.purchaseInfo ?? vehicle.purchaseInfo,
  };

  await context.env.DB.prepare(
    `UPDATE vehicles
     SET name = ?, current_odometer = ?, odometer_updated_at = ?, driving_schedule = ?,
         vin = ?, purchase_info = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      updated.name,
      updated.currentOdometer,
      updated.odometerUpdatedAt,
      updated.drivingSchedule,
      updated.vin,
      updated.purchaseInfo,
      now,
      vehicle.id,
    )
    .run();

  return json({ vehicle: updated });
};
