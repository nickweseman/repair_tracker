import { z } from 'zod';
import { mapServiceRow } from '../../../server/db.ts';
import { json, jsonError, type Env } from '../../../server/http.ts';
import { isoDateSchema } from '../../../src/model/schemas.ts';

const patchServiceSchema = z
  .object({
    categoryKey: z.string().min(1).nullable().optional(),
    task: z.string().trim().min(1).max(200).optional(),
    serviceDate: isoDateSchema.optional(),
    dateEstimated: z.boolean().optional(),
    mileage: z.number().int().min(0).max(2_000_000).nullable().optional(),
    mileageEstimated: z.boolean().optional(),
    costCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
    shop: z.string().max(150).optional(),
    comments: z.string().max(5000).optional(),
  })
  .strict();

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const id = decodeURIComponent(String(context.params.id ?? ''));
  if (!id) return jsonError(400, 'Missing entry id', 'MISSING_ID');

  const existing = await context.env.DB.prepare('SELECT * FROM service_entries WHERE id = ?')
    .bind(id)
    .first<Parameters<typeof mapServiceRow>[0]>();
  if (!existing) {
    return jsonError(404, 'Service entry not found', 'NOT_FOUND');
  }

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = patchServiceSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const current = mapServiceRow(existing);
  const updated = {
    ...current,
    categoryKey:
      parsed.data.categoryKey !== undefined ? parsed.data.categoryKey : current.categoryKey,
    task: parsed.data.task ?? current.task,
    serviceDate: parsed.data.serviceDate ?? current.serviceDate,
    dateEstimated: parsed.data.dateEstimated ?? current.dateEstimated,
    mileage: parsed.data.mileage !== undefined ? parsed.data.mileage : current.mileage,
    mileageEstimated: parsed.data.mileageEstimated ?? current.mileageEstimated,
    costCents: parsed.data.costCents !== undefined ? parsed.data.costCents : current.costCents,
    shop: parsed.data.shop !== undefined ? parsed.data.shop.trim() : current.shop,
    comments: parsed.data.comments !== undefined ? parsed.data.comments.trim() : current.comments,
  };

  const now = new Date().toISOString();
  await context.env.DB.prepare(
    `UPDATE service_entries
     SET category_key = ?, task = ?, service_date = ?, date_estimated = ?,
         mileage = ?, mileage_estimated = ?, cost_cents = ?, shop = ?, comments = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      updated.categoryKey,
      updated.task,
      updated.serviceDate,
      updated.dateEstimated ? 1 : 0,
      updated.mileage,
      updated.mileageEstimated ? 1 : 0,
      updated.costCents,
      updated.shop,
      updated.comments,
      now,
      id,
    )
    .run();

  return json({ entry: updated });
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const id = decodeURIComponent(String(context.params.id ?? ''));
  if (!id) return jsonError(400, 'Missing entry id', 'MISSING_ID');

  const res = await context.env.DB.prepare('DELETE FROM service_entries WHERE id = ?')
    .bind(id)
    .run();
  if (!res.meta.changes) {
    return jsonError(404, 'Service entry not found', 'NOT_FOUND');
  }
  return json({ deleted: true, id });
};
