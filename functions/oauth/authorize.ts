import type { PagesFunction } from '@cloudflare/workers-types';
import type { Env } from '../../server/http.ts';
import { createD1OAuthStore, handleAuthorize } from '../../server/mcp-oauth.ts';

export const onRequest: PagesFunction<Env> = async (context) => {
  if (!context.env.DB) {
    return new Response('Database unavailable', { status: 503 });
  }
  return handleAuthorize(context.request, context.env, createD1OAuthStore(context.env.DB));
};
