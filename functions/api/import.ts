import { getFullState, importBundleIntoDb } from '../../server/db.ts';
import { json, jsonError, type Env } from '../../server/http.ts';
import { anyImportBundleSchema } from '../../src/model/schemas.ts';

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = anyImportBundleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      `Invalid import bundle: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`,
      'VALIDATION_ERROR',
    );
  }

  const summary = await importBundleIntoDb(context.env.DB, parsed.data);
  const state = await getFullState(context.env.DB, summary.vehicleIds[0]);
  return json({
    imported: true,
    counts: {
      vehicles: summary.vehicleIds.length,
      serviceEntries: summary.serviceEntries,
      watchItems: summary.watchItems,
      fuelEntries: summary.fuelEntries,
    },
    state,
  });
};
