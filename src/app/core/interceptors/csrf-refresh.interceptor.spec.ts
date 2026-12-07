import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { environment } from '@env';
import { csrfRefreshInterceptor } from '@core/interceptors/csrf-refresh.interceptor';
import { TEST_API_BASE_URL, TEST_API_ORIGIN } from '../../../testing/api';

describe('csrfRefreshInterceptor', () => {
  const originalApiBaseUrl = environment.apiBaseUrl;
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    environment.apiBaseUrl = TEST_API_BASE_URL;

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([csrfRefreshInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    environment.apiBaseUrl = originalApiBaseUrl;
  });

  it('should intercept HTTP 419, fetch /api/v1/auth/csrf-cookie from remote domain, and replay the original request', () => {
    let response: unknown = null;

    http.post(`${TEST_API_ORIGIN}/api/v1/invoices`, { title: 'Invoice #1' }).subscribe({
      next: (res) => {
        response = res;
      },
    });

    // 1. Initial request fails with 419 CSRF Token Mismatch
    const initialReq = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/invoices`);
    initialReq.flush(
      { message: 'CSRF token mismatch.' },
      { status: 419, statusText: 'unknown status' },
    );

    // 2. Interceptor fetches GET /api/v1/auth/csrf-cookie
    const csrfReq = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/csrf-cookie`);
    expect(csrfReq.request.method).toBe('GET');
    expect(csrfReq.request.withCredentials).toBe(true);
    csrfReq.flush('', { status: 204, statusText: 'No Content' });

    // 3. Original request is retried with credentials
    const retryReq = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/invoices`);
    expect(retryReq.request.method).toBe('POST');
    expect(retryReq.request.withCredentials).toBe(true);
    expect(retryReq.request.body).toEqual({ title: 'Invoice #1' });
    retryReq.flush({ id: 101, title: 'Invoice #1' });

    expect(response).toEqual({ id: 101, title: 'Invoice #1' });
  });

  it('should resolve relative requests to the configured API origin /api/v1/auth/csrf-cookie on 419', () => {
    http.post('/api/invoices', { title: 'Invoice #2' }).subscribe();

    const initialReq = httpTesting.expectOne('/api/invoices');
    initialReq.flush(
      { message: 'CSRF token mismatch.' },
      { status: 419, statusText: 'unknown status' },
    );

    const csrfReq = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/csrf-cookie`);
    expect(csrfReq.request.withCredentials).toBe(true);
    csrfReq.flush('', { status: 204, statusText: 'No Content' });

    const retryReq = httpTesting.expectOne('/api/invoices');
    expect(retryReq.request.withCredentials).toBe(true);
    retryReq.flush({ ok: true });
  });

  it('should keep /api/v1/auth/csrf-cookie same-origin when the API base URL is relative', () => {
    environment.apiBaseUrl = '/api/v1';
    http.post('/api/v1/invoices', { title: 'Invoice #3' }).subscribe();

    httpTesting
      .expectOne('/api/v1/invoices')
      .flush({ message: 'CSRF token mismatch.' }, { status: 419, statusText: 'unknown status' });

    httpTesting
      .expectOne('/api/v1/auth/csrf-cookie')
      .flush('', { status: 204, statusText: 'No Content' });

    httpTesting.expectOne('/api/v1/invoices').flush({ ok: true });
  });

  it('should not intercept non-419 errors (e.g. 401 Unauthorized)', () => {
    let capturedError: unknown = null;

    http.get(`${TEST_API_ORIGIN}/api/v1/user`).subscribe({
      error: (err: unknown) => {
        capturedError = err;
      },
    });

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/user`);
    req.flush({ message: 'Unauthenticated.' }, { status: 401, statusText: 'Unauthorized' });

    expect(capturedError).toBeInstanceOf(HttpErrorResponse);
    expect((capturedError as HttpErrorResponse).status).toBe(401);
  });

  it('should not intercept 419 on the /api/v1/auth/csrf-cookie endpoint itself to prevent infinite loops', () => {
    let capturedError: unknown = null;

    http.get(`${TEST_API_ORIGIN}/api/v1/auth/csrf-cookie`).subscribe({
      error: (err: unknown) => {
        capturedError = err;
      },
    });

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/csrf-cookie`);
    req.flush({ message: 'CSRF token error.' }, { status: 419, statusText: 'unknown status' });

    expect(capturedError).toBeInstanceOf(HttpErrorResponse);
    expect((capturedError as HttpErrorResponse).status).toBe(419);
  });

  it('should attach refreshed X-XSRF-TOKEN header on mutating retry when cookie is updated', () => {
    document.cookie = 'XSRF-TOKEN=fresh-csrf-token%3D42; path=/';

    http.post(`${TEST_API_ORIGIN}/api/v1/invoices`, { title: 'Invoice #4' }).subscribe();

    httpTesting
      .expectOne(`${TEST_API_ORIGIN}/api/v1/invoices`)
      .flush({ message: 'CSRF token mismatch.' }, { status: 419, statusText: 'unknown status' });

    httpTesting
      .expectOne(`${TEST_API_ORIGIN}/api/v1/auth/csrf-cookie`)
      .flush('', { status: 204, statusText: 'No Content' });

    const retryReq = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/invoices`);
    expect(retryReq.request.headers.get('X-XSRF-TOKEN')).toBe('fresh-csrf-token=42');
    retryReq.flush({ ok: true });

    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  });
});
