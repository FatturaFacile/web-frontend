import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { PlatformScaleApiService } from './platform-scale-api.service';

describe('PlatformScaleApiService', () => {
  let http: HttpTestingController;
  let api: PlatformScaleApiService;
  const base = `${environment.apiBaseUrl}/platform`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(PlatformScaleApiService);
  });

  afterEach(() => http.verify());

  it('lists the tasks with the cursor and returns the items with the meta', () => {
    let result: unknown;
    api.listTasks({ cursor: 'abc', per_page: 20 }).subscribe((value) => (result = value));

    const request = http.expectOne((req) => req.url === `${base}/tasks`);
    expect(request.request.params.get('cursor')).toBe('abc');
    expect(request.request.params.get('per_page')).toBe('20');
    request.flush({
      success: true,
      message: '',
      data: [{ id: 't1' }],
      meta: { next_cursor: null, has_more: false, active_count: 0, concurrent_heavy_jobs: 2 },
    });

    expect(result).toEqual({
      items: [{ id: 't1' }],
      meta: { next_cursor: null, has_more: false, active_count: 0, concurrent_heavy_jobs: 2 },
    });
  });

  it('starts an export with an idempotency key', () => {
    api.startExport({ resource: 'contacts', format: 'csv', search: 'rossi' }, 'key-1').subscribe();

    const request = http.expectOne(`${base}/exports`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(request.request.body).toEqual({ resource: 'contacts', format: 'csv', search: 'rossi' });
    request.flush({ success: true, message: '', data: { id: 't1' } });
  });

  it('uploads an import as multipart form data', () => {
    const file = new File(['company_name\nX\n'], 'contacts.csv', { type: 'text/csv' });
    api.startImport('contacts', file).subscribe();

    const request = http.expectOne(`${base}/imports`);
    const body = request.request.body as FormData;
    expect(body.get('target')).toBe('contacts');
    expect((body.get('file') as File).name).toBe('contacts.csv');
    request.flush({ success: true, message: '', data: { id: 't1' } });
  });

  it('asks for a page without total with total=0 and sends no empty values', () => {
    api.getData('products', { page: 1, per_page: 25, total: false, search: '' }).subscribe();

    const request = http.expectOne((req) => req.url === `${base}/data/products`);
    expect(request.request.params.get('total')).toBe('0');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({
      success: true,
      message: '',
      data: [],
      meta: { pagination: 'simple', per_page: 25, has_more: false },
    });
  });

  it('builds the paths of the artifact, the error report and the stream', () => {
    expect(api.artifactPath('t1')).toBe('/platform/tasks/t1/download');
    expect(api.errorReportPath('t1')).toBe('/platform/tasks/t1/errors');
    expect(api.streamPath('contacts')).toBe('/platform/data/contacts/stream');
  });
});
