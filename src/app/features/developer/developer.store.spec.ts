import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiKeyRecord, DeveloperApiService, OpenApiDocument } from '@core';
import { DeveloperStore } from './developer.store';

const meta = { current_page: 1, from: 1, last_page: 1, per_page: 200, to: 1, total: 1 };

const key = (patch: Partial<ApiKeyRecord> = {}): ApiKeyRecord => ({
  id: 'k-1',
  name: 'Power BI',
  prefix: 'ffk_AbCdEfGh',
  scopes: ['reporting.read'],
  expires_at: null,
  last_used_at: null,
  revoked_at: null,
  created_at: '2026-12-04T10:00:00+00:00',
  ...patch,
});

const document: OpenApiDocument = {
  openapi: '3.1.0',
  info: { title: 'API', version: '1' },
  paths: {
    '/api/v1/invoices': { get: { summary: 'List invoices', tags: ['Invoices'] } },
    '/api/mcp': { post: { summary: 'MCP', tags: ['MCP'] } },
  },
};

describe('DeveloperStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof DeveloperStore>;

  beforeEach(() => {
    api = {
      listKeys: vi.fn(() => of({ data: [key(), key({ id: 'k-2', revoked_at: '2026-12-01T00:00:00+00:00' })], meta })),
      getScopes: vi.fn(() => of({ data: { scopes: ['reporting.read'], rate_limit_per_minute: 120, tenant_rate_limit_per_minute: 600 } })),
      createKey: vi.fn(() => of({ data: { ...key(), token: 'ffk_secret' } })),
      rotateKey: vi.fn(() => of({ data: { ...key({ id: 'k-3' }), token: 'ffk_rotated', replaces: 'k-1' } })),
      revokeKey: vi.fn(() => of({ data: key({ revoked_at: '2026-12-04T00:00:00+00:00' }) })),
      getOpenApiDocument: vi.fn(() => of(document)),
    };
    TestBed.configureTestingModule({ providers: [DeveloperStore, { provide: DeveloperApiService, useValue: api }] });
    store = TestBed.inject(DeveloperStore);
  });

  it('loads the keys with the scopes and limits, and tells the active ones', async () => {
    expect(await store.loadKeys()).toBe(true);

    expect(store.keys()).toHaveLength(2);
    expect(store.activeKeys().map((k) => k.id)).toEqual(['k-1']);
    expect(store.scopesInfo()?.rate_limit_per_minute).toBe(120);
  });

  it('keeps the issued token after creating or rotating a key and reloads the list', async () => {
    await store.createKey({ name: 'Power BI', scopes: ['reporting.read'] });
    expect(store.issued()?.token).toBe('ffk_secret');

    await store.rotateKey('k-1');
    expect(api['rotateKey']).toHaveBeenCalledWith('k-1');
    expect(store.issued()?.token).toBe('ffk_rotated');
    expect(api['listKeys']).toHaveBeenCalledTimes(2);

    store.dismissIssued();
    expect(store.issued()).toBeNull();
  });

  it('revokes a key and reloads', async () => {
    expect(await store.revokeKey('k-1')).toBe(true);
    expect(api['revokeKey']).toHaveBeenCalledWith('k-1');
    expect(api['listKeys']).toHaveBeenCalledTimes(1);
  });

  it('reports the validation message of a rejected key, or a translation key when none was sent', async () => {
    api['createKey'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Invalid', errors: { scopes: ['The selected scope is invalid.'] } } })),
    );
    expect(await store.createKey({ name: 'x', scopes: ['bogus'] })).toBe(false);
    expect(store.error()).toBe('The selected scope is invalid.');
    expect(store.saving()).toBe(false);

    api['listKeys'].mockReturnValueOnce(throwError(() => new Error('network')));
    expect(await store.loadKeys()).toBe(false);
    expect(store.error()).toBe('DEV.LOAD_ERROR');
  });

  it('loads the OpenAPI document and filters the explorer by search and tag', async () => {
    await store.loadDocument();

    expect(store.operations()).toHaveLength(2);
    expect(store.tags()).toEqual(['MCP', 'Invoices']);

    store.setSearch('invoices');
    expect(store.filtered().map((o) => o.path)).toEqual(['/api/v1/invoices']);
    expect(store.groups().map((g) => g.tag)).toEqual(['Invoices']);

    store.setSearch('');
    store.setTag('MCP');
    expect(store.filtered().map((o) => o.path)).toEqual(['/api/mcp']);
  });

  it('records why the document could not be loaded', async () => {
    api['getOpenApiDocument'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404, error: { detail: 'The OpenAPI specification has not been generated yet.' } })));

    expect(await store.loadDocument()).toBe(false);
    expect(store.documentError()).toBe('The OpenAPI specification has not been generated yet.');
    expect(store.document()).toBeNull();
  });
});
