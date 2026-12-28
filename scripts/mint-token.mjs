// Mint a new static bearer token for /mcp:
// - Generates a cryptographically random 32-byte base64url token
// - Copies the raw plaintext token directly to Windows clipboard via clip.exe (never printed)
// - Prints ONLY the salted PBKDF2-SHA256 hash for Cloudflare Pages secret MCP_TOKEN_HASH

import { spawnSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';

const cryptoImpl = globalThis.crypto ?? webcrypto;
const encoder = new TextEncoder();

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function b64uEncode(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

const rawBytes = new Uint8Array(32);
cryptoImpl.getRandomValues(rawBytes);
const token = b64uEncode(rawBytes);

const salt = new Uint8Array(16);
cryptoImpl.getRandomValues(salt);
const iterations = 100000;
const key = await cryptoImpl.subtle.importKey('raw', encoder.encode(token), 'PBKDF2', false, [
  'deriveBits',
]);
const bits = await cryptoImpl.subtle.deriveBits(
  { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
  key,
  256,
);
const hash = `pbkdf2$sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;

const clip = spawnSync('clip.exe', [], { input: token, encoding: 'utf8' });
if (clip.status !== 0) {
  console.error('Failed to copy plaintext token to clipboard via clip.exe');
  process.exit(1);
}

console.log(hash);
