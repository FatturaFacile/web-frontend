import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { McpApiService } from './mcp-api.service';

describe('McpApiService', () => {
  let service: McpApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(McpApiService);
    http = TestBed.inject(HttpTestingController);
  });

  it('reads the catalogue and the connections', () => {
    service.getCatalog().subscribe();
    expect(http.expectOne((r) => r.url.endsWith('/mcp/catalog')).request.method).toBe('GET');

    service.listConnections().subscribe();
    const list = http.expectOne((r) => r.url.endsWith('/mcp/connections'));
    expect(list.request.params.get('per_page')).toBe('100');
  });

  it('creates, updates, rotates and revokes a connection', () => {
    service.createConnection({ name: 'A', client_type: 'cursor' }).subscribe();
    const create = http.expectOne((r) => r.url.endsWith('/mcp/connections') && r.method === 'POST');
    expect(create.request.body).toEqual({ name: 'A', client_type: 'cursor' });

    service.updateConnection('c-1', { allowed_tools: ['search_invoices'] }).subscribe();
    expect(http.expectOne((r) => r.url.endsWith('/mcp/connections/c-1')).request.method).toBe('PUT');

    service.rotateConnection('c-1').subscribe();
    expect(http.expectOne((r) => r.url.endsWith('/mcp/connections/c-1/rotate')).request.method).toBe('POST');

    service.revokeConnection('c-1').subscribe();
    expect(http.expectOne((r) => r.url.endsWith('/mcp/connections/c-1') && r.method === 'DELETE')).toBeTruthy();
  });

  it('sends the audit log filters as query parameters and drops the empty ones', () => {
    service.listToolCalls({ status: 'denied', connection_id: undefined, page: 2 }).subscribe();
    const request = http.expectOne((r) => r.url.endsWith('/mcp/tool-calls'));

    expect(request.request.params.get('status')).toBe('denied');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('connection_id')).toBe(false);
  });
});
