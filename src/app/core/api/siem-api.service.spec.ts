import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { siemEnvelope, siemPackage } from '../../../testing/siem-fixtures';
import { SiemApiService, siemParams } from './siem-api.service';

describe('SiemApiService', () => {
  let api: SiemApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SiemApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('drops the empty filters and sends booleans as 1 and 0', () => {
    const params = siemParams({ a: 'x', b: '', c: undefined, d: null, e: true, f: false, g: 0 });

    expect(params.keys().sort()).toEqual(['a', 'e', 'f', 'g']);
    expect(params.get('e')).toBe('1');
    expect(params.get('f')).toBe('0');
    expect(params.get('g')).toBe('0');
  });

  it('reads the dashboard and the sessions of the company with the filters', () => {
    api.dashboard().subscribe();
    http.expectOne((req) => req.url.endsWith('/security/dashboard')).flush(siemEnvelope({}));

    api
      .sessions({ status: 'revoked', client_platform: 'WpfDesktop', ip_address: '198.51.100.1' })
      .subscribe();
    const request = http.expectOne((req) => req.url.endsWith('/security/sessions'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('status')).toBe('revoked');
    expect(request.request.params.get('client_platform')).toBe('WpfDesktop');
    expect(request.request.params.get('ip_address')).toBe('198.51.100.1');
    request.flush(siemEnvelope([]));
  });

  it('uses the self-service endpoints for the own devices', () => {
    api.mySessions().subscribe();
    http.expectOne((req) => req.url.endsWith('/security/me/sessions')).flush(siemEnvelope([]));

    api.revokeMySession('abc').subscribe();
    const kill = http.expectOne((req) => req.url.endsWith('/security/me/sessions/abc'));
    expect(kill.request.method).toBe('DELETE');
    kill.flush(siemEnvelope({}));

    api.revokeMyDevices().subscribe();
    const all = http.expectOne((req) => req.url.endsWith('/security/me/sessions/revoke-all'));
    expect(all.request.method).toBe('POST');
    expect(all.request.body).toEqual({ except_current: true });
    all.flush(siemEnvelope({ revoked: 0 }));
  });

  it('ends one session or every session of a user as an administrator', () => {
    api.revokeSession('abc').subscribe();
    const kill = http.expectOne((req) => req.url.endsWith('/security/sessions/abc'));
    expect(kill.request.method).toBe('DELETE');
    kill.flush(siemEnvelope({}));

    api.revokeAllSessions('user-1', false).subscribe();
    const all = http.expectOne((req) => req.url.endsWith('/security/sessions/revoke-all'));
    expect(all.request.body).toEqual({ user_id: 'user-1', except_current: false });
    all.flush(siemEnvelope({ revoked: 1 }));

    api.revokeAllSessions().subscribe();
    const tenant = http.expectOne((req) => req.url.endsWith('/security/sessions/revoke-all'));
    expect(tenant.request.body).toEqual({ except_current: true });
    tenant.flush(siemEnvelope({ revoked: 0 }));
  });

  it('searches the access log and verifies the chain', () => {
    api.accessLogs({ anomalies_only: true, event_type: 'LoginFailed', page: 3 }).subscribe();
    const logs = http.expectOne((req) => req.url.endsWith('/security/access-logs'));
    expect(logs.request.params.get('anomalies_only')).toBe('1');
    expect(logs.request.params.get('event_type')).toBe('LoginFailed');
    expect(logs.request.params.get('page')).toBe('3');
    logs.flush(siemEnvelope([]));

    api.verifyChain().subscribe();
    http
      .expectOne((req) => req.url.endsWith('/security/access-logs/verify-chain'))
      .flush(siemEnvelope({}));

    api.personalDataJournal(2).subscribe();
    const journal = http.expectOne((req) => req.url.endsWith('/security/personal-data-journal'));
    expect(journal.request.params.get('page')).toBe('2');
    journal.flush(siemEnvelope([]));
  });

  it('searches the technical errors and opens a trace', () => {
    api
      .technicalErrors({
        trace_id: 'abc',
        service_component: 'QueueWorker',
        severity: 'Critical',
        bucket: 'day',
      })
      .subscribe();
    const errors = http.expectOne((req) => req.url.endsWith('/security/technical-errors'));
    expect(errors.request.params.get('trace_id')).toBe('abc');
    expect(errors.request.params.get('service_component')).toBe('QueueWorker');
    expect(errors.request.params.get('bucket')).toBe('day');
    errors.flush(siemEnvelope({ errors: [], series: [] }));

    api.trace('abcdef0123456789abcdef0123456789').subscribe();
    http
      .expectOne((req) =>
        req.url.endsWith('/security/technical-errors/trace/abcdef0123456789abcdef0123456789'),
      )
      .flush(siemEnvelope({}));
  });

  it('asks for the signed inspection package', () => {
    api.exportPackage({ jurisdiction: 'CH', from: '2027-01-01' }).subscribe();
    const request = http.expectOne((req) => req.url.endsWith('/security/compliance-exports'));

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ jurisdiction: 'CH', from: '2027-01-01' });
    request.flush(siemEnvelope(siemPackage()));
  });
});
