import { json, jsonError, type Env } from '../../../server/http.ts';

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const id = decodeURIComponent(String(context.params.id ?? ''));
  if (!id) return jsonError(400, 'Missing fuel entry id', 'MISSING_ID');

  const res = await context.env.DB.prepare('DELETE FROM fuel_entries WHERE id = ?').bind(id).run();
  if (!res.meta.changes) {
    return jsonError(404, 'Fuel entry not found', 'NOT_FOUND');
  }
  return json({ deleted: true, id });
};
