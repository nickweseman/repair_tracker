import { getVehicleBundleData, listVehicles } from '../../server/db.ts';
import { json, jsonError, type Env } from '../../server/http.ts';

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const vehicles = await listVehicles(context.env.DB);
  if (vehicles.length === 0) {
    return jsonError(404, 'No vehicle data to export', 'NO_VEHICLE');
  }

  const bundles = await Promise.all(vehicles.map((v) => getVehicleBundleData(context.env.DB, v)));

  if (bundles.length === 1) {
    return json({
      version: 1,
      exportedAt: new Date().toISOString(),
      ...bundles[0],
    });
  }

  return json({
    version: 2,
    exportedAt: new Date().toISOString(),
    vehicles: bundles,
  });
};
