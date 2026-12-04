import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ObservabilityOpsApiService } from '../../core/api/observability-ops-api.service';
import { obsEnvelope } from '../../../testing/observability-fixtures';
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
import { AlertingStore } from './alerting.store';
import { ExplorerStore } from './explorer.store';
import { SIGNALS_POLL_MS, SignalsStore } from './signals.store';
import { STATUS_PAGE_POLL_MS, StatusPageStore } from './status-page.store';

const api = {
  goldenSignals: vi.fn(),
  explore: vi.fn(),
  sloReport: vi.fn(),
  saveSlo: vi.fn(),
  alertRules: vi.fn(),
  createAlertRule: vi.fn(),
  updateAlertRule: vi.fn(),
  deleteAlertRule: vi.fn(),
  incidents: vi.fn(),
  acknowledgeIncident: vi.fn(),
  resolveIncident: vi.fn(),
  publishIncident: vi.fn(),
  runbooks: vi.fn(),
  createRunbook: vi.fn(),
  updateRunbook: vi.fn(),
  deleteRunbook: vi.fn(),
  maintenanceWindows: vi.fn(),
  createMaintenance: vi.fn(),
  updateMaintenance: vi.fn(),
  deleteMaintenance: vi.fn(),
  publicStatus: vi.fn(),
};

const forbidden = () => throwError(() => new HttpErrorResponse({ status: 403 }));
const serverError = () => throwError(() => new HttpErrorResponse({ status: 500 }));

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  TestBed.configureTestingModule({
    providers: [SignalsStore, ExplorerStore, AlertingStore, StatusPageStore, { provide: ObservabilityOpsApiService, useValue: api }],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SignalsStore', () => {
  it('loads the golden signals and the SLO report and derives the counters', async () => {
    api.goldenSignals.mockReturnValue(of(obsEnvelope(opsGolden())));
    api.sloReport.mockReturnValue(of(obsEnvelope([opsSlo(), opsSlo({ component: 'database', status: 'breached' }), opsSlo({ component: 'authentication', status: 'at_risk' })])));
    const store = TestBed.inject(SignalsStore);

    await store.loadAll();

    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
    expect(store.hasData()).toBe(true);
    expect(store.current()?.p95_ms).toBe(420);
    expect(store.series()).toHaveLength(2);
    expect(store.openIncidents().critical).toBe(2);
    expect(store.breachedSlos()).toBe(1);
    expect(store.atRiskSlos()).toBe(1);
  });

  it('reloads the signals of the window the user picks', async () => {
    api.goldenSignals.mockReturnValue(of(obsEnvelope(opsGolden({ window_minutes: 360 }))));
    api.sloReport.mockReturnValue(of(obsEnvelope([])));
    const store = TestBed.inject(SignalsStore);

    await store.setWindow(360);

    expect(store.windowMinutes()).toBe(360);
    expect(api.goldenSignals).toHaveBeenCalledWith(360);
  });

  it('shows the forbidden key to a user who is not a platform administrator', async () => {
    api.goldenSignals.mockReturnValue(forbidden());
    api.sloReport.mockReturnValue(forbidden());
    const store = TestBed.inject(SignalsStore);

    await store.loadAll();

    expect(store.error()).toBe('OBSERVABILITY.ERROR.FORBIDDEN');
    expect(store.hasData()).toBe(false);
  });

  it('polls the signals until it is stopped, once even if started twice', async () => {
    vi.useFakeTimers();
    api.goldenSignals.mockReturnValue(of(obsEnvelope(opsGolden())));
    const store = TestBed.inject(SignalsStore);

    store.startPolling();
    store.startPolling();
    await vi.advanceTimersByTimeAsync(SIGNALS_POLL_MS * 2);

    expect(api.goldenSignals).toHaveBeenCalledTimes(2);
    expect(store.polling()).toBe(true);

    store.stopPolling();
    await vi.advanceTimersByTimeAsync(SIGNALS_POLL_MS * 2);

    expect(api.goldenSignals).toHaveBeenCalledTimes(2);
    expect(store.polling()).toBe(false);
  });

  it('replaces the SLO report of the saved component only', async () => {
    api.goldenSignals.mockReturnValue(of(obsEnvelope(opsGolden())));
    api.sloReport.mockReturnValue(of(obsEnvelope([opsSlo(), opsSlo({ component: 'database' })])));
    api.saveSlo.mockReturnValue(of(obsEnvelope(opsSlo({ status: 'breached' }))));
    const store = TestBed.inject(SignalsStore);
    await store.loadAll();

    const saved = await store.saveSlo('core_api', { availability_target: 99.99, latency_target_ms: 300, latency_compliance_target: 99, window_days: 7 });

    expect(saved).toBe(true);
    expect(store.slo().find((report) => report.component === 'core_api')?.status).toBe('breached');
    expect(store.slo().find((report) => report.component === 'database')?.status).toBe('meeting');
  });

  it('keeps the report and reports the error when saving an SLO fails', async () => {
    api.saveSlo.mockReturnValue(serverError());
    const store = TestBed.inject(SignalsStore);

    expect(await store.saveSlo('core_api', { availability_target: 99, latency_target_ms: 1, latency_compliance_target: 99, window_days: 1 })).toBe(false);
    expect(store.error()).toBe('OBSERVABILITY.ERROR.GENERIC');
    expect(store.saving()).toBe(false);
  });
});

describe('ExplorerStore', () => {
  it('searches with the cleaned filters and exposes the three result sets', async () => {
    api.explore.mockReturnValue(of(obsEnvelope(opsExplorer())));
    const store = TestBed.inject(ExplorerStore);

    await store.search({ correlation_id: ' corr-id-0000001 '.trim(), trace_id: '', status: undefined });

    expect(api.explore).toHaveBeenCalledWith({ correlation_id: 'corr-id-0000001' });
    expect(store.requests()).toHaveLength(2);
    expect(store.queries()).toHaveLength(1);
    expect(store.logs()).toHaveLength(1);
    expect(store.failedRequests()).toBe(1);
    expect(store.searched()).toBe(true);
    expect(store.isEmpty()).toBe(false);
  });

  it('does not call the API without a criterion', async () => {
    const store = TestBed.inject(ExplorerStore);

    await store.search({ correlation_id: '   ', route: '' });

    expect(api.explore).not.toHaveBeenCalled();
    expect(store.searched()).toBe(false);
  });

  it('knows when a search found nothing', async () => {
    api.explore.mockReturnValue(of(obsEnvelope({ requests: [], queries: [], logs: [] })));
    const store = TestBed.inject(ExplorerStore);

    await store.search({ tenant_id: 'tenant-1' });

    expect(store.isEmpty()).toBe(true);
  });

  it('clears the result and reports the error key when the search fails', async () => {
    api.explore.mockReturnValue(forbidden());
    const store = TestBed.inject(ExplorerStore);

    await store.search({ tenant_id: 'tenant-1' });

    expect(store.error()).toBe('OBSERVABILITY.ERROR.FORBIDDEN');
    expect(store.result()).toBeNull();
    expect(store.loading()).toBe(false);

    store.reset();
    expect(store.filters()).toEqual({});
  });
});

describe('AlertingStore', () => {
  function loadedStore() {
    api.alertRules.mockReturnValue(of(obsEnvelope([opsRule(), opsRule({ id: 'rule-2', enabled: false })])));
    api.incidents.mockReturnValue(
      of(obsEnvelope([opsIncident(), opsIncident({ id: 'i2', severity: 'warning' }), opsIncident({ id: 'i3', status: 'resolved' })])),
    );
    api.runbooks.mockReturnValue(of(obsEnvelope([opsRunbook()])));
    api.maintenanceWindows.mockReturnValue(of(obsEnvelope([opsMaintenance()])));
    return TestBed.inject(AlertingStore);
  }

  it('loads the four lists and derives the incident views', async () => {
    const store = loadedStore();

    await store.loadAll();

    expect(store.rules()).toHaveLength(2);
    expect(store.enabledRules()).toBe(1);
    expect(store.activeIncidents()).toHaveLength(2);
    expect(store.resolvedIncidents()).toHaveLength(1);
    expect(store.criticalCount()).toBe(1);
    expect(store.runbooksById().get('runbook-1')?.title).toBe('API error spike');
    expect(store.maintenance()).toHaveLength(1);
    expect(store.loading()).toBe(false);
  });

  it('reports the error key when a list cannot be loaded', async () => {
    api.alertRules.mockReturnValue(forbidden());
    api.incidents.mockReturnValue(of(obsEnvelope([])));
    api.runbooks.mockReturnValue(of(obsEnvelope([])));
    api.maintenanceWindows.mockReturnValue(of(obsEnvelope([])));
    const store = TestBed.inject(AlertingStore);

    await store.loadAll();

    expect(store.error()).toBe('OBSERVABILITY.ERROR.FORBIDDEN');
    expect(store.loading()).toBe(false);
  });

  it('creates a rule when there is no id and updates it otherwise, then refreshes the rules', async () => {
    const store = loadedStore();
    api.createAlertRule.mockReturnValue(of(obsEnvelope(opsRule())));
    api.updateAlertRule.mockReturnValue(of(obsEnvelope(opsRule())));
    const { id, open_incidents, last_evaluated_at, last_triggered_at, ...input } = opsRule();
    void id; void open_incidents; void last_evaluated_at; void last_triggered_at;

    expect(await store.saveRule(null, input)).toBe(true);
    expect(await store.saveRule('rule-1', input)).toBe(true);

    expect(api.createAlertRule).toHaveBeenCalledTimes(1);
    expect(api.updateAlertRule).toHaveBeenCalledWith('rule-1', input);
    expect(api.alertRules).toHaveBeenCalledTimes(2);
  });

  it('keeps the dialog open (returns false) and shows the error when saving a rule fails', async () => {
    const store = loadedStore();
    api.createAlertRule.mockReturnValue(serverError());
    const { id, open_incidents, last_evaluated_at, last_triggered_at, ...input } = opsRule();
    void id; void open_incidents; void last_evaluated_at; void last_triggered_at;

    expect(await store.saveRule(null, input)).toBe(false);
    expect(store.error()).toBe('OBSERVABILITY.ERROR.GENERIC');
    expect(store.saving()).toBe(false);
  });

  it('toggles a rule without losing its settings', async () => {
    const store = loadedStore();
    api.updateAlertRule.mockReturnValue(of(obsEnvelope(opsRule({ enabled: false }))));

    await store.toggleRule(opsRule(), false);

    const [id, body] = api.updateAlertRule.mock.calls[0];
    expect(id).toBe('rule-1');
    expect(body.enabled).toBe(false);
    expect(body.threshold).toBe(800);
    expect(body).not.toHaveProperty('open_incidents');
  });

  it('refreshes rules and incidents after deleting a rule, and after resolving an incident', async () => {
    const store = loadedStore();
    api.deleteAlertRule.mockReturnValue(of(obsEnvelope(null)));
    api.resolveIncident.mockReturnValue(of(obsEnvelope(null)));
    api.acknowledgeIncident.mockReturnValue(of(obsEnvelope(null)));

    await store.deleteRule('rule-1');
    expect(api.alertRules).toHaveBeenCalledTimes(1);
    expect(api.incidents).toHaveBeenCalledTimes(1);

    await store.acknowledge('incident-1');
    await store.resolve('incident-1');
    expect(api.acknowledgeIncident).toHaveBeenCalledWith('incident-1');
    expect(api.resolveIncident).toHaveBeenCalledWith('incident-1');
    expect(api.incidents).toHaveBeenCalledTimes(3);
  });

  it('publishes an incident with the public wording', async () => {
    const store = loadedStore();
    api.publishIncident.mockReturnValue(of(obsEnvelope([opsIncident({ is_public: true })])));

    await store.publish('incident-1', { public: true, title: 'Slow invoicing', message: 'Investigating' });

    expect(api.publishIncident).toHaveBeenCalledWith('incident-1', { public: true, title: 'Slow invoicing', message: 'Investigating' });
  });

  it('manages runbooks and maintenance windows', async () => {
    const store = loadedStore();
    api.createRunbook.mockReturnValue(of(obsEnvelope(opsRunbook())));
    api.updateRunbook.mockReturnValue(of(obsEnvelope(opsRunbook())));
    api.deleteRunbook.mockReturnValue(of(obsEnvelope(null)));
    api.createMaintenance.mockReturnValue(of(obsEnvelope(opsMaintenance())));
    api.updateMaintenance.mockReturnValue(of(obsEnvelope(opsMaintenance())));
    api.deleteMaintenance.mockReturnValue(of(obsEnvelope(null)));

    await store.saveRunbook(null, { title: 'A', steps: [{ title: 'one' }] });
    await store.saveRunbook('runbook-1', { title: 'B', steps: [{ title: 'one' }] });
    await store.deleteRunbook('runbook-1');
    await store.saveMaintenance(null, { title: 'M', message: null, components: [], starts_at: 'a', ends_at: 'b' });
    await store.saveMaintenance('maintenance-1', { title: 'M2', message: null, components: [], starts_at: 'a', ends_at: 'b' });
    await store.deleteMaintenance('maintenance-1');

    expect(api.createRunbook).toHaveBeenCalledTimes(1);
    expect(api.updateRunbook).toHaveBeenCalledTimes(1);
    expect(api.deleteRunbook).toHaveBeenCalledWith('runbook-1');
    expect(api.createMaintenance).toHaveBeenCalledTimes(1);
    expect(api.updateMaintenance).toHaveBeenCalledTimes(1);
    expect(api.deleteMaintenance).toHaveBeenCalledWith('maintenance-1');
    expect(store.error()).toBeNull();
  });
});

describe('StatusPageStore', () => {
  it('loads the public page and derives the views', async () => {
    api.publicStatus.mockReturnValue(
      of(
        obsEnvelope(
          opsStatusPage({
            overall_status: 'degraded',
            incidents: { active: [{ id: 'a', title: 'Slow', message: null, severity: 'warning', status: 'open', component: 'database', opened_at: 'x', resolved_at: null }], recent: [] },
            maintenance: { active: [], upcoming: [{ id: 'm', title: 'Upgrade', message: null, components: [], starts_at: 'x', ends_at: 'y' }] },
          }),
        ),
      ),
    );
    const store = TestBed.inject(StatusPageStore);

    await store.load();

    expect(store.loaded()).toBe(true);
    expect(store.overall()).toBe('degraded');
    expect(store.components()).toHaveLength(2);
    expect(store.activeIncidents()).toHaveLength(1);
    expect(store.upcomingMaintenance()).toHaveLength(1);
    expect(store.error()).toBe(false);
  });

  it('keeps the last good page when a refresh fails', async () => {
    api.publicStatus.mockReturnValueOnce(of(obsEnvelope(opsStatusPage()))).mockReturnValueOnce(serverError());
    const store = TestBed.inject(StatusPageStore);

    await store.load();
    await store.load();

    expect(store.loaded()).toBe(true);
    expect(store.error()).toBe(true);
  });

  it('shows the unavailable state when the very first load fails', async () => {
    api.publicStatus.mockReturnValue(serverError());
    const store = TestBed.inject(StatusPageStore);

    await store.load();

    expect(store.loaded()).toBe(false);
    expect(store.error()).toBe(true);
    expect(store.overall()).toBe('operational');
  });

  it('refreshes every minute until stopped', async () => {
    vi.useFakeTimers();
    api.publicStatus.mockReturnValue(of(obsEnvelope(opsStatusPage())));
    const store = TestBed.inject(StatusPageStore);

    store.startPolling();
    store.startPolling();
    await vi.advanceTimersByTimeAsync(STATUS_PAGE_POLL_MS * 2);
    expect(api.publicStatus).toHaveBeenCalledTimes(2);

    store.stopPolling();
    await vi.advanceTimersByTimeAsync(STATUS_PAGE_POLL_MS * 2);
    expect(api.publicStatus).toHaveBeenCalledTimes(2);
  });
});
