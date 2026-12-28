import { z } from 'zod';
import { getVehicleById } from '../../../server/db.ts';
import { json, jsonError, type Env } from '../../../server/http.ts';
import { isoDateSchema, type ServiceEntry } from '../../../src/model/schemas.ts';

const createServiceSchema = z
  .object({
    vehicleId: z.string().min(1).optional(),
    categoryKey: z.string().min(1).nullable().optional().default(null),
    task: z.string().trim().min(1).max(200),
    serviceDate: isoDateSchema,
    dateEstimated: z.boolean().optional().default(false),
    mileage: z.number().int().min(0).max(2_000_000).nullable().optional().default(null),
    mileageEstimated: z.boolean().optional().default(false),
    costCents: z.number().int().min(0).max(100_000_000).nullable().optional().default(null),
    shop: z.string().max(150).optional().default(''),
    comments: z.string().max(5000).optional().default(''),
  })
  .strict();

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = createServiceSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const vehicle = await getVehicleById(context.env.DB, parsed.data.vehicleId);
  if (!vehicle) {
    return jsonError(404, 'No vehicle configured yet', 'NO_VEHICLE');
  }

  const now = new Date().toISOString();
  const id = `${vehicle.id}:svc-${crypto.randomUUID().slice(0, 12)}`;
  const entry: ServiceEntry = {
    id,
    vehicleId: vehicle.id,
    categoryKey: parsed.data.categoryKey,
    task: parsed.data.task,
    serviceDate: parsed.data.serviceDate,
    dateEstimated: parsed.data.dateEstimated,
    mileage: parsed.data.mileage,
    mileageEstimated: parsed.data.mileageEstimated,
    costCents: parsed.data.costCents,
    shop: parsed.data.shop.trim(),
    comments: parsed.data.comments.trim(),
  };

  const stmts = [
    context.env.DB.prepare(
      `INSERT INTO service_entries (
        id, vehicle_id, category_key, task, service_date, date_estimated,
        mileage, mileage_estimated, cost_cents, shop, comments, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      entry.id,
      entry.vehicleId,
      entry.categoryKey,
      entry.task,
      entry.serviceDate,
      entry.dateEstimated ? 1 : 0,
      entry.mileage,
      entry.mileageEstimated ? 1 : 0,
      entry.costCents,
      entry.shop,
      entry.comments,
      now,
      now,
    ),
  ];

  let nextOdometer = vehicle.currentOdometer;
  if (entry.mileage !== null && entry.mileage > vehicle.currentOdometer) {
    nextOdometer = entry.mileage;
    stmts.push(
      context.env.DB.prepare(
        'UPDATE vehicles SET current_odometer = ?, odometer_updated_at = ?, updated_at = ? WHERE id = ?',
      ).bind(entry.mileage, entry.serviceDate, now, vehicle.id),
    );
  }

  await context.env.DB.batch(stmts);
  return json({ entry, currentOdometer: nextOdometer }, { status: 201 });
};
