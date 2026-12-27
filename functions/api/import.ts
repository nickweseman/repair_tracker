import { getFullState, importBundleIntoDb } from '../../server/db.ts';
import { json, jsonError, type Env } from '../../server/http.ts';
import { importBundleSchema } from '../../src/model/schemas.ts';

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError(400, 'Invalid JSON body', 'INVALID_JSON');
  }

  const parsed = importBundleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      `Invalid import bundle: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`,
      'VALIDATION_ERROR',
    );
  }

  await importBundleIntoDb(context.env.DB, parsed.data);
  const state = await getFullState(context.env.DB);
  return json({
    imported: true,
    counts: {
      rules: state.rules.length,
      serviceEntries: state.serviceEntries.length,
      watchItems: state.watchItems.length,
      fuelEntries: state.fuelEntries.length,
    },
    state,
  });
};
