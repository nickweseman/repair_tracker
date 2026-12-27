import { json, type Env } from '../../server/http.ts';

export const onRequestGet: PagesFunction<Env> = async (context) => {
  let dbOk = false;
  let vehicleCount = 0;

  try {
    const row = await context.env.DB.prepare('SELECT COUNT(*) AS cnt FROM vehicles').first<{
      cnt: number;
    }>();
    dbOk = true;
    vehicleCount = Number(row?.cnt ?? 0);
  } catch {
    dbOk = false;
  }

  return json({
    ok: dbOk,
    db: dbOk ? 'connected' : 'unavailable',
    vehicleCount,
    authMode: context.data.authMode ?? 'unknown',
    timestamp: new Date().toISOString(),
  });
};
