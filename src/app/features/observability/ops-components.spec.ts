import { ANIMATION_MODULE_TYPE, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { CorrelationRegistry } from '@core/interceptors/correlation-id.interceptor';
import {
  opsExplorer,
  opsGolden,
  opsIncident,
  opsMaintenance,
  opsRule,
  opsRunbook,
  opsSlo,
  opsStatusPage,
} from '../../../testing/observability-ops-fixtures';
import { AlertingPageComponent } from './alerting-page.component';
import { AlertingStore } from './alerting.store';
import { ExplorerPageComponent } from './explorer-page.component';
import { ExplorerStore } from './explorer.store';
import { GoldenSignalsPageComponent } from './golden-signals-page.component';
import { PublicStatusPageComponent } from './public-status-page.component';
import { SignalsStore } from './signals.store';
import { StatusPageStore } from './status-page.store';

/** Translations are API-served: the specs only need to see which key a template asks for. */
const i18n = { translate: (key: string) => key };

const text = (fixture: { nativeElement: unknown }): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' }, { provide: I18nService, useValue: i18n }],
  });
});

describe('PublicStatusPageComponent', () => {
  function fakeStore(page = opsStatusPage()) {
    return {
      page: signal(page),
      loading: signal(false),
      error: signal(false),
      loaded: signal(true),
      overall: signal(page.overall_status),
      components: signal(page.components),
      activeIncidents: signal(page.incidents.active),
      recentIncidents: signal(page.incidents.recent),
      activeMaintenance: signal(page.maintenance.active),
      upcomingMaintenance: signal(page.maintenance.upcoming),
      load: vi.fn(),
      startPolling: vi.fn(),
      stopPolling: vi.fn(),
    };
  }

  function create(store: ReturnType<typeof fakeStore>) {
    TestBed.overrideComponent(PublicStatusPageComponent, { set: { providers: [{ provide: StatusPageStore, useValue: store }] } });
    const fixture = TestBed.createComponent(PublicStatusPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('loads, polls and shows the overall status with every component and 90 bars each', () => {
    const store = fakeStore();
    const fixture = create(store);

    expect(store.load).toHaveBeenCalled();
    expect(store.startPolling).toHaveBeenCalled();
    expect(text(fixture)).toContain('OBSERVABILITY.OPS.STATUS_PAGE.OVERALL.OPERATIONAL');
    expect(fixture.nativeElement.querySelector('[data-test="component-core_api"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="component-database"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-test="component-core_api"] .uptime-bars i')).toHaveLength(90);
    expect(fixture.nativeElement.querySelector('[data-test="no-incidents"]')).not.toBeNull();
  });

  it('announces an outage, the active incident, the maintenance and the history', () => {
    const page = opsStatusPage({
      overall_status: 'outage',
      incidents: {
        active: [{ id: 'a1', title: 'Invoice sending is slow', message: 'We are on it', severity: 'critical', status: 'open', component: 'electronic_invoicing', opened_at: '2027-07-10T09:00:00Z', resolved_at: null }],
        recent: [{ id: 'p1', title: 'Earlier problem', message: null, severity: 'warning', status: 'resolved', component: 'database', opened_at: '2027-07-01T09:00:00Z', resolved_at: '2027-07-01T10:00:00Z' }],
      },
      maintenance: {
        active: [{ id: 'm1', title: 'Running upgrade', message: null, components: [], starts_at: '2027-07-10T08:00:00Z', ends_at: '2027-07-10T12:00:00Z' }],
        upcoming: [{ id: 'm2', title: 'Next upgrade', message: null, components: [], starts_at: '2027-07-20T08:00:00Z', ends_at: '2027-07-20T09:00:00Z' }],
      },
    });
    const fixture = create(fakeStore(page));

    expect(text(fixture)).toContain('OBSERVABILITY.OPS.STATUS_PAGE.OVERALL.OUTAGE');
    expect(fixture.nativeElement.querySelector('[data-test="active-incident-a1"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="active-maintenance-m1"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="upcoming-m2"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="past-incident-p1"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="no-incidents"]')).toBeNull();
  });

  it('stops polling when it is destroyed', () => {
    const store = fakeStore();
    const fixture = create(store);

    fixture.destroy();

    expect(store.stopPolling).toHaveBeenCalled();
  });
});

describe('GoldenSignalsPageComponent', () => {
  function fakeStore(data = opsGolden(), hasData = true) {
    return {
      signals: signal(data),
      slo: signal([opsSlo(), opsSlo({ component: 'database', status: 'breached', availability_percent: 98.1 })]),
      windowMinutes: signal(60),
      loading: signal(false),
      error: signal<string | null>(null),
      hasData: signal(hasData),
      current: signal(data.current),
      series: signal(data.series),
      openIncidents: signal(data.open_incidents),
      loadAll: vi.fn(),
      setWindow: vi.fn(),
      startPolling: vi.fn(),
      stopPolling: vi.fn(),
    };
  }

  function create(store: ReturnType<typeof fakeStore>) {
    TestBed.overrideComponent(GoldenSignalsPageComponent, { set: { providers: [{ provide: SignalsStore, useValue: store }] } });
    const fixture = TestBed.createComponent(GoldenSignalsPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the latency, traffic, error and saturation signals, the open incidents and the SLO rows', () => {
    const store = fakeStore();
    const fixture = create(store);

    expect(store.loadAll).toHaveBeenCalled();
    expect(store.startPolling).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('app-obs-line-chart')).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('[data-test="error-rate"]')).not.toBeNull();
    expect(text(fixture)).toContain('OBSERVABILITY.OPS.SEVERITY.CRITICAL: 2');
    expect(fixture.nativeElement.querySelector('[data-test="slo-core_api"]')).not.toBeNull();
    expect(text(fixture)).toContain('OBSERVABILITY.OPS.SLO.STATUS.BREACHED');
    expect(fixture.nativeElement.querySelector('[data-test="no-data"]')).toBeNull();
  });

  it('explains the empty state when no snapshot exists yet', () => {
    const fixture = create(fakeStore(opsGolden({ has_data: false }), false));

    expect(fixture.nativeElement.querySelector('[data-test="no-data"]')).not.toBeNull();
  });

  it('stops polling when it is destroyed', () => {
    const store = fakeStore();
    create(store).destroy();

    expect(store.stopPolling).toHaveBeenCalled();
  });
});

describe('ExplorerPageComponent', () => {
  function fakeStore(searched = false) {
    const result = opsExplorer();
    return {
      filters: signal({}),
      result: signal(searched ? result : null),
      loading: signal(false),
      error: signal<string | null>(null),
      requests: signal(searched ? result.requests : []),
      queries: signal(searched ? result.queries : []),
      logs: signal(searched ? result.logs : []),
      searched: signal(searched),
      isEmpty: signal(false),
      failedRequests: signal(1),
      search: vi.fn(),
      reset: vi.fn(),
    };
  }

  function create(store: ReturnType<typeof fakeStore>, registry = new CorrelationRegistry()) {
    TestBed.overrideComponent(ExplorerPageComponent, { set: { providers: [{ provide: ExplorerStore, useValue: store }] } });
    TestBed.overrideProvider(CorrelationRegistry, { useValue: registry });
    const fixture = TestBed.createComponent(ExplorerPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('asks for a criterion before searching', () => {
    const fixture = create(fakeStore());

    expect(fixture.nativeElement.querySelector('[data-test="hint"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="last-failure"]')).toBeNull();
  });

  it('searches with the correlation id typed by the user', async () => {
    const store = fakeStore();
    const fixture = create(store);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('[data-test="correlation"]') as HTMLInputElement;

    input.value = 'corr-id-0000001';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('[data-test="search"]') as HTMLButtonElement).click();

    expect(store.search).toHaveBeenCalledWith(expect.objectContaining({ correlation_id: 'corr-id-0000001' }));
  });

  it('offers to search the last failed call of the session', () => {
    const store = fakeStore();
    const registry = new CorrelationRegistry();
    registry.recordFailure({ correlationId: 'failed-call-0001', traceId: null, status: 500, method: 'POST', path: '/api/v1/invoices', at: '2027-07-10T10:00:00Z' });
    const fixture = create(store, registry);

    expect(text(fixture)).toContain('failed-call-0001');
    (fixture.nativeElement.querySelector('[data-test="use-last-failure"]') as HTMLButtonElement).click();

    expect(store.search).toHaveBeenCalledWith(expect.objectContaining({ correlation_id: 'failed-call-0001' }));
  });

  it('lists the requests, queries and log lines found', () => {
    const fixture = create(fakeStore(true));

    expect(fixture.nativeElement.querySelector('[data-test="request-r1"]')).not.toBeNull();
    expect(text(fixture)).toContain('corr-id-0000001');
  });
});

describe('AlertingPageComponent', () => {
  function fakeStore() {
    const runbook = opsRunbook();
    const incidents = [opsIncident(), opsIncident({ id: 'incident-2', status: 'acknowledged', runbook_id: runbook.id }), opsIncident({ id: 'incident-3', status: 'resolved' })];
    return {
      rules: signal([opsRule(), opsRule({ id: 'rule-2', name: 'Queue depth', metric: 'queue_depth' })]),
      incidents: signal(incidents),
      runbooks: signal([runbook]),
      maintenance: signal([opsMaintenance()]),
      loading: signal(false),
      saving: signal(false),
      error: signal<string | null>(null),
      activeIncidents: signal(incidents.filter((incident) => incident.status !== 'resolved')),
      runbooksById: signal(new Map([[runbook.id, runbook]])),
      loadAll: vi.fn(),
      acknowledge: vi.fn(),
      resolve: vi.fn(),
      publish: vi.fn().mockResolvedValue(true),
      saveRule: vi.fn().mockResolvedValue(true),
      toggleRule: vi.fn(),
      deleteRule: vi.fn(),
      saveRunbook: vi.fn().mockResolvedValue(true),
      deleteRunbook: vi.fn(),
      saveMaintenance: vi.fn().mockResolvedValue(true),
      deleteMaintenance: vi.fn(),
    };
  }

  function create(store: ReturnType<typeof fakeStore>) {
    TestBed.overrideComponent(AlertingPageComponent, { set: { providers: [{ provide: AlertingStore, useValue: store }] } });
    const fixture = TestBed.createComponent(AlertingPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('loads everything and lists incidents, rules, runbooks and maintenance', () => {
    const store = fakeStore();
    const fixture = create(store);
    const tabs = fixture.nativeElement.querySelectorAll('.ant-tabs-tab') as NodeListOf<HTMLElement>;

    expect(store.loadAll).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[data-test="incident-incident-1"]')).not.toBeNull();

    tabs[1]?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-test="rule-rule-1"]')).not.toBeNull();

    tabs[2]?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-test="runbook-runbook-1"]')).not.toBeNull();

    tabs[3]?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-test="maintenance-maintenance-1"]')).not.toBeNull();
  });

  it('acknowledges only open incidents, resolves active ones and never offers actions on resolved ones', () => {
    const store = fakeStore();
    const fixture = create(store);
    const row = (id: string) => fixture.nativeElement.querySelector(`[data-test="incident-${id}"]`) as HTMLElement;

    (row('incident-1').querySelector('[data-test="ack"]') as HTMLButtonElement).click();
    (row('incident-1').querySelector('[data-test="resolve"]') as HTMLButtonElement).click();

    expect(store.acknowledge).toHaveBeenCalledWith('incident-1');
    expect(store.resolve).toHaveBeenCalledWith('incident-1');
    expect(row('incident-2').querySelector('[data-test="ack"]')).toBeNull();
    expect(row('incident-2').querySelector('[data-test="open-runbook"]')).not.toBeNull();
    expect(row('incident-3').querySelector('[data-test="ack"]')).toBeNull();
    expect(row('incident-3').querySelector('[data-test="resolve"]')).toBeNull();
  });

  it('does not offer to publish an incident of a single tenant', () => {
    const store = fakeStore();
    store.incidents.set([opsIncident({ id: 'tenant-incident', tenant_id: 'tenant-1' })]);
    const fixture = create(store);

    expect(fixture.nativeElement.querySelector('[data-test="incident-tenant-incident"] [data-test="publish"]')).toBeNull();
  });

  it('deletes a rule from the list', () => {
    const store = fakeStore();
    const fixture = create(store);
    (fixture.nativeElement.querySelectorAll('.ant-tabs-tab')[1] as HTMLElement)?.click();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-test="rule-rule-1"] [data-test="delete-rule"]') as HTMLButtonElement).click();

    expect(store.deleteRule).toHaveBeenCalledWith('rule-1');
  });
});
