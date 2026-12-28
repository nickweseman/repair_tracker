import type { PagesFunction } from '@cloudflare/workers-types';
import type { Env } from '../server/http.ts';
import { handleMcpRequest } from '../server/mcp-server.ts';

export const onRequest: PagesFunction<Env> = async (context) => {
  return handleMcpRequest(context.request, context.env, () => {
    if (!context.env.DB) {
      throw new Error('D1 binding DB is missing');
    }
    return context.env.DB;
  });
};
