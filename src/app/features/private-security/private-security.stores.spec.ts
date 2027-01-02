import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { PrivateSecurityApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PsAlarmsStore,
  PsBillingStore,
  PsContractsStore,
  PsGuardsStore,
  PsLookupStore,
  PsOperationsStore,
  PsPatrolsStore,
  PsShiftsStore,
} from './private-security.stores';
import { addDays, isoDate } from './private-security.util';

const refused = (code: string) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail: 'Refused' } }));

const envelope = <T>(data: T, meta?: Record<string, number>) =>
  of({ success: true, message: '', data, meta });

const plusDays = (day: string, days: number): string =>
  isoDate(addDays(new Date(`${day}T00:00:00`), days));

describe('private security stores', () => {
  const guard = { id: 'g1', is_active: true, compliance_level: 'blocked' };
  const secondGuard = { id: 'g2', is_active: false, compliance_level: 'expiring_soon' };
  const alarm = { id: 'a1', intervention_closed_at: null, sla_met: false };

  const createApi = () => ({
    listGuards: vi.fn(() => envelope([guard, secondGuard])),
    listSites: vi.fn(() => envelope([{ id: 's1', is_active: true }])),
    listTours: vi.fn(() => envelope([{ id: 't1' }])),
    listContracts: vi.fn(() =>
      envelope([
        { id: 'c1', status: 'active' },
        { id: 'c2', status: 'terminated' },
      ]),
    ),
    getDashboard: vi.fn(() =>
      envelope({
        kpis: { guards: 2 },
        open_alerts: [
          { id: 'al1', severity: 'critical' },
          { id: 'al2', severity: 'warning' },
        ],
        active_shifts: [{ id: 'sh1' }],
      }),
    ),
    acknowledgeAlert: vi.fn(() => envelope({})),
    acknowledgeManDown: vi.fn(() => envelope({ id: 'sh1', man_down_alert_active: false })),
    getComplianceMatrix: vi.fn(() => envelope([{ guard_id: 'g1' }])),
    getGuard: vi.fn(() => envelope(guard)),
    saveGuard: vi.fn(() => envelope(guard)),
    deleteGuard: vi.fn(() => of(undefined)),
    saveLicense: vi.fn(() => envelope({})),
    deleteLicense: vi.fn(() => of(undefined)),
    listShifts: vi.fn(() => envelope([{ id: 'sh1', man_down_alert_active: true }])),
    saveShift: vi.fn(() => envelope({ id: 'sh2' })),
    deleteShift: vi.fn(() => of(undefined)),
    changeShiftStatus: vi.fn(() => envelope({ id: 'sh1', man_down_alert_active: true })),
    triggerManDown: vi.fn(() => envelope({ id: 'sh3', man_down_alert_active: true })),
    checkEligibility: vi.fn(() => envelope({ eligible: true })),
    listScans: vi.fn(() =>
      envelope([
        { id: 'sc1', scan_status: 'ok' },
        { id: 'sc2', scan_status: 'missed' },
      ]),
    ),
    saveTour: vi.fn(() => envelope({ id: 't1' })),
    deleteTour: vi.fn(() => of(undefined)),
    getPatrolProgress: vi.fn(() => envelope([{ tour_id: 't1' }])),
    evaluateMissedCheckpoints: vi.fn(() => envelope([{ id: 'sc2' }], { missed: 3 })),
    listAlarms: vi.fn(() => envelope([alarm])),
    getAlarm: vi.fn(() => envelope(alarm)),
    saveAlarm: vi.fn(() => envelope({ ...alarm, id: 'a2' })),
    dispatchAlarm: vi.fn(() => envelope(alarm)),
    arriveAlarm: vi.fn(() => envelope(alarm)),
    closeAlarm: vi.fn(() => envelope({ ...alarm, intervention_closed_at: 'closed' })),
    signAlarm: vi.fn(() => envelope(alarm)),
    saveContract: vi.fn(() => envelope({ id: 'c3', status: 'draft' })),
    deleteContract: vi.fn(() => of(undefined)),
    saveSite: vi.fn(() => envelope({ id: 's2', is_active: true })),
    previewBilling: vi.fn(() =>
      envelope({
        contracts: [
          { contract_id: 'c1', status: 'ready' },
          { contract_id: 'c2', status: 'billed' },
        ],
      }),
    ),
    generateBilling: vi.fn(() => envelope({ contracts: [] })),
  });

  let api: ReturnType<typeof createApi>;

  beforeEach(() => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        PsOperationsStore,
        PsGuardsStore,
        PsShiftsStore,
        PsPatrolsStore,
        PsAlarmsStore,
        PsContractsStore,
        PsBillingStore,
        { provide: PrivateSecurityApiService, useValue: api },
      ],
    });
  });

  describe('lookups', () => {
    it('loads the selects once and offers only the active entries', async () => {
      const store = TestBed.inject(PsLookupStore);

      await store.load();
      await store.load();

      expect(api.listGuards).toHaveBeenCalledTimes(1);
      expect(store.activeGuards().map((item) => item.id)).toEqual(['g1']);
      expect(store.activeSites().length).toBe(1);
      expect(store.activeContracts().map((item) => item.id)).toEqual(['c1']);
    });

    it('empties the selects and tries again later when a request fails', async () => {
      api.listSites.mockReturnValueOnce(refused('forbidden'));
      const store = TestBed.inject(PsLookupStore);

      await store.load();
      expect(store.loaded()).toBe(false);
      expect(store.guards()).toEqual([]);

      await store.load();
      expect(store.loaded()).toBe(true);
    });
  });

  it('refreshes the operations room after an acknowledgement', async () => {
    const store = TestBed.inject(PsOperationsStore);
    expect(store.kpis()).toBeNull();
    expect(store.alerts()).toEqual([]);

    await store.load();
    expect(store.criticalAlerts().map((item) => item.id)).toEqual(['al1']);
    expect(store.activeShifts().length).toBe(1);

    expect((await store.acknowledgeAlert({ id: 'al1' } as never, 'seen')).ok).toBe(true);
    expect((await store.acknowledgeManDown('sh1', null)).ok).toBe(true);
    expect(api.getDashboard).toHaveBeenCalledTimes(3);

    api.acknowledgeAlert.mockReturnValueOnce(refused('closed'));
    expect((await store.acknowledgeAlert({ id: 'al1' } as never, null)).code).toBe('closed');
    api.acknowledgeManDown.mockReturnValueOnce(refused('closed'));
    expect((await store.acknowledgeManDown('sh1', null)).ok).toBe(false);
    expect(api.getDashboard).toHaveBeenCalledTimes(3);

    api.getDashboard.mockReturnValueOnce(refused('down'));
    await store.load(true);
    expect(store.error()?.message).toBe('Refused');
  });

  describe('guards', () => {
    it('lists the guards and splits them by compliance level', async () => {
      const store = TestBed.inject(PsGuardsStore);

      await store.load();
      await store.loadMatrix();

      expect(store.blocked().map((item) => item.id)).toEqual(['g1']);
      expect(store.expiringSoon().map((item) => item.id)).toEqual(['g2']);
      expect(store.matrix().length).toBe(1);

      api.listGuards.mockReturnValueOnce(refused('down'));
      api.getComplianceMatrix.mockReturnValueOnce(refused('down'));
      await store.load();
      await store.loadMatrix();
      expect(store.guards()).toEqual([]);
      expect(store.matrix()).toEqual([]);
    });

    it('selects a guard and keeps it in step with its licences', async () => {
      const store = TestBed.inject(PsGuardsStore);

      expect((await store.saveLicense('g1', {} as never)).ok).toBe(true);
      expect(api.getGuard).not.toHaveBeenCalled();

      await store.select('g1');
      expect(store.selected()?.id).toBe('g1');
      expect((await store.saveLicense('g1', {} as never, 'lic1')).ok).toBe(true);
      expect((await store.deleteLicense('g1', 'lic1')).ok).toBe(true);
      expect(api.getGuard).toHaveBeenCalledTimes(3);

      await store.select(null);
      expect(store.selected()).toBeNull();

      api.getGuard.mockReturnValueOnce(refused('missing'));
      await store.select('g9');
      expect(store.error()?.code).toBe('missing');
    });

    it('saves and deletes a guard', async () => {
      const store = TestBed.inject(PsGuardsStore);

      expect((await store.saveGuard({} as never)).ok).toBe(true);
      expect(store.guards().map((item) => item.id)).toEqual(['g1']);
      expect((await store.deleteGuard('g1')).ok).toBe(true);
      expect(store.guards()).toEqual([]);

      api.saveGuard.mockReturnValueOnce(refused('duplicate'));
      expect((await store.saveGuard({} as never, 'g1')).code).toBe('duplicate');
    });
  });

  describe('shifts', () => {
    it('reads one week at a time with the chosen filters', async () => {
      const store = TestBed.inject(PsShiftsStore);
      const monday = store.weekStart();

      await store.moveWeek(1);
      expect(store.weekStart()).toBe(plusDays(monday, 7));
      expect(store.weekEnd()).toBe(plusDays(monday, 13));

      await store.setFilters('g1', 's1');
      expect(api.listShifts).toHaveBeenLastCalledWith({
        from: plusDays(monday, 7),
        to: plusDays(monday, 13),
        guard_id: 'g1',
        site_id: 's1',
        per_page: 200,
      });
      expect(store.manDown().length).toBe(1);

      api.listShifts.mockReturnValueOnce(refused('down'));
      await store.load();
      expect(store.shifts()).toEqual([]);
      expect(store.error()?.ok).toBe(false);
    });

    it('writes the shifts of the week', async () => {
      const store = TestBed.inject(PsShiftsStore);
      await store.load();

      expect((await store.saveShift({} as never)).ok).toBe(true);
      expect((await store.changeStatus('sh1', 'completed' as never, null)).ok).toBe(true);
      expect((await store.triggerManDown('sh3')).ok).toBe(true);
      expect(store.shifts().map((item) => item.id)).toEqual(['sh3', 'sh1']);
      expect((await store.acknowledgeManDown('sh1', 'ok')).ok).toBe(true);
      expect(store.manDown().map((item) => item.id)).toEqual(['sh3']);
      expect((await store.deleteShift('sh3')).ok).toBe(true);
      expect(store.shifts().map((item) => item.id)).toEqual(['sh1']);

      api.saveShift.mockReturnValueOnce(refused('shift_overlap'));
      expect((await store.saveShift({} as never, 'sh1')).code).toBe('shift_overlap');
    });

    it('answers null when the eligibility cannot be checked', async () => {
      const store = TestBed.inject(PsShiftsStore);

      expect(await store.checkEligibility('g1', {} as never)).not.toBeNull();
      api.checkEligibility.mockReturnValueOnce(refused('down'));
      expect(await store.checkEligibility('g1', {} as never)).toBeNull();
    });
  });

  describe('patrols', () => {
    it('flags the anomalous scans', async () => {
      const store = TestBed.inject(PsPatrolsStore);

      await store.loadTours();
      await store.loadScans();

      expect(store.tours().length).toBe(1);
      expect(store.anomalies().map((item) => item.id)).toEqual(['sc2']);

      api.listTours.mockReturnValueOnce(refused('down'));
      api.listScans.mockReturnValueOnce(refused('down'));
      await store.loadTours();
      await store.loadScans();
      expect(store.tours()).toEqual([]);
      expect(store.scans()).toEqual([]);
    });

    it('saves and deletes the tours', async () => {
      const store = TestBed.inject(PsPatrolsStore);

      expect((await store.saveTour({} as never)).ok).toBe(true);
      expect((await store.deleteTour('t1')).ok).toBe(true);
      expect(store.tours()).toEqual([]);

      api.deleteTour.mockReturnValueOnce(refused('in_use'));
      expect((await store.deleteTour('t1')).code).toBe('in_use');
    });

    it('reads the progress of a shift and counts the missed checkpoints', async () => {
      const store = TestBed.inject(PsPatrolsStore);

      await store.loadProgress('sh1');
      expect(store.progress().length).toBe(1);
      await store.loadProgress(null);
      expect(store.progress()).toEqual([]);
      api.getPatrolProgress.mockReturnValueOnce(refused('down'));
      await store.loadProgress('sh1');
      expect(store.progress()).toEqual([]);

      expect((await store.evaluateMissed()).missed).toBe(3);
      api.evaluateMissedCheckpoints.mockReturnValueOnce(envelope([{ id: 'sc2' }]));
      expect((await store.evaluateMissed()).missed).toBe(1);
      api.evaluateMissedCheckpoints.mockReturnValueOnce(refused('down'));
      expect((await store.evaluateMissed()).outcome.ok).toBe(false);
    });
  });

  it('follows an alarm intervention from the report to the signature', async () => {
    const store = TestBed.inject(PsAlarmsStore);
    await store.load();
    expect(store.open().length).toBe(1);
    expect(store.breached().length).toBe(1);

    await store.select('a1');
    expect(store.selected()?.id).toBe('a1');
    expect((await store.dispatch('a1', 'g1', null, null)).ok).toBe(true);
    expect((await store.arrive('a1', null)).ok).toBe(true);
    expect((await store.close('a1', {} as never)).ok).toBe(true);
    expect(store.open()).toEqual([]);
    expect((await store.sign('a1', 'data', 'Guard')).ok).toBe(true);
    expect((await store.saveAlarm({} as never)).ok).toBe(true);
    expect(store.selected()?.id).toBe('a2');

    api.closeAlarm.mockReturnValueOnce(refused('already_closed'));
    expect((await store.close('a1', {} as never)).code).toBe('already_closed');

    await store.select(null);
    expect(store.selected()).toBeNull();
    api.getAlarm.mockReturnValueOnce(refused('missing'));
    await store.select('a9');
    expect(store.error()?.code).toBe('missing');
    api.listAlarms.mockReturnValueOnce(refused('down'));
    await store.load();
    expect(store.alarms()).toEqual([]);
  });

  it('maintains the contracts and their sites', async () => {
    const store = TestBed.inject(PsContractsStore);
    await store.load();

    expect((await store.saveContract({} as never)).ok).toBe(true);
    expect(store.contracts().map((item) => item.id)).toEqual(['c3', 'c1', 'c2']);
    expect((await store.deleteContract('c3')).ok).toBe(true);
    expect((await store.saveSite({} as never)).ok).toBe(true);
    expect(store.sites().map((item) => item.id)).toEqual(['s2', 's1']);

    api.deleteContract.mockReturnValueOnce(refused('billed'));
    expect((await store.deleteContract('c1')).code).toBe('billed');

    api.listSites.mockReturnValueOnce(refused('down'));
    await store.load();
    expect(store.contracts()).toEqual([]);
    expect(store.error()?.ok).toBe(false);
  });

  it('previews and generates the billing', async () => {
    const store = TestBed.inject(PsBillingStore);
    expect(store.readyPlans()).toEqual([]);

    expect((await store.requestPreview({} as never)).ok).toBe(true);
    expect(store.readyPlans().length).toBe(1);
    expect((await store.generate({} as never)).ok).toBe(true);
    expect(store.generated()).not.toBeNull();

    api.previewBilling.mockReturnValueOnce(refused('period'));
    expect((await store.requestPreview({} as never)).ok).toBe(false);
    expect(store.error()?.code).toBe('period');
    api.generateBilling.mockReturnValueOnce(refused('period'));
    expect((await store.generate({} as never)).ok).toBe(false);

    store.reset();
    expect(store.preview()).toBeNull();
    expect(store.error()).toBeNull();
  });
});
