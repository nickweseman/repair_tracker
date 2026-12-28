import { z } from 'zod';
import { getFullState, initializeDefaultVehicle } from '../../server/db.ts';
import { json, jsonError, type Env } from '../../server/http.ts';
import { drivingScheduleSchema } from '../../src/model/schemas.ts';

const initSchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    currentOdometer: z.number().int().min(0).optional(),
    drivingSchedule: drivingScheduleSchema.optional(),
  })
  .strict();

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const vehicleId = url.searchParams.get('vehicleId');
  const state = await getFullState(context.env.DB, vehicleId);
  return json(state);
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: unknown = {};
  try {
    const text = await context.request.text();
    if (text.trim()) body = JSON.parse(text);
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = initSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const state = await initializeDefaultVehicle(context.env.DB, parsed.data);
  return json(state, { status: 201 });
};
