import { jsonError, type Env } from '../../server/http.ts';

export const onRequest: PagesFunction<Env> = async () => {
  return jsonError(404, 'API route not found', 'NOT_FOUND');
};
