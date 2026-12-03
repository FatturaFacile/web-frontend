import { ANIMATION_MODULE_TYPE, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import {
  SiemAccessLog,
  SiemChainReport,
  SiemDashboard,
  SiemExportPackage,
  SiemSession,
  SiemTechnicalError,
  SiemTrace,
} from '../../../core/models/siem.model';
import {
  siemAccessLog,
  siemChain,
  siemChainReport,
  siemDashboard,
  siemError,
  siemPackage,
  siemSession,
  siemTrace,
} from '../../../../testing/siem-fixtures';
import { SiemAccessLogComponent } from './siem-access-log.component';
import { SiemComplianceDrawerComponent } from './siem-compliance-drawer.component';
import { SiemOriginMapComponent } from './siem-origin-map.component';
import { SiemSessionsComponent } from './siem-sessions.component';
import { SiemShellComponent } from './siem-shell.component';
import { SiemTechnicalLogsComponent } from './siem-technical-logs.component';
import { SiemTraceDrawerComponent } from './siem-trace-drawer.component';
import { SiemStore } from './siem.store';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';

/** Translations are API-served: the specs only need to see which key (and params) a template asks for. */
const i18n = {
  translate: (key: string, params?: Record<string, string | number>) =>
    params ? `${key} ${JSON.stringify(params)}` : key,
};

const text = (fixture: { nativeElement: unknown }): string =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';
const el = (fixture: { nativeElement: unknown }, selector: string): HTMLElement | null =>
  (fixture.nativeElement as HTMLElement).querySelector(selector);

function fakeStore(overrides: Record<string, unknown> = {}) {
  const sessions = signal<SiemSession[]>([]);
  return {
    dashboard: signal<SiemDashboard | null>(siemDashboard()),
    dashboardLoading: signal(false),
    kpis: signal(siemDashboard().kpis),
    origins: signal(siemDashboard().origins),
    sessions,
    sessionsMeta: signal(null),
    sessionFilters: signal<Record<string, unknown>>({ status: 'active' }),
    sessionsLoading: signal(false),
    revokingIds: signal<string[]>([]),
    revokingAll: signal(false),
    otherLiveSessions: signal<SiemSession[]>([]),
    accessLogs: signal<SiemAccessLog[]>([]),
    accessMeta: signal(null),
    accessFilters: signal<Record<string, unknown>>({}),
    accessLoading: signal(false),
    errors: signal<SiemTechnicalError[]>([]),
    series: signal<
      {
        bucket: string;
        http_4xx: number;
        http_5xx: number;
        slow_queries: number;
        failed_jobs: number;
      }[]
    >([]),
    errorsMeta: signal(null),
    errorFilters: signal<Record<string, unknown>>({ bucket: 'hour' }),
    errorsLoading: signal(false),
    trace: signal<SiemTrace | null>(null),
    traceLoading: signal(false),
    chain: signal<SiemChainReport | null>(null),
    chainIntact: signal<boolean | null>(null),
    verifying: signal(false),
    journal: signal([]),
    exportPackage: signal<SiemExportPackage | null>(null),
    exporting: signal(false),
    error: signal<string | null>(null),
    notice: signal<string | null>(null),
    clearFeedback: vi.fn(),
    loadDashboard: vi.fn().mockResolvedValue(undefined),
    loadSessions: vi.fn().mockResolvedValue(undefined),
    revokeSession: vi.fn().mockResolvedValue(true),
    revokeAll: vi.fn().mockResolvedValue(2),
    loadAccessLogs: vi.fn().mockResolvedValue(undefined),
    loadErrors: vi.fn().mockResolvedValue(undefined),
    openTrace: vi.fn().mockResolvedValue(undefined),
    closeTrace: vi.fn(),
    verifyChain: vi.fn().mockResolvedValue(undefined),
    loadJournal: vi.fn().mockResolvedValue(undefined),
    generateExport: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

function configure(store: ReturnType<typeof fakeStore>, scope?: 'mine' | 'tenant') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideNzDateFnsAdapter(),
      { provide: SiemStore, useValue: store },
      { provide: I18nService, useValue: i18n },
      { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
      // Only the sessions page reads its route (the scope); the others keep the real router so that their links resolve.
      ...(scope ? [{ provide: ActivatedRoute, useValue: { snapshot: { data: { scope } } } }] : []),
    ],
  });
}

describe('SiemSessionsComponent', () => {
  const current = siemSession({ id: 's-current', is_current: true });
  const phone = siemSession({
    id: 's-phone',
    client_platform: 'FlutterMobile',
    is_current: false,
    user: null,
  });
  const ended = siemSession({
    id: 's-ended',
    status: 'revoked',
    revoked_at: '2027-07-10T10:00:00Z',
  });

  function create(scope: 'mine' | 'tenant', store = fakeStore()) {
    store.sessions.set([current, phone, ended]);
    store.otherLiveSessions.set([phone]);
    configure(store, scope);
    const fixture = TestBed.createComponent(SiemSessionsComponent);
    fixture.detectChanges();
    return { fixture, store };
  }

  it('loads the sessions of the scope of the route when it opens', () => {
    const { store } = create('mine');
    expect(store.loadSessions).toHaveBeenCalledWith('mine', { status: 'active' });

    TestBed.resetTestingModule();
    const tenant = create('tenant');
    expect(tenant.store.loadSessions).toHaveBeenCalledWith('tenant', { status: 'active' });
  });

  it('shows a badge on the current session and no kill button that could end it', () => {
    const { fixture } = create('tenant');

    expect(
      el(fixture, '[data-test="session-s-current"] [data-test="current-badge"]'),
    ).not.toBeNull();
    expect((el(fixture, '[data-test="kill-s-current"]') as HTMLButtonElement).disabled).toBe(true);
    expect((el(fixture, '[data-test="kill-s-phone"]') as HTMLButtonElement).disabled).toBe(false);
    expect((el(fixture, '[data-test="kill-s-ended"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the user column and the filters to administrators only', () => {
    const own = create('mine');
    expect(el(own.fixture, '[data-test="filter-platform"]')).toBeNull();
    expect(text(own.fixture)).toContain('SIEM.SESSIONS.MINE_TITLE');

    TestBed.resetTestingModule();
    const admin = create('tenant');
    expect(el(admin.fixture, '[data-test="filter-platform"]')).not.toBeNull();
    expect(text(admin.fixture)).toContain('SIEM.COL.USER');
    expect(text(admin.fixture)).not.toContain('SIEM.SESSIONS.MINE_TITLE');
  });

  it('asks for a confirmation before disconnecting all the devices, then revokes and refreshes the KPIs', async () => {
    const { fixture, store } = create('tenant');

    (el(fixture, '[data-test="revoke-all"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('SIEM.SESSIONS.REVOKE_ALL_MESSAGE {"count":1}');
    expect(store.revokeAll).not.toHaveBeenCalled();

    await (fixture.componentInstance as unknown as { revokeAll: () => Promise<void> }).revokeAll();

    expect(store.revokeAll).toHaveBeenCalledWith('tenant');
    expect(store.loadDashboard).toHaveBeenCalled();
  });

  it('disables "disconnect all devices" when there is no other live session', () => {
    const store = fakeStore();
    store.sessions.set([current]);
    configure(store, 'mine');
    const fixture = TestBed.createComponent(SiemSessionsComponent);
    fixture.detectChanges();

    expect((el(fixture, '[data-test="revoke-all"]') as HTMLButtonElement).disabled).toBe(true);
    expect(store.loadDashboard).not.toHaveBeenCalled();
  });

  it('ends a session through the store and refreshes the KPIs of the console', async () => {
    const { fixture, store } = create('tenant');

    await (
      fixture.componentInstance as unknown as { kill: (session: SiemSession) => Promise<void> }
    ).kill(phone);

    expect(store.revokeSession).toHaveBeenCalledWith('tenant', 's-phone');
    expect(store.loadDashboard).toHaveBeenCalled();
  });

  it('shows the empty state', () => {
    const store = fakeStore();
    configure(store, 'mine');
    const fixture = TestBed.createComponent(SiemSessionsComponent);
    fixture.detectChanges();

    expect(text(fixture)).toContain('SIEM.SESSIONS.EMPTY');
  });
});

describe('SiemOriginMapComponent', () => {
  it('plots the origins and highlights the anomalous ones', () => {
    TestBed.configureTestingModule({ providers: [{ provide: I18nService, useValue: i18n }] });
    const fixture = TestBed.createComponent(SiemOriginMapComponent);
    fixture.componentRef.setInput('origins', siemDashboard().origins);
    fixture.detectChanges();

    expect(el(fixture, '[data-test="origin-dot-Zurich"]')).not.toBeNull();
    expect(el(fixture, '[data-test="origin-dot-Tokyo"]')?.getAttribute('class')).toContain(
      'map-dot-anomalous',
    );
    expect(el(fixture, '[data-test="origin-dot-Zurich"]')?.getAttribute('class')).not.toContain(
      'map-dot-anomalous',
    );
    expect(text(fixture)).toContain('SIEM.MAP.ANOMALOUS');
    expect(el(fixture, '[data-test="origin-row-0"]')?.textContent).toContain('Zurich');
  });

  it('shows the empty state without origins', () => {
    TestBed.configureTestingModule({ providers: [{ provide: I18nService, useValue: i18n }] });
    const fixture = TestBed.createComponent(SiemOriginMapComponent);
    fixture.detectChanges();

    expect(text(fixture)).toContain('SIEM.MAP.EMPTY');
    expect(el(fixture, '[data-test="origin-map"]')).toBeNull();
  });
});

describe('SiemAccessLogComponent', () => {
  it('lists the access events with the platform, the anomaly and the hash chain indicator', () => {
    const store = fakeStore();
    store.accessLogs.set([
      siemAccessLog({ id: 'ok' }),
      siemAccessLog({
        id: 'bad',
        event_type: 'ImpossibleTravelAlert',
        anomaly: 'ImpossibleTravel',
        client_platform: 'WpfDesktop',
        hash_verified: false,
      }),
    ]);
    configure(store);
    const fixture = TestBed.createComponent(SiemAccessLogComponent);
    fixture.detectChanges();

    expect(store.loadAccessLogs).toHaveBeenCalledWith({ page: 1 });
    expect(
      el(fixture, '[data-test="access-bad"] [data-test="anomaly-tag"]')?.textContent,
    ).toContain('SIEM.ANOMALY.IMPOSSIBLE_TRAVEL');
    expect(el(fixture, '[data-test="access-bad"]')?.textContent).toContain(
      'SIEM.PLATFORM.WPF_DESKTOP',
    );
    expect(el(fixture, '[data-test="hash-ok"]')?.className).toContain('hash-ok');
    expect(el(fixture, '[data-test="hash-bad"]')?.className).toContain('hash-bad');
    expect(el(fixture, '[data-test="hash-bad"]')?.textContent).toContain('SIEM.HASH.TAMPERED');
  });

  it('goes back to the first page when a filter changes', () => {
    const store = fakeStore();
    store.accessFilters.set({ page: 3 });
    configure(store);
    const fixture = TestBed.createComponent(SiemAccessLogComponent);
    fixture.detectChanges();

    (
      fixture.componentInstance as unknown as { apply: (change: object, page?: number) => void }
    ).apply({ anomalies_only: true });

    expect(store.loadAccessLogs).toHaveBeenLastCalledWith({ page: 1, anomalies_only: true });
  });
});

describe('SiemTechnicalLogsComponent', () => {
  function create(store = fakeStore()) {
    configure(store);
    const fixture = TestBed.createComponent(SiemTechnicalLogsComponent);
    fixture.detectChanges();
    return {
      fixture,
      store,
      component: fixture.componentInstance as unknown as {
        searchTrace: () => void;
        traceInput: { set: (v: string) => void };
        traceInvalid: () => boolean;
      },
    };
  }

  it('draws a slot per bucket of the trend and lists the errors', () => {
    const store = fakeStore();
    store.series.set([
      { bucket: '2027-07-10 09:00', http_4xx: 1, http_5xx: 4, slow_queries: 2, failed_jobs: 0 },
      { bucket: '2027-07-10 10:00', http_4xx: 0, http_5xx: 0, slow_queries: 0, failed_jobs: 1 },
    ]);
    store.errors.set([siemError({ id: 'e1' })]);
    const { fixture } = create(store);

    expect(fixture.nativeElement.querySelectorAll('.trend-slot')).toHaveLength(2);
    expect(el(fixture, '[data-test="error-e1"]')?.textContent).toContain('db down');
    expect(el(fixture, '[data-test="error-e1"]')?.textContent).toContain(
      'SIEM.COMPONENT.CORE_API_LARAVEL',
    );
    expect(text(fixture)).toContain('SIEM.TECH.FAILED_JOBS');
  });

  it('searches a valid trace id and opens its timeline', () => {
    const { store, component } = create();

    component.traceInput.set(' ABCDEF0123456789ABCDEF0123456789 ');
    component.searchTrace();

    expect(store.loadErrors).toHaveBeenLastCalledWith({
      bucket: 'hour',
      trace_id: 'abcdef0123456789abcdef0123456789',
      page: 1,
    });
    expect(store.openTrace).toHaveBeenCalledWith('abcdef0123456789abcdef0123456789');
    expect(component.traceInvalid()).toBe(false);
  });

  it('refuses a trace id that is not 32 hex digits', () => {
    const { store, component, fixture } = create();
    store.openTrace.mockClear();
    store.loadErrors.mockClear();

    component.traceInput.set('not-a-trace');
    component.searchTrace();
    fixture.detectChanges();

    expect(component.traceInvalid()).toBe(true);
    expect(el(fixture, '[data-test="trace-invalid"]')).not.toBeNull();
    expect(store.openTrace).not.toHaveBeenCalled();
    expect(store.loadErrors).not.toHaveBeenCalled();
  });

  it('clears the trace filter with an empty search', () => {
    const { store, component } = create();

    component.traceInput.set('');
    component.searchTrace();

    expect(store.loadErrors).toHaveBeenLastCalledWith({
      bucket: 'hour',
      trace_id: undefined,
      page: 1,
    });
  });
});

describe('SiemTraceDrawerComponent', () => {
  it('shows the span chain across the components and the sanitized stack traces', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: I18nService, useValue: i18n },
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
      ],
    });
    const fixture = TestBed.createComponent(SiemTraceDrawerComponent);
    fixture.componentRef.setInput('trace', siemTrace());
    fixture.detectChanges();

    const body = document.body.textContent ?? '';

    expect(body).toContain('abcdef0123456789abcdef0123456789');
    expect(body).toContain('SIEM.COMPONENT.ANGULAR_WEB');
    expect(body).toContain('SIEM.COMPONENT.CORE_API_LARAVEL');
    expect(body).toContain('SIEM.COMPONENT.QUEUE_WORKER');
    expect(body).toContain('#0 app.php(1): boom()');
    expect(document.querySelectorAll('[data-test^="span-"]:not([data-test="span-chain"])')).toHaveLength(3);
  });

  it('is closed without a trace and reports its closing', () => {
    TestBed.configureTestingModule({ providers: [{ provide: I18nService, useValue: i18n }] });
    const fixture = TestBed.createComponent(SiemTraceDrawerComponent);
    fixture.detectChanges();

    expect(document.querySelector('[data-test="trace-id"]')).toBeNull();
  });
});

describe('SiemShellComponent', () => {
  it('loads the dashboard and shows the five KPIs, the alerts in red', () => {
    const store = fakeStore();
    configure(store);
    const fixture = TestBed.createComponent(SiemShellComponent);
    fixture.detectChanges();

    expect(store.loadDashboard).toHaveBeenCalled();
    expect(el(fixture, '[data-test="kpi-sessions"]')?.textContent).toContain('7');
    expect(el(fixture, '[data-test="kpi-failed-logins"]')?.textContent).toContain('12');
    expect(el(fixture, '[data-test="kpi-alerts"]')?.className).toContain('kpi-alert');
    expect(el(fixture, '[data-test="kpi-alerts"]')?.textContent).toContain(
      '{"bruteForce":2,"travel":1}',
    );
    expect(el(fixture, '[data-test="kpi-http"]')?.textContent).toContain('40/5');
    expect(el(fixture, '[data-test="kpi-dlq"]')?.textContent).toContain('4');
    expect(fixture.nativeElement.querySelectorAll('nav a')).toHaveLength(3);
  });

  it('does not highlight the alerts card when there is no alert', () => {
    const store = fakeStore();
    store.kpis.set({ ...siemDashboard().kpis, security_alerts_24h: 0 });
    configure(store);
    const fixture = TestBed.createComponent(SiemShellComponent);
    fixture.detectChanges();

    expect(el(fixture, '[data-test="kpi-alerts"]')?.className).not.toContain('kpi-alert');
  });

  it('shows the error of the store and reloads on request', () => {
    const store = fakeStore();
    store.error.set('SIEM.ERROR.FORBIDDEN');
    configure(store);
    const fixture = TestBed.createComponent(SiemShellComponent);
    fixture.detectChanges();

    expect(el(fixture, '[data-test="error"]')?.textContent).toContain('SIEM.ERROR.FORBIDDEN');

    (el(fixture, '[data-test="reload"]') as HTMLButtonElement).click();

    expect(store.loadDashboard).toHaveBeenCalledTimes(2);
  });
});

describe('SiemComplianceDrawerComponent', () => {
  function create(store = fakeStore()) {
    configure(store);
    const fixture = TestBed.createComponent(SiemComplianceDrawerComponent);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return { fixture, store };
  }

  it('verifies the chains with one click and loads the journal', async () => {
    const { fixture, store } = create();

    (document.querySelector('[data-test="verify-chain"]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(store.verifyChain).toHaveBeenCalled();
    expect(store.loadJournal).toHaveBeenCalled();
  });

  it('reports an intact and a broken chain', () => {
    const store = fakeStore();
    store.chain.set(siemChainReport());
    store.chainIntact.set(true);
    const intact = create(store);
    intact.fixture.detectChanges();

    expect(document.body.textContent).toContain('SIEM.COMPLIANCE.CHAIN_INTACT');

    TestBed.resetTestingModule();
    const broken = fakeStore();
    broken.chain.set(
      siemChainReport({ access_log: siemChain({ status: 'broken', broken_at_sequence: 4 }) }),
    );
    broken.chainIntact.set(false);
    const second = create(broken);
    second.fixture.detectChanges();

    expect(document.body.textContent).toContain('SIEM.COMPLIANCE.CHAIN_BROKEN');
    expect(document.body.textContent).toContain('SIEM.COMPLIANCE.BROKEN_AT {"sequence":4}');
  });

  it('generates the package of the Italian and of the Swiss jurisdiction', async () => {
    const { fixture, store } = create();
    const component = fixture.componentInstance as unknown as {
      jurisdiction: { set: (v: string) => void };
      generate: () => Promise<void>;
    };

    await component.generate();
    expect(store.generateExport).toHaveBeenLastCalledWith(
      expect.objectContaining({ jurisdiction: 'IT', administrator_access_only: true }),
    );

    component.jurisdiction.set('CH');
    await component.generate();
    expect(store.generateExport).toHaveBeenLastCalledWith(
      expect.objectContaining({ jurisdiction: 'CH' }),
    );
  });

  it('offers the download once the package is ready', () => {
    const store = fakeStore();
    store.exportPackage.set(siemPackage());
    create(store);

    expect(document.querySelector('[data-test="export-ready"]')).not.toBeNull();
    expect(document.querySelector('[data-test="download-export"]')).not.toBeNull();
  });
});
