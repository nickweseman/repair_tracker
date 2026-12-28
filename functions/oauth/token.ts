import type { PagesFunction } from '@cloudflare/workers-types';
import type { Env } from '../../server/http.ts';
import { createD1OAuthStore, handleToken } from '../../server/mcp-oauth.ts';

export const onRequest: PagesFunction<Env> = async (context) => {
  if (!context.env.DB) {
    return new Response(
      JSON.stringify({ error: 'server_error', error_description: 'DB missing' }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      },
    );
  }
  return handleToken(context.request, context.env, createD1OAuthStore(context.env.DB));
};
