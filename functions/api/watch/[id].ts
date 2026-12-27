import { z } from 'zod';
import { mapWatchRow } from '../../../server/db.ts';
import { json, jsonError, type Env } from '../../../server/http.ts';
import {
  isoDateSchema,
  watchSeveritySchema,
  watchStatusSchema,
} from '../../../src/model/schemas.ts';

const patchWatchSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    severity: watchSeveritySchema.optional(),
    status: watchStatusSchema.optional(),
    notes: z.string().max(3000).optional(),
    resolvedDate: isoDateSchema.nullable().optional(),
  })
  .strict();

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const id = decodeURIComponent(String(context.params.id ?? ''));
  if (!id) return jsonError(400, 'Missing watch item id', 'MISSING_ID');

  const existing = await context.env.DB.prepare('SELECT * FROM watch_items WHERE id = ?')
    .bind(id)
    .first<Parameters<typeof mapWatchRow>[0]>();
  if (!existing) {
    return jsonError(404, 'Watch item not found', 'NOT_FOUND');
  }

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = patchWatchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid input', 'VALIDATION_ERROR');
  }

  const now = new Date().toISOString();
  const current = mapWatchRow(existing);
  const nextStatus = parsed.data.status ?? current.status;
  const nextResolvedDate =
    parsed.data.resolvedDate !== undefined
      ? parsed.data.resolvedDate
      : nextStatus === 'resolved'
        ? (current.resolvedDate ?? now.slice(0, 10))
        : null;

  const updated = {
    ...current,
    title: parsed.data.title ?? current.title,
    severity: parsed.data.severity ?? current.severity,
    status: nextStatus,
    notes: parsed.data.notes !== undefined ? parsed.data.notes.trim() : current.notes,
    resolvedDate: nextResolvedDate,
  };

  await context.env.DB.prepare(
    `UPDATE watch_items
     SET title = ?, severity = ?, status = ?, notes = ?, resolved_date = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      updated.title,
      updated.severity,
      updated.status,
      updated.notes,
      updated.resolvedDate,
      now,
      id,
    )
    .run();

  return json({ item: updated });
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const id = decodeURIComponent(String(context.params.id ?? ''));
  if (!id) return jsonError(400, 'Missing watch item id', 'MISSING_ID');

  const res = await context.env.DB.prepare('DELETE FROM watch_items WHERE id = ?').bind(id).run();
  if (!res.meta.changes) {
    return jsonError(404, 'Watch item not found', 'NOT_FOUND');
  }
  return json({ deleted: true, id });
};
