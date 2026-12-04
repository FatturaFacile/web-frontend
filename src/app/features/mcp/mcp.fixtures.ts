import type { McpCatalog, McpConnection, McpIssuedConnection, McpToolCall } from '@core';

export const connection = (patch: Partial<McpConnection> = {}): McpConnection => ({
  id: 'c-1',
  name: 'Claude Desktop of Mario',
  client_type: 'claude_desktop',
  token_prefix: 'mcp_AbCdEfGh',
  scopes: ['read'],
  allowed_tools: ['search_invoices'],
  client_info: null,
  protocol_version: null,
  status: 'active',
  expires_at: null,
  last_connected_at: null,
  revoked_at: null,
  created_at: '2026-12-04T10:00:00+00:00',
  ...patch,
});

export const issued = (patch: Partial<McpIssuedConnection> = {}): McpIssuedConnection => ({
  ...connection(),
  token: 'mcp_secret-token',
  snippets: {
    claude_desktop: { label: 'Claude Desktop', language: 'json', file: 'claude_desktop_config.json', content: '{"mcpServers":{}}' },
    claude_code: { label: 'Claude Code', language: 'shell', file: null, content: 'claude mcp add --transport http fattura-facile https://x/api/mcp' },
    cursor: { label: 'Cursor', language: 'json', file: '.cursor/mcp.json', content: '{"mcpServers":{}}' },
    custom: { label: 'curl', language: 'shell', file: null, content: 'curl -X POST https://x/api/mcp' },
  },
  ...patch,
});

export const catalog = (): McpCatalog => ({
  endpoint: 'https://example.test/api/mcp',
  protocol_version: '2025-06-18',
  client_types: ['claude_desktop', 'claude_code', 'cursor', 'custom'],
  tools: [
    { name: 'search_invoices', title: 'Search invoices', description: 'Searches invoices', is_write: false, input_schema: {} },
    { name: 'create_draft_invoice', title: 'Create draft invoice', description: 'Creates a draft', is_write: true, input_schema: {} },
  ],
  resources: [{ uri: 'fatturafacile://settings/fiscal', name: 'Fiscal settings', description: 'Company identity' }],
});

export const toolCall = (patch: Partial<McpToolCall> = {}): McpToolCall => ({
  id: 'k-1',
  connection_id: 'c-1',
  connection_name: 'Claude Desktop of Mario',
  rpc_method: 'tools/call',
  tool_name: 'search_invoices',
  arguments: { status: 'posted' },
  status: 'ok',
  error_code: null,
  error_message: null,
  duration_ms: 12,
  created_at: '2026-12-04T10:05:00+00:00',
  ...patch,
});

export const meta = { current_page: 1, from: 1, last_page: 1, per_page: 20, to: 1, total: 1 };
