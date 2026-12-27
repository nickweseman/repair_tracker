import type { D1Database } from '@cloudflare/workers-types';
import { describe, expect, it } from 'vitest';
import { isLocalhostUrl, verifyAccessRequest } from '../server/access.ts';
import { checkCsrfHeader, type Env } from '../server/http.ts';

const dummyDb = {} as D1Database;

describe('Access authentication middleware helpers', () => {
  it('allows localhost bypass only on localhost/127.0.0.1', async () => {
    const env: Env = { DB: dummyDb, ACCESS_DEV_BYPASS: 'localhost-only' };
    const localReq = new Request('http://localhost:8788/api/health');
    const remoteReq = new Request('https://example.invalid/api/health');

    expect(isLocalhostUrl(localReq.url)).toBe(true);
    expect(isLocalhostUrl(remoteReq.url)).toBe(false);

    const localRes = await verifyAccessRequest(localReq, env);
    expect(localRes.ok).toBe(true);
    expect(localRes.mode).toBe('dev_bypass');

    const remoteRes = await verifyAccessRequest(remoteReq, env);
    expect(remoteRes.ok).toBe(false);
    expect(remoteRes.status).toBe(503);
  });

  it('fails closed when Access config is missing', async () => {
    const env: Env = { DB: dummyDb };
    const req = new Request('https://example.invalid/api/health');
    const res = await verifyAccessRequest(req, env);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(503);
  });

  it('rejects requests without a JWT when Access is configured', async () => {
    const env: Env = {
      DB: dummyDb,
      ACCESS_TEAM_DOMAIN: 'example-team.cloudflareaccess.com',
      ACCESS_AUD: 'test-aud-tag',
    };
    const req = new Request('https://example.invalid/api/health');
    const res = await verifyAccessRequest(req, env);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(401);
  });
});

describe('CSRF header protection', () => {
  it('allows GET without X-Requested-With', () => {
    const req = new Request('http://localhost:8788/api/health', { method: 'GET' });
    expect(checkCsrfHeader(req)).toBeNull();
  });

  it('rejects POST without X-Requested-With and accepts with it', () => {
    const bad = new Request('http://localhost:8788/api/entries', { method: 'POST' });
    expect(checkCsrfHeader(bad)?.status).toBe(403);

    const good = new Request('http://localhost:8788/api/entries', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    expect(checkCsrfHeader(good)).toBeNull();
  });
});
