-- OAuth 2.1 key-value store for MCP server (DCR clients, auth codes, refresh tokens, revocations, rate limits)

CREATE TABLE IF NOT EXISTS mcp_oauth_kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
