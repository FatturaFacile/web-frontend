import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EquineApiService } from '@core';
import {
  EquineBillingStore,
  EquineClinicalStore,
  EquineDashboardStore,
  EquineDossiersStore,
  EquineLookupStore,
  EquineReproductionStore,
  EquineStableStore,
} from './equine.stores';
import {
  box,
  compliance,
  cryoMap,
  cycle,
  detail,
  dictionary,
  dossier,
  feedingRow,
  lot,
  medication,
  pageMeta,
  preview,
  scheduleRow,
  syndicatePreview,
  visit,
  wrap,
} from './equine.testing';

const problem = (code: string, message: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, message } }));

describe('equine stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap(dictionary()))),
      listDossiers: vi.fn(() => of(wrap([dossier('d-1'), dossier('d-2')], pageMeta))),
      getCompliance: vi.fn(() => of(wrap(compliance()))),
      getDossier: vi.fn(() => of(wrap(detail('d-1')))),
      saveDossier: vi.fn(() => of(wrap(detail('d-9')))),
      setFoodChain: vi.fn(() => {
        // The lock is applied by the API: the store reads the dossier again to show it.
        api['getDossier'].mockReturnValue(
          of(wrap(detail('d-1', { food_chain_status: 'NON_DPA', food_chain_locked: true }))),
        );
        return of(wrap(null));
      }),
      saveShares: vi.fn(() => of(wrap([]))),
      listVisits: vi.fn(() => of(wrap([visit('v-1')]))),
      saveVisit: vi.fn(() => of(wrap(visit('v-2')))),
      listMedications: vi.fn(() => of(wrap([medication('m-1')]))),
      listLots: vi.fn(() => of(wrap([lot('l-1')]))),
      saveLot: vi.fn(() => of(wrap(lot('l-2')))),
      previewMedication: vi.fn(() => of(wrap(preview()))),
      administerMedication: vi.fn(() => of(wrap(medication('m-2')))),
      savePpe: vi.fn(() =>
        of(
          wrap({
            id: 'p-1',
            visit_id: 'v-1',
            dossier_id: 'd-1',
            status: 'DRAFT',
            stages_completed: [],
          }),
        ),
      ),
      completePpe: vi.fn(() =>
        of(
          wrap({
            id: 'p-1',
            visit_id: 'v-1',
            dossier_id: 'd-1',
            status: 'COMPLETED',
            stages_completed: [],
          }),
        ),
      ),
      getPpeReport: vi.fn(() => of(wrap({ reference: 'PPE-1', stages: {}, sha256: 'abc' }))),
      listCycles: vi.fn(() => of(wrap([cycle('c-1')]))),
      getCycle: vi.fn(() => of(wrap(cycle('c-1')))),
      saveCycle: vi.fn(() => of(wrap(cycle('c-2')))),
      addExam: vi.fn(() => of(wrap(cycle('c-1', { insemination_at: '2028-03-21T08:00:00Z' })))),
      recordFoaling: vi.fn(() => of(wrap(cycle('c-1', { lfg_status: 'LIVE_FOAL_48H' })))),
      getCryoMap: vi.fn(() => of(wrap(cryoMap()))),
      listShipments: vi.fn(() => of(wrap([]))),
      saveStraw: vi.fn(() => of(wrap({}))),
      saveShipment: vi.fn(() => of(wrap({}))),
      listBoxes: vi.fn(() =>
        of(wrap([box('1'), box('2', { status: 'AVAILABLE', dossier_id: null })])),
      ),
      getFeedingSheet: vi.fn(() => of(wrap([feedingRow('A1')]))),
      getFarrierSchedule: vi.fn(() => of(wrap([scheduleRow('d-1')]))),
      assignBox: vi.fn(() => of(wrap(box('2')))),
      saveFarrierLog: vi.fn(() => of(wrap({}))),
      getSyndicatePreview: vi.fn(() => of(wrap(syndicatePreview()))),
      saveExpense: vi.fn(() => of(wrap({}))),
      generateInvoices: vi.fn(() =>
        of(
          wrap({
            batch_id: 'b-1',
            invoices: [
              {
                owner_customer_id: 'c-1',
                owner_name: 'Anna',
                invoice_id: 'i-1',
                channel: 'FATTURAPA',
                health_expense_flag: true,
                net: '500.00',
                vat: '110.00',
                gross: '610.00',
              },
            ],
          }),
        ),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        EquineBillingStore,
        EquineClinicalStore,
        EquineDashboardStore,
        EquineDossiersStore,
        EquineLookupStore,
        EquineReproductionStore,
        EquineStableStore,
        { provide: EquineApiService, useValue: api },
      ],
    });
  });

  describe('lookup', () => {
    it('loads the dictionary catalogs and the dossiers once', async () => {
      const store = TestBed.inject(EquineLookupStore);

      await store.load();
      await store.load();

      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.substances()).toHaveLength(1);
      expect(store.projections()).toHaveLength(2);
      expect(store.flexionTests()).toHaveLength(2);
      expect(store.pregnancyCheckDays()).toEqual([14, 28, 45]);
      expect(store.dossiers()).toHaveLength(2);
      expect(store.mares()).toHaveLength(2);
    });

    it('stays empty and unloaded when the API is down', async () => {
      api['getDictionary'].mockReturnValue(problem('x', 'down', 500));
      const store = TestBed.inject(EquineLookupStore);

      await store.load();

      expect(store.loaded()).toBe(false);
      expect(store.dictionary()).toBeNull();
    });
  });

  describe('dashboard', () => {
    it('loads the compliance board for the horizon', async () => {
      const store = TestBed.inject(EquineDashboardStore);

      await store.load(60);

      expect(api['getCompliance']).toHaveBeenCalledWith(60);
      expect(store.compliance()?.counts.MISSING).toBe(3);
      expect(store.days()).toBe(60);
    });

    it('keeps the message of a failure', async () => {
      api['getCompliance'].mockReturnValue(problem('boom', 'Broken'));
      const store = TestBed.inject(EquineDashboardStore);

      await store.load();

      expect(store.error()?.message).toBe('Broken');
      expect(store.loading()).toBe(false);
    });
  });

  describe('dossiers', () => {
    it('lists, opens and creates a dossier', async () => {
      const store = TestBed.inject(EquineDossiersStore);

      await store.load({ q: 'luna' });
      expect(api['listDossiers']).toHaveBeenCalledWith({ per_page: 25, q: 'luna' });
      expect(store.items()).toHaveLength(2);
      expect(store.meta()?.total).toBe(2);

      await store.open('d-1');
      expect(store.detail()?.id).toBe('d-1');

      const created = await store.create({ name: 'Nova' });
      expect(created.ok).toBe(true);
      expect(created.id).toBe('d-9');
    });

    it('keeps the horse editable when the lock is refused', async () => {
      const store = TestBed.inject(EquineDossiersStore);
      await store.open('d-1');
      api['setFoodChain'].mockReturnValue(problem('food_chain_locked', 'Locked'));

      const outcome = await store.setFoodChain('d-1', 'DPA');

      expect(outcome).toEqual({ ok: false, code: 'food_chain_locked', message: 'Locked' });
      expect(store.detail()?.food_chain_status).toBe('DPA');
    });

    it('locks the horse after NON_DPA', async () => {
      const store = TestBed.inject(EquineDossiersStore);
      await store.open('d-1');

      const outcome = await store.setFoodChain('d-1', 'NON_DPA');

      expect(outcome.ok).toBe(true);
      expect(store.detail()?.food_chain_locked).toBe(true);
    });

    it('reports shares that do not total 100', async () => {
      const store = TestBed.inject(EquineDossiersStore);
      api['saveShares'].mockReturnValue(problem('shares_must_total_100', 'Total must be 100'));

      const outcome = await store.saveShares('d-1', []);

      expect(outcome.code).toBe('shares_must_total_100');
    });
  });

  describe('clinical', () => {
    it('asks for the live preview and clears it', async () => {
      const store = TestBed.inject(EquineClinicalStore);
      const request = {
        dossier_id: 'd-1',
        substance_code: 'PHENYLBUTAZONE',
        route: 'INTRAVENOUS' as const,
        dose_ml: 10,
        administered_at: '2028-03-01T09:00:00Z',
      };

      await store.previewMedication(request);
      expect(store.preview()?.allowed).toBe(true);

      store.clearPreview();
      expect(store.preview()).toBeNull();
    });

    it('shows the refusal of a preview', async () => {
      api['previewMedication'].mockReturnValue(problem('substance_banned_for_dpa', 'Banned'));
      const store = TestBed.inject(EquineClinicalStore);

      await store.previewMedication({
        dossier_id: 'd-1',
        substance_code: 'X',
        route: 'ORAL',
        dose_ml: 1,
        administered_at: '2028-03-01T09:00:00Z',
      });

      expect(store.preview()).toBeNull();
      expect(store.previewError()?.code).toBe('substance_banned_for_dpa');
    });

    it('records an administration and refreshes the lots', async () => {
      const store = TestBed.inject(EquineClinicalStore);

      const outcome = await store.administer({
        dossier_id: 'd-1',
        visit_id: null,
        substance_code: 'PHENYLBUTAZONE',
        route: 'INTRAVENOUS',
        dose_ml: 10,
        lot_id: 'l-1',
        administered_at: '2028-03-01T09:00:00Z',
        prescription_note: null,
      });

      expect(outcome.ok).toBe(true);
      expect(store.medications().map((item) => item.id)).toContain('m-2');
      expect(api['listLots']).toHaveBeenCalled();
    });

    it('refuses an administration from an expired lot', async () => {
      api['administerMedication'].mockReturnValue(problem('lot_expired', 'Expired'));
      const store = TestBed.inject(EquineClinicalStore);

      const outcome = await store.administer({
        dossier_id: 'd-1',
        visit_id: null,
        substance_code: 'X',
        route: 'ORAL',
        dose_ml: 1,
        lot_id: 'l-1',
        administered_at: '2028-03-01T09:00:00Z',
        prescription_note: null,
      });

      expect(outcome.code).toBe('lot_expired');
      expect(store.medications()).toHaveLength(0);
    });

    it('saves the progress of the exam, signs it and loads the report', async () => {
      const store = TestBed.inject(EquineClinicalStore);

      await store.savePpe('v-1', { buyer_name: 'Rossi' });
      expect(store.ppe()?.id).toBe('p-1');

      const outcome = await store.completePpe('p-1', {
        suitability: 'SUITABLE',
        final_assessment: 'ok',
        signed_by: 'Dr. Bianchi',
      });

      expect(outcome.ok).toBe(true);
      expect(store.ppe()?.status).toBe('COMPLETED');
      expect(store.report()?.reference).toBe('PPE-1');

      store.closePpe();
      expect(store.report()).toBeNull();
    });

    it('explains why an exam cannot be signed yet', async () => {
      api['completePpe'].mockReturnValue(problem('ppe_stages_incomplete', 'Stages missing'));
      const store = TestBed.inject(EquineClinicalStore);

      const outcome = await store.completePpe('p-1', {
        suitability: 'SUITABLE',
        final_assessment: 'ok',
        signed_by: 'Dr. Bianchi',
      });

      expect(outcome.code).toBe('ppe_stages_incomplete');
    });
  });

  describe('reproduction', () => {
    it('loads cycles, replaces a cycle after an exam and after the foaling', async () => {
      const store = TestBed.inject(EquineReproductionStore);

      await store.loadCycles();
      expect(store.cycles()).toHaveLength(1);

      await store.addExam('c-1', {
        examined_on: '2028-03-21',
        left_ovary_follicle_mm: 35,
        right_ovary_follicle_mm: null,
        uterine_edema_grade: 3,
        ovulation_induction_drug: null,
        ovulation_induction_at: null,
        inseminated: true,
        ai_type: 'FRESH',
        straw_id: null,
        insemination_at: null,
        pregnancy_check: null,
        notes: null,
      });
      expect(store.cycles()).toHaveLength(1);
      expect(store.selected()?.insemination_at).toBe('2028-03-21T08:00:00Z');

      await store.recordFoaling('c-1', {
        foaled_at: '2029-02-01',
        live_foal: true,
        alive_at_48h: true,
      });
      expect(store.cycles()[0].lfg_status).toBe('LIVE_FOAL_48H');
    });

    it('loads the cryo map with the shipments and refreshes it after a movement', async () => {
      const store = TestBed.inject(EquineReproductionStore);

      await store.loadCryo();
      expect(store.cryoMap()?.tanks).toHaveLength(1);

      await store.saveStraw({ action: 'ADJUST', straw_id: 's-1', quantity: 2 });
      expect(api['getCryoMap']).toHaveBeenCalledTimes(2);
    });
  });

  describe('stable', () => {
    it('loads the grid, the feeding sheet and the farrier schedule', async () => {
      const store = TestBed.inject(EquineStableStore);

      await store.load();

      expect(store.boxes()).toHaveLength(2);
      expect(store.feedingSheet()).toHaveLength(1);
      expect(store.schedule()).toHaveLength(1);
    });

    it('reloads the grid and the feeding sheet after an assignment', async () => {
      const store = TestBed.inject(EquineStableStore);

      const outcome = await store.assign('2', 'd-1');

      expect(outcome.ok).toBe(true);
      expect(api['assignBox']).toHaveBeenCalledWith('2', 'd-1');
      expect(api['listBoxes']).toHaveBeenCalled();
      expect(api['getFeedingSheet']).toHaveBeenCalled();
    });

    it('refreshes the schedule after a farrier log', async () => {
      const store = TestBed.inject(EquineStableStore);

      await store.saveFarrierLog({
        dossier_id: 'd-1',
        performed_on: '2028-03-01',
        service_type: 'TRIMMING',
        interval_weeks: 6,
      });

      expect(api['getFarrierSchedule']).toHaveBeenCalledTimes(1);
      expect(store.schedule()).toHaveLength(1);
    });
  });

  describe('billing', () => {
    const query = { dossier_id: 'd-1', from: '2028-01-01', to: '2028-01-31' };

    it('previews the split and refreshes it after a manual expense', async () => {
      const store = TestBed.inject(EquineBillingStore);

      await store.loadPreview(query);
      expect(store.preview()?.totals.per_owner).toHaveLength(3);

      await store.saveExpense(
        {
          dossier_id: 'd-1',
          source: 'OTHER',
          description: 'Transport',
          expense_date: '2028-01-10',
          amount_net: 100,
          vat_rate: 22,
        },
        query,
      );
      expect(api['getSyndicatePreview']).toHaveBeenCalledTimes(2);
    });

    it('generates the invoices per owner and refreshes the preview', async () => {
      const store = TestBed.inject(EquineBillingStore);
      await store.loadPreview(query);

      const outcome = await store.generate(query);

      expect(outcome.ok).toBe(true);
      expect(store.batch()?.invoices[0].health_expense_flag).toBe(true);
      expect(api['getSyndicatePreview']).toHaveBeenCalledTimes(2);
    });

    it('explains that there is nothing to bill', async () => {
      api['generateInvoices'].mockReturnValue(problem('no_unbilled_expenses', 'Nothing to bill'));
      const store = TestBed.inject(EquineBillingStore);

      const outcome = await store.generate(query);

      expect(outcome.code).toBe('no_unbilled_expenses');
      expect(store.batch()).toBeNull();
    });
  });
});
