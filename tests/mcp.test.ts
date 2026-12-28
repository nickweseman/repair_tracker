import type { D1Database } from '@cloudflare/workers-types';
import { describe, expect, it } from 'vitest';
import type { Env } from '../server/http.ts';
import {
  SCOPE_READ,
  SCOPE_WRITE,
  hashSecret,
  sha256B64u,
  signJwt,
  verifySecret,
} from '../server/mcp-auth.ts';
import {
  handleAuthorizationServerMetadata,
  handleAuthorize,
  handleProtectedResourceMetadata,
  handleRegister,
  handleToken,
  type OAuthKvStore,
} from '../server/mcp-oauth.ts';
import { handleMcpRequest } from '../server/mcp-server.ts';

function createMemoryOAuthStore(): OAuthKvStore {
  const map = new Map<string, string>();
  return {
    async get<T = unknown>(key: string): Promise<T | null> {
      const val = map.get(key);
      return val === undefined ? null : (JSON.parse(val) as T);
    },
    async set(key: string, value: unknown): Promise<void> {
      map.set(key, JSON.stringify(value));
    },
    async delete(key: string): Promise<void> {
      map.delete(key);
    },
    async countPrefix(prefix: string): Promise<number> {
      let count = 0;
      for (const key of map.keys()) {
        if (key.startsWith(prefix)) count += 1;
      }
      return count;
    },
  };
}

function createFakeDb(): D1Database {
  const vehicleRow = {
    id: 'sedan-2010',
    name: '2010 Test Sedan',
    year: 2010,
    make: 'TestMake',
    model: 'Sedan',
    engine: '2.0L I4',
    vin: '',
    purchase_info: '',
    current_odometer: 100000,
    odometer_updated_at: '2026-12-01',
    driving_schedule: 'city',
    epa_city: 24,
    epa_highway: 32,
    epa_combined: 27,
  };
  return {
    prepare(sql: string) {
      return {
        bind() {
          return this;
        },
        async first() {
          if (sql.includes('FROM vehicles')) return vehicleRow;
          return null;
        },
        async all() {
          if (sql.includes('FROM vehicles')) return { results: [vehicleRow] };
          return { results: [] };
        },
        async run() {
          return { success: true, meta: { changes: 1 } };
        },
      };
    },
    async batch() {
      return [];
    },
  } as unknown as D1Database;
}

const PUBLIC_URL = 'https://cars.example.test';
const SIGNING_KEY = 'test-oauth-signing-key-with-at-least-thirty-two-bytes-length';

describe('MCP dual auth + OAuth 2.1', () => {
  it('verifies PBKDF2 static bearer hash and rejects unauthenticated /mcp with resource_metadata', async () => {
    const token = 'test-static-bearer-token-secret-123456';
    const hash = await hashSecret(token, 10000);
    expect(await verifySecret(token, hash)).toBe(true);
    expect(await verifySecret('wrong-token', hash)).toBe(false);

    const env: Partial<Env> = {
      PUBLIC_URL,
      MCP_TOKEN_HASH: hash,
      OAUTH_SIGNING_KEY: SIGNING_KEY,
    };

    const unauth = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
      }),
      env,
      createFakeDb,
    );
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get('WWW-Authenticate')).toBe(
      `Bearer resource_metadata="${PUBLIC_URL}/.well-known/oauth-protected-resource"`,
    );

    const getRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, { method: 'GET' }),
      env,
      createFakeDb,
    );
    expect(getRes.status).toBe(405);
    expect(getRes.headers.get('Allow')).toBe('POST');

    const delRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, { method: 'DELETE' }),
      env,
      createFakeDb,
    );
    expect(delRes.status).toBe(204);

    // Static bearer works for initialize, tools/list (all 10 tools), and tools/call
    const initRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-11-25' },
        }),
      }),
      env,
      createFakeDb,
    );
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as { result: { protocolVersion: string } };
    expect(initJson.result.protocolVersion).toBe('2025-11-25');

    const listRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      }),
      env,
      createFakeDb,
    );
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    expect(listJson.result.tools.length).toBe(10);

    const callRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'list_vehicles', arguments: {} },
        }),
      }),
      env,
      createFakeDb,
    );
    const callJson = (await callRes.json()) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(callJson.result.isError).toBeUndefined();
    expect(JSON.parse(callJson.result.content[0].text).count).toBe(1);
  });

  it('serves RFC 9728 and RFC 8414 discovery metadata using PUBLIC_URL', async () => {
    const env: Partial<Env> = { PUBLIC_URL, OAUTH_SIGNING_KEY: SIGNING_KEY };
    const pr = handleProtectedResourceMetadata(
      new Request('https://internal.pages.dev/.well-known/oauth-protected-resource'),
      env,
    );
    expect(pr.status).toBe(200);
    expect(await pr.json()).toEqual({
      resource: `${PUBLIC_URL}/mcp`,
      authorization_servers: [PUBLIC_URL],
      bearer_methods_supported: ['header'],
      scopes_supported: [SCOPE_READ, SCOPE_WRITE],
    });

    const as = handleAuthorizationServerMetadata(
      new Request('https://internal.pages.dev/.well-known/oauth-authorization-server'),
      env,
    );
    expect(as.status).toBe(200);
    const asJson = (await as.json()) as Record<string, unknown>;
    expect(asJson.issuer).toBe(PUBLIC_URL);
    expect(asJson.authorization_endpoint).toBe(`${PUBLIC_URL}/oauth/authorize`);
    expect(asJson.token_endpoint).toBe(`${PUBLIC_URL}/oauth/token`);
    expect(asJson.registration_endpoint).toBe(`${PUBLIC_URL}/oauth/register`);
    expect(asJson.code_challenge_methods_supported).toEqual(['S256']);
  });

  it('completes OAuth 2.1 DCR -> PKCE S256 -> consent -> token -> refresh rotation & enforces scopes', async () => {
    const store = createMemoryOAuthStore();
    const env: Partial<Env> = { PUBLIC_URL, OAUTH_SIGNING_KEY: SIGNING_KEY };
    const fixedNow = () => new Date('2026-12-27T12:00:00Z');
    const redirectUri = 'https://client.example.test/oauth/callback';

    // 1. Dynamic Client Registration
    const regRes = await handleRegister(
      new Request(`${PUBLIC_URL}/oauth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Test AI Client',
          redirect_uris: [redirectUri],
        }),
      }),
      env,
      store,
      { now: fixedNow },
    );
    expect(regRes.status).toBe(201);
    const client = (await regRes.json()) as { client_id: string };
    expect(client.client_id.startsWith('dcr_')).toBe(true);

    // 2. Reject plain PKCE
    const badPkce = await handleAuthorize(
      new Request(
        `${PUBLIC_URL}/oauth/authorize?client_id=${encodeURIComponent(client.client_id)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&code_challenge=abc&code_challenge_method=plain&state=s1`,
      ),
      env,
      store,
      { now: fixedNow },
    );
    expect(badPkce.status).toBe(302);
    expect(badPkce.headers.get('Location')).toContain('error=invalid_request');

    // 3. GET consent page with S256 PKCE
    const verifier = 'verifier-secret-string-for-pkce-s256-unit-test-12345';
    const challenge = await sha256B64u(verifier);
    const consentRes = await handleAuthorize(
      new Request(
        `${PUBLIC_URL}/oauth/authorize?client_id=${encodeURIComponent(client.client_id)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=xyz&scope=${encodeURIComponent(`${SCOPE_READ} ${SCOPE_WRITE}`)}`,
      ),
      env,
      store,
      { now: fixedNow },
    );
    expect(consentRes.status).toBe(200);
    const html = await consentRes.text();
    const csrfMatch = /name="csrf"\s+value="([^"]+)"/.exec(html);
    expect(csrfMatch).not.toBeNull();
    const csrf = csrfMatch![1];

    // 4. Approve read-only (grant_write NOT checked, even though client requested write)
    const approveForm = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: redirectUri,
      response_type: 'code',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state: 'xyz',
      scope: `${SCOPE_READ} ${SCOPE_WRITE}`,
      resource: `${PUBLIC_URL}/mcp`,
      csrf,
      decision: 'approve',
    });
    const approveRes = await handleAuthorize(
      new Request(`${PUBLIC_URL}/oauth/authorize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: approveForm.toString(),
      }),
      env,
      store,
      { now: fixedNow },
    );
    expect(approveRes.status).toBe(302);
    const callbackUrl = new URL(approveRes.headers.get('Location')!);
    expect(callbackUrl.searchParams.get('state')).toBe('xyz');
    const code = callbackUrl.searchParams.get('code')!;
    expect(code.length).toBeGreaterThan(20);

    // 5. Exchange code for tokens
    const tokenRes = await handleToken(
      new Request(`${PUBLIC_URL}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: client.client_id,
          redirect_uri: redirectUri,
          code,
          code_verifier: verifier,
        }).toString(),
      }),
      env,
      store,
      { now: fixedNow },
    );
    expect(tokenRes.status).toBe(200);
    const tokens = (await tokenRes.json()) as {
      access_token: string;
      refresh_token: string;
      scope: string;
    };
    expect(tokens.scope).toBe(SCOPE_READ);

    // 6. Read-only token sees only 6 read tools and is blocked from calling write tool
    const listReadOnly = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.access_token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      }),
      env,
      createFakeDb,
      { now: fixedNow },
    );
    const listReadOnlyJson = (await listReadOnly.json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(listReadOnlyJson.result.tools.length).toBe(6);

    const writeDenied = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.access_token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'update_odometer', arguments: { currentOdometer: 101000 } },
        }),
      }),
      env,
      createFakeDb,
      { now: fixedNow },
    );
    const writeDeniedJson = (await writeDenied.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> };
    };
    expect(writeDeniedJson.result.isError).toBe(true);
    expect(writeDeniedJson.result.content[0].text).toContain('Insufficient scope');

    // 7. Refresh token rotates; reusing old refresh token revokes the entire family
    const refresh1 = await handleToken(
      new Request(`${PUBLIC_URL}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: client.client_id,
          refresh_token: tokens.refresh_token,
        }).toString(),
      }),
      env,
      store,
      { now: fixedNow },
    );
    expect(refresh1.status).toBe(200);
    const rotated = (await refresh1.json()) as { refresh_token: string };
    expect(rotated.refresh_token).not.toBe(tokens.refresh_token);

    // Reusing the spent refresh token revokes the family
    const reuse = await handleToken(
      new Request(`${PUBLIC_URL}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: client.client_id,
          refresh_token: tokens.refresh_token,
        }).toString(),
      }),
      env,
      store,
      { now: fixedNow },
    );
    expect(reuse.status).toBe(400);

    // Even the newer rotated refresh token is now rejected because its family was revoked
    const afterRevoke = await handleToken(
      new Request(`${PUBLIC_URL}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: client.client_id,
          refresh_token: rotated.refresh_token,
        }).toString(),
      }),
      env,
      store,
      { now: fixedNow },
    );
    expect(afterRevoke.status).toBe(400);
  });

  it('rejects expired and wrong-audience JWTs', async () => {
    const env: Partial<Env> = { PUBLIC_URL, OAUTH_SIGNING_KEY: SIGNING_KEY };
    const nowSec = Math.floor(new Date('2026-12-27T12:00:00Z').getTime() / 1000);

    const expiredJwt = await signJwt(
      {
        iss: PUBLIC_URL,
        aud: `${PUBLIC_URL}/mcp`,
        sub: 'owner',
        scope: SCOPE_READ,
        token_use: 'access',
        iat: nowSec - 7200,
        exp: nowSec - 10,
      },
      SIGNING_KEY,
    );
    const expiredRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${expiredJwt}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      }),
      env,
      createFakeDb,
      { now: () => new Date(nowSec * 1000) },
    );
    expect(expiredRes.status).toBe(401);

    const wrongAudJwt = await signJwt(
      {
        iss: PUBLIC_URL,
        aud: 'https://other.example.test/mcp',
        sub: 'owner',
        scope: SCOPE_READ,
        token_use: 'access',
        iat: nowSec - 10,
        exp: nowSec + 3600,
      },
      SIGNING_KEY,
    );
    const wrongAudRes = await handleMcpRequest(
      new Request(`${PUBLIC_URL}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wrongAudJwt}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      }),
      env,
      createFakeDb,
      { now: () => new Date(nowSec * 1000) },
    );
    expect(wrongAudRes.status).toBe(401);
  });
});
