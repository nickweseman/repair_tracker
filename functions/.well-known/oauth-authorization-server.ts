import type { PagesFunction } from '@cloudflare/workers-types';
import type { Env } from '../../server/http.ts';
import { handleAuthorizationServerMetadata } from '../../server/mcp-oauth.ts';

export const onRequest: PagesFunction<Env> = async (context) => {
  return handleAuthorizationServerMetadata(context.request, context.env);
};
