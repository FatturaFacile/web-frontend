import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NutritionApiService } from '@core';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NutritionBillingStore,
  NutritionDashboardStore,
  NutritionDiaryStore,
  NutritionLookupStore,
  NutritionMeasurementsStore,
  NutritionPackagesStore,
  NutritionPlansStore,
  NutritionPortalStore,
  NutritionPreviewStore,
  NutritionRecordsStore,
  NutritionRecordStore,
} from './nutrition.stores';

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data, meta: undefined });
const paged = <T>(data: T[]) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: { current_page: 1, per_page: 25, total: data.length, last_page: 1 },
  });

const problem = (code: string, detail: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail } }));

describe('nutrition stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const name of [
      'getDictionary',
      'getDashboard',
      'listRecords',
      'getRecord',
      'saveRecord',
      'archiveRecord',
      'listPackages',
      'createPackage',
      'updatePackage',
      'cancelPackage',
      'scheduleNext',
      'remind',
      'listMeasurements',
      'createMeasurement',
      'previewMeasurement',
      'getTrend',
      'compare',
      'deleteMeasurement',
      'downloadReport',
      'listMealPlans',
      'getMealPlan',
      'createMealPlan',
      'updateMealPlan',
      'getTotals',
      'publishMealPlan',
      'archiveMealPlan',
      'getShoppingList',
      'regenerateShoppingList',
      'listFoods',
      'previewSubstitution',
      'listDiary',
      'diarySummary',
      'reviewDiary',
      'getBillingProfile',
      'saveBillingProfile',
      'listDocuments',
      'previewBilling',
      'createInvoice',
      'recordTransmission',
      'getPatientPlan',
      'listPatientDiary',
      'checkShoppingItem',
      'logMeal',
    ]) {
      api[name] = vi.fn();
    }
    TestBed.configureTestingModule({
      // The stores are provided by the component that owns them, so the spec provides them too.
      providers: [
        { provide: NutritionApiService, useValue: api },
        NutritionBillingStore,
        NutritionDashboardStore,
        NutritionDiaryStore,
        NutritionMeasurementsStore,
        NutritionPackagesStore,
        NutritionPlansStore,
        NutritionPortalStore,
        NutritionPreviewStore,
        NutritionRecordsStore,
        NutritionRecordStore,
      ],
    });
  });

  describe('lookup', () => {
    it('loads the dictionary once and reloads on demand', async () => {
      api['getDictionary'].mockReturnValue(wrap({ catalogs: { cantons: ['TI'] } }));
      const store = TestBed.inject(NutritionLookupStore);

      await store.load();
      await store.load();
      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.catalogs()).toEqual({ cantons: ['TI'] });

      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays unloaded when the dictionary cannot be read', async () => {
      api['getDictionary'].mockReturnValue(problem('x', 'down', 500));
      const store = TestBed.inject(NutritionLookupStore);

      await store.load();
      expect(store.loaded()).toBe(false);
      expect(store.catalogs()).toBeNull();
    });
  });

  describe('dashboard', () => {
    it('loads the KPIs and keeps the refusal of a failed read', async () => {
      api['getDashboard'].mockReturnValueOnce(wrap({ active_patients: 4, follow_ups_due: [] }));
      const store = TestBed.inject(NutritionDashboardStore);

      await store.load();
      expect(store.dashboard()?.active_patients).toBe(4);

      api['getDashboard'].mockReturnValueOnce(problem('record_not_found', 'No record'));
      await store.load();
      expect(store.error()?.code).toBe('record_not_found');
    });
  });

  describe('patients', () => {
    it('loads the page with its filters and meta', async () => {
      api['listRecords'].mockReturnValue(paged([{ id: 'r1' }]));
      const store = TestBed.inject(NutritionRecordsStore);

      await store.load({ q: 'verdi' });

      expect(api['listRecords']).toHaveBeenCalledWith({ q: 'verdi' });
      expect(store.records()).toHaveLength(1);
      expect(store.meta()?.total).toBe(1);
      expect(store.filters()).toEqual({ q: 'verdi' });
    });

    it('saves a record and reads the list again, or answers the refusal', async () => {
      api['saveRecord'].mockReturnValueOnce(wrap({ id: 'r9' }));
      api['listRecords'].mockReturnValue(paged([{ id: 'r9' }]));
      const store = TestBed.inject(NutritionRecordsStore);

      const created = await store.save({ patient_name: 'Giulia' });
      expect(created).toMatchObject({ ok: true, id: 'r9' });
      expect(api['saveRecord']).toHaveBeenCalledWith({ patient_name: 'Giulia' }, null);
      expect(store.records()).toHaveLength(1);

      api['saveRecord'].mockReturnValueOnce(problem('macro_split_not_100', 'Split must be 100'));
      const refused = await store.save({ patient_name: 'Giulia' }, 'r9');
      expect(refused).toMatchObject({ ok: false, id: null, code: 'macro_split_not_100' });
    });
  });

  describe('one patient', () => {
    it('loads, refreshes and archives', async () => {
      api['getRecord'].mockReturnValue(wrap({ id: 'r1', status: 'active' }));
      api['archiveRecord'].mockReturnValue(wrap({ id: 'r1', status: 'archived' }));
      const store = TestBed.inject(NutritionRecordStore);

      await store.load('r1');
      expect(store.record()?.id).toBe('r1');

      api['getRecord'].mockReturnValue(wrap({ id: 'r1', status: 'archived' }));
      const outcome = await store.archive();
      expect(outcome.ok).toBe(true);
      expect(api['archiveRecord']).toHaveBeenCalledWith('r1');
      expect(store.record()?.status).toBe('archived');
    });

    it('answers the refusal of the API when the patient does not exist', async () => {
      api['getRecord'].mockReturnValue(problem('record_not_found', 'No record', 404));
      const store = TestBed.inject(NutritionRecordStore);

      await store.load('missing');

      expect(store.record()).toBeNull();
      expect(store.error()?.code).toBe('record_not_found');
    });
  });

  describe('measurements', () => {
    const answers = () => {
      api['listMeasurements'].mockReturnValue(paged([{ id: 'm2' }, { id: 'm1' }]));
      api['listPackages'].mockReturnValue(
        wrap([
          { id: 'p1', status: 'active' },
          { id: 'p2', status: 'completed' },
        ]),
      );
      api['getTrend'].mockReturnValue(wrap({ points: [{ id: 'm1' }, { id: 'm2' }] }));
      api['compare'].mockReturnValue(
        wrap({ current: { id: 'm2' }, previous: { id: 'm1' }, metrics: {} }),
      );
    };

    it('loads the visits, the packages, the trend and the comparison together', async () => {
      answers();
      const store = TestBed.inject(NutritionMeasurementsStore);

      await store.load('r1');

      expect(store.measurements()).toHaveLength(2);
      expect(store.points()).toHaveLength(2);
      expect(store.activePackages().map((item) => item.id)).toEqual(['p1']);
      expect(store.comparison()?.current?.id).toBe('m2');
    });

    it('records a visit and reads everything again; a refusal leaves the lists alone', async () => {
      answers();
      api['createMeasurement'].mockReturnValueOnce(wrap({ id: 'm3' }));
      const store = TestBed.inject(NutritionMeasurementsStore);

      const created = await store.create('r1', { weight_kg: 70 });
      expect(created.ok).toBe(true);
      expect(api['listMeasurements']).toHaveBeenCalledTimes(1);

      api['createMeasurement'].mockReturnValueOnce(problem('package_exhausted', 'No visits left'));
      const refused = await store.create('r1', { weight_kg: 70, care_package_id: 'p1' });
      expect(refused).toMatchObject({ ok: false, code: 'package_exhausted' });
      expect(api['listMeasurements']).toHaveBeenCalledTimes(1);
    });

    it('compares the chosen visits and deletes a visit', async () => {
      answers();
      api['deleteMeasurement'].mockReturnValue(wrap(null));
      const store = TestBed.inject(NutritionMeasurementsStore);

      await store.compare('r1', 'm2', 'm1');
      expect(api['compare']).toHaveBeenCalledWith('r1', 'm2', 'm1');

      await store.remove('r1', 'm2');
      expect(api['deleteMeasurement']).toHaveBeenCalledWith('m2');
      expect(api['listMeasurements']).toHaveBeenCalled();
    });
  });

  describe('live calculation', () => {
    it('cancels the request in flight when a new one starts, so the last answer wins', () => {
      const first = new Subject<unknown>();
      const second = new Subject<unknown>();
      api['previewMeasurement'].mockReturnValueOnce(first).mockReturnValueOnce(second);
      const store = TestBed.inject(NutritionPreviewStore);

      store.preview('r1', { weight_kg: 70 });
      expect(first.observed).toBe(true);

      store.preview('r1', { weight_kg: 71 });
      expect(first.observed).toBe(false);
      expect(second.observed).toBe(true);

      second.next({ data: { bmi: 25 } });
      expect(store.result()).toEqual({ bmi: 25 });
      expect(store.loading()).toBe(false);
    });

    it('keeps the refusal of a failed calculation and clears on demand', () => {
      api['previewMeasurement'].mockReturnValue(problem('record_not_found', 'No record', 404));
      const store = TestBed.inject(NutritionPreviewStore);

      store.preview('r1', { weight_kg: 70 });
      expect(store.error()?.code).toBe('record_not_found');

      store.clear();
      expect(store.error()).toBeNull();
      expect(store.result()).toBeNull();
    });
  });

  describe('meal plans', () => {
    const plan = (changes: Record<string, unknown> = {}) => ({
      id: 'mp1',
      status: 'draft',
      title: 'Week 1',
      daily_kcal_target: 1900,
      items: [
        {
          id: 'i1',
          day_of_week: 1,
          meal_slot: 'breakfast',
          food_name: 'Oats',
          food_category: 'grains_legumes',
          food_reference_id: null,
          quantity_grams: 50,
          kcal: 200,
          proteins_g: 8,
          carbs_g: 33,
          fats_g: 3,
          fiber_g: 5,
          preparation_notes: null,
          allowed_substitutions: [],
        },
      ],
      ...changes,
    });
    const totals = { daily_average: { kcal: 200 }, average_kcal_vs_target_pct: 10.5 };

    it('loads the plans, selects the published one and builds the working copy of the items', async () => {
      api['listMealPlans'].mockReturnValue(
        paged([plan({ id: 'old', status: 'archived' }), plan({ id: 'live', status: 'published' })]),
      );
      api['getMealPlan'].mockReturnValue(wrap(plan({ id: 'live', status: 'published' })));
      api['getTotals'].mockReturnValue(wrap(totals));
      const store = TestBed.inject(NutritionPlansStore);

      await store.loadPlans('r1');

      expect(api['getMealPlan']).toHaveBeenCalledWith('live');
      expect(store.items()).toHaveLength(1);
      expect(store.dirty()).toBe(false);
      expect(store.aggregate().weekly.kcal).toBe(200);
      expect(store.serverTotals()?.average_kcal_vs_target_pct).toBe(10.5);
    });

    it('recomputes the totals on the client while the items change and marks the plan as dirty', async () => {
      api['listMealPlans'].mockReturnValue(paged([plan()]));
      api['getMealPlan'].mockReturnValue(wrap(plan()));
      api['getTotals'].mockReturnValue(wrap(totals));
      const store = TestBed.inject(NutritionPlansStore);
      await store.loadPlans('r1');

      store.setItems([
        ...store.items(),
        { ...store.items()[0], key: 'new', day_of_week: 2, kcal: 300 },
      ]);

      expect(store.dirty()).toBe(true);
      expect(store.aggregate().weekly.kcal).toBe(500);
      expect(store.aggregate().daysWithItems).toBe(2);
    });

    it('publishes with a PUT of the plan and its items followed by the POST of the publication', async () => {
      const calls: string[] = [];
      api['listMealPlans'].mockReturnValue(paged([plan()]));
      api['getMealPlan'].mockReturnValue(wrap(plan({ status: 'published' })));
      api['getTotals'].mockReturnValue(wrap(totals));
      api['updateMealPlan'].mockImplementation(() => {
        calls.push('put');
        return wrap(plan());
      });
      api['publishMealPlan'].mockImplementation(() => {
        calls.push('publish');
        return wrap(plan({ status: 'published' }));
      });
      const store = TestBed.inject(NutritionPlansStore);
      await store.loadPlans('r1');

      const outcome = await store.publish('r1', {
        title: 'Week 1',
        hydration_target_ml: 2200,
        daily_water_reminder_interval_min: 90,
      });

      expect(outcome.ok).toBe(true);
      expect(calls).toEqual(['put', 'publish']);
      const body = api['updateMealPlan'].mock.calls[0][1] as {
        hydration_target_ml: number;
        items: { food_name: string }[];
      };
      expect(body.hydration_target_ml).toBe(2200);
      expect(body.items).toHaveLength(1);
      expect(store.plan()?.status).toBe('published');
    });

    it('does not publish when the save is refused', async () => {
      api['listMealPlans'].mockReturnValue(paged([plan()]));
      api['getMealPlan'].mockReturnValue(wrap(plan()));
      api['getTotals'].mockReturnValue(wrap(totals));
      api['updateMealPlan'].mockReturnValue(problem('plan_archived', 'Archived'));
      const store = TestBed.inject(NutritionPlansStore);
      await store.loadPlans('r1');

      const outcome = await store.publish('r1', { title: 'Week 1' });

      expect(outcome).toMatchObject({ ok: false, code: 'plan_archived' });
      expect(api['publishMealPlan']).not.toHaveBeenCalled();
    });

    it('previews a substitution and keeps the result until it is cleared', async () => {
      api['previewSubstitution'].mockReturnValue(
        wrap({
          grams: 120,
          basis: 'kcal',
          factor: 1.2,
          nutrients: { kcal: 200 },
          food: { id: 'f2', name: 'Tofu' },
        }),
      );
      const store = TestBed.inject(NutritionPlansStore);

      const outcome = await store.previewSubstitution({
        candidate_food_reference_id: 'f2',
        quantity_grams: 100,
        kcal: 200,
      });

      expect(outcome.ok).toBe(true);
      expect(store.substitution()?.grams).toBe(120);
      store.clearSubstitution();
      expect(store.substitution()).toBeNull();
    });

    it('answers the refusal of an impossible substitution with the placeholders', async () => {
      api['previewSubstitution'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: {
                code: 'substitution_impossible',
                detail: 'No',
                context: { food: 'Olive oil' },
              },
            }),
        ),
      );
      const store = TestBed.inject(NutritionPlansStore);

      const outcome = await store.previewSubstitution({
        candidate_food_reference_id: 'f9',
        quantity_grams: 100,
        kcal: 200,
      });

      expect(outcome).toMatchObject({
        ok: false,
        code: 'substitution_impossible',
        context: { food: 'Olive oil' },
      });
      expect(store.substitution()).toBeNull();
    });
  });

  describe('diary', () => {
    it('loads the entries with the summary and the hydration target of the published plan', async () => {
      api['listDiary'].mockReturnValue(paged([{ id: 'd1', reviewed_at: null }]));
      api['diarySummary'].mockReturnValue(wrap({ entries: 1, unreviewed: 1 }));
      api['listMealPlans'].mockReturnValue(paged([{ id: 'mp1', hydration_target_ml: 2000 }]));
      const store = TestBed.inject(NutritionDiaryStore);

      await store.load('r1', { unreviewed: true });

      expect(api['listDiary']).toHaveBeenCalledWith('r1', { per_page: 25, unreviewed: true });
      expect(store.entries()).toHaveLength(1);
      expect(store.summary()?.entries).toBe(1);
      expect(store.hydrationTarget()).toBe(2000);
    });

    it('replaces the entry with the reviewed one and reads the summary again', async () => {
      api['listDiary'].mockReturnValue(paged([{ id: 'd1', reviewed_at: null }]));
      api['diarySummary'].mockReturnValue(wrap({ entries: 1, unreviewed: 0 }));
      api['listMealPlans'].mockReturnValue(paged([]));
      api['reviewDiary'].mockReturnValue(
        wrap({
          id: 'd1',
          reviewed_at: '2028-03-01T10:00:00+00:00',
          practitioner_feedback: 'Great',
        }),
      );
      const store = TestBed.inject(NutritionDiaryStore);
      await store.load('r1');

      const outcome = await store.review('r1', 'd1', 'Great');

      expect(outcome.ok).toBe(true);
      expect(api['reviewDiary']).toHaveBeenCalledWith('d1', 'Great');
      expect(store.entries()[0].practitioner_feedback).toBe('Great');
      expect(api['diarySummary']).toHaveBeenCalledTimes(2);
      expect(store.hydrationTarget()).toBeNull();
    });
  });

  describe('care packages', () => {
    it('reads the packages and the visits again after every write', async () => {
      api['listPackages'].mockReturnValue(wrap([{ id: 'p1' }]));
      api['listMeasurements'].mockReturnValue(paged([]));
      api['createPackage'].mockReturnValue(wrap({ id: 'p2' }));
      api['remind'].mockReturnValue(problem('no_reminder_recipient', 'No recipient'));
      const store = TestBed.inject(NutritionPackagesStore);

      const created = await store.create('r1', { name: 'Start', total_price: 100 } as never);
      expect(created.ok).toBe(true);
      expect(api['listPackages']).toHaveBeenCalledTimes(1);

      const refused = await store.remind('r1', 'p1');
      expect(refused).toMatchObject({ ok: false, code: 'no_reminder_recipient' });
      expect(api['listPackages']).toHaveBeenCalledTimes(1);
    });
  });

  describe('billing', () => {
    it('cancels the preview in flight when a new one starts', () => {
      const first = new Subject<unknown>();
      const second = new Subject<unknown>();
      api['previewBilling'].mockReturnValueOnce(first).mockReturnValueOnce(second);
      const store = TestBed.inject(NutritionBillingStore);

      store.previewBill('r1', { care_package_id: 'p1' });
      store.previewBill('r1', { care_package_id: 'p2' });

      expect(first.observed).toBe(false);
      second.next({ data: { jurisdiction: 'IT', total_cents: 8320 } });
      expect(store.bill()).toMatchObject({ total_cents: 8320 });
      expect(store.previewing()).toBe(false);
    });

    it('keeps the refusal of the preview and clears the breakdown', () => {
      api['previewBilling'].mockReturnValue(problem('no_billable_lines', 'Nothing to bill'));
      const store = TestBed.inject(NutritionBillingStore);

      store.previewBill('r1', {});

      expect(store.bill()).toBeNull();
      expect(store.previewError()?.code).toBe('no_billable_lines');
    });

    it('creates the invoice, reads the documents again and drops the preview', async () => {
      api['createInvoice'].mockReturnValue(wrap({ id: 'b1' }));
      api['listDocuments'].mockReturnValue(wrap([{ id: 'b1' }]));
      api['listPackages'].mockReturnValue(wrap([]));
      const store = TestBed.inject(NutritionBillingStore);

      const result = await store.createInvoice('r1', { care_package_id: 'p1' });

      expect(result.ok).toBe(true);
      expect(result.document?.id).toBe('b1');
      expect(store.documents()).toHaveLength(1);
      expect(store.bill()).toBeNull();
    });

    it('answers the refusal of an invoice without a customer', async () => {
      api['createInvoice'].mockReturnValue(problem('customer_required', 'Link a contact'));
      const store = TestBed.inject(NutritionBillingStore);

      const result = await store.createInvoice('r1', { care_package_id: 'p1' });

      expect(result).toMatchObject({ ok: false, code: 'customer_required', document: null });
    });

    it('loads and saves the fiscal profile and records the transmission outcome', async () => {
      api['getBillingProfile'].mockReturnValue(wrap({ id: 'bp', jurisdiction: 'CH' }));
      api['saveBillingProfile'].mockReturnValue(wrap({ id: 'bp', jurisdiction: 'IT' }));
      api['recordTransmission'].mockReturnValue(wrap({ id: 'b1' }));
      api['listDocuments'].mockReturnValue(wrap([]));
      api['listPackages'].mockReturnValue(wrap([]));
      const store = TestBed.inject(NutritionBillingStore);

      await store.loadProfile();
      expect(store.jurisdiction()).toBe('CH');

      await store.saveProfile({ jurisdiction: 'IT' });
      expect(store.jurisdiction()).toBe('IT');

      const outcome = await store.recordTransmission('r1', 'b1', {
        accepted: true,
        transmission_protocol: 'P-1',
      });
      expect(outcome.ok).toBe(true);
      expect(api['recordTransmission']).toHaveBeenCalledWith('b1', {
        accepted: true,
        transmission_protocol: 'P-1',
      });
    });
  });

  describe('patient portal', () => {
    const planAnswer = {
      meal_plan: { id: 'mp1', shopping_list: { items: [{ food_name: 'Apple', checked: false }] } },
      totals: null,
      hydration: { target_ml: 2000, intake_ml: 500, reminder_interval_min: 120 },
    };

    it('loads the published plan, the hydration and the diary of the patient', async () => {
      api['getPatientPlan'].mockReturnValue(wrap(planAnswer));
      api['listPatientDiary'].mockReturnValue(paged([{ id: 'd1' }]));
      const store = TestBed.inject(NutritionPortalStore);

      await store.load('r1');

      expect(store.plan()?.id).toBe('mp1');
      expect(store.hydration()?.intake_ml).toBe(500);
      expect(store.diary()).toHaveLength(1);
      expect(store.shoppingItems()).toHaveLength(1);
    });

    it('replaces the shopping list with the one the API answers when a line is checked', async () => {
      api['getPatientPlan'].mockReturnValue(wrap(planAnswer));
      api['listPatientDiary'].mockReturnValue(paged([]));
      api['checkShoppingItem'].mockReturnValue(
        wrap({ items: [{ food_name: 'Apple', checked: true }] }),
      );
      const store = TestBed.inject(NutritionPortalStore);
      await store.load('r1');

      const outcome = await store.checkItem('Apple', true);

      expect(outcome.ok).toBe(true);
      expect(api['checkShoppingItem']).toHaveBeenCalledWith('mp1', 'Apple', true);
      expect(store.shoppingItems()[0].checked).toBe(true);
    });

    it('logs a meal and reads the portal again', async () => {
      api['getPatientPlan'].mockReturnValue(wrap(planAnswer));
      api['listPatientDiary'].mockReturnValue(paged([]));
      api['logMeal'].mockReturnValue(wrap({ id: 'd2' }));
      const store = TestBed.inject(NutritionPortalStore);
      await store.load('r1');

      const photo = new File(['x'], 'meal.jpg');
      const outcome = await store.logMeal({ meal_slot: 'lunch' }, [photo]);

      expect(outcome.ok).toBe(true);
      expect(api['logMeal']).toHaveBeenCalledWith('r1', { meal_slot: 'lunch' }, [photo]);
      expect(api['getPatientPlan']).toHaveBeenCalledTimes(2);
    });
  });
});
