import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SiemApiService } from '../../../core/api/siem-api.service';
import {
  siemAccessLog,
  siemChain,
  siemChainReport,
  siemDashboard,
  siemEnvelope,
  siemError,
  siemMeta,
  siemPackage,
  siemSession,
  siemTrace,
} from '../../../../testing/siem-fixtures';
import { SiemStore } from './siem.store';

const api = {
  dashboard: vi.fn(),
  mySessions: vi.fn(),
  revokeMySession: vi.fn(),
  revokeMyDevices: vi.fn(),
  sessions: vi.fn(),
  revokeSession: vi.fn(),
  revokeAllSessions: vi.fn(),
  accessLogs: vi.fn(),
  verifyChain: vi.fn(),
  personalDataJournal: vi.fn(),
  technicalErrors: vi.fn(),
  trace: vi.fn(),
  exportPackage: vi.fn(),
};

const forbidden = () => throwError(() => new HttpErrorResponse({ status: 403 }));

function store() {
  return TestBed.inject(SiemStore);
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  TestBed.configureTestingModule({ providers: [{ provide: SiemApiService, useValue: api }] });
});

describe('SiemStore dashboard', () => {
  it('loads the KPIs and the origins of the sign-ins', async () => {
    api.dashboard.mockReturnValue(of(siemEnvelope(siemDashboard())));

    await store().loadDashboard();

    expect(store().kpis()?.active_sessions).toBe(7);
    expect(store().origins()).toHaveLength(2);
    expect(
      store()
        .anomalousOrigins()
        .map((origin) => origin.city),
    ).toEqual(['Tokyo']);
    expect(store().dashboardLoading()).toBe(false);
    expect(store().error()).toBeNull();
  });

  it('shows the forbidden message when the member lacks the permission', async () => {
    api.dashboard.mockReturnValue(forbidden());

    await store().loadDashboard();

    expect(store().kpis()).toBeNull();
    expect(store().error()).toBe('SIEM.ERROR.FORBIDDEN');
  });
});

describe('SiemStore sessions', () => {
  const current = siemSession({ id: 's-current', is_current: true });
  const phone = siemSession({ id: 's-phone', client_platform: 'FlutterMobile', is_current: false });
  const desktop = siemSession({
    id: 's-desktop',
    client_platform: 'WpfDesktop',
    user_id: 'user-2',
  });

  beforeEach(() => {
    api.mySessions.mockReturnValue(of(siemEnvelope([current, phone, desktop], siemMeta(3))));
    api.sessions.mockReturnValue(of(siemEnvelope([current, phone, desktop], siemMeta(3))));
  });

  it('loads the own devices or the sessions of the company', async () => {
    await store().loadSessions('mine');
    expect(api.mySessions).toHaveBeenCalledWith({ status: 'active' });

    await store().loadSessions('tenant', { status: 'all', client_platform: 'FlutterMobile' });

    expect(api.sessions).toHaveBeenCalledWith({ status: 'all', client_platform: 'FlutterMobile' });
    expect(store().sessions()).toHaveLength(3);
    expect(store().sessionsMeta()?.total).toBe(3);
    expect(
      store()
        .otherLiveSessions()
        .map((session) => session.id),
    ).toEqual(['s-phone', 's-desktop']);
  });

  it('marks a session revoked at once when it is ended', async () => {
    await store().loadSessions('tenant');
    api.revokeSession.mockReturnValue(
      of(
        siemEnvelope({ ...phone, status: 'revoked' as const, revoked_at: '2027-07-10T10:00:00Z' }),
      ),
    );

    const done = await store().revokeSession('tenant', 's-phone');

    expect(done).toBe(true);
    expect(
      store()
        .sessions()
        .find((session) => session.id === 's-phone')?.status,
    ).toBe('revoked');
    expect(
      store()
        .otherLiveSessions()
        .map((session) => session.id),
    ).toEqual(['s-desktop']);
    expect(store().revokingIds()).toEqual([]);
    expect(store().notice()).toBe('SIEM.NOTICE.SESSION_REVOKED');
  });

  it('ends an own session through the self-service endpoint', async () => {
    await store().loadSessions('mine');
    api.revokeMySession.mockReturnValue(of(siemEnvelope({ ...phone, status: 'revoked' as const })));

    await store().revokeSession('mine', 's-phone');

    expect(api.revokeMySession).toHaveBeenCalledWith('s-phone');
    expect(api.revokeSession).not.toHaveBeenCalled();
  });

  it('keeps the row and shows the error when the revocation fails', async () => {
    await store().loadSessions('tenant');
    api.revokeSession.mockReturnValue(forbidden());

    const done = await store().revokeSession('tenant', 's-phone');

    expect(done).toBe(false);
    expect(
      store()
        .sessions()
        .find((session) => session.id === 's-phone')?.status,
    ).toBe('active');
    expect(store().revokingIds()).toEqual([]);
    expect(store().error()).toBe('SIEM.ERROR.FORBIDDEN');
  });

  it('disconnects all the other devices and keeps the current session', async () => {
    await store().loadSessions('mine');
    api.revokeMyDevices.mockReturnValue(of(siemEnvelope({ revoked: 2 })));

    const revoked = await store().revokeAll('mine');

    expect(revoked).toBe(2);
    expect(api.revokeMyDevices).toHaveBeenCalledWith(true);
    expect(
      store()
        .sessions()
        .find((session) => session.id === 's-current')?.status,
    ).toBe('active');
    expect(store().otherLiveSessions()).toEqual([]);
    expect(store().revokingAll()).toBe(false);
    expect(store().notice()).toBe('SIEM.NOTICE.SESSIONS_REVOKED');
  });

  it('limits an administrator revocation to the chosen user', async () => {
    await store().loadSessions('tenant');
    api.revokeAllSessions.mockReturnValue(of(siemEnvelope({ revoked: 1 })));

    await store().revokeAll('tenant', 'user-2');

    expect(api.revokeAllSessions).toHaveBeenCalledWith('user-2', true);
    expect(
      store()
        .sessions()
        .find((session) => session.id === 's-desktop')?.status,
    ).toBe('revoked');
    expect(
      store()
        .sessions()
        .find((session) => session.id === 's-phone')?.status,
    ).toBe('active');
  });

  it('reports a failure of the revocation of all the devices', async () => {
    await store().loadSessions('mine');
    api.revokeMyDevices.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    expect(await store().revokeAll('mine')).toBeNull();
    expect(store().error()).toBe('SIEM.ERROR.GENERIC');
    expect(store().revokingAll()).toBe(false);
  });
});

describe('SiemStore access log, technical errors and traces', () => {
  it('searches the access log with the filters and keeps them for the paging', async () => {
    api.accessLogs.mockReturnValue(of(siemEnvelope([siemAccessLog()], siemMeta(60, 25, 2))));

    await store().loadAccessLogs({ event_type: 'LoginFailed', anomalies_only: true, page: 2 });

    expect(api.accessLogs).toHaveBeenCalledWith({
      event_type: 'LoginFailed',
      anomalies_only: true,
      page: 2,
    });
    expect(store().accessFilters().event_type).toBe('LoginFailed');
    expect(store().accessMeta()?.current_page).toBe(2);
    expect(store().accessLogs()[0].hash_verified).toBe(true);
  });

  it('loads the technical errors with their trend series', async () => {
    api.technicalErrors.mockReturnValue(
      of(
        siemEnvelope(
          {
            errors: [siemError()],
            series: [
              {
                bucket: '2027-07-10 09:00',
                http_4xx: 1,
                http_5xx: 2,
                slow_queries: 0,
                failed_jobs: 1,
              },
            ],
          },
          siemMeta(1),
        ),
      ),
    );

    await store().loadErrors({ service_component: 'CoreApiLaravel', bucket: 'hour' });

    expect(api.technicalErrors).toHaveBeenCalledWith({
      service_component: 'CoreApiLaravel',
      bucket: 'hour',
    });
    expect(store().errors()).toHaveLength(1);
    expect(store().series()[0].http_5xx).toBe(2);
  });

  it('opens and closes the trace drawer with the correlated timeline', async () => {
    api.trace.mockReturnValue(of(siemEnvelope(siemTrace())));

    const pending = store().openTrace('abcdef0123456789abcdef0123456789');
    expect(store().trace()?.trace_id).toBe('abcdef0123456789abcdef0123456789');
    expect(store().traceLoading()).toBe(true);
    await pending;

    expect(store().traceLoading()).toBe(false);
    expect(store().traceComponents()).toEqual(['AngularWeb', 'CoreApiLaravel', 'QueueWorker']);
    expect(store().trace()?.timeline).toHaveLength(3);

    store().closeTrace();

    expect(store().trace()).toBeNull();
  });

  it('knows whether the hash chains are intact', async () => {
    api.verifyChain.mockReturnValue(of(siemEnvelope(siemChainReport())));
    expect(store().chainIntact()).toBeNull();

    await store().verifyChain();
    expect(store().chainIntact()).toBe(true);

    api.verifyChain.mockReturnValue(
      of(
        siemEnvelope(
          siemChainReport({
            access_log: siemChain({
              status: 'broken',
              broken_at_sequence: 4,
              reason: 'hash_mismatch',
            }),
          }),
        ),
      ),
    );
    await store().verifyChain();

    expect(store().chainIntact()).toBe(false);
    expect(store().chain()?.access_log.broken_at_sequence).toBe(4);
  });

  it('generates the inspection package of a jurisdiction', async () => {
    api.exportPackage.mockReturnValue(of(siemEnvelope(siemPackage())));

    const pkg = await store().generateExport({
      jurisdiction: 'IT',
      administrator_access_only: true,
    });

    expect(api.exportPackage).toHaveBeenCalledWith({
      jurisdiction: 'IT',
      administrator_access_only: true,
    });
    expect(pkg?.filename).toContain('siem-it');
    expect(store().exportPackage()).toEqual(pkg);
    expect(store().exporting()).toBe(false);
    expect(store().notice()).toBe('SIEM.NOTICE.EXPORT_READY');
  });

  it('shows a failed export and clears the feedback on request', async () => {
    api.exportPackage.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422 })));

    expect(await store().generateExport({ jurisdiction: 'CH' })).toBeNull();
    expect(store().error()).toBe('SIEM.ERROR.VALIDATION');

    store().clearFeedback();

    expect(store().error()).toBeNull();
  });
});
