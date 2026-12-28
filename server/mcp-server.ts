// Streamable HTTP MCP endpoint handler for Repair Tracker (JSON-RPC 2.0 over POST /mcp).
// - Supported protocol versions: 2025-11-25 (Gemini), 2025-06-18, 2025-03-26, 2024-11-05
// - GET /mcp -> 405 Allow: POST; DELETE /mcp -> 204
// - Dual auth (static bearer OR OAuth 2.1 JWT) with server-side scope enforcement.

import type { D1Database } from '@cloudflare/workers-types';
import type { Env } from './http.ts';
import { authenticateMcpRequest, hasScope } from './mcp-auth.ts';
import { TOOL_BY_NAME, TOOL_DEFS, callTool } from './mcp-tools.ts';

const DEFAULT_PROTOCOL_VERSION = '2025-06-18';
const SUPPORTED_VERSIONS = new Set(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']);

const SERVER_INFO = {
  name: 'repair-tracker-mcp',
  version: '1.0.0',
};

const jsonRes = (status: number, body: unknown, extra: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });

const rpcResult = (id: unknown, result: unknown) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id: unknown, code: number, message: string, data?: unknown) => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: data !== undefined ? { code, message, data } : { code, message },
});

export async function handleMcpRequest(
  request: Request,
  env: Partial<Env>,
  getDb: () => D1Database,
  opts: { now?: () => Date } = {},
): Promise<Response> {
  if (request.method === 'GET') {
    return jsonRes(405, { error: 'Method not allowed; use POST for JSON-RPC' }, { Allow: 'POST' });
  }
  if (request.method === 'DELETE') {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.method !== 'POST') {
    return jsonRes(405, { error: 'Method not allowed' }, { Allow: 'POST, DELETE' });
  }

  const now = opts.now ?? (() => new Date());
  const nowSec = Math.floor(now().getTime() / 1000);
  const authResult = await authenticateMcpRequest(request, env, { nowSec });
  if (!authResult.ok) return authResult.response;
  const { auth } = authResult;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonRes(400, rpcError(null, -32700, 'Parse error'));
  }

  const isBatch = Array.isArray(body);
  const messages: unknown[] = isBatch ? (body as unknown[]) : [body];
  if (messages.length === 0) return jsonRes(400, rpcError(null, -32600, 'Invalid Request'));

  const responses: unknown[] = [];
  for (const rawMsg of messages) {
    const msg = rawMsg as Record<string, unknown> | null;
    if (
      !msg ||
      typeof msg !== 'object' ||
      msg.jsonrpc !== '2.0' ||
      typeof msg.method !== 'string'
    ) {
      responses.push(rpcError(msg?.id ?? null, -32600, 'Invalid Request'));
      continue;
    }
    const isNotification = msg.id === undefined;
    const method = msg.method;
    const params =
      msg.params && typeof msg.params === 'object' ? (msg.params as Record<string, unknown>) : {};

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      continue;
    }

    if (method === 'initialize') {
      const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      const protocolVersion = SUPPORTED_VERSIONS.has(requested)
        ? requested
        : DEFAULT_PROTOCOL_VERSION;
      responses.push(
        rpcResult(msg.id, {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        }),
      );
      continue;
    }

    if (method === 'ping') {
      if (!isNotification) responses.push(rpcResult(msg.id, {}));
      continue;
    }

    if (method === 'tools/list') {
      const visibleTools = TOOL_DEFS.filter((t) => hasScope(auth, t.scope)).map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      }));
      responses.push(rpcResult(msg.id, { tools: visibleTools }));
      continue;
    }

    if (method === 'tools/call') {
      const toolName = typeof params.name === 'string' ? params.name : '';
      const tool = TOOL_BY_NAME.get(toolName);
      if (!tool) {
        responses.push(rpcError(msg.id, -32602, `Unknown tool: ${toolName}`));
        continue;
      }
      if (!hasScope(auth, tool.scope)) {
        responses.push(
          rpcResult(msg.id, {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Insufficient scope: tool "${tool.name}" requires "${tool.scope}".`,
              },
            ],
          }),
        );
        continue;
      }
      try {
        const db = getDb();
        const toolArgs =
          params.arguments && typeof params.arguments === 'object'
            ? (params.arguments as Record<string, unknown>)
            : {};
        const data = await callTool(tool.name, toolArgs, db, { now });
        responses.push(
          rpcResult(msg.id, {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          }),
        );
      } catch (e) {
        const errMsg = e instanceof Error ? e.message : String(e);
        responses.push(
          rpcResult(msg.id, {
            isError: true,
            content: [{ type: 'text', text: errMsg }],
          }),
        );
      }
      continue;
    }

    if (!isNotification) {
      responses.push(rpcError(msg.id, -32601, `Method not found: ${method}`));
    }
  }

  if (responses.length === 0) {
    return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  }
  return jsonRes(200, isBatch ? responses : responses[0]);
}
