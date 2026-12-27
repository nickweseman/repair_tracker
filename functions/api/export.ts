import { getFullState } from '../../server/db.ts';
import { json, jsonError, type Env } from '../../server/http.ts';

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const state = await getFullState(context.env.DB);
  if (!state.vehicle) {
    return jsonError(404, 'No vehicle data to export', 'NO_VEHICLE');
  }

  return json({
    version: 1,
    exportedAt: new Date().toISOString(),
    vehicle: state.vehicle,
    rules: state.rules,
    serviceEntries: state.serviceEntries,
    watchItems: state.watchItems,
    fuelEntries: state.fuelEntries,
  });
};
