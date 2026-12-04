import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import {
  CORRELATION_HEADER,
  CorrelationRegistry,
  correlationIdInterceptor,
  pathOf,
  TRACE_ID_HEADER,
} from '@core/interceptors/correlation-id.interceptor';
import { TEST_API_BASE_URL } from '../../../testing/api';

describe('correlationIdInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let registry: CorrelationRegistry;
  const originalApiBaseUrl = environment.apiBaseUrl;

  beforeEach(() => {
    environment.apiBaseUrl = TEST_API_BASE_URL;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([correlationIdInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    registry = TestBed.inject(CorrelationRegistry);
  });

  afterEach(() => {
    httpTesting.verify();
    environment.apiBaseUrl = originalApiBaseUrl;
  });

  it('adds a fresh UUID to every call of the backend API, whatever the method', () => {
    http.get(`${TEST_API_BASE_URL}/crm/contacts`).subscribe();
    http.post(`${TEST_API_BASE_URL}/crm/contacts`, {}).subscribe();
    http.get(`${TEST_API_BASE_URL}/crm/contacts`).subscribe();

    const calls = httpTesting.match(`${TEST_API_BASE_URL}/crm/contacts`);
    const ids = calls.map((call) => call.request.headers.get(CORRELATION_HEADER));

    expect(ids.every((id) => /^[0-9a-f-]{36}$/.test(id ?? ''))).toBe(true);
    expect(new Set(ids).size).toBe(3);
  });

  it('keeps the id a caller already set', () => {
    http.get(`${TEST_API_BASE_URL}/crm/contacts`, { headers: { [CORRELATION_HEADER]: 'own-correlation-id' } }).subscribe();

    expect(httpTesting.expectOne(`${TEST_API_BASE_URL}/crm/contacts`).request.headers.get(CORRELATION_HEADER)).toBe(
      'own-correlation-id',
    );
  });

  it('never sends the id to a third-party host', () => {
    http.get('https://third-party.example.test/data').subscribe();

    expect(httpTesting.expectOne('https://third-party.example.test/data').request.headers.has(CORRELATION_HEADER)).toBe(false);
  });

  it('remembers the ids the API answered with when a call fails', () => {
    http.get(`${TEST_API_BASE_URL}/invoices?search=secret`).subscribe({ error: () => undefined });

    const call = httpTesting.expectOne((request) => request.url.startsWith(`${TEST_API_BASE_URL}/invoices`));
    call.flush('boom', {
      status: 500,
      statusText: 'Server Error',
      headers: { [CORRELATION_HEADER]: 'server-correlation-id', [TRACE_ID_HEADER]: 'a'.repeat(32) },
    });

    const failure = registry.lastFailure();
    expect(failure?.correlationId).toBe('server-correlation-id');
    expect(failure?.traceId).toBe('a'.repeat(32));
    expect(failure?.status).toBe(500);
    expect(failure?.method).toBe('GET');
    expect(failure?.path).not.toContain('secret');
  });

  it('falls back to the id it sent when the failed answer carries none', () => {
    http.get(`${TEST_API_BASE_URL}/invoices`).subscribe({ error: () => undefined });

    const call = httpTesting.expectOne(`${TEST_API_BASE_URL}/invoices`);
    const sent = call.request.headers.get(CORRELATION_HEADER);
    call.flush('nope', { status: 404, statusText: 'Not Found' });

    expect(registry.lastFailure()?.correlationId).toBe(sent);
    expect(registry.lastFailure()?.traceId).toBeNull();
  });

  it('does not record a successful call', () => {
    http.get(`${TEST_API_BASE_URL}/invoices`).subscribe();
    httpTesting.expectOne(`${TEST_API_BASE_URL}/invoices`).flush({});

    expect(registry.lastFailure()).toBeNull();
  });

  it('strips the origin and the query from a path', () => {
    expect(pathOf('https://api.example.test/api/v1/x?token=1#frag')).toBe('/api/v1/x');
    registry.recordFailure({ correlationId: 'c', traceId: null, status: 500, method: 'GET', path: '/x', at: 'now' });
    registry.clear();
    expect(registry.lastFailure()).toBeNull();
  });
});
