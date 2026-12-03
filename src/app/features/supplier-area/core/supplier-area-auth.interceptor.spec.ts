import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { environment } from '@env';
import {
  FUTURE_EXPIRY,
  i18nStub,
  portalUser,
  SUPPLIER_TEST_BASE,
  TEST_API_BASE_URL,
  useTestApiBase,
} from '../testing/supplier-area-fixtures';
import { supplierAreaAuthInterceptor } from './supplier-area-auth.interceptor';
import { SupplierSessionService } from './supplier-session.service';

describe('supplierAreaAuthInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let session: SupplierSessionService;
  let restore: () => void;
  const navigate = vi.fn().mockResolvedValue(true);

  beforeEach(() => {
    sessionStorage.clear();
    restore = useTestApiBase();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([supplierAreaAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: i18nStub() },
        { provide: Router, useValue: { navigate } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SupplierSessionService);
    navigate.mockClear();
  });

  afterEach(() => {
    controller.verify();
    restore();
    sessionStorage.clear();
  });

  it('sends the bearer token to the supplier self-service API', () => {
    session.start('secret-token', FUTURE_EXPIRY, portalUser());
    http.get(`${SUPPLIER_TEST_BASE}/dossier`).subscribe();
    const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/dossier`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer secret-token');
    expect(req.request.withCredentials).toBe(false);
    expect(req.request.headers.get('Accept-Language')).toBe('en');
    expect(req.request.headers.get('X-Language-Code')).toBe('en');
    req.flush({ data: {} });
  });

  it('never sends the token to any other URL', () => {
    session.start('secret-token', FUTURE_EXPIRY, portalUser());
    http.get(`${TEST_API_BASE_URL}/customers`).subscribe();
    http.get('https://evil.test/supplier-self-service/dossier').subscribe();
    for (const req of controller.match(() => true)) {
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
    }
  });

  it('does not attach the token to the public login routes', () => {
    session.start('secret-token', FUTURE_EXPIRY, portalUser());
    for (const path of ['/auth/login-request', '/auth/verify', '/auth/second-factor']) {
      http.post(`${SUPPLIER_TEST_BASE}${path}`, {}).subscribe();
    }
    const requests = controller.match(() => true);
    expect(requests).toHaveLength(3);
    for (const req of requests) {
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({ data: {} });
    }
  });

  it('strips back office headers and a caller supplied authorization', () => {
    session.start('secret-token', FUTURE_EXPIRY, portalUser());
    http
      .get(`${SUPPLIER_TEST_BASE}/dossier`, {
        headers: {
          'X-Tenant-Id': 't1',
          'X-User-Id': 'u1',
          'X-XSRF-TOKEN': 'csrf',
          'X-Supplier-Token': 'legacy',
          Authorization: 'Bearer other',
        },
      })
      .subscribe();
    const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/dossier`);
    for (const name of ['X-Tenant-Id', 'X-User-Id', 'X-XSRF-TOKEN', 'X-Supplier-Token']) {
      expect(req.request.headers.has(name)).toBe(false);
    }
    expect(req.request.headers.get('Authorization')).toBe('Bearer secret-token');
    req.flush({});
  });

  it('ends the session and goes to the login on a 401 of a session call', () => {
    session.start('secret-token', FUTURE_EXPIRY, portalUser());
    let status = 0;
    http.get(`${SUPPLIER_TEST_BASE}/dossier`).subscribe({ error: (e: { status: number }) => (status = e.status) });
    controller.expectOne(`${SUPPLIER_TEST_BASE}/dossier`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(status).toBe(401);
    expect(session.isAuthenticated()).toBe(false);
    expect(session.expired()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/supplier-area/login']);
  });

  it('leaves the session alone on a 401 of the public login routes (wrong code)', () => {
    session.start('secret-token', FUTURE_EXPIRY, portalUser());
    http.post(`${SUPPLIER_TEST_BASE}/auth/verify`, {}).subscribe({ error: () => undefined });
    controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/verify`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(session.isAuthenticated()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('refuses a plain HTTP supplier API request outside loopback', () => {
    const base = 'http://api.fatturafacile.eu/api/v1';
    environment.apiBaseUrl = base;
    let message = '';
    http
      .get(`${base}/supplier-self-service/dossier`)
      .subscribe({ error: (e: { error: string }) => (message = e.error) });
    controller.expectNone(`${base}/supplier-self-service/dossier`);
    expect(message).toBe('https-required');
  });
});
