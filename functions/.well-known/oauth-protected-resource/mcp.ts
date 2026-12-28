import type { PagesFunction } from '@cloudflare/workers-types';
import type { Env } from '../../../server/http.ts';
import { handleProtectedResourceMetadata } from '../../../server/mcp-oauth.ts';

export const onRequest: PagesFunction<Env> = async (context) => {
  return handleProtectedResourceMetadata(context.request, context.env);
};
