import type { Env } from './http.ts';

export interface AccessResult {
  ok: boolean;
  email?: string;
  mode?: 'access' | 'dev_bypass';
  status?: number;
  reason?: string;
}

interface JwkWithKid extends JsonWebKey {
  kid?: string;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface JwtPayload {
  aud?: string | string[];
  email?: string;
  exp?: number;
  iat?: number;
  iss?: string;
  nbf?: number;
  sub?: string;
}

const jwksCache = new Map<string, { keys: JwkWithKid[]; fetchedAt: number }>();
const JWKS_TTL_MS = 10 * 60 * 1000;

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJsonSegment<T>(segment: string): T | null {
  try {
    const text = new TextDecoder().decode(base64UrlToUint8Array(segment));
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function isLocalhostUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function extractJwt(request: Request): string | null {
  const fromHeader = request.headers.get('Cf-Access-Jwt-Assertion')?.trim();
  if (fromHeader) return fromHeader;

  const cookie = request.headers.get('Cookie');
  if (!cookie) return null;
  for (const part of cookie.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === 'CF_Authorization') {
      const value = rest.join('=').trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

async function fetchJwks(teamDomain: string, forceRefresh = false): Promise<JwkWithKid[]> {
  const cached = jwksCache.get(teamDomain);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) {
    return cached.keys;
  }
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) {
    throw new Error(`Failed to fetch Access certs (${res.status})`);
  }
  const body = (await res.json()) as { keys?: JwkWithKid[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache.set(teamDomain, { keys, fetchedAt: Date.now() });
  return keys;
}

async function verifySignature(
  signingInput: string,
  signatureB64Url: string,
  jwk: JwkWithKid,
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const sig = base64UrlToUint8Array(signatureB64Url);
  const data = new TextEncoder().encode(signingInput);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig as BufferSource, data as BufferSource);
}

export async function verifyAccessRequest(request: Request, env: Env): Promise<AccessResult> {
  if (env.ACCESS_DEV_BYPASS === 'localhost-only' && isLocalhostUrl(request.url)) {
    return { ok: true, email: 'local-dev@localhost', mode: 'dev_bypass' };
  }

  const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim();
  const audRaw = env.ACCESS_AUD?.trim();
  if (!teamDomain || !audRaw) {
    return {
      ok: false,
      status: 503,
      reason: 'Access authentication is not configured',
    };
  }

  const allowedAuds = audRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const token = extractJwt(request);
  if (!token) {
    return { ok: false, status: 401, reason: 'Missing Access token' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, reason: 'Malformed Access token' };
  }

  const [headerPart, payloadPart, sigPart] = parts;
  const header = decodeJsonSegment<JwtHeader>(headerPart);
  const payload = decodeJsonSegment<JwtPayload>(payloadPart);
  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return { ok: false, status: 401, reason: 'Unsupported Access token header' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    return { ok: false, status: 401, reason: 'Expired Access token' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf > now + 60) {
    return { ok: false, status: 401, reason: 'Access token not yet valid' };
  }

  const expectedIss = `https://${teamDomain}`;
  if (payload.iss !== expectedIss) {
    return { ok: false, status: 401, reason: 'Invalid Access issuer' };
  }

  const tokenAuds = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === 'string'
      ? [payload.aud]
      : [];
  const audMatch = tokenAuds.some((a) => allowedAuds.includes(a));
  if (!audMatch) {
    return { ok: false, status: 401, reason: 'Invalid Access audience' };
  }

  let keys: JwkWithKid[];
  try {
    keys = await fetchJwks(teamDomain, false);
  } catch {
    return { ok: false, status: 503, reason: 'Unable to load Access signing keys' };
  }

  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    try {
      keys = await fetchJwks(teamDomain, true);
      jwk = keys.find((k) => k.kid === header.kid);
    } catch {
      return { ok: false, status: 503, reason: 'Unable to refresh Access signing keys' };
    }
  }
  if (!jwk) {
    return { ok: false, status: 401, reason: 'Unknown Access signing key' };
  }

  const valid = await verifySignature(`${headerPart}.${payloadPart}`, sigPart, jwk);
  if (!valid) {
    return { ok: false, status: 401, reason: 'Invalid Access signature' };
  }

  return {
    ok: true,
    email: payload.email ?? payload.sub ?? 'authenticated',
    mode: 'access',
  };
}
