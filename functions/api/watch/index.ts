import { z } from 'zod';
import { getVehicleById } from '../../../server/db.ts';
import { json, jsonError, type Env } from '../../../server/http.ts';
import {
  isoDateSchema,
  watchSeveritySchema,
  watchStatusSchema,
  type WatchItem,
} from '../../../src/model/schemas.ts';

const createWatchSchema = z
  .object({
    vehicleId: z.string().min(1).optional(),
    title: z.string().trim().min(1).max(200),
    severity: watchSeveritySchema.optional().default('medium'),
    status: watchStatusSchema.optional().default('open'),
    notes: z.string().max(3000).optional().default(''),
    firstNotedDate: isoDateSchema,
  })
  .strict();

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = createWatchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const vehicle = await getVehicleById(context.env.DB, parsed.data.vehicleId);
  if (!vehicle) {
    return jsonError(404, 'No vehicle configured yet', 'NO_VEHICLE');
  }

  const now = new Date().toISOString();
  const item: WatchItem = {
    id: `${vehicle.id}:watch-${crypto.randomUUID().slice(0, 12)}`,
    vehicleId: vehicle.id,
    title: parsed.data.title,
    severity: parsed.data.severity,
    status: parsed.data.status,
    notes: parsed.data.notes.trim(),
    firstNotedDate: parsed.data.firstNotedDate,
    resolvedDate: parsed.data.status === 'resolved' ? now.slice(0, 10) : null,
  };

  await context.env.DB.prepare(
    `INSERT INTO watch_items (
      id, vehicle_id, title, severity, status, notes,
      first_noted_date, resolved_date, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      item.id,
      item.vehicleId,
      item.title,
      item.severity,
      item.status,
      item.notes,
      item.firstNotedDate,
      item.resolvedDate,
      now,
      now,
    )
    .run();

  return json({ item }, { status: 201 });
};
