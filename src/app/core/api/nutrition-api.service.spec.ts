import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { logMealFormData, NutritionApiService } from './nutrition-api.service';

describe('NutritionApiService', () => {
  let service: NutritionApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/nutrition`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [NutritionApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NutritionApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const record = { patient_name: 'Giulia Verdi' };
  const measurement = { weight_kg: 70 };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    ['listRecords', 'GET', 'records', () => service.listRecords({ q: 'verdi', status: 'active' })],
    ['getRecord', 'GET', 'records/r1', () => service.getRecord('r1')],
    ['createRecord', 'POST', 'records', () => service.saveRecord(record)],
    ['updateRecord', 'PUT', 'records/r1', () => service.saveRecord(record, 'r1')],
    ['archiveRecord', 'POST', 'records/r1/archive', () => service.archiveRecord('r1')],
    ['listPackages', 'GET', 'records/r1/packages', () => service.listPackages('r1')],
    [
      'createPackage',
      'POST',
      'records/r1/packages',
      () =>
        service.createPackage('r1', {
          name: 'Start',
          follow_up_visits_included: 3,
          total_price: 300,
          validity_expires_at: null,
          follow_up_interval_days: 30,
          reminder_channel: 'email',
          reminder_days_before: 2,
        }),
    ],
    [
      'updatePackage',
      'PUT',
      'packages/p1',
      () => service.updatePackage('p1', { reminder_days_before: 3 }),
    ],
    ['cancelPackage', 'POST', 'packages/p1/cancel', () => service.cancelPackage('p1')],
    [
      'scheduleNext',
      'POST',
      'packages/p1/schedule-next',
      () => service.scheduleNext('p1', '2028-04-01'),
    ],
    ['remind', 'POST', 'packages/p1/remind', () => service.remind('p1')],
    [
      'listMeasurements',
      'GET',
      'records/r1/measurements',
      () => service.listMeasurements('r1', { visit_type: 'initial' }),
    ],
    [
      'createMeasurement',
      'POST',
      'records/r1/measurements',
      () => service.createMeasurement('r1', measurement),
    ],
    [
      'previewMeasurement',
      'POST',
      'records/r1/measurements/preview',
      () => service.previewMeasurement('r1', measurement),
    ],
    ['getTrend', 'GET', 'records/r1/measurements/trend', () => service.getTrend('r1')],
    ['compare', 'GET', 'records/r1/measurements/compare', () => service.compare('r1')],
    ['getMeasurement', 'GET', 'measurements/m1', () => service.getMeasurement('m1')],
    ['deleteMeasurement', 'DELETE', 'measurements/m1', () => service.deleteMeasurement('m1')],
    ['listFoods', 'GET', 'foods', () => service.listFoods({ q: 'egg', category: 'dairy_eggs' })],
    [
      'previewSubstitution',
      'POST',
      'substitutions/preview',
      () =>
        service.previewSubstitution({
          candidate_food_reference_id: 'f2',
          quantity_grams: 100,
          kcal: 200,
        }),
    ],
    [
      'listMealPlans',
      'GET',
      'records/r1/meal-plans',
      () => service.listMealPlans('r1', { status: 'published' }),
    ],
    [
      'createMealPlan',
      'POST',
      'records/r1/meal-plans',
      () => service.createMealPlan('r1', { title: 'Week 1' }),
    ],
    ['getMealPlan', 'GET', 'meal-plans/mp1', () => service.getMealPlan('mp1')],
    [
      'updateMealPlan',
      'PUT',
      'meal-plans/mp1',
      () => service.updateMealPlan('mp1', { title: 'Week 1', items: [] }),
    ],
    ['getTotals', 'GET', 'meal-plans/mp1/totals', () => service.getTotals('mp1')],
    ['publishMealPlan', 'POST', 'meal-plans/mp1/publish', () => service.publishMealPlan('mp1')],
    ['archiveMealPlan', 'POST', 'meal-plans/mp1/archive', () => service.archiveMealPlan('mp1')],
    [
      'getShoppingList',
      'GET',
      'meal-plans/mp1/shopping-list',
      () => service.getShoppingList('mp1'),
    ],
    [
      'regenerateShoppingList',
      'POST',
      'meal-plans/mp1/shopping-list',
      () => service.regenerateShoppingList('mp1', ['Olive oil']),
    ],
    ['listDiary', 'GET', 'records/r1/diary', () => service.listDiary('r1', { unreviewed: true })],
    [
      'diarySummary',
      'GET',
      'records/r1/diary/summary',
      () => service.diarySummary('r1', '2028-03-01', null),
    ],
    ['reviewDiary', 'POST', 'diary/d1/review', () => service.reviewDiary('d1', 'Well done')],
    ['getBillingProfile', 'GET', 'billing/profile', () => service.getBillingProfile()],
    [
      'saveBillingProfile',
      'PUT',
      'billing/profile',
      () => service.saveBillingProfile({ jurisdiction: 'CH' }),
    ],
    ['listDocuments', 'GET', 'records/r1/billing/documents', () => service.listDocuments('r1')],
    [
      'previewBilling',
      'POST',
      'records/r1/billing/preview',
      () => service.previewBilling('r1', { care_package_id: 'p1' }),
    ],
    [
      'createInvoice',
      'POST',
      'records/r1/billing/invoice',
      () => service.createInvoice('r1', { care_package_id: 'p1' }),
    ],
    [
      'recordTransmission',
      'POST',
      'billing/documents/b1/transmission',
      () => service.recordTransmission('b1', { accepted: true, transmission_protocol: 'P-1' }),
    ],
    [
      'getPatientPlan',
      'GET',
      'patient-app/records/r1/meal-plan',
      () => service.getPatientPlan('r1'),
    ],
    [
      'listPatientDiary',
      'GET',
      'patient-app/records/r1/diary',
      () => service.listPatientDiary('r1'),
    ],
    [
      'checkShoppingItem',
      'PUT',
      'patient-app/meal-plans/mp1/shopping-list/check',
      () => service.checkShoppingItem('mp1', 'Apple', true),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the filters as query parameters and leaves out the blank ones', () => {
    service.listRecords({ q: 'verdi', status: 'active', page: 2 }).subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/records`);
    expect(request.request.params.get('q')).toBe('verdi');
    expect(request.request.params.get('status')).toBe('active');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('practitioner_category')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('asks for the comparison of the chosen visits', () => {
    service.compare('r1', 'm2', 'm1').subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/records/r1/measurements/compare`,
    );
    expect(request.request.params.get('current')).toBe('m2');
    expect(request.request.params.get('previous')).toBe('m1');
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the schedule date, the review feedback and the pantry exclusions in the body', () => {
    service.scheduleNext('p1', '2028-04-01').subscribe();
    expect(httpTesting.expectOne(`${base}/packages/p1/schedule-next`).request.body).toEqual({
      next_recommended_visit_date: '2028-04-01',
    });

    service.reviewDiary('d1', null).subscribe();
    expect(httpTesting.expectOne(`${base}/diary/d1/review`).request.body).toEqual({
      practitioner_feedback: null,
    });

    service.regenerateShoppingList('mp1', ['Salt']).subscribe();
    expect(httpTesting.expectOne(`${base}/meal-plans/mp1/shopping-list`).request.body).toEqual({
      pantry_exclusions: ['Salt'],
    });

    service.checkShoppingItem('mp1', 'Apple', false).subscribe();
    expect(
      httpTesting.expectOne(`${base}/patient-app/meal-plans/mp1/shopping-list/check`).request.body,
    ).toEqual({
      food_name: 'Apple',
      checked: false,
    });
  });

  it('reads the report, the photos and the Swiss XML as blobs or text so the interceptors keep the credentials', () => {
    service.downloadReport('r1').subscribe();
    expect(httpTesting.expectOne(`${base}/records/r1/report`).request.responseType).toBe('blob');

    service.getDiaryPhoto('d1', 2).subscribe();
    expect(httpTesting.expectOne(`${base}/diary/d1/photos/2`).request.responseType).toBe('blob');

    service.getPatientPhoto('d1', 0).subscribe();
    expect(
      httpTesting.expectOne(`${base}/patient-app/diary/d1/photos/0`).request.responseType,
    ).toBe('blob');

    service.getDocumentXml('b1').subscribe();
    expect(httpTesting.expectOne(`${base}/billing/documents/b1/xml`).request.responseType).toBe(
      'text',
    );
  });

  it('logs a meal as multipart form data with the photos', () => {
    const photo = new File(['x'], 'lunch.jpg', { type: 'image/jpeg' });

    service
      .logMeal(
        'r1',
        { meal_slot: 'lunch', water_intake_ml: 300, actual_foods: [{ name: 'Rice', grams: 80 }] },
        [photo],
      )
      .subscribe();

    const request = httpTesting.expectOne(`${base}/patient-app/records/r1/diary`);
    const body = request.request.body as FormData;
    expect(request.request.method).toBe('POST');
    expect(body.get('meal_slot')).toBe('lunch');
    expect(body.get('water_intake_ml')).toBe('300');
    expect(body.get('actual_foods[0][name]')).toBe('Rice');
    expect(body.get('actual_foods[0][grams]')).toBe('80');
    expect(body.getAll('photos[]')).toHaveLength(1);
    request.flush({ success: true, message: 'ok', data: null });
  });
});

describe('logMealFormData', () => {
  it('leaves out blank values and the nutrients of a food that were not typed', () => {
    const form = logMealFormData(
      {
        meal_slot: 'dinner',
        patient_comment: '',
        mood_energy_tag: null,
        hunger_level_1_5: 3,
        actual_foods: [{ name: 'Soup', grams: null, kcal: 120 }],
      },
      [],
    );

    expect(form.has('patient_comment')).toBe(false);
    expect(form.has('mood_energy_tag')).toBe(false);
    expect(form.get('hunger_level_1_5')).toBe('3');
    expect(form.has('actual_foods[0][grams]')).toBe(false);
    expect(form.get('actual_foods[0][kcal]')).toBe('120');
    expect(form.has('photos[]')).toBe(false);
  });
});
