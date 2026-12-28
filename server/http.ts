import type { D1Database } from '@cloudflare/workers-types';

export interface Env {
  DB: D1Database;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ACCESS_DEV_BYPASS?: string;
  PUBLIC_URL?: string;
  MCP_TOKEN_HASH?: string;
  OAUTH_SIGNING_KEY?: string;
  OAUTH_STATIC_CLIENT_ID?: string;
  OAUTH_STATIC_CLIENT_SECRET_HASH?: string;
  OAUTH_STATIC_REDIRECT_URIS?: string;
}

export function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  if (!headers.has('content-type')) {
    headers.set('content-type', 'application/json; charset=utf-8');
  }
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function jsonError(status: number, message: string, code?: string): Response {
  return json({ error: { message, code: code ?? `HTTP_${status}` } }, { status });
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function checkCsrfHeader(request: Request): Response | null {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return null;
  }
  const header = request.headers.get('X-Requested-With');
  if (header !== 'XMLHttpRequest') {
    return jsonError(403, 'Missing required X-Requested-With header', 'CSRF_HEADER_REQUIRED');
  }
  return null;
}
