import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EquineApiService } from './equine-api.service';

describe('EquineApiService', () => {
  let service: EquineApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/equine`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [EquineApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EquineApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const exam = {
    examined_on: '2028-03-01',
    left_ovary_follicle_mm: 35,
    right_ovary_follicle_mm: null,
    uterine_edema_grade: 3,
    ovulation_induction_drug: null,
    ovulation_induction_at: null,
    inseminated: false,
    ai_type: null,
    straw_id: null,
    insemination_at: null,
    pregnancy_check: null,
    notes: null,
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getCompliance', 'GET', 'compliance', () => service.getCompliance(60)],
    ['listDossiers', 'GET', 'dossiers', () => service.listDossiers({ q: 'luna' })],
    ['getDossier', 'GET', 'dossiers/d1', () => service.getDossier('d1')],
    ['createDossier', 'POST', 'dossiers', () => service.saveDossier({ name: 'Luna' })],
    ['updateDossier', 'PUT', 'dossiers/d1', () => service.saveDossier({ name: 'Luna' }, 'd1')],
    ['setFoodChain', 'POST', 'dossiers/d1/food-chain', () => service.setFoodChain('d1', 'NON_DPA')],
    ['saveShares', 'PUT', 'dossiers/d1/shares', () => service.saveShares('d1', [])],
    ['listVisits', 'GET', 'visits', () => service.listVisits({ dossier_id: 'd1' })],
    ['getVisit', 'GET', 'visits/v1', () => service.getVisit('v1')],
    [
      'saveVisit',
      'POST',
      'visits',
      () =>
        service.saveVisit({
          dossier_id: 'd1',
          visit_type: 'AMBULATORY_VISIT',
          visited_at: '2028-03-01T09:00:00Z',
        }),
    ],
    ['savePpe', 'POST', 'visits/v1/ppe', () => service.savePpe('v1', { buyer_name: 'Rossi' })],
    [
      'completePpe',
      'POST',
      'ppe/p1/complete',
      () =>
        service.completePpe('p1', {
          suitability: 'SUITABLE',
          final_assessment: 'ok',
          signed_by: 'Dr. Bianchi',
        }),
    ],
    ['getPpeReport', 'GET', 'ppe/p1/report', () => service.getPpeReport('p1')],
    ['listSubstances', 'GET', 'substances', () => service.listSubstances('NSAID')],
    ['listLots', 'GET', 'medication-lots', () => service.listLots('VAN')],
    [
      'saveLot',
      'POST',
      'medication-lots',
      () =>
        service.saveLot({
          location_type: 'CLINIC',
          location_label: 'Main',
          product_name: 'Bute',
          substance_code: 'PHENYLBUTAZONE',
          lot_code: 'L1',
          expires_on: '2029-01-01',
          ml_total: 100,
          unit_cost_per_ml: 0.5,
        }),
    ],
    ['listMedications', 'GET', 'medications', () => service.listMedications('d1')],
    [
      'previewMedication',
      'POST',
      'medications/preview',
      () =>
        service.previewMedication({
          dossier_id: 'd1',
          substance_code: 'PHENYLBUTAZONE',
          route: 'INTRAVENOUS',
          dose_ml: 10,
          administered_at: '2028-03-01T09:00:00Z',
        }),
    ],
    [
      'administerMedication',
      'POST',
      'medications',
      () =>
        service.administerMedication({
          dossier_id: 'd1',
          visit_id: null,
          substance_code: 'PHENYLBUTAZONE',
          route: 'INTRAVENOUS',
          dose_ml: 10,
          lot_id: 'l1',
          administered_at: '2028-03-01T09:00:00Z',
          prescription_note: null,
        }),
    ],
    ['getFarrierSchedule', 'GET', 'farrier/schedule', () => service.getFarrierSchedule()],
    [
      'saveFarrierLog',
      'POST',
      'farrier-logs',
      () =>
        service.saveFarrierLog({
          dossier_id: 'd1',
          performed_on: '2028-03-01',
          service_type: 'TRIMMING',
          interval_weeks: 5,
        }),
    ],
    ['listCycles', 'GET', 'reproduction/cycles', () => service.listCycles('d1')],
    ['getCycle', 'GET', 'reproduction/cycles/c1', () => service.getCycle('c1')],
    [
      'saveCycle',
      'POST',
      'reproduction/cycles',
      () =>
        service.saveCycle({
          mare_dossier_id: 'd1',
          stallion_dossier_id: null,
          stallion_name: 'Zeus',
          stallion_ueln: null,
          contract_type: 'PER_DOSE',
          season_year: 2028,
          contract_fee_net: null,
          vat_rate: null,
        }),
    ],
    ['addExam', 'POST', 'reproduction/cycles/c1/exams', () => service.addExam('c1', exam)],
    [
      'recordFoaling',
      'POST',
      'reproduction/cycles/c1/foaling',
      () =>
        service.recordFoaling('c1', {
          foaled_at: '2029-02-01',
          live_foal: true,
          alive_at_48h: null,
        }),
    ],
    ['getCryoMap', 'GET', 'cryo/map', () => service.getCryoMap()],
    [
      'saveStraw',
      'POST',
      'cryo/straws',
      () => service.saveStraw({ action: 'ADJUST', straw_id: 's1', quantity: 2 }),
    ],
    ['listShipments', 'GET', 'cryo/shipments', () => service.listShipments()],
    [
      'saveShipment',
      'POST',
      'cryo/shipments',
      () =>
        service.saveShipment({
          straw_id: 's1',
          quantity: 1,
          recipient_name: 'Clinic',
          carrier: null,
          tracking_code: null,
          dispatched_at: null,
          cooled: true,
        }),
    ],
    ['updateShipment', 'PUT', 'cryo/shipments/h1', () => service.updateShipment('h1', 'DELIVERED')],
    ['listBoxes', 'GET', 'stable/boxes', () => service.listBoxes()],
    [
      'createBox',
      'POST',
      'stable/boxes',
      () =>
        service.saveBox({
          box_code: 'A1',
          zone: 'MAIN_BARN',
          status: 'AVAILABLE',
          capacity_note: null,
        }),
    ],
    [
      'updateBox',
      'PUT',
      'stable/boxes/b1',
      () => service.saveBox({ zone: 'PADDOCK', status: 'MAINTENANCE', capacity_note: null }, 'b1'),
    ],
    ['assignBox', 'POST', 'stable/boxes/b1/assign', () => service.assignBox('b1', null)],
    ['getFeedingSheet', 'GET', 'stable/feeding-sheet', () => service.getFeedingSheet()],
    ['listDiary', 'GET', 'stable/diary', () => service.listDiary({ box_id: 'b1' })],
    [
      'saveDiaryEntry',
      'POST',
      'stable/diary',
      () =>
        service.saveDiaryEntry({
          box_id: 'b1',
          dossier_id: null,
          entry_date: '2028-03-01',
          entry: 'Checked',
        }),
    ],
    [
      'getSyndicatePreview',
      'GET',
      'syndicate/preview',
      () => service.getSyndicatePreview({ dossier_id: 'd1', from: '2028-01-01', to: '2028-01-31' }),
    ],
    [
      'saveExpense',
      'POST',
      'syndicate/expenses',
      () =>
        service.saveExpense({
          dossier_id: 'd1',
          source: 'OTHER',
          description: 'Transport',
          expense_date: '2028-01-10',
          amount_net: 100,
          vat_rate: 22,
        }),
    ],
    [
      'generateInvoices',
      'POST',
      'syndicate/invoices',
      () => service.generateInvoices({ dossier_id: 'd1', from: '2028-01-01', to: '2028-01-31' }),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({});
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service.listDossiers({ q: 'luna', food_chain_status: '', per_page: 25 }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/dossiers`);
    expect(request.request.params.get('q')).toBe('luna');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('food_chain_status')).toBe(false);
    request.flush({});
  });

  it('passes the horizon of the compliance board', () => {
    service.getCompliance(90).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/compliance`);
    expect(request.request.params.get('days')).toBe('90');
    request.flush({});
  });

  it('sends the food chain status and the shares in the documented shape', () => {
    service.setFoodChain('d1', 'NON_DPA').subscribe();
    const foodChain = httpTesting.expectOne(`${base}/dossiers/d1/food-chain`);
    expect(foodChain.request.body).toEqual({ food_chain_status: 'NON_DPA' });
    foodChain.flush({});

    service
      .saveShares('d1', [
        {
          owner_customer_id: 'c1',
          ownership_percentage: 100,
          is_syndicate_manager: true,
          valid_from: '2028-01-01',
          valid_to: null,
        },
      ])
      .subscribe();
    const shares = httpTesting.expectOne(`${base}/dossiers/d1/shares`);
    expect(Array.isArray((shares.request.body as { shares: unknown[] }).shares)).toBe(true);
    shares.flush({});
  });

  it('assigns and vacates a box with a null dossier', () => {
    service.assignBox('b1', null).subscribe();

    const request = httpTesting.expectOne(`${base}/stable/boxes/b1/assign`);
    expect(request.request.body).toEqual({ dossier_id: null });
    request.flush({});
  });
});
