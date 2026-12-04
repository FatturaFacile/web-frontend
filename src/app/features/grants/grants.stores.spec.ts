import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { GrantsApiService, GrDossier, GrDossierPayload } from '@core';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dashboardAsset, invoiceCheck, matrixRow, paged, quota, wrap } from './grants.testing';
import {
  GrantsDashboardStore,
  GrantsDossierStore,
  GrantsInspectorStore,
  GrantsLookupStore,
  GrantsProjectsStore,
  GrantsScheduleStore,
  GrantsTimesheetStore,
} from './grants.stores';

const problem = (code: string, detail: string, context: Record<string, unknown> = {}) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail, context } }));

const payload: GrDossierPayload = {
  fixed_asset_id: null,
  iot_device_id: null,
  investment_amount: 1000000,
  pv_investment_amount: null,
  energy_reduction_facility_pct: 4,
  energy_reduction_process_pct: null,
  energy_savings_tep: null,
  pv_module_enea_registry_tier: 'none',
};

describe('grants stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const name of [
      'getDictionary',
      'getDashboard',
      'listProjects',
      'saveProject',
      'deleteProject',
      'getBalance',
      'listMilestones',
      'listPartnerPayments',
      'addPartnerPayment',
      'listDossiers',
      'getDossier',
      'simulate',
      'createDossier',
      'updateDossier',
      'exAnte',
      'interconnection',
      'exPost',
      'auditorCertification',
      'closeDossier',
      'listInvoiceChecks',
      'scanInvoice',
      'draftRegularization',
      'completeRegularization',
      'getMatrix',
      'saveTimesheet',
      'submitTimesheet',
      'signTimesheet',
      'certifyTimesheet',
      'deleteTimesheet',
      'getDeferredIncome',
      'listQuotas',
      'syncDossier',
      'utilizeQuota',
    ]) {
      api[name] = vi.fn();
    }
    TestBed.configureTestingModule({
      // The stores are provided by the component that owns them, so the spec provides them too.
      providers: [
        { provide: GrantsApiService, useValue: api },
        GrantsDashboardStore,
        GrantsDossierStore,
        GrantsInspectorStore,
        GrantsProjectsStore,
        GrantsScheduleStore,
        GrantsTimesheetStore,
      ],
    });
  });

  describe('lookup', () => {
    it('loads the dictionary once and reloads on demand', async () => {
      api['getDictionary'].mockReturnValue(wrap({ catalogs: { project_types: [] } }));
      const store = TestBed.inject(GrantsLookupStore);

      await store.load();
      await store.load();
      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.catalogs()).toEqual({ project_types: [] });

      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays unloaded when the dictionary fails', async () => {
      api['getDictionary'].mockReturnValue(problem('x', 'down'));
      const store = TestBed.inject(GrantsLookupStore);

      await store.load();
      expect(store.loaded()).toBe(false);
      expect(store.catalogs()).toBeNull();
    });
  });

  describe('dashboard', () => {
    it('loads the dashboard', async () => {
      api['getDashboard'].mockReturnValue(
        wrap({ kpis: {}, assets: [dashboardAsset()], swiss_projects: [], projects_total: 1 }),
      );
      const store = TestBed.inject(GrantsDashboardStore);

      await store.load();
      expect(store.dashboard()?.assets).toHaveLength(1);
      expect(store.loading()).toBe(false);
      expect(store.error()).toBeNull();
    });

    it('keeps the refusal of the API', async () => {
      api['getDashboard'].mockReturnValue(problem('project_not_found', 'gone'));
      const store = TestBed.inject(GrantsDashboardStore);

      await store.load();
      expect(store.error()?.code).toBe('project_not_found');
    });
  });

  describe('projects', () => {
    it('reloads the list after a save and a delete', async () => {
      api['listProjects'].mockReturnValue(paged([{ id: 'p-1' }]));
      api['saveProject'].mockReturnValue(wrap({ id: 'p-1' }));
      api['deleteProject'].mockReturnValue(wrap(null));
      const store = TestBed.inject(GrantsProjectsStore);

      await store.load({ search: 'line' });
      expect(store.items()).toHaveLength(1);
      expect(store.meta()?.total).toBe(1);

      expect((await store.save({} as never)).ok).toBe(true);
      expect((await store.remove('p-1')).ok).toBe(true);
      // load + save reload + delete reload, all with the filters of the first load
      expect(api['listProjects']).toHaveBeenCalledTimes(3);
      expect(api['listProjects']).toHaveBeenLastCalledWith({ search: 'line' });
    });

    it('does not reload after a refused save and returns the refusal', async () => {
      api['listProjects'].mockReturnValue(paged([]));
      api['saveProject'].mockReturnValue(
        problem('cup_required', 'CUP needed', { type: 'Transition50_IT' }),
      );
      const store = TestBed.inject(GrantsProjectsStore);
      await store.load({});

      const outcome = await store.save({} as never);

      expect(outcome).toMatchObject({
        ok: false,
        code: 'cup_required',
        context: { type: 'Transition50_IT' },
      });
      expect(api['listProjects']).toHaveBeenCalledTimes(1);
    });
  });

  describe('dossier', () => {
    const dossier = {
      id: 'd-1',
      status: 'draft',
      compliance_pillars_state: { pillars: { order: { light: 'green', reason: 'x' } } },
    } as unknown as GrDossier;

    it('takes the first dossier of a project and exposes its pillars', async () => {
      api['listDossiers'].mockReturnValue(wrap([dossier]));
      const store = TestBed.inject(GrantsDossierStore);

      await store.loadForProject('p-1');
      expect(api['listDossiers']).toHaveBeenCalledWith({ project_id: 'p-1' });
      expect(store.dossier()?.id).toBe('d-1');
      expect(store.pillars()?.['order'].light).toBe('green');
      expect(store.isClosed()).toBe(false);
    });

    it('keeps the simulation without touching the dossier', async () => {
      api['simulate'].mockReturnValue(
        wrap({ credit_amount: 350000, tier: 'tier_1', brackets: [], quotas: [] }),
      );
      const store = TestBed.inject(GrantsDossierStore);

      expect((await store.simulate(payload)).ok).toBe(true);
      expect(store.simulation()?.credit_amount).toBe(350000);
      expect(store.dossier()).toBeNull();
    });

    it('adopts the dossier returned by every step and flags the closed one', async () => {
      api['createDossier'].mockReturnValue(wrap(dossier));
      api['exAnte'].mockReturnValue(wrap({ ...dossier, gse_ex_ante_status: 'accepted' }));
      api['closeDossier'].mockReturnValue(wrap({ ...dossier, status: 'closed' }));
      const store = TestBed.inject(GrantsDossierStore);

      await store.create('p-1', payload);
      expect(store.dossier()?.id).toBe('d-1');
      await store.exAnte('d-1', { protocol: 'GSE-1', date: '2026-01-10', status: 'accepted' });
      expect(store.dossier()?.gse_ex_ante_status).toBe('accepted');
      await store.close('d-1');
      expect(store.isClosed()).toBe(true);
    });

    it('returns the refusal of the closure with the number of open anomalies', async () => {
      api['closeDossier'].mockReturnValue(
        problem('close_blocked_invoice_anomalies', 'blocked', { count: 3 }),
      );
      const store = TestBed.inject(GrantsDossierStore);

      const outcome = await store.close('d-1');

      expect(outcome).toMatchObject({
        ok: false,
        code: 'close_blocked_invoice_anomalies',
        context: { count: 3 },
      });
    });
  });

  describe('inspector', () => {
    it('counts the open anomalies of the list', async () => {
      api['listInvoiceChecks'].mockReturnValue(
        paged([
          invoiceCheck(),
          invoiceCheck({ id: 'c-2', compliance_status: 'compliant' }),
          invoiceCheck({ id: 'c-3', compliance_status: 'regularized' }),
        ]),
      );
      const store = TestBed.inject(GrantsInspectorStore);

      await store.load({ open_only: false });
      expect(store.items()).toHaveLength(3);
      expect(store.openCount()).toBe(1);
    });

    it('selects the scanned check and reloads the list', async () => {
      api['scanInvoice'].mockReturnValue(wrap(invoiceCheck()));
      api['listInvoiceChecks'].mockReturnValue(paged([invoiceCheck()]));
      const store = TestBed.inject(GrantsInspectorStore);

      const outcome = await store.scan({ project_id: 'p-1', xml: '<x/>' });

      expect(outcome.ok).toBe(true);
      expect(store.selected()?.id).toBe('c-1');
      expect(api['listInvoiceChecks']).toHaveBeenCalledTimes(1);
    });

    it('drafts and completes the regularisation', async () => {
      const draft = invoiceCheck({
        regularization_document_type: 'TD20',
        regularization_draft: {
          steps: ['prepare_td20'],
          draft: { cup: 'J12F24000010001', causale: null },
          generated_at: '2026-03-01',
        },
      });
      api['draftRegularization'].mockReturnValue(wrap(draft));
      api['completeRegularization'].mockReturnValue(
        wrap({ ...draft, compliance_status: 'regularized' }),
      );
      api['listInvoiceChecks'].mockReturnValue(paged([]));
      const store = TestBed.inject(GrantsInspectorStore);

      await store.draft('c-1', 'TD20', null);
      expect(store.selected()?.regularization_draft?.steps).toEqual(['prepare_td20']);
      await store.complete('c-1', 'done');
      expect(store.selected()?.compliance_status).toBe('regularized');
      expect(api['draftRegularization']).toHaveBeenCalledWith('c-1', 'TD20', null);
    });
  });

  describe('timesheets', () => {
    it('loads the matrix and the balance of the opened month and sums the eligible cost', async () => {
      api['getMatrix'].mockReturnValue(
        wrap([
          matrixRow(),
          matrixRow({ id: 't-2', total_eligible_cost: 1200, double_dipping_verified: false }),
        ]),
      );
      api['getBalance'].mockReturnValue(
        wrap({
          cash_budget: 100,
          cash_paid: 40,
          cash_balance: 60,
          in_kind_budget: 200,
          in_kind_booked: 50,
          in_kind_balance: 150,
        }),
      );
      const store = TestBed.inject(GrantsTimesheetStore);

      await store.open('p-1', 2026, 3);

      expect(api['getMatrix']).toHaveBeenCalledWith('p-1', 2026, 3);
      expect(store.rows()).toHaveLength(2);
      expect(store.totalEligibleCost()).toBe(10000);
      expect(store.blockedCount()).toBe(1);
      expect(store.balance()?.cash_balance).toBe(60);
    });

    it('reloads the same month after a write and keeps the refusal of an over-booking', async () => {
      api['getMatrix'].mockReturnValue(wrap([matrixRow()]));
      api['getBalance'].mockReturnValue(wrap({}));
      api['saveTimesheet']
        .mockReturnValueOnce(wrap({}))
        .mockReturnValueOnce(problem('double_dipping_exceeded', 'too many', { remaining: 4 }));
      api['signTimesheet'].mockReturnValue(wrap({}));
      const store = TestBed.inject(GrantsTimesheetStore);
      await store.open('p-1', 2026, 3);

      expect((await store.save({} as never)).ok).toBe(true);
      expect(api['getMatrix']).toHaveBeenCalledTimes(2);

      const refused = await store.save({} as never);
      expect(refused).toMatchObject({
        ok: false,
        code: 'double_dipping_exceeded',
        context: { remaining: 4 },
      });
      expect(api['getMatrix']).toHaveBeenCalledTimes(2);

      await store.sign('t-1', 'researcher');
      expect(api['signTimesheet']).toHaveBeenCalledWith('t-1', 'researcher');
      expect(api['getMatrix']).toHaveBeenCalledTimes(3);
    });

    it('loads the Swiss milestones and payments and refreshes the balance after a payment', async () => {
      api['listMilestones'].mockReturnValue(wrap([{ id: 'm-1' }]));
      api['listPartnerPayments'].mockReturnValue(wrap([{ id: 'pay-1' }]));
      api['addPartnerPayment'].mockReturnValue(wrap({ id: 'pay-2' }));
      api['getBalance'].mockReturnValue(wrap({ cash_paid: 90 }));
      const store = TestBed.inject(GrantsTimesheetStore);

      await store.loadSwiss('p-1');
      expect(store.milestones()).toHaveLength(1);
      expect(store.payments()).toHaveLength(1);

      const outcome = await store.addPayment('p-1', {
        milestone_id: null,
        partner_code: 'ETH',
        invoice_ref: null,
        amount: 50,
        paid_at: null,
      });
      expect(outcome.ok).toBe(true);
      expect(store.balance()?.cash_paid).toBe(90);
    });
  });

  describe('schedule', () => {
    it('loads the deferred income and the quotas and splits the ceiling by lock', async () => {
      api['getDeferredIncome'].mockReturnValue(
        wrap([{ grant_revenue_recognized_amount: 100 }, { grant_revenue_recognized_amount: 50 }]),
      );
      api['listQuotas'].mockReturnValue(
        wrap([
          quota(),
          quota({
            id: 'q-2',
            installment_number: 2,
            unlock_condition_met: false,
            status: 'locked',
            available_balance: 30000,
          }),
        ]),
      );
      const store = TestBed.inject(GrantsScheduleStore);

      await store.load('d-1');

      expect(store.totalRecognized()).toBe(150);
      expect(store.availableCeiling()).toBe(70000);
      expect(store.lockedCeiling()).toBe(30000);
    });

    it('replaces both tables with the result of the synchronisation', async () => {
      api['syncDossier'].mockReturnValue(
        wrap({
          dossier: {},
          deferred_income: [{ grant_revenue_recognized_amount: 10 }],
          quotas: [quota()],
        }),
      );
      const store = TestBed.inject(GrantsScheduleStore);

      expect((await store.sync('d-1', 2027)).ok).toBe(true);
      expect(api['syncDossier']).toHaveBeenCalledWith('d-1', 2027);
      expect(store.deferred()).toHaveLength(1);
      expect(store.quotas()).toHaveLength(1);
    });

    it('reloads after a compensation and returns the refusal of a locked quota', async () => {
      api['getDeferredIncome'].mockReturnValue(wrap([]));
      api['listQuotas'].mockReturnValue(wrap([quota()]));
      api['utilizeQuota']
        .mockReturnValueOnce(wrap(quota()))
        .mockReturnValueOnce(problem('f24_locked', 'locked'));
      const store = TestBed.inject(GrantsScheduleStore);

      expect((await store.utilize('d-1', 'q-1', 1000)).ok).toBe(true);
      expect(api['listQuotas']).toHaveBeenCalledTimes(1);

      const refused = await store.utilize('d-1', 'q-1', 1000);
      expect(refused).toMatchObject({ ok: false, code: 'f24_locked' });
      expect(api['listQuotas']).toHaveBeenCalledTimes(1);
    });
  });
});
