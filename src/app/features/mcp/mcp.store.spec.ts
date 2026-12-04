import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { McpApiService } from '@core';
import { catalog, connection, issued, meta, toolCall } from './mcp.fixtures';
import { McpStore, mcpErrorMessage } from './mcp.store';

describe('McpStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof McpStore>;

  beforeEach(() => {
    api = {
      listConnections: vi.fn(() => of({ data: [connection()], meta })),
      getCatalog: vi.fn(() => of({ data: catalog() })),
      createConnection: vi.fn(() => of({ data: issued() })),
      updateConnection: vi.fn(() => of({ data: connection() })),
      rotateConnection: vi.fn(() => of({ data: issued({ token: 'mcp_rotated' }) })),
      revokeConnection: vi.fn(() => of({ data: connection({ status: 'revoked' }) })),
      listToolCalls: vi.fn(() => of({ data: [toolCall()], meta })),
    };
    TestBed.configureTestingModule({ providers: [McpStore, { provide: McpApiService, useValue: api }] });
    store = TestBed.inject(McpStore);
  });

  it('loads connections and the catalogue together', async () => {
    expect(await store.load()).toBe(true);
    expect(store.connections()).toHaveLength(1);
    expect(store.catalog()?.tools).toHaveLength(2);
    expect(store.loading()).toBe(false);
  });

  it('keeps the issued token after creating a connection and reloads the list', async () => {
    await store.create({ name: 'Mario', client_type: 'cursor', scopes: ['read'] });

    expect(api['createConnection']).toHaveBeenCalledWith({ name: 'Mario', client_type: 'cursor', scopes: ['read'] });
    expect(store.issued()?.token).toBe('mcp_secret-token');
    expect(api['listConnections']).toHaveBeenCalledTimes(1);

    store.dismissIssued();
    expect(store.issued()).toBeNull();
  });

  it('replaces the issued token when a connection is rotated', async () => {
    await store.rotate('c-1');

    expect(api['rotateConnection']).toHaveBeenCalledWith('c-1');
    expect(store.issued()?.token).toBe('mcp_rotated');
  });

  it('updates and revokes through the API and reloads the connections', async () => {
    expect(await store.update('c-1', { allowed_tools: ['search_invoices'] })).toBe(true);
    expect(await store.revoke('c-1')).toBe(true);

    expect(api['updateConnection']).toHaveBeenCalledWith('c-1', { allowed_tools: ['search_invoices'] });
    expect(api['revokeConnection']).toHaveBeenCalledWith('c-1');
    expect(api['listConnections']).toHaveBeenCalledTimes(2);
  });

  it('loads the audit log, filtering from the first page and paging', async () => {
    await store.loadCalls();
    expect(store.calls()).toHaveLength(1);

    await store.setCallsFilter({ status: 'denied' });
    expect(api['listToolCalls']).toHaveBeenLastCalledWith({ per_page: 20, page: 1, status: 'denied' });

    await store.setCallsPage(2);
    expect(api['listToolCalls']).toHaveBeenLastCalledWith({ per_page: 20, page: 2, status: 'denied' });
  });

  it('reports the API validation message, or a translation key when it sent none', async () => {
    api['createConnection'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Invalid', errors: { name: ['The name field is required.'] } } })),
    );
    expect(await store.create({ name: '' })).toBe(false);
    expect(store.error()).toBe('The name field is required.');
    expect(store.saving()).toBe(false);

    api['listConnections'].mockReturnValueOnce(throwError(() => new Error('network')));
    expect(await store.load()).toBe(false);
    expect(store.error()).toBe('MCP.LOAD_ERROR');
  });

  it('extracts the best message from an error response', () => {
    expect(mcpErrorMessage(new HttpErrorResponse({ error: { message: 'Forbidden' } }))).toBe('Forbidden');
    expect(mcpErrorMessage(new HttpErrorResponse({ error: { detail: 'Detail wins', message: 'Msg' } }))).toBe('Detail wins');
    expect(mcpErrorMessage(new Error('x'))).toBeNull();
  });
});
