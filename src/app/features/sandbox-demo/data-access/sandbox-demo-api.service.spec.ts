import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthApiService } from '@core/api/auth-api.service';
import { SandboxDemoApi } from './sandbox-demo-api.service';

const BASE = environment.apiBaseUrl;

describe('SandboxDemoApi', () => {
  let api: SandboxDemoApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthApiService, useValue: { getCsrfCookie: () => of(null) } },
      ],
    });
    api = TestBed.inject(SandboxDemoApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /demo/catalog unwraps the envelope and sends the locale', () => {
    let result: unknown;
    api.getCatalog('en').subscribe((value) => (result = value));
    const req = http.expectOne((r) => r.url === `${BASE}/demo/catalog`);
    expect(req.request.params.get('locale')).toBe('en');
    req.flush({ success: true, data: { blueprints: [], texts: {}, ttl_hours: 24, locale: 'en' } });
    expect(result).toMatchObject({ ttl_hours: 24 });
  });

  it('POST /demo/environments sends the blueprint code', () => {
    api.createEnvironment('holding-ch-it', 'it').subscribe();
    const req = http.expectOne(`${BASE}/demo/environments`);
    expect(req.request.body).toEqual({ blueprint_code: 'holding-ch-it', locale: 'it' });
    req.flush({ data: { id: 'e1', access_token: 't' } });
  });

  it('polls the status with the access token header', () => {
    api.getEnvironment('e1', 'tok', 'it').subscribe();
    const req = http.expectOne((r) => r.url === `${BASE}/demo/environments/e1`);
    expect(req.request.headers.get('X-Demo-Access-Token')).toBe('tok');
    req.flush({ data: { id: 'e1' } });
  });

  it('starts the session with the persona and the token', () => {
    api.startSession('e1', 'tok', 'CFO').subscribe();
    const req = http.expectOne(`${BASE}/demo/environments/e1/session`);
    expect(req.request.headers.get('X-Demo-Access-Token')).toBe('tok');
    expect(req.request.body).toEqual({ persona: 'CFO' });
    req.flush({ data: {} });
  });

  it('switches persona, resets and purges', () => {
    api.switchPersona('CFO').subscribe();
    http.expectOne(`${BASE}/sandbox/current/persona`).flush({ data: {} });
    api.resetCurrent().subscribe();
    http.expectOne(`${BASE}/sandbox/current/reset`).flush({ data: {} });
    let purged = false;
    api.purgeEnvironment('s1').subscribe(() => (purged = true));
    const del = http.expectOne(`${BASE}/sandbox/environments/s1`);
    expect(del.request.method).toBe('DELETE');
    del.flush({ success: true });
    expect(purged).toBe(true);
  });

  it('reads sink-hole logs with filter, page and meta', () => {
    let result: { meta: { total: number } } | undefined;
    api.getCurrentSinkholeLogs({ channel: 'email', page: 2, perPage: 10 }).subscribe((v) => (result = v));
    const req = http.expectOne((r) => r.url === `${BASE}/sandbox/current/sinkhole-logs`);
    expect(req.request.params.get('channel')).toBe('email');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('per_page')).toBe('10');
    req.flush({ data: [], meta: { total: 7 } });
    expect(result?.meta.total).toBe(7);
  });

  it('clones a tenant sandbox', () => {
    api.cloneEnvironment({ mask_pii_on_clone: true, ttl_hours: 72 }).subscribe();
    const req = http.expectOne(`${BASE}/sandbox/environments/clone`);
    expect(req.request.body).toEqual({ mask_pii_on_clone: true, ttl_hours: 72 });
    req.flush({ data: {} });
  });
});
