import { describe, expect, it } from 'vitest';
import type { OpenApiDocument } from '@core';
import { buildCurl, filterOperations, groupOperations, listOperations, operationSecurity, UNTAGGED } from './openapi.util';

const document: OpenApiDocument = {
  openapi: '3.1.0',
  info: { title: 'FatturaFacile API', version: '1.0' },
  tags: [
    { name: 'Invoices', description: 'Sales documents' },
    { name: 'MCP', description: 'Model Context Protocol' },
    { name: 'Empty', description: 'No operations' },
  ],
  paths: {
    '/api/v1/invoices': {
      post: { summary: 'Create invoice', tags: ['Invoices'], requestBody: { required: true }, security: [{ bearerAuth: [], tenantHeader: [] }] },
      get: { summary: 'List invoices', tags: ['Invoices'], description: 'Paginated list' },
    },
    '/api/mcp': { post: { operationId: 'mcpJsonRpc', tags: ['MCP'] } },
    '/api/v1/ping': { get: { summary: 'Ping' } },
  },
};

describe('openapi.util', () => {
  it('flattens the paths into operations sorted by path then method', () => {
    const operations = listOperations(document);

    expect(operations.map((o) => o.key)).toEqual(['post /api/mcp', 'get /api/v1/invoices', 'post /api/v1/invoices', 'get /api/v1/ping']);
    expect(operations.find((o) => o.path === '/api/mcp')?.summary).toBe('mcpJsonRpc');
    expect(operations.find((o) => o.path === '/api/v1/ping')?.tag).toBe(UNTAGGED);
  });

  it('filters by every word of the search and by tag', () => {
    const operations = listOperations(document);

    expect(filterOperations(operations, 'post invoices', null).map((o) => o.key)).toEqual(['post /api/v1/invoices']);
    expect(filterOperations(operations, 'paginated', null)).toHaveLength(1);
    expect(filterOperations(operations, '', 'MCP')).toHaveLength(1);
    expect(filterOperations(operations, 'nothing here', null)).toEqual([]);
  });

  it('groups by tag in the declared order, drops empty tags and puts untagged last', () => {
    const groups = groupOperations(document, listOperations(document));

    expect(groups.map((g) => g.tag)).toEqual(['Invoices', 'MCP', UNTAGGED]);
    expect(groups[0].description).toBe('Sales documents');
    expect(groups[0].operations).toHaveLength(2);
  });

  it('builds a curl command with the key header and a JSON body only when the operation takes one', () => {
    const [mcp, listInvoices, createInvoice] = listOperations(document);

    expect(buildCurl('https://app.example.test/', createInvoice)).toBe(
      'curl -X POST "https://app.example.test/api/v1/invoices" \\\n  -H "Authorization: Bearer <API_KEY>" \\\n  -H "Accept: application/json" \\\n  -H "Content-Type: application/json" \\\n  -d \'{}\'',
    );
    expect(buildCurl('https://x.test', listInvoices, 'ffk_abc')).not.toContain('Content-Type');
    expect(buildCurl('https://x.test', listInvoices, 'ffk_abc')).toContain('Bearer ffk_abc');
    expect(mcp.method).toBe('post');
  });

  it('lists the security schemes of an operation', () => {
    const operations = listOperations(document);

    expect(operationSecurity(operations[2])).toEqual(['bearerAuth', 'tenantHeader']);
    expect(operationSecurity(operations[0])).toEqual([]);
  });
});
