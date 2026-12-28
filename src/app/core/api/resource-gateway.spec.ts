import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { inject, Service } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { matchTemplate, ResourceCall, ResourceGateway, resourceRoute } from './resource-gateway';

@Service()
class SampleService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  readonly calls: ResourceCall[] = [];
  readonly routes = [
    resourceRoute('GET', '/samples', (call) => this.send('GET', '/samples', call)),
    resourceRoute('POST', '/samples/{id}/close', (call) =>
      this.send('POST', '/samples/close', call),
    ),
  ];

  private send(method: string, path: string, call: ResourceCall) {
    this.calls.push(call);
    return this.http.request(method, `${environment.apiBaseUrl}${path}`);
  }
}

describe('ResourceGateway', () => {
  let service: SampleService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SampleService);
    http = TestBed.inject(HttpTestingController);
  });

  it('matches a template and decodes its parameters', () => {
    expect(matchTemplate('/a/{id}/b', '/a/x%20y/b')).toEqual({ id: 'x y' });
    expect(matchTemplate('/a/{id}', '/a/1/b')).toBeNull();
    expect(matchTemplate('/a/{id}/b', '/a/1/c')).toBeNull();
  });

  it('normalises a list and passes the query on', () => {
    let total: number | null = null;
    service.list('/samples', { page: 2 }).subscribe((result) => (total = result.total));
    http
      .expectOne(`${environment.apiBaseUrl}/samples`)
      .flush({ data: [{ id: '1' }], meta: { total: 7 } });
    expect(total).toBe(7);
    expect(service.calls[0].query).toEqual({ page: 2 });
  });

  it('moves a query written in the path to the query parameters', () => {
    service.request('GET', '/samples?owner=a%20b', undefined, { page: 1 }).subscribe();
    http.expectOne(`${environment.apiBaseUrl}/samples`).flush({ data: [] });
    expect(service.calls[0].query).toEqual({ owner: 'a b', page: 1 });
  });

  it('unwraps the envelope and passes parameters and body on', () => {
    let result: unknown;
    service
      .request('POST', '/samples/9/close', { reason: 'done' })
      .subscribe((value) => (result = value));
    http.expectOne(`${environment.apiBaseUrl}/samples/close`).flush({ data: { id: '9' } });
    expect(result).toEqual({ id: '9' });
    expect(service.calls[0]).toEqual({
      params: { id: '9' },
      body: { reason: 'done' },
      query: undefined,
    });
  });

  it('fails on an operation without a typed method', () => {
    let error: unknown;
    service.request('DELETE', '/samples').subscribe({ error: (err: unknown) => (error = err) });
    expect(String(error)).toContain('DELETE /samples');
  });

  it('downloads files through the untyped gateway', () => {
    service.blob('GET', '/samples/export', undefined, { format: 'csv' }).subscribe();
    const request = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/samples/export`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });
});
