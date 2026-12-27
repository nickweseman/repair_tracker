import { verifyAccessRequest } from '../../server/access.ts';
import { checkCsrfHeader, jsonError, type Env } from '../../server/http.ts';

export const onRequest: PagesFunction<Env> = async (context) => {
  const auth = await verifyAccessRequest(context.request, context.env);
  if (!auth.ok) {
    return jsonError(auth.status ?? 401, auth.reason ?? 'Unauthorized', 'ACCESS_DENIED');
  }

  const csrfError = checkCsrfHeader(context.request);
  if (csrfError) {
    return csrfError;
  }

  context.data.userEmail = auth.email;
  context.data.authMode = auth.mode;
  return context.next();
};
