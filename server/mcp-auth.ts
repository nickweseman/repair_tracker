// Dual authentication for /mcp on Cloudflare Pages:
// 1. Static bearer token: salted PBKDF2-SHA256 hash stored in Pages secret MCP_TOKEN_HASH.
// 2. OAuth 2.1 access token: HS256 JWT signed with Pages secret OAUTH_SIGNING_KEY, strictly
//    bound to iss = PUBLIC_URL and aud = `${PUBLIC_URL}/mcp`, carrying least-privilege scopes.
// Pure Web Crypto API so it runs identically in Cloudflare Workers/Pages and Node tests.

import type { Env } from './http.ts';

export const SCOPE_READ = 'cars:read';
export const SCOPE_WRITE = 'cars:write';
export type McpScope = typeof SCOPE_READ | typeof SCOPE_WRITE;
export const ALL_SCOPES: readonly McpScope[] = [SCOPE_READ, SCOPE_WRITE];
export const DEFAULT_SCOPES: readonly McpScope[] = [SCOPE_READ];

export interface McpAuthContext {
  kind: 'bearer' | 'oauth';
  scopes: McpScope[];
  subject: string;
  clientId?: string;
}

export type McpAuthResult = { ok: true; auth: McpAuthContext } | { ok: false; response: Response };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function normalizePublicUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\/+$/, '');
}

export function resourceUrlFor(publicUrl: string): string {
  return publicUrl ? `${publicUrl}/mcp` : '';
}

export function resourceMetadataUrlFor(publicUrl: string): string {
  return publicUrl ? `${publicUrl}/.well-known/oauth-protected-resource` : '';
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex: string): Uint8Array | null {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function b64uEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64uDecode(str: string): Uint8Array | null {
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const pad = (4 - (str.length % 4)) % 4;
  try {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function b64uJsonEncode(obj: unknown): string {
  return b64uEncode(encoder.encode(JSON.stringify(obj)));
}

export function b64uJsonDecode(str: string): Record<string, unknown> | null {
  const bytes = b64uDecode(str);
  if (!bytes) return null;
  try {
    const parsed = JSON.parse(decoder.decode(bytes));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function randomToken(byteLen = 32): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return b64uEncode(buf);
}

export function timingSafeEqualBytes(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}

export async function sha256Bytes(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

export async function sha256Hex(text: string): Promise<string> {
  return bytesToHex(await sha256Bytes(text));
}

export async function sha256B64u(text: string): Promise<string> {
  return b64uEncode(await sha256Bytes(text));
}

/**
 * Hashes a static secret with PBKDF2-SHA256 (Web Crypto compatible on Cloudflare Workers & Node).
 * Format: pbkdf2$sha256$<iterations>$<salt_hex>$<hash_hex>
 */
export async function hashSecret(plaintext: string, iterations = 100000): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(plaintext), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2$sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

/** Constant-time verification against a hashSecret() string. */
export async function verifySecret(plaintext: string, storedHash: string): Promise<boolean> {
  if (typeof plaintext !== 'string' || !plaintext || typeof storedHash !== 'string') return false;
  const parts = storedHash.trim().split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') return false;
  const iterations = Number(parts[2]);
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 1000000) return false;
  const salt = hexToBytes(parts[3]);
  const expected = hexToBytes(parts[4]);
  if (!salt || !expected || expected.length !== 32) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(plaintext), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expected);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = { alg: 'HS256', typ: 'at+jwt' };
  const body = `${b64uJsonEncode(header)}.${b64uJsonEncode(payload)}`;
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
  return `${body}.${b64uEncode(sig)}`;
}

export async function verifyJwt(
  token: string,
  secret: string,
  opts: { expectedIss?: string; expectedAud?: string; nowSec?: number } = {},
): Promise<Record<string, unknown> | null> {
  if (typeof token !== 'string' || typeof secret !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [hStr, pStr, sStr] = parts;
  const header = b64uJsonDecode(hStr);
  const payload = b64uJsonDecode(pStr);
  const sig = b64uDecode(sStr);
  if (!header || !payload || !sig || header.alg !== 'HS256') return null;

  const key = await importHmacKey(secret);
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(`${hStr}.${pStr}`)),
  );
  if (!timingSafeEqualBytes(sig, expectedSig)) return null;

  const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now) return null;
  if (opts.expectedIss && payload.iss !== opts.expectedIss) return null;
  if (opts.expectedAud) {
    const audOk = Array.isArray(payload.aud)
      ? payload.aud.includes(opts.expectedAud)
      : payload.aud === opts.expectedAud;
    if (!audOk) return null;
  }
  return payload;
}

export function hasScope(
  auth: McpAuthContext | null | undefined,
  requiredScope: McpScope,
): boolean {
  if (!auth || !Array.isArray(auth.scopes)) return false;
  return auth.scopes.includes(requiredScope);
}

function unauthorizedResponse(publicUrl: string, message = 'Authentication required'): Response {
  const metaUrl = resourceMetadataUrlFor(publicUrl);
  const wwwAuth = metaUrl ? `Bearer resource_metadata="${metaUrl}"` : 'Bearer';
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'WWW-Authenticate': wwwAuth,
    },
  });
}

/**
 * Authenticates an /mcp request using either:
 * - Static bearer token (env.MCP_TOKEN_HASH)
 * - OAuth 2.1 HS256 JWT (env.OAUTH_SIGNING_KEY, aud = `${PUBLIC_URL}/mcp`)
 */
export async function authenticateMcpRequest(
  request: Request,
  env: Partial<Env> = {},
  opts: { nowSec?: number } = {},
): Promise<McpAuthResult> {
  const publicUrl = normalizePublicUrl(env.PUBLIC_URL || new URL(request.url).origin);
  const resourceUrl = resourceUrlFor(publicUrl);
  const hasTokenHash =
    typeof env.MCP_TOKEN_HASH === 'string' && env.MCP_TOKEN_HASH.trim().length > 0;
  const hasOAuthConfig =
    typeof env.OAUTH_SIGNING_KEY === 'string' && env.OAUTH_SIGNING_KEY.trim().length >= 32;

  if (!hasTokenHash && !hasOAuthConfig) {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ error: 'MCP auth is not configured on the server' }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        },
      ),
    };
  }

  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') || '');
  const token = match ? match[1].trim() : '';
  if (!token) return { ok: false, response: unauthorizedResponse(publicUrl) };

  // 1. Static bearer token path: MCP_TOKEN_HASH
  if (hasTokenHash && (await verifySecret(token, env.MCP_TOKEN_HASH!))) {
    return {
      ok: true,
      auth: { kind: 'bearer', scopes: [...ALL_SCOPES], subject: 'static-bearer' },
    };
  }

  // 2. OAuth 2.1 JWT access token path
  if (hasOAuthConfig && token.split('.').length === 3) {
    const payload = await verifyJwt(token, env.OAUTH_SIGNING_KEY!.trim(), {
      expectedIss: publicUrl,
      expectedAud: resourceUrl,
      nowSec: opts.nowSec,
    });
    if (payload && payload.token_use === 'access' && typeof payload.scope === 'string') {
      const scopes = payload.scope
        .split(/\s+/)
        .map((s) => s.trim())
        .filter((s): s is McpScope => (ALL_SCOPES as readonly string[]).includes(s));
      if (scopes.length > 0) {
        return {
          ok: true,
          auth: {
            kind: 'oauth',
            scopes,
            clientId: typeof payload.client_id === 'string' ? payload.client_id : '',
            subject: typeof payload.sub === 'string' ? payload.sub : 'owner',
          },
        };
      }
    }
  }

  return { ok: false, response: unauthorizedResponse(publicUrl, 'Invalid or expired token') };
}
